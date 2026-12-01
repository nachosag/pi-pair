import { describe, expect, test } from 'bun:test'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { gitCommit, gitCommitPairDocs, pairDocsPlan } from './git.ts'

const exec = promisify(execFile)

async function gitOut(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, { cwd })
  return stdout.trim()
}

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

async function emptyRepo(): Promise<string> {
  const root = tmpDir('pair-git-')
  await gitOut(root, ['init', '-q'])
  await gitOut(root, ['symbolic-ref', 'HEAD', 'refs/heads/main'])
  await gitOut(root, ['config', 'user.email', 'pair@test.local'])
  await gitOut(root, ['config', 'user.name', 'Pair Test'])
  await gitOut(root, ['config', 'commit.gpgsign', 'false'])
  return root
}

async function newRepo(): Promise<string> {
  const root = await emptyRepo()
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'app.ts'), 'export const a = 1\n', 'utf8')
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-01.md'),
    '## Hito 1 — Fundaciones\n\n- [ ] t01 — Algo · el algo existe\n',
    'utf8',
  )
  await gitOut(root, ['add', '-A'])
  await gitOut(root, ['commit', '-qm', 'init'])
  return root
}

function commitFiles(root: string): Promise<string> {
  return gitOut(root, ['show', '--name-only', '--format=', 'HEAD'])
}

describe('commit del trabajo', () => {
  test('deja .pair fuera: la WBS tiene su propio commit', async () => {
    const root = await newRepo()
    try {
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      const outcome = await gitCommit(root, 'pair: t01 — Algo')
      expect(outcome.status).toBe('committed')
      expect(await commitFiles(root)).toBe('app.ts')
      expect(await gitOut(root, ['status', '--porcelain'])).toContain(
        '.pair/wbs/hito-01.md',
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('sin cambios no falla: se saltea', async () => {
    const root = await newRepo()
    try {
      expect(await gitCommit(root, 'pair: nada')).toEqual({
        status: 'skipped',
        reason: 'no hay cambios para commitear',
      })
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('solo cambiar .pair no es un commit fallido: se saltea', async () => {
    const root = await newRepo()
    try {
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      expect(await gitCommit(root, 'pair: nada de código')).toEqual({
        status: 'skipped',
        reason: 'no hay cambios para commitear',
      })
      expect(await gitOut(root, ['log', '-1', '--format=%s'])).toBe('init')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('con .pair/ en .gitignore commitea el código igual', async () => {
    const root = await emptyRepo()
    try {
      fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '## Hito 1 — Fundaciones\n\n- [ ] t01 — Algo · el algo existe\n',
        'utf8',
      )
      fs.writeFileSync(path.join(root, '.gitignore'), '.pair/\n', 'utf8')
      fs.writeFileSync(
        path.join(root, 'app.ts'),
        'export const a = 1\n',
        'utf8',
      )
      await gitOut(root, ['add', '-A'])
      await gitOut(root, ['commit', '-qm', 'init'])
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      const outcome = await gitCommit(root, 'pair: t01 — Algo')
      expect(outcome.status).toBe('committed')
      expect(await commitFiles(root)).toBe('app.ts')
      expect(await gitOut(root, ['ls-files'])).toBe('.gitignore\napp.ts')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('commit de los docs', () => {
  test('commitea solo .pair y deja el código sin commitear', async () => {
    const root = await newRepo()
    try {
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      const outcome = await gitCommitPairDocs(root, 'hito 1, t01 completada')
      expect(outcome.status).toBe('committed')
      expect(await commitFiles(root)).toBe('.pair/wbs/hito-01.md')
      expect(await gitOut(root, ['log', '-1', '--format=%s'])).toBe(
        'docs(pair): WBS — hito 1, t01 completada',
      )
      expect(await gitOut(root, ['status', '--porcelain'])).toBe('M app.ts')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('con .pair/ en .gitignore no fuerza nada', async () => {
    const root = await newRepo()
    try {
      fs.writeFileSync(path.join(root, '.gitignore'), '.pair/\n', 'utf8')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      expect(await gitCommitPairDocs(root, 'hito 1, t01 completada')).toEqual({
        status: 'skipped',
        reason: '.pair/ está en .gitignore',
      })
      expect(await gitOut(root, ['log', '-1', '--format=%s'])).toBe('init')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('sin cambios en .pair no falla: se saltea', async () => {
    const root = await newRepo()
    try {
      expect(await gitCommitPairDocs(root, 'cierre del hito 1')).toEqual({
        status: 'skipped',
        reason: 'sin cambios en .pair/',
      })
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('sin .pair/ no intenta nada', async () => {
    const root = await emptyRepo()
    try {
      expect(await gitCommitPairDocs(root, 'cierre del hito 1')).toEqual({
        status: 'skipped',
        reason: 'no hay .pair/ para commitear',
      })
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('el plan muestra el mensaje y los paths antes de commitear', async () => {
    const root = await newRepo()
    try {
      fs.mkdirSync(path.join(root, '.pair', 'prd'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'prd', 'index.md'),
        '# PRD\n',
        'utf8',
      )
      const plan = await pairDocsPlan(root, '', ['.pair/prd'])
      expect(plan.paths).toEqual(['.pair/prd'])
      expect(plan.message).toBe('docs(pair): PRD')
      expect(plan.skipReason).toBeUndefined()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('acotado a un subdirectorio: guarda el PRD sin arrastrar la WBS', async () => {
    const root = await newRepo()
    try {
      fs.mkdirSync(path.join(root, '.pair', 'prd'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'prd', 'index.md'),
        '# PRD — Índice\n',
        'utf8',
      )
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      const outcome = await gitCommitPairDocs(root, '', ['.pair/prd'])
      expect(outcome.status).toBe('committed')
      expect(await commitFiles(root)).toBe('.pair/prd/index.md')
      expect(await gitOut(root, ['log', '-1', '--format=%s'])).toBe(
        'docs(pair): PRD',
      )
      expect(await gitOut(root, ['status', '--porcelain'])).toBe(
        'M .pair/wbs/hito-01.md',
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

import { describe, expect, test } from 'bun:test'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { closeGitNotes, commitDocsNow } from './commit-notes.ts'
import { DEFAULT_CONFIG, PAIR_PRD_DIR } from './config.ts'

const exec = promisify(execFile)

async function gitOut(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, { cwd })
  return stdout.trim()
}

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

async function newRepo(): Promise<string> {
  const root = tmpDir('pair-notes-')
  await gitOut(root, ['init', '-q'])
  await gitOut(root, ['symbolic-ref', 'HEAD', 'refs/heads/main'])
  await gitOut(root, ['config', 'user.email', 'pair@test.local'])
  await gitOut(root, ['config', 'user.name', 'Pair Test'])
  await gitOut(root, ['config', 'commit.gpgsign', 'false'])
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.mkdirSync(path.join(root, '.pair', 'prd'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'prd', 'index.md'),
    '# PRD\n',
    'utf8',
  )
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-01.md'),
    '## Hito 1 — Fundaciones\n\n- [ ] t01 — Algo · el algo existe\n',
    'utf8',
  )
  fs.writeFileSync(path.join(root, 'app.ts'), 'export const a = 1\n', 'utf8')
  await gitOut(root, ['add', '-A'])
  await gitOut(root, ['commit', '-qm', 'init'])
  return root
}

/** Minimal command context: records every confirmation and replays answers. */
function fakeCtx(
  root: string,
  answers: boolean[] = [],
): { ctx: never; asked: string[] } {
  const asked: string[] = []
  const queue = [...answers]
  const ctx = {
    cwd: root,
    ui: {
      confirm: async (_title: string, message: string) => {
        asked.push(message)
        return queue.length > 0 ? (queue.shift() ?? true) : true
      },
      notify: async () => {},
    },
  }
  return { ctx: ctx as never, asked }
}

const targets = {
  frequency: 'por_tarea' as const,
  workMessage: 'pair: t01 — Algo',
  docsSubject: 'hito 1, t01 completada',
}

describe('notas de cierre', () => {
  test('un commit de trabajo fallido frena docs y push', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      fs.writeFileSync(
        path.join(root, '.git', 'hooks', 'pre-commit'),
        '#!/bin/sh\nexit 1\n',
        { mode: 0o755 },
      )
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      const head = await gitOut(root, ['rev-parse', 'HEAD'])
      const { ctx } = fakeCtx(root)
      const notes = await closeGitNotes(
        ctx,
        { ...DEFAULT_CONFIG, modo_push: 'auto', frecuencia_push: 'por_tarea' },
        targets,
      )
      expect(notes.join('\n')).toContain('Commit falló')
      expect(notes.join('\n')).toContain('Docs y push salteados')
      expect(notes.join('\n')).not.toContain('Docs:')
      expect(notes.join('\n')).not.toContain('Push')
      expect(await gitOut(root, ['rev-parse', 'HEAD'])).toBe(head)
      expect(
        await gitOut(remote, ['for-each-ref', '--format=%(refname)']),
      ).toBe('')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('rechazar el commit de trabajo en manual frena docs y push', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      const head = await gitOut(root, ['rev-parse', 'HEAD'])
      const { ctx } = fakeCtx(root, [false])
      const notes = await closeGitNotes(
        ctx,
        { ...DEFAULT_CONFIG, modo_commit: 'manual', modo_push: 'auto' },
        targets,
      )
      expect(notes.join('\n')).toContain('Docs y push salteados')
      expect(await gitOut(root, ['rev-parse', 'HEAD'])).toBe(head)
      expect(
        await gitOut(remote, ['for-each-ref', '--format=%(refname)']),
      ).toBe('')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('un cierre que commitea pushea aunque la frecuencia de push sea la otra', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      const { ctx } = fakeCtx(root)
      const notes = await closeGitNotes(
        ctx,
        {
          ...DEFAULT_CONFIG,
          frecuencia_commit: 'por_hito',
          frecuencia_push: 'por_tarea',
          modo_push: 'auto',
        },
        {
          frequency: 'por_hito',
          workMessage: 'pair: cierre del hito 1',
          docsSubject: 'cierre del hito 1',
        },
      )
      expect(notes.join('\n')).toContain('Commit:')
      expect(notes.join('\n')).toContain('Push a origin')
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('si los docs se rechazan, el trabajo commiteado igual se pushea', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      fs.appendFileSync(path.join(root, 'app.ts'), 'export const b = 2\n')
      fs.appendFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        '- [ ] t02 — Otra · existe\n',
      )
      // acepta el commit de trabajo, rechaza el de docs
      const { ctx } = fakeCtx(root, [true, false])
      const notes = await closeGitNotes(
        ctx,
        { ...DEFAULT_CONFIG, modo_commit: 'manual', modo_push: 'auto' },
        targets,
      )
      expect(notes.join('\n')).toContain('Commit:')
      expect(notes.join('\n')).toContain('Push a origin')
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })
})

describe('save de fase', () => {
  test('sin nada para commitear, la confirmación de docs no aparece', async () => {
    const root = await newRepo()
    try {
      const { ctx, asked } = fakeCtx(root)
      const note = await commitDocsNow(
        ctx,
        { ...DEFAULT_CONFIG, modo_commit: 'manual' },
        'hito 1',
        [PAIR_PRD_DIR],
      )
      expect(note).toBe('Docs salteado: sin cambios en .pair/.')
      expect(asked).toEqual([])
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('la confirmación de docs muestra el mensaje real y los paths', async () => {
    const root = await newRepo()
    try {
      fs.appendFileSync(
        path.join(root, '.pair', 'prd', 'index.md'),
        'nueva sección\n',
      )
      const { ctx, asked } = fakeCtx(root)
      const note = await commitDocsNow(
        ctx,
        { ...DEFAULT_CONFIG, modo_commit: 'manual' },
        '',
        [PAIR_PRD_DIR],
      )
      expect(asked).toHaveLength(1)
      expect(asked[0]).toContain('docs(pair): PRD')
      expect(asked[0]).toContain('.pair/prd')
      expect(note).toContain('Docs:')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('la confirmación de push nombra el remoto elegido', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      const { ctx, asked } = fakeCtx(root)
      const notes = await closeGitNotes(
        ctx,
        {
          ...DEFAULT_CONFIG,
          modo_commit: 'off',
          modo_push: 'manual',
          frecuencia_push: 'por_tarea',
        },
        targets,
      )
      expect(asked.join('\n')).toContain('origin')
      expect(notes.join('\n')).toContain('Push a origin')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('un save que commitea también pushea', async () => {
    const root = await newRepo()
    const remote = tmpDir('pair-remote-')
    try {
      await gitOut(remote, ['init', '-q', '--bare'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      fs.appendFileSync(
        path.join(root, '.pair', 'prd', 'index.md'),
        'nueva sección\n',
      )
      const { ctx } = fakeCtx(root)
      const note = await commitDocsNow(
        ctx,
        { ...DEFAULT_CONFIG, modo_push: 'auto' },
        '',
        [PAIR_PRD_DIR],
      )
      expect(note).toContain('Docs:')
      expect(note).toContain('Push a origin')
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })
})

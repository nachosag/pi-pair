import { describe, expect, test } from 'bun:test'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { gitPush, redactCredentials } from './git-push.ts'

const exec = promisify(execFile)

async function gitOut(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, { cwd })
  return stdout.trim()
}

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

async function newRepo(): Promise<string> {
  const root = tmpDir('pair-push-')
  await gitOut(root, ['init', '-q'])
  await gitOut(root, ['symbolic-ref', 'HEAD', 'refs/heads/main'])
  await gitOut(root, ['config', 'user.email', 'pair@test.local'])
  await gitOut(root, ['config', 'user.name', 'Pair Test'])
  await gitOut(root, ['config', 'commit.gpgsign', 'false'])
  fs.writeFileSync(path.join(root, 'app.ts'), 'export const a = 1\n', 'utf8')
  await gitOut(root, ['add', '-A'])
  await gitOut(root, ['commit', '-qm', 'init'])
  return root
}

async function bareRemote(): Promise<string> {
  const remote = tmpDir('pair-remote-')
  await gitOut(remote, ['init', '-q', '--bare'])
  return remote
}

describe('push: ejecución', () => {
  test('sin remoto falla diciendo cómo arreglarlo', async () => {
    const root = await newRepo()
    try {
      const result = await gitPush(root)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('no hay remoto configurado')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('el primer push setea el upstream y el segundo lo reusa', async () => {
    const root = await newRepo()
    const remote = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', remote])
      const first = await gitPush(root)
      expect(first.ok).toBe(true)
      expect(first.remote).toBe('origin')
      expect(await gitOut(root, ['rev-parse', '--abbrev-ref', '@{u}'])).toBe(
        'origin/main',
      )
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
      const second = await gitPush(root)
      expect(second.ok).toBe(true)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })
})

describe('push: resolución del remoto', () => {
  test('con varios remotos y sin origin no adivina', async () => {
    const root = await newRepo()
    const first = await bareRemote()
    const second = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'upstream', first])
      await gitOut(root, ['remote', 'add', 'mirror', second])
      const result = await gitPush(root)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('hay varios remotos')
      expect(result.output).toContain('remote.pushDefault')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(first, { recursive: true, force: true })
      fs.rmSync(second, { recursive: true, force: true })
    }
  })

  test('respeta remote.pushDefault y no toca el otro remoto', async () => {
    const root = await newRepo()
    const chosen = await bareRemote()
    const other = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'upstream', other])
      await gitOut(root, ['remote', 'add', 'mirror', chosen])
      await gitOut(root, ['config', 'remote.pushDefault', 'mirror'])
      const result = await gitPush(root)
      expect(result.ok).toBe(true)
      expect(result.remote).toBe('mirror')
      expect(await gitOut(chosen, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
      expect(await gitOut(other, ['for-each-ref', '--format=%(refname)'])).toBe(
        '',
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(chosen, { recursive: true, force: true })
      fs.rmSync(other, { recursive: true, force: true })
    }
  })

  test('con un solo remoto que no es origin lo usa', async () => {
    const root = await newRepo()
    const only = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'upstream', only])
      const result = await gitPush(root)
      expect(result.ok).toBe(true)
      expect(result.remote).toBe('upstream')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(only, { recursive: true, force: true })
    }
  })

  test('branch.pushRemote manda sobre remote.pushDefault y sobre origin', async () => {
    const root = await newRepo()
    const chosen = await bareRemote()
    const other = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', other])
      await gitOut(root, ['remote', 'add', 'mirror', chosen])
      await gitOut(root, ['config', 'remote.pushDefault', 'origin'])
      await gitOut(root, ['config', 'branch.main.pushRemote', 'mirror'])
      const result = await gitPush(root)
      expect(result.ok).toBe(true)
      expect(result.remote).toBe('mirror')
      expect(await gitOut(chosen, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
      expect(await gitOut(other, ['for-each-ref', '--format=%(refname)'])).toBe(
        '',
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(chosen, { recursive: true, force: true })
      fs.rmSync(other, { recursive: true, force: true })
    }
  })

  test('una rama que trackea un ref local no adivina el remoto', async () => {
    const root = await newRepo()
    const remote = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', remote])
      await gitOut(root, ['config', 'branch.main.remote', '.'])
      await gitOut(root, ['config', 'branch.main.merge', 'refs/heads/main'])
      const result = await gitPush(root)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('ref local')
      expect(
        await gitOut(remote, ['for-each-ref', '--format=%(refname)']),
      ).toBe('')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('con pushRemote explícito sí pushea desde un tracking local', async () => {
    const root = await newRepo()
    const remote = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', remote])
      await gitOut(root, ['config', 'branch.main.remote', '.'])
      await gitOut(root, ['config', 'branch.main.merge', 'refs/heads/main'])
      await gitOut(root, ['config', 'branch.main.pushRemote', 'origin'])
      const result = await gitPush(root)
      expect(result.ok).toBe(true)
      expect(result.remote).toBe('origin')
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('no reescribe el upstream de la rama cuando ya tenía uno', async () => {
    const root = await newRepo()
    const fetchRemote = await bareRemote()
    const fork = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'upstream', fetchRemote])
      await gitOut(root, ['remote', 'add', 'origin', fork])
      await gitOut(root, ['config', 'branch.main.remote', 'upstream'])
      await gitOut(root, ['config', 'branch.main.pushRemote', 'origin'])
      const result = await gitPush(root)
      expect(result.ok).toBe(true)
      expect(result.remote).toBe('origin')
      expect(
        await gitOut(root, ['config', '--get', 'branch.main.remote']),
      ).toBe('upstream')
      expect(
        await gitOut(root, ['config', '--get', 'branch.main.pushRemote']),
      ).toBe('origin')
      expect(await gitOut(fork, ['rev-parse', 'refs/heads/main'])).toBe(
        await gitOut(root, ['rev-parse', 'HEAD']),
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(fetchRemote, { recursive: true, force: true })
      fs.rmSync(fork, { recursive: true, force: true })
    }
  })

  test('sin commits todavía no hay rama que pushear', async () => {
    const root = tmpDir('pair-push-')
    const remote = await bareRemote()
    try {
      await gitOut(root, ['init', '-q'])
      await gitOut(root, ['symbolic-ref', 'HEAD', 'refs/heads/main'])
      await gitOut(root, ['remote', 'add', 'origin', remote])
      const result = await gitPush(root)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('no hay commits todavía')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('un remoto divergado nunca se fuerza', async () => {
    const root = await newRepo()
    const remote = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', remote])
      expect((await gitPush(root)).ok).toBe(true)
      const remoteSha = await gitOut(remote, ['rev-parse', 'refs/heads/main'])
      await gitOut(root, ['commit', '-q', '--amend', '-m', 'reescrito'])
      expect((await gitPush(root)).ok).toBe(false)
      expect(await gitOut(remote, ['rev-parse', 'refs/heads/main'])).toBe(
        remoteSha,
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })

  test('con HEAD desacoplado no inventa una rama', async () => {
    const root = await newRepo()
    const remote = await bareRemote()
    try {
      await gitOut(root, ['remote', 'add', 'origin', remote])
      await gitOut(root, ['checkout', '-q', '--detach', 'HEAD'])
      const result = await gitPush(root)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('HEAD desacoplado')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
      fs.rmSync(remote, { recursive: true, force: true })
    }
  })
})

describe('notas de push', () => {
  test('nunca arrastran credenciales de una URL de remoto', () => {
    expect(
      redactCredentials(
        'To https://user:token@example.com/repo.git\n * [new branch] main',
      ),
    ).toBe('To https://***@example.com/repo.git\n * [new branch] main')
    expect(redactCredentials('ssh://git@example.com/repo.git')).toBe(
      'ssh://***@example.com/repo.git',
    )
    expect(redactCredentials('sin url')).toBe('sin url')
  })
})

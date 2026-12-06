import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createSessionState } from '../state.ts'
import { registerQualityCommands } from './quality.ts'

interface Command {
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

interface Harness {
  root: string
  notes: { message: string; type?: string | undefined }[]
  run: (name: string, args: string) => Promise<void>
  wbs: () => string
  dispose: () => void
}

/** `modo_commit` off keeps these tests out of git: they are about the gate. */
function harness(wbs: string): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-done-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ modo_commit: 'off', modo_push: 'off' }),
    'utf8',
  )
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  const commands = new Map<string, Command>()
  const notes: { message: string; type?: string | undefined }[] = []
  const pi = {
    registerCommand: (name: string, def: Command) => {
      commands.set(name, def)
    },
    sendUserMessage: () => {},
    getActiveTools: () => ['read', 'edit'],
    setActiveTools: () => {},
  } as unknown as ExtensionAPI
  const ctx = {
    cwd: root,
    ui: {
      notify: (message: string, type?: string) => {
        notes.push({ message, type })
      },
    },
  } as unknown as ExtensionCommandContext
  registerQualityCommands(pi, createSessionState())
  const state = createSessionState()
  // /pair:done resolves the milestone from the session, as /pair:start leaves it.
  state.milestone = { number: 1, title: 'Base' }
  registerQualityCommands(pi, state)
  return {
    root,
    notes,
    run: async (name: string, args: string) => {
      const command = commands.get(name)
      if (!command) throw new Error(`comando no registrado: ${name}`)
      await command.handler(args, ctx)
    },
    wbs: () =>
      fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8'),
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

describe('/pair:done: la hoja sin diseño no se cierra', () => {
  test('sin bloque de diseño se niega y no toca la WBS', async () => {
    const h = harness('## Hito 1 — Base\n\n- [ ] t01 — A\n')
    try {
      const before = h.wbs()
      await h.run('pair:done', 't01')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:design')
      expect(h.wbs()).toBe(before)
    } finally {
      h.dispose()
    }
  })

  test('con el Check: pendiente vacío se niega y no toca la WBS', async () => {
    const h = harness(
      [
        '## Hito 1 — Base',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        '### t01 — A',
        '',
        'Check:',
        '',
      ].join('\n'),
    )
    try {
      const before = h.wbs()
      await h.run('pair:done', 't01')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('Check:')
      expect(h.wbs()).toBe(before)
    } finally {
      h.dispose()
    }
  })

  test('con su bloque y Check: la hoja se cierra', async () => {
    const h = harness(
      [
        '## Hito 1 — Base',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        '### t01 — A',
        '',
        'Check: la suite pasa',
        '',
      ].join('\n'),
    )
    try {
      await h.run('pair:done', 't01')
      expect(h.wbs()).toContain('- [x] t01 — A')
      expect(h.notes.at(-1)?.type).toBe('info')
      expect(h.notes.at(-1)?.message).toContain('t01 completada')
    } finally {
      h.dispose()
    }
  })
})

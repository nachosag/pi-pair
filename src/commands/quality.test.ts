import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { type PairSessionState, createSessionState } from '../state.ts'
import { registerQualityCommands } from './quality.ts'

interface Command {
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  confirms: string[]
  run: (name: string, args: string) => Promise<void>
  wbs: () => string
  dispose: () => void
}

const WBS = [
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
].join('\n')

const TWO_LEAVES = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — A',
  '- [ ] t02 — B',
  '',
  '## Diseño',
  '',
  '### t01 — A',
  '',
  'Check: la suite pasa',
  '',
  '### t02 — B',
  '',
  'Check: B anda',
  '',
].join('\n')

/**
 * `modo_commit` off by default keeps these tests out of git: they are about the
 * gate and the close. A config may switch to `manual` to observe which commit
 * frequency fires (the confirmation text names it) and answer `false`.
 */
function harness(wbs: string, config: object = {}): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-done-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ modo_commit: 'off', modo_push: 'off', ...config }),
    'utf8',
  )
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  const commands = new Map<string, Command>()
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const confirms: string[] = []
  const pi = {
    registerCommand: (name: string, def: Command) => {
      commands.set(name, def)
    },
    sendUserMessage: (message: string) => {
      sent.push(message)
    },
    getActiveTools: () => ['read', 'edit'],
    setActiveTools: () => {},
  } as unknown as ExtensionAPI
  const ctx = {
    cwd: root,
    ui: {
      notify: (message: string, type?: string) => {
        notes.push({ message, type })
      },
      confirm: async (_title: string, body: string) => {
        confirms.push(body)
        return false
      },
    },
  } as unknown as ExtensionCommandContext
  const state = createSessionState()
  // /pair:done resolves the milestone from the session, as /pair:start leaves it.
  state.milestone = { number: 1, title: 'Base' }
  registerQualityCommands(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    confirms,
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
})

describe('/pair:done: la última hoja cierra el hito', () => {
  test('cierra el hito, commitea por_hito y limpia el estado', async () => {
    const h = harness(WBS, {
      frecuencia_commit: 'por_hito',
      modo_commit: 'manual',
    })
    try {
      await h.run('pair:done', 't01')
      expect(h.wbs()).toContain('- [x] t01 — A')
      // The integration-verification message the old /pair:milestone-close sent.
      expect(h.sent[0]).toContain('[Pair — cierre de hito]')
      expect(h.sent[0]).toContain('"Base" tiene sus 1 hojas completas')
      expect(h.sent[0]).toContain('/pair:wbs')
      // Close frequency por_hito: only this close commits, and it says so.
      expect(h.confirms).toEqual([
        '¿Commiteo "pair: cierre del hito "Base""?',
      ])
      expect(h.notes.at(-1)?.type).toBe('info')
      expect(h.notes.at(-1)?.message).toContain('Hito "Base" cerrado')
      expect(h.state.milestone).toBeNull()
      expect(h.state.currentLeafId).toBeNull()
    } finally {
      h.dispose()
    }
  })

  test('una hoja que no es la última no cierra el hito', async () => {
    const h = harness(TWO_LEAVES, { sesion: 'por_hito' })
    try {
      await h.run('pair:done', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.message).toContain(
        'Hojas pendientes del hito: 1.',
      )
      expect(h.state.milestone).not.toBeNull()
      expect(h.state.currentLeafId).toBeNull()
    } finally {
      h.dispose()
    }
  })

  test('con la sesión por hoja (default) la nota manda a abrir otra sesión', async () => {
    const h = harness(TWO_LEAVES)
    try {
      await h.run('pair:done', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.message).toContain('Cerrá esta sesión')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:review: review cruzado neutro', () => {
  test('no depende de quién implementó: manda el mensaje neutral', async () => {
    const h = harness(WBS)
    try {
      await h.run('pair:review', 't01')
      expect(h.sent).toHaveLength(1)
      expect(h.sent[0]).toContain('[Pair — review cruzado]')
      expect(h.sent[0]).toContain('quien no implementó')
      expect(h.sent[0]).toContain('bajo demanda')
      expect(h.notes).toEqual([])
    } finally {
      h.dispose()
    }
  })

  test('sin hito activo avisa y no le manda nada al modelo', async () => {
    const h = harness(WBS)
    try {
      h.state.milestone = null
      await h.run('pair:review', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:start')
    } finally {
      h.dispose()
    }
  })
})

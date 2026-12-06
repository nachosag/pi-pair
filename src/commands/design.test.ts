import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { type PairSessionState, createSessionState } from '../state.ts'
import { registerDesignCommand } from './design.ts'

const WBS = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
  '',
  '## Diseño',
  '',
  '### t01 — Sembrar repo',
  '',
  'Check: la suite pasa',
  '',
].join('\n')

/** A leaf line without id: it cannot be designed or closed per leaf. */
const IDLESS = ['## Hito 1 — Base', '', '- [ ] Arreglar el CI', ''].join('\n')

/** T01 is designed and done; the only pending leaf has no id. */
const IDLESS_PENDING = [
  '## Hito 1 — Base',
  '',
  '- [x] t01 — Sembrar repo',
  '- [ ] Arreglar el CI',
  '',
  '## Diseño',
  '',
  '### t01 — Sembrar repo',
  '',
  'Check: la suite pasa',
  '',
].join('\n')

interface Command {
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  run: (args: string) => Promise<void>
  wbs: () => string
  dispose: () => void
}

/** `modo_commit` off keeps these tests out of git: they are about hydration. */
function harness(config: object = {}, wbs: string = WBS): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-design-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ modo_commit: 'off', modo_push: 'off', ...config }),
    'utf8',
  )
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  let command: Command | null = null
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const pi = {
    registerCommand: (_name: string, def: Command) => {
      command = def
    },
    sendUserMessage: (message: string) => {
      sent.push(message)
    },
    setSessionName: () => {},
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
  const state = createSessionState()
  state.milestone = { number: 1, title: 'Base' }
  registerDesignCommand(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    run: async (args) => {
      await command!.handler(args, ctx)
    },
    wbs: () =>
      fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8'),
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

describe('/pair:design por hoja: la hoja sin ID no es la hoja en curso', () => {
  test('con sesion=por_tarea una hoja sin ID no se hidrata como hoja en curso', async () => {
    const h = harness({ sesion: 'por_tarea' }, IDLESS)
    try {
      await h.run('')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('no tiene ID')
      expect(h.notes.at(-1)?.message).not.toContain('null')
      expect(h.state.currentLeafId).toBeNull()
    } finally {
      h.dispose()
    }
  })

  test('guardar con sesion=por_tarea no le pasa una hoja null a la puerta', async () => {
    const h = harness({ sesion: 'por_tarea' }, IDLESS_PENDING)
    try {
      await h.run('save ### t01 — Sembrar repo\n\nCheck: la suite pasa')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('Nota de Diseño guardada')
      expect(msg).not.toContain('null')
      expect(h.notes).toEqual([])
      expect(h.wbs()).toContain('### t01 — Sembrar repo')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:design: lo de siempre sigue igual', () => {
  test('por_hito hidrata el hito y nombra las hojas sin Check:', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('[Pair — Fase 3: Diseño Técnico (obligatoria)]')
      expect(msg).toContain('Hojas sin Check: (1):')
      expect(msg).toContain('- t02 — CI')
      expect(msg).not.toContain('Hoja en curso')
    } finally {
      h.dispose()
    }
  })

  test('por_tarea hidrata la hoja en curso con su bloque actual', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('Hoja en curso: t01 — Sembrar repo')
      expect(msg).toContain('### t01 — Sembrar repo')
      expect(msg).toContain('Check: la suite pasa')
      expect(h.state.currentLeafId).toBe('t01')
    } finally {
      h.dispose()
    }
  })

  test('save escribe la nota y confirma con el mensaje de diseño guardado', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('save ### t02 — CI\n\nCheck: el workflow corre')
      expect(h.wbs()).toContain('### t02 — CI')
      expect(h.wbs()).toContain('Check: el workflow corre')
      expect(h.sent.at(-1) ?? '').toContain('Nota de Diseño guardada')
      expect(h.notes).toEqual([])
    } finally {
      h.dispose()
    }
  })

  test('save con una nota vacía enseña el formato y no escribe', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      const before = h.wbs()
      await h.run('save')
      expect(h.wbs()).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:design save <nota>')
    } finally {
      h.dispose()
    }
  })
})

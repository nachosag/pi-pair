import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { type PairSessionState, createSessionState } from '../state.ts'
import { readMilestoneFiles } from '../store.ts'
import { registerSetupCommands } from './setup.ts'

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
  '### t02 — CI',
  '',
  'Check: el workflow corre',
  '',
].join('\n')

interface Command {
  description?: string
  getArgumentCompletions?:
    | ((prefix: string) => { value: string; label: string }[] | null)
    | undefined
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  command: (name: string) => Command
  run: (name: string, args: string) => Promise<void>
  dispose: () => void
}

function harness(config: object = {}, wbs: string | null = WBS): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-wbs-cmd-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ sesion: 'por_hito', ...config }),
    'utf8',
  )
  if (wbs !== null) {
    fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  }
  const commands = new Map<string, Command>()
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const pi = {
    registerCommand: (name: string, def: Command) => {
      commands.set(name, def)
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
  registerSetupCommands(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    command: (name) => {
      const command = commands.get(name)
      if (!command) throw new Error(`comando no registrado: ${name}`)
      return command
    },
    run: async (name, args) => {
      await commands.get(name)!.handler(args, ctx)
    },
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

function wbsText(root: string): string {
  return fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8')
}

describe('/pair:wbs add: la hoja nueva en caliente', () => {
  test('agrega la hoja al hito activo y le abre el bloque con el Check: pendiente', async () => {
    const h = harness()
    try {
      await h.run('pair:wbs', 'add "Endpoint de salud"')
      const text = wbsText(h.root)
      expect(text).toContain('- [ ] t03 — Endpoint de salud')
      expect(text).toContain('### t03 — Endpoint de salud')
      const { files } = readMilestoneFiles(h.root)
      const blocks = files[0]?.doc.milestones[0]?.designBlocks ?? []
      expect(blocks.map((b) => b.id)).toEqual(['t01', 't02', 't03'])
      expect(blocks.find((b) => b.id === 't03')?.check).toBeNull()
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('t03 — Endpoint de salud')
      expect(msg).toContain('pendiente')
      expect(msg).toContain('/pair:design save')
    } finally {
      h.dispose()
    }
  })

  test('sin sesión de hito agrega al hito pendiente actual', async () => {
    const h = harness()
    try {
      h.state.milestone = null
      await h.run('pair:wbs', 'add Endpoint de salud')
      expect(wbsText(h.root)).toContain('- [ ] t03 — Endpoint de salud')
    } finally {
      h.dispose()
    }
  })

  test('con por_tarea avisa que el Check: se guarda antes de trabajar la hoja', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('pair:wbs', 'add "Endpoint de salud"')
      expect(h.sent.at(-1) ?? '').toContain('antes de trabajar la hoja')
    } finally {
      h.dispose()
    }
  })

  test('sin título no toca la WBS', async () => {
    const h = harness()
    try {
      const before = wbsText(h.root)
      await h.run('pair:wbs', 'add')
      expect(wbsText(h.root)).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:wbs add <título>')
    } finally {
      h.dispose()
    }
  })

  test('un título con el separador heredado se rechaza y no toca la WBS', async () => {
    const h = harness()
    try {
      const before = wbsText(h.root)
      await h.run('pair:wbs', 'add A · B')
      expect(wbsText(h.root)).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('·')
    } finally {
      h.dispose()
    }
  })

  test('la superficie queda anunciada en la descripción y el completado', () => {
    const h = harness()
    try {
      const command = h.command('pair:wbs')
      expect(command.description).toContain('add')
      const completions = command.getArgumentCompletions?.('a') ?? []
      expect(completions.map((c) => c.value)).toContain('add')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:wbs: lo de siempre sigue igual', () => {
  test('sin argumentos manda la fase WBS con la validación de la WBS', async () => {
    const h = harness()
    try {
      await h.run('pair:wbs', '')
      expect(h.sent[0]).toContain('[Pair — Fase 2')
      expect(h.sent[0]).toContain('WBS válida: 1 hitos, 2 hojas')
    } finally {
      h.dispose()
    }
  })

  test('save sin hitos avisa y no commitea', async () => {
    const h = harness({}, null)
    try {
      await h.run('pair:wbs', 'save')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('No hay hitos')
    } finally {
      h.dispose()
    }
  })
})

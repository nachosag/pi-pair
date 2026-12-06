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
import { registerMilestoneCommands } from './milestone.ts'

const WBS = [
  '## Hito 1 — Base',
  '',
  'Prosa del hito.',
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
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

interface Harness {
  root: string
  ctx: ExtensionCommandContext
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  run: (name: string, args: string) => Promise<void>
  dispose: () => void
}

function harness(config: object, wbs: string | null = WBS): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-cmd-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify(config),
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
  registerMilestoneCommands(pi, state)
  return {
    root,
    ctx,
    state,
    sent,
    notes,
    run: async (name: string, args: string) => {
      const command = commands.get(name)
      if (!command) throw new Error(`comando no registrado: ${name}`)
      await command.handler(args, ctx)
    },
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

function wbsText(root: string): string {
  return fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8')
}

describe('/pair:start hidrata el diseño por hoja', () => {
  test('por_hito: índice sin check y solo el bloque de la hoja en curso', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:start', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hito actual: "Base"')
      expect(msg).toContain('Prosa del hito.')
      expect(msg).toContain('- [ ] t01 — Sembrar repo')
      expect(msg).toContain('- [ ] t02 — CI')
      expect(msg).not.toContain('·')
      expect(msg).toContain('Hoja en curso: t01 — Sembrar repo')
      expect(msg).toContain('### t01 — Sembrar repo')
      expect(msg).toContain('Check: la suite pasa')
      // Only the current leaf: never the whole `## Diseño` section.
      expect(msg).not.toContain('### t02')
      expect(msg).not.toContain('el workflow corre')
      expect(msg).not.toContain('## Diseño')
    } finally {
      h.dispose()
    }
  })

  test('por_tarea: la hoja en curso y su bloque, sin índice, con pasos de la hoja', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('pair:start', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hoja en curso: t01 — Sembrar repo')
      expect(msg).toContain('Check: la suite pasa')
      expect(msg).toContain('pasos de la hoja')
      expect(msg).not.toContain('Hojas del hito')
      expect(msg).not.toContain('t02')
    } finally {
      h.dispose()
    }
  })

  test('sin bloque de diseño pide /pair:design y no inventa el Check:', async () => {
    const h = harness(
      { sesion: 'por_hito' },
      '## Hito 1 — Base\n\n- [ ] t01 — A\n',
    )
    try {
      const before = wbsText(h.root)
      await h.run('pair:start', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hoja en curso: t01 — A')
      expect(msg).toContain('/pair:design')
      expect(msg).not.toContain('### t01')
      expect(wbsText(h.root)).toBe(before)
    } finally {
      h.dispose()
    }
  })

  test('el texto suelto bajo ## Diseño emite un warning en una línea', async () => {
    const wbs = [
      '## Hito 1 — Base',
      '',
      '- [ ] t01 — A',
      '',
      '## Diseño',
      '',
      'Notas sueltas que no son de ninguna hoja',
      '',
      '### t01 — A',
      '',
      'Check: A está hecho',
      '',
    ].join('\n')
    const h = harness({ sesion: 'por_hito' }, wbs)
    try {
      await h.run('pair:start', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('texto fuera de un bloque ### tNN')
      expect(msg).toContain('Notas sueltas')
      expect(msg).toContain('Check: A está hecho')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:task carga el bloque de la hoja pedida', () => {
  test('devuelve el bloque de diseño de la hoja y su estado', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:start', '1')
      await h.run('pair:task', 't02')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('t02 — CI')
      expect(msg).toContain('### t02 — CI')
      expect(msg).toContain('Check: el workflow corre')
      expect(msg).not.toContain('### t01')
      expect(h.state.currentLeafId).toBe('t02')
    } finally {
      h.dispose()
    }
  })

  test('una hoja ya completada se anuncia con su estado', async () => {
    const wbs = WBS.replace('- [ ] t02 — CI', '- [x] t02 — CI')
    const h = harness({ sesion: 'por_hito' }, wbs)
    try {
      await h.run('pair:start', '1')
      await h.run('pair:task', 't02')
      expect(h.sent.at(-1)).toContain('t02 — CI (ya completada)')
    } finally {
      h.dispose()
    }
  })

  test('sin bloque de diseño lo dice y pide /pair:design', async () => {
    const h = harness(
      { sesion: 'por_hito' },
      '## Hito 1 — Base\n\n- [ ] t01 — A\n',
    )
    try {
      await h.run('pair:start', '1')
      await h.run('pair:task', 't01')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('/pair:design')
      expect(msg).not.toContain('### t01')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:change menor', () => {
  test('agrega la hoja sin check y le abre el bloque con el Check: pendiente', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:start', '1')
      await h.run('pair:change', 'menor "Endpoint de salud"')
      const text = wbsText(h.root)
      expect(text).toContain('- [ ] t03 — Endpoint de salud')
      expect(text).not.toContain('·')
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

  test('con por_tarea avisa que el Check: se guarda antes de trabajar la hoja', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('pair:start', '1')
      await h.run('pair:change', 'menor "Endpoint de salud"')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('antes de trabajar la hoja')
    } finally {
      h.dispose()
    }
  })

  test('sin título no toca la WBS', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:start', '1')
      const before = wbsText(h.root)
      await h.run('pair:change', 'menor')
      expect(wbsText(h.root)).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:change menor')
    } finally {
      h.dispose()
    }
  })

  test('mayor sigue siendo cambio de alcance y no toca la WBS', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:start', '1')
      const before = wbsText(h.root)
      await h.run('pair:change', 'mayor')
      expect(wbsText(h.root)).toBe(before)
      expect(h.sent.at(-1)).toContain('cambio de alcance')
    } finally {
      h.dispose()
    }
  })
})

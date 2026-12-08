import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { type PairSessionState, createSessionState } from '../state.ts'
import { registerMilestoneCommands } from './milestone.ts'

const WBS = [
  '## Hito 1 — Base',
  '',
  'Prosa del hito.',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
  '',
  '## Plan',
  '',
  '### t01 — Sembrar repo',
  '',
  'Idea: un repo mínimo',
  'Motivo: alcanza para arrancar',
  'Decisiones:',
  '- bun y no node: menos configuración',
  'Verificación: código — la suite pasa',
  '  - el test de arranque pasa',
  '',
  '### t02 — CI',
  '',
  'Verificación: consola — el workflow imprime ok',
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

describe('/pair:arrancar hidrata el plan por hoja', () => {
  test('por_hito: índice sin verificación y solo el bloque de la hoja en curso', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hito actual: "Base"')
      expect(msg).toContain('Prosa del hito.')
      expect(msg).toContain('- [ ] t01 — Sembrar repo')
      expect(msg).toContain('- [ ] t02 — CI')
      expect(msg).not.toContain('·')
      expect(msg).toContain('Hoja en curso: t01 — Sembrar repo')
      expect(msg).toContain('### t01 — Sembrar repo')
      expect(msg).toContain('Verificación: código — la suite pasa')
      // Only the current leaf: never the whole `## Plan` section.
      expect(msg).not.toContain('### t02')
      expect(msg).not.toContain('el workflow imprime ok')
      expect(msg).not.toContain('## Plan')
    } finally {
      h.dispose()
    }
  })

  test('la hidratación lleva idea, motivo, decisiones y verificación, en ese orden', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      const idea = msg.indexOf('Idea: un repo mínimo')
      const motivo = msg.indexOf('Motivo: alcanza para arrancar')
      const decisiones = msg.indexOf('- bun y no node: menos configuración')
      const verificacion = msg.indexOf('Verificación: código — la suite pasa')
      const detalle = msg.indexOf('el test de arranque pasa')
      expect(idea).toBeGreaterThan(-1)
      expect(motivo).toBeGreaterThan(idea)
      expect(decisiones).toBeGreaterThan(motivo)
      expect(verificacion).toBeGreaterThan(decisiones)
      expect(detalle).toBeGreaterThan(verificacion)
    } finally {
      h.dispose()
    }
  })

  test('por_tarea: la hoja en curso y su plan, sin índice, con pasos de la hoja', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hoja en curso: t01 — Sembrar repo')
      expect(msg).toContain('Verificación: código — la suite pasa')
      expect(msg).toContain('Idea: un repo mínimo')
      expect(msg).toContain('Decisiones:')
      expect(msg).toContain('pasos de la hoja')
      expect(msg).not.toContain('Hojas del hito')
      expect(msg).not.toContain('t02')
    } finally {
      h.dispose()
    }
  })

  test('sin Verificación: pide /pair:plan y no inventa el plan', async () => {
    const h = harness(
      { sesion: 'por_hito' },
      '## Hito 1 — Base\n\n- [ ] t01 — A\n',
    )
    try {
      const before = wbsText(h.root)
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('Hoja en curso: t01 — A')
      expect(msg).toContain('/pair:plan')
      expect(msg).toContain('Verificación:')
      expect(msg).not.toContain('### t01')
      expect(wbsText(h.root)).toBe(before)
    } finally {
      h.dispose()
    }
  })

  test('sin plan y con la hoja delegada: la IA propone la Verificación: y el humano confirma', async () => {
    const h = harness(
      { sesion: 'por_tarea' },
      '## Hito 1 — Base\n\n- [ ] t01 — A\n',
    )
    try {
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('proponé')
      expect(msg).toContain('la confirma')
      expect(msg).toContain('/pair:plan guardar')
    } finally {
      h.dispose()
    }
  })

  test('el texto suelto bajo ## Plan emite un warning en una línea', async () => {
    const wbs = [
      '## Hito 1 — Base',
      '',
      '- [ ] t01 — A',
      '',
      '## Plan',
      '',
      'Notas sueltas que no son de ninguna hoja',
      '',
      '### t01 — A',
      '',
      'Verificación: A está hecho',
      '',
    ].join('\n')
    const h = harness({ sesion: 'por_hito' }, wbs)
    try {
      await h.run('pair:arrancar', '1')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('texto fuera de un bloque ### tNN')
      expect(msg).toContain('Notas sueltas')
      expect(msg).toContain('Verificación: A está hecho')
      expect(msg).toContain('/pair:plan guardar')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:tarea carga el bloque de la hoja pedida', () => {
  test('devuelve el plan de la hoja y su estado', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('pair:arrancar', '1')
      await h.run('pair:tarea', 't02')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('t02 — CI')
      expect(msg).toContain('### t02 — CI')
      expect(msg).toContain('Verificación: consola — el workflow imprime ok')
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
      await h.run('pair:arrancar', '1')
      await h.run('pair:tarea', 't02')
      expect(h.sent.at(-1)).toContain('t02 — CI (ya completada)')
    } finally {
      h.dispose()
    }
  })

  test('sin Verificación: lo dice y pide /pair:plan', async () => {
    const h = harness(
      { sesion: 'por_hito' },
      '## Hito 1 — Base\n\n- [ ] t01 — A\n',
    )
    try {
      await h.run('pair:arrancar', '1')
      await h.run('pair:tarea', 't01')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('/pair:plan')
      expect(msg).not.toContain('### t01')
    } finally {
      h.dispose()
    }
  })
})

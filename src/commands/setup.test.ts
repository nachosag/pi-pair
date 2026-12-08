import { describe, expect, test } from 'bun:test'

import { readMilestoneFiles } from '../store.ts'
import { harness, wbsText } from './setup-harness.ts'

describe('/pair:wbs agregar: la hoja nueva en caliente', () => {
  test('agrega la hoja al hito activo y le abre el bloque con la Verificación: pendiente', async () => {
    const h = harness()
    try {
      await h.run('pair:wbs', 'agregar "Endpoint de salud"')
      const text = wbsText(h.root)
      expect(text).toContain('- [ ] t03 — Endpoint de salud')
      expect(text).toContain('### t03 — Endpoint de salud')
      const { files } = readMilestoneFiles(h.root)
      const blocks = files[0]?.doc.milestones[0]?.planBlocks ?? []
      expect(blocks.map((b) => b.id)).toEqual(['t01', 't02', 't03'])
      expect(blocks.find((b) => b.id === 't03')?.verificacion).toBeNull()
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('t03 — Endpoint de salud')
      expect(msg).toContain('pendiente')
      expect(msg).toContain('## Plan')
      expect(msg).toContain('Verificación: (falta)')
      expect(msg).toContain('/pair:plan guardar')
    } finally {
      h.dispose()
    }
  })

  test('sin sesión de hito agrega al hito pendiente actual', async () => {
    const h = harness()
    try {
      h.state.milestone = null
      await h.run('pair:wbs', 'agregar Endpoint de salud')
      expect(wbsText(h.root)).toContain('- [ ] t03 — Endpoint de salud')
    } finally {
      h.dispose()
    }
  })

  test('con por_tarea avisa que la Verificación: se guarda antes de trabajar la hoja', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('pair:wbs', 'agregar "Endpoint de salud"')
      expect(h.sent.at(-1) ?? '').toContain('antes de trabajar la hoja')
    } finally {
      h.dispose()
    }
  })

  test('sin título no toca la WBS', async () => {
    const h = harness()
    try {
      const before = wbsText(h.root)
      await h.run('pair:wbs', 'agregar')
      expect(wbsText(h.root)).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:wbs agregar <título>')
    } finally {
      h.dispose()
    }
  })

  test('un título con el separador heredado se rechaza y no toca la WBS', async () => {
    const h = harness()
    try {
      const before = wbsText(h.root)
      await h.run('pair:wbs', 'agregar A · B')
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
      expect(command.description).toContain('agregar')
      const completions = command.getArgumentCompletions?.('a') ?? []
      expect(completions.map((c) => c.value)).toContain('agregar')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:wbs y /pair:prd: los verbos viejos se rechazan en español', () => {
  test('un /pair:wbs add avisa que el verbo es agregar y no toca la WBS', async () => {
    const h = harness()
    try {
      const before = wbsText(h.root)
      await h.run('pair:wbs', 'add "Endpoint de salud"')
      expect(wbsText(h.root)).toBe(before)
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('"add"')
      expect(h.notes.at(-1)?.message).toContain('agregar')
    } finally {
      h.dispose()
    }
  })

  test('un /pair:wbs save avisa que el verbo es guardar y no commitea', async () => {
    const h = harness()
    try {
      await h.run('pair:wbs', 'save')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('"save"')
      expect(h.notes.at(-1)?.message).toContain('guardar')
    } finally {
      h.dispose()
    }
  })

  test('un /pair:prd save avisa que el verbo es guardar y no manda la fase', async () => {
    const h = harness()
    try {
      await h.run('pair:prd', 'save')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('"save"')
      expect(h.notes.at(-1)?.message).toContain('guardar')
    } finally {
      h.dispose()
    }
  })

  test('ni el completado ni la descripción ofrecen los verbos viejos', () => {
    const h = harness()
    try {
      expect(h.command('pair:wbs').getArgumentCompletions?.('ad')).toBeNull()
      expect(h.command('pair:wbs').getArgumentCompletions?.('s')).toBeNull()
      expect(h.command('pair:prd').getArgumentCompletions?.('s')).toBeNull()
      expect(h.command('pair:prd').description).not.toContain('save')
      expect(h.command('pair:wbs').description).not.toContain('save')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:prd: guardar y delegar son los subcomandos', () => {
  test('guardar sin PRD avisa y no commitea', async () => {
    const h = harness()
    try {
      await h.run('pair:prd', 'guardar')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('No hay PRD')
    } finally {
      h.dispose()
    }
  })

  test('delegar sigue abriendo la fase 1 en modo delegado', async () => {
    const h = harness()
    try {
      await h.run('pair:prd', 'delegar')
      expect(h.notes).toEqual([])
      expect(h.sent.at(-1) ?? '').toContain('[Pair — Fase 1')
      expect(h.sent.at(-1) ?? '').toContain('Modo delegado')
    } finally {
      h.dispose()
    }
  })

  test('el completado anuncia guardar y delegar', () => {
    const h = harness()
    try {
      const command = h.command('pair:prd')
      expect(command.description).toContain('guardar')
      expect(command.getArgumentCompletions?.('g')).toEqual([
        { value: 'guardar', label: 'guardar' },
      ])
      expect(command.getArgumentCompletions?.('d')).toEqual([
        { value: 'delegar', label: 'delegar' },
      ])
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

  test('guardar sin hitos avisa y no commitea', async () => {
    const h = harness({}, null)
    try {
      await h.run('pair:wbs', 'guardar')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('No hay hitos')
    } finally {
      h.dispose()
    }
  })

  test('guardar con hitos llega al commit de los docs', async () => {
    const h = harness({ modo_commit: 'off' })
    try {
      await h.run('pair:wbs', 'guardar')
      expect(h.notes.at(-1)?.type).toBe('info')
      expect(h.notes.at(-1)?.message).toContain('Docs sin commitear')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:config: sigue leyendo la configuración', () => {
  test('sin argumentos muestra la configuración efectiva', async () => {
    const h = harness()
    try {
      await h.run('pair:config', '')
      expect(h.notes.at(-1)?.type).toBe('info')
      expect(h.notes.at(-1)?.message).toContain('sesion=por_hito')
    } finally {
      h.dispose()
    }
  })
})

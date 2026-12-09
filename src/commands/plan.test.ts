import { describe, expect, test } from 'bun:test'

import { IDLESS, LEGACY, WBS, harness, milestoneRef } from './plan-harness.ts'

/** El hito con sus dos hojas planificadas: la puerta de `guardar` pasa. */
const COMPLETE = `${WBS}

### t02 — CI

Verificación: consola — el workflow imprime ok`

/** La hoja que abrió /pair:wbs agregar: el placeholder no es una verificación. */
const PLACEHOLDER = `${WBS}

### t02 — CI

Verificación: (falta)`

describe('/pair:plan guardar pelado: valida el archivo y commitea (S2)', () => {
  test('con cada hoja planificada valida, commitea y no reescribe el archivo', async () => {
    const h = harness({ sesion: 'por_hito' }, COMPLETE)
    try {
      await h.run('guardar')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('Plan guardado')
      expect(msg).toContain('Git:')
      expect(h.notes).toEqual([])
      // El texto ya estaba escrito por el agente: guardar no lo toca.
      expect(h.wbs()).toBe(COMPLETE)
    } finally {
      h.dispose()
    }
  })

  test('una hoja sin su bloque no pasa la puerta y no commitea', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('guardar')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('t02')
      expect(h.notes.at(-1)?.message).toContain('Verificación:')
      expect(h.sent).toEqual([])
      expect(h.wbs()).toBe(WBS)
    } finally {
      h.dispose()
    }
  })

  test('el placeholder (falta) no es una verificación real', async () => {
    const h = harness({ sesion: 'por_hito' }, PLACEHOLDER)
    try {
      await h.run('guardar')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('t02')
      expect(h.notes.at(-1)?.message).toContain('Verificación:')
      expect(h.sent).toEqual([])
      expect(h.wbs()).toBe(PLACEHOLDER)
    } finally {
      h.dispose()
    }
  })

  test('con sesion=por_tarea valida solo la hoja en curso', async () => {
    const h = harness({ sesion: 'por_tarea' })
    try {
      await h.run('guardar')
      expect(h.notes).toEqual([])
      expect(h.sent.at(-1) ?? '').toContain('Plan guardado')
      expect(h.wbs()).toBe(WBS)
    } finally {
      h.dispose()
    }
  })

  test('con sesion=por_tarea y sin hoja con ID lo dice sin nombrar una hoja null', async () => {
    const h = harness({ sesion: 'por_tarea' }, IDLESS)
    try {
      await h.run('guardar')
      const message = h.notes.at(-1)?.message ?? ''
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(message).toContain('sesion=por_tarea')
      expect(message).toContain('/pair:tarea tNN')
      expect(message).not.toContain('null')
      expect(h.sent).toEqual([])
      expect(h.wbs()).toBe(IDLESS)
    } finally {
      h.dispose()
    }
  })

  test('un archivo viejo (## Diseño con Check:) sigue pasando la puerta', async () => {
    const h = harness({ sesion: 'por_hito' }, LEGACY)
    try {
      await h.run('guardar')
      expect(h.notes).toEqual([])
      expect(h.sent.at(-1) ?? '').toContain('Plan guardado')
      expect(h.wbs()).toBe(LEGACY)
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:plan guardar: la nota pegada ya no existe (S1, S4)', () => {
  test('el texto después de guardar avisa que el plan va en el archivo y no toca nada', async () => {
    const h = harness({ sesion: 'por_hito' }, COMPLETE)
    try {
      await h.run('guardar ### t02 — CI\n\nVerificación: x')
      const message = h.notes.at(-1)?.message ?? ''
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(message).toContain('guardar')
      expect(message).toContain('archivo')
      expect(message).toContain('## Plan')
      expect(message).not.toContain('La nota lleva texto fuera de los bloques')
      expect(h.sent).toEqual([])
      expect(h.wbs()).toBe(COMPLETE)
    } finally {
      h.dispose()
    }
  })

  test('la descripción y el completado anuncian guardar sin nota', () => {
    const h = harness()
    try {
      const command = h.command() as unknown as { description: string }
      expect(command.description).toContain('guardar')
      expect(command.description).not.toContain('<nota>')
      expect(h.command().getArgumentCompletions?.('g')).toEqual([
        { value: 'guardar', label: 'guardar' },
      ])
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:plan: lo de siempre sigue igual', () => {
  test('por_hito hidrata el hito y nombra las hojas sin Verificación:', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('')
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('[Pair — Fase 3: Plan (opcional)]')
      expect(msg).toContain('Hojas sin Verificación: (1):')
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
      expect(msg).toContain('Idea: un repo mínimo')
      expect(msg).toContain('Verificación: código — la suite pasa')
      expect(h.state.currentLeafId).toBe('t01')
    } finally {
      h.dispose()
    }
  })

  test('el selector de hito por número sigue resolviendo el hito', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      h.state.milestone = null
      await h.run('1')
      expect(h.notes).toEqual([])
      expect(h.sent.at(-1) ?? '').toContain('[Pair — Fase 3: Plan (opcional)]')
      expect(milestoneRef(h.state)).toEqual({ number: 1, title: 'Base' })
    } finally {
      h.dispose()
    }
  })

  test('un selector que no existe sigue avisando que no encontró el hito', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run('2')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('No encontré el hito "2"')
    } finally {
      h.dispose()
    }
  })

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
})

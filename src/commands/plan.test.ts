import { describe, expect, test } from 'bun:test'

import {
  IDLESS,
  IDLESS_PENDING,
  LEGACY,
  harness,
  milestoneRef,
} from './plan-harness.ts'

describe('/pair:plan por hoja: la hoja sin ID no es la hoja en curso', () => {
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
      await h.run(
        'guardar ### t01 — Sembrar repo\n\nVerificación: la suite pasa',
      )
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('Plan guardado')
      expect(msg).not.toContain('null')
      expect(h.notes).toEqual([])
      expect(h.wbs()).toContain('### t01 — Sembrar repo')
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

  test('guardar escribe la nota y confirma con el mensaje de plan guardado', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run(
        'guardar ### t02 — CI\n\nVerificación: consola — el workflow imprime ok',
      )
      expect(h.wbs()).toContain('### t02 — CI')
      expect(h.wbs()).toContain(
        'Verificación: consola — el workflow imprime ok',
      )
      expect(h.sent.at(-1) ?? '').toContain('Plan guardado')
      expect(h.notes).toEqual([])
    } finally {
      h.dispose()
    }
  })

  test('guardar con una nota vacía enseña el formato y no escribe', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      const before = h.wbs()
      await h.run('guardar')
      expect(h.wbs()).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:plan guardar <nota>')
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

  test('el completado y la descripción anuncian guardar', () => {
    const h = harness()
    try {
      const command = h.command()
      expect(command.getArgumentCompletions?.('g')).toEqual([
        { value: 'guardar', label: 'guardar' },
      ])
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:plan guardar: la puerta de atomicidad', () => {
  test('un bloque sin Verificación: rechaza el guardado y deja el archivo igual', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      const before = h.wbs()
      await h.run('guardar ### t02 — CI\n\nIdea: un workflow mínimo')
      expect(h.wbs()).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('Verificación:')
      expect(h.notes.at(-1)?.message).toContain('t02')
      expect(h.sent).toEqual([])
    } finally {
      h.dispose()
    }
  })

  test('una hoja con su Verificación: vacía no pasa la puerta', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      const before = h.wbs()
      await h.run('guardar ### t02 — CI\n\nVerificación:')
      expect(h.wbs()).toBe(before)
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('vacía')
    } finally {
      h.dispose()
    }
  })

  test('un bloque con solo Verificación: pasa: es la hoja delegada sin plan', async () => {
    const h = harness({ sesion: 'por_hito' })
    try {
      await h.run(
        'guardar ### t02 — CI\n\nVerificación: código — el workflow corre',
      )
      const msg = h.sent.at(-1) ?? ''
      expect(msg).toContain('Plan guardado')
      expect(h.notes).toEqual([])
      expect(h.wbs()).toContain('### t02 — CI')
      expect(h.wbs()).toContain('Verificación: código — el workflow corre')
    } finally {
      h.dispose()
    }
  })

  test('guardar reescribe la sección vieja ## Diseño al formato nuevo', async () => {
    const h = harness({ sesion: 'por_hito' }, LEGACY)
    try {
      await h.run(
        'guardar ### t01 — Sembrar repo\n\nIdea: un repo mínimo\nVerificación: la suite pasa',
      )
      const text = h.wbs()
      expect(text).toContain('## Plan')
      expect(text).not.toContain('## Diseño')
      expect(text).toContain('Verificación: la suite pasa')
      expect(text).not.toContain('Check:')
      expect(h.sent.at(-1) ?? '').toContain('Plan guardado')
    } finally {
      h.dispose()
    }
  })
})

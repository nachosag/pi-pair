import { describe, expect, test } from 'bun:test'

import { TWO_LEAVES, WBS, harness } from './quality-harness.ts'

describe('/pair:listo: la hoja sin Verificación: no se cierra', () => {
  test('sin bloque de plan se niega y no toca la WBS', async () => {
    const h = harness('## Hito 1 — Base\n\n- [ ] t01 — A\n')
    try {
      const before = h.wbs()
      await h.run('pair:listo', 't01')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:plan')
      expect(h.wbs()).toBe(before)
    } finally {
      h.dispose()
    }
  })

  test('con la Verificación: vacía se niega y no toca la WBS', async () => {
    const h = harness(
      [
        '## Hito 1 — Base',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        '### t01 — A',
        '',
        'Verificación:',
        '',
      ].join('\n'),
    )
    try {
      const before = h.wbs()
      await h.run('pair:listo', 't01')
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('Verificación:')
      expect(h.wbs()).toBe(before)
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:listo: la última hoja cierra el hito', () => {
  test('cierra el hito, commitea por_hito y limpia el estado', async () => {
    const h = harness(WBS, {
      frecuencia_commit: 'por_hito',
      modo_commit: 'manual',
    })
    try {
      await h.run('pair:listo', 't01')
      expect(h.wbs()).toContain('- [x] t01 — A')
      expect(h.sent[0]).toContain('[Pair — cierre de hito]')
      expect(h.sent[0]).toContain('"Base" tiene sus 1 hojas completas')
      expect(h.sent[0]).toContain('/pair:wbs')
      // Close frequency por_hito: only this close commits, and it says so.
      expect(h.confirms).toEqual(['¿Commiteo "pair: cierre del hito "Base""?'])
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
      await h.run('pair:listo', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.message).toContain('Hojas pendientes del hito: 1.')
      expect(h.state.milestone).not.toBeNull()
      expect(h.state.currentLeafId).toBeNull()
    } finally {
      h.dispose()
    }
  })

  test('con la sesión por hoja (default) la nota manda a abrir otra sesión', async () => {
    const h = harness(TWO_LEAVES)
    try {
      await h.run('pair:listo', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.message).toContain('Cerrá esta sesión')
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:revisar: revisión cruzada del desvío', () => {
  test('no depende de quién implementó: manda el mensaje neutral', async () => {
    const h = harness(WBS)
    try {
      await h.run('pair:revisar', 't01')
      expect(h.sent).toHaveLength(1)
      expect(h.sent[0]).toContain('[Pair — revisión cruzada]')
      expect(h.sent[0]).toContain('quien no implementó')
      expect(h.sent[0]).toContain('bajo demanda')
      expect(h.notes).toEqual([])
    } finally {
      h.dispose()
    }
  })

  test('con el humano implementando evalúa el desvío en vez de la adherencia', async () => {
    const h = harness(WBS)
    try {
      await h.run('pair:revisar', 't01')
      const msg = h.sent[0] ?? ''
      expect(msg).toContain('no le chequees la adherencia a la `Idea:`')
      expect(msg).toContain('evaluá el desvío')
      expect(msg).toContain('`Desvío:`')
      expect(msg).toContain('/pair:plan guardar')
      expect(msg).toContain('/pair:listo')
    } finally {
      h.dispose()
    }
  })

  test('con la IA implementando, la entrega de tres líneas nombra el desvío', async () => {
    const h = harness(WBS)
    try {
      await h.run('pair:revisar', 't01')
      expect(h.sent[0] ?? '').toContain('tres líneas')
      expect(h.sent[0] ?? '').toContain('desvío')
    } finally {
      h.dispose()
    }
  })

  test('sin hito activo avisa y no le manda nada al modelo', async () => {
    const h = harness(WBS)
    try {
      h.state.milestone = null
      await h.run('pair:revisar', 't01')
      expect(h.sent).toEqual([])
      expect(h.notes.at(-1)?.type).toBe('error')
      expect(h.notes.at(-1)?.message).toContain('/pair:arrancar')
    } finally {
      h.dispose()
    }
  })
})

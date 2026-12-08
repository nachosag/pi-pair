import { describe, expect, test } from 'bun:test'

import {
  milestoneCloseMessage,
  planPhaseMessage,
  reviewCrossMessage,
  wbsPhaseMessage,
} from './protocol.ts'

const slice = '## Hito 1 — Autenticación\n'

describe('WBS incremental', () => {
  test('por defecto desglosa solo el próximo hito, no todos', () => {
    const msg = wbsPhaseMessage(false)
    expect(msg).toContain('no generás todos los hitos de una')
    expect(msg).toContain('solo el próximo hito')
    expect(msg).not.toContain('ventana de')
    expect(msg).toContain('no crees archivos de hito vacíos')
  })

  test('una ventana explícita pide el próximo y los que le siguen', () => {
    const msg = wbsPhaseMessage(false, 3)
    expect(msg).toContain('ventana de 3 hitos')
    expect(msg).toContain('los 2 que le siguen')
    expect(msg).not.toContain('solo el próximo hito')
  })

  test('el cierre de hito manda a desglosar el siguiente antes de implementar', () => {
    const msg = milestoneCloseMessage('Autenticación', 4)
    expect(msg).toContain('/pair:wbs')
    expect(msg).toContain('/pair:arrancar')
  })

  test('la Fase 2 enseña la hoja de una línea sin verificación y la Verificación: en el plan', () => {
    const msg = wbsPhaseMessage(false)
    expect(msg).toContain("- [ ] tNN — título'")
    expect(msg).not.toContain('título · check')
    expect(msg).toContain("'## Plan'")
    expect(msg).toContain('/pair:plan')
    expect(msg).not.toContain('Check:')
    expect(msg).not.toContain('/pair:design')
    expect(msg).not.toContain('que se carga entera')
  })
})

describe('Fase 3 opcional', () => {
  test('el plan se anuncia como opcional y la verificación como obligatoria', () => {
    const msg = planPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_hito',
      missing: [{ id: 't02', title: 'Login' }],
      leaf: null,
      slice,
    })
    expect(msg).toContain('opcional')
    expect(msg).toContain('Verificación:')
    expect(msg).not.toContain('## Diseño')
    expect(msg).not.toContain('/pair:design')
  })

  test('por_hito planifica el hito entero y nombra las hojas sin Verificación:', () => {
    const msg = planPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_hito',
      missing: [
        { id: 't02', title: 'Login' },
        { id: 't03', title: 'Logout' },
      ],
      leaf: null,
      slice,
    })
    expect(msg).toContain('sesion=por_hito')
    expect(msg).toContain('el hito entero')
    expect(msg).toContain('- t02 — Login')
    expect(msg).toContain('- t03 — Logout')
    expect(msg).toContain('## Hito 1 — Autenticación')
  })

  test('las dos granularidades enseñan la plantilla del bloque', () => {
    for (const sesion of ['por_hito', 'por_tarea'] as const) {
      const msg = planPhaseMessage({
        milestoneTitle: 'Autenticación',
        sesion,
        missing: [],
        leaf: null,
        slice,
      })
      expect(msg).toContain('### tNN — título')
      expect(msg).toContain('Idea:')
      expect(msg).toContain('Motivo:')
      expect(msg).toContain('Decisiones:')
      expect(msg).toContain('Verificación: <')
      expect(msg).toContain('/pair:plan guardar')
      expect(msg).toContain('/pair:wbs agregar')
    }
  })

  test('por_tarea apunta solo a la hoja en curso y a su bloque', () => {
    const msg = planPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_tarea',
      missing: [],
      leaf: {
        id: 't02',
        title: 'Login',
        block: '### t02 — Login\n\nVerificación: el formulario guarda',
      },
      slice,
    })
    expect(msg).toContain('sesion=por_tarea')
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('Verificación: el formulario guarda')
    expect(msg).not.toContain('el hito entero')
  })

  test('por_tarea sin bloque avisa que todavía no existe', () => {
    const msg = planPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_tarea',
      missing: [],
      leaf: { id: 't02', title: 'Login', block: null },
      slice,
    })
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('todavía no tiene bloque de plan')
  })

  test('la revisión es de quien no implementó y evalúa el desvío de la idea', () => {
    const msg = reviewCrossMessage('t01', 'Login')
    expect(msg).toContain('quien no implementó')
    expect(msg).toContain('Verificación:')
    expect(msg).toContain('bajo demanda')
    expect(msg).toContain('no le chequees la adherencia a la `Idea:`')
    expect(msg).toContain('`Desvío:`')
    expect(msg).not.toContain('/pair:review')
    expect(msg).not.toContain('/pair:delegate')
  })
})

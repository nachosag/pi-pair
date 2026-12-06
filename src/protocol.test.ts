import { describe, expect, test } from 'bun:test'

import {
  designPhaseMessage,
  milestoneCloseMessage,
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
    expect(msg).toContain('/pair:start')
  })

  test('la Fase 2 enseña la hoja de una línea sin check y el Check: en el diseño', () => {
    const msg = wbsPhaseMessage(false)
    expect(msg).toContain("- [ ] tNN — título'")
    expect(msg).not.toContain('título · check')
    expect(msg).toContain("'## Diseño'")
    expect(msg).toContain('/pair:design')
    expect(msg).not.toContain('que se carga entera')
  })
})

describe('Fase 3 obligatoria', () => {
  test('la fase de diseño no se anuncia como opcional', () => {
    const msg = designPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_hito',
      missing: [{ id: 't02', title: 'Login' }],
      leaf: null,
      slice,
    })
    expect(msg).toContain('obligatoria')
    expect(msg).not.toContain('opcional')
  })

  test('por_hito diseña el hito entero y nombra las hojas sin Check:', () => {
    const msg = designPhaseMessage({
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
      const msg = designPhaseMessage({
        milestoneTitle: 'Autenticación',
        sesion,
        missing: [],
        leaf: null,
        slice,
      })
      expect(msg).toContain('### tNN — título')
      expect(msg).toContain('Check: <una línea')
      expect(msg).toContain('/pair:design save')
      expect(msg).toContain('/pair:wbs add')
    }
  })

  test('por_tarea apunta solo a la hoja en curso y a su bloque', () => {
    const msg = designPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_tarea',
      missing: [],
      leaf: {
        id: 't02',
        title: 'Login',
        block: '### t02 — Login\n\nCheck: el formulario guarda',
      },
      slice,
    })
    expect(msg).toContain('sesion=por_tarea')
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('Check: el formulario guarda')
    expect(msg).not.toContain('el hito entero')
  })

  test('por_tarea sin bloque avisa que todavía no existe', () => {
    const msg = designPhaseMessage({
      milestoneTitle: 'Autenticación',
      sesion: 'por_tarea',
      missing: [],
      leaf: { id: 't02', title: 'Login', block: null },
      slice,
    })
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('todavía no tiene bloque de diseño')
  })

  test('el review es de quien no implementó y se lente sobre el bloque', () => {
    const msg = reviewCrossMessage('t01', 'Login')
    expect(msg).toContain('quien no implementó')
    expect(msg).toContain('bloque de diseño de la hoja')
    expect(msg).toContain('bajo demanda')
    expect(msg).not.toContain('Nota de Diseño del Hito, si existe')
    expect(msg).not.toContain('/pair:delegate')
  })
})

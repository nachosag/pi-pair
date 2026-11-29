import { describe, expect, test } from 'bun:test'

import {
  designPhaseMessage,
  hydrationMessage,
  milestoneCloseMessage,
  reviewHumanImplementedMessage,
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
})

describe('Sesión por hoja vs por hito', () => {
  const base = {
    milestoneTitle: 'Autenticación',
    slice,
    pendingCount: 3,
    navigatorActive: false,
    designNote: null,
  }

  test('sesion=por_tarea enfoca la hoja de esta sesión', () => {
    const msg = hydrationMessage({
      ...base,
      config: {
        implementador: 'ia',
        frecuencia_commit: 'por_tarea',
        modo_commit: 'auto',
        sesion: 'por_tarea',
      },
      sessionLeaf: { id: 't02', title: 'Login', detail: 'Form de login' },
    })
    expect(msg).toContain('esta sesión trabaja UNA sola hoja')
    expect(msg).toContain('Hoja de esta sesión:')
    expect(msg).toContain('t02 — Login')
    expect(msg).toContain('Form de login')
  })

  test('sesion=por_hito trabaja el hito completo y no anuncia hoja única', () => {
    const msg = hydrationMessage({
      ...base,
      config: {
        implementador: 'ia',
        frecuencia_commit: 'por_tarea',
        modo_commit: 'auto',
        sesion: 'por_hito',
      },
      sessionLeaf: null,
    })
    expect(msg).toContain('esta sesión trabaja el hito completo')
    expect(msg).not.toContain('Hoja de esta sesión:')
  })
})

describe('Fase 3 opcional', () => {
  test('la fase de diseño se anuncia como opcional', () => {
    const msg = designPhaseMessage({
      milestoneTitle: 'Autenticación',
      slice,
      designNote: null,
    })
    expect(msg).toContain('Diseño Técnico de Hito (opcional)')
  })

  test('sin Nota de Diseño la hidratación no exige pasar por la Fase 3', () => {
    const msg = hydrationMessage({
      config: {
        implementador: 'ia',
        frecuencia_commit: 'por_tarea',
        modo_commit: 'auto',
        sesion: 'por_hito',
      },
      milestoneTitle: 'Autenticación',
      slice,
      pendingCount: 2,
      navigatorActive: false,
      designNote: null,
    })
    expect(msg).toContain('Fase 3 (diseño) es opcional')
    expect(msg).toContain('el contrato es la hoja de la WBS')
  })

  test('el review no exige una Nota de Diseño que no existe', () => {
    const msg = reviewHumanImplementedMessage('t01', 'Login')
    expect(msg).toContain('si existe')
    expect(msg).toContain(
      'si no hay nota, que el cambio no se escape del alcance de la hoja',
    )
  })
})

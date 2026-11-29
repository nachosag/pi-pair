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

describe('Arranque de hito: estado, no reglas', () => {
  const leaves = [
    { id: 't01', title: 'Modelo de usuario', done: true },
    { id: 't02', title: 'Login', done: false },
    { id: 't03', title: 'Logout', done: false },
  ]
  const base = { milestoneTitle: 'Autenticación', leaves, designNote: null }
  const iaConfig = {
    implementador: 'ia' as const,
    frecuencia_commit: 'por_tarea' as const,
    modo_commit: 'auto' as const,
    sesion: 'por_hito' as const,
  }

  test('el arranque no repite las reglas que ya viven en la skill', () => {
    const msg = hydrationMessage({ ...base, config: iaConfig })
    expect(msg).not.toContain('Modo navegador ACTIVO')
    expect(msg).not.toContain('tenés prohibido modificar código')
    expect(msg).not.toContain('no reabrís debates')
    expect(msg).not.toContain('/pair:done')
  })

  test('el arranque lleva el estado volátil: hito, config y conteo', () => {
    const msg = hydrationMessage({ ...base, config: iaConfig })
    expect(msg).toContain('Hito actual: "Autenticación"')
    expect(msg).toContain('2 de 3 hojas pendientes')
    expect(msg).toContain('implementador=ia')
    expect(msg).toContain('sesion=por_hito')
  })

  test('las hojas se indexan en una línea y el detalle va bajo demanda', () => {
    const msg = hydrationMessage({ ...base, config: iaConfig })
    expect(msg).toContain('- [x] t01 — Modelo de usuario')
    expect(msg).toContain('- [ ] t02 — Login')
    expect(msg).toContain('- [ ] t03 — Logout')
    expect(msg).toContain('/pair:task tNN')
  })

  test('sesion=por_tarea suma el detalle de la hoja de esta sesión', () => {
    const msg = hydrationMessage({
      ...base,
      config: { ...iaConfig, sesion: 'por_tarea' },
      sessionLeaf: { id: 't02', title: 'Login', detail: 'Form de login' },
    })
    expect(msg).toContain('Hoja de esta sesión:')
    expect(msg).toContain('Form de login')
  })

  test('sesion=por_hito no anuncia una hoja única', () => {
    const msg = hydrationMessage({ ...base, config: iaConfig })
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
      leaves: [{ id: 't01', title: 'Login', done: false }],
      designNote: null,
    })
    expect(msg).toContain('Sin Nota de Diseño del Hito')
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

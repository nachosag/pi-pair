import { describe, expect, test } from 'bun:test'

import type { WbsDesignBlock } from './wbs-design.ts'

import { DEFAULT_CONFIG } from './config.ts'
import {
  hydrationMessage,
  leafAddedMessage,
  leafAnnounceMessage,
  milestoneCloseMessage,
} from './protocol-impl.ts'

const loginBlock: WbsDesignBlock = {
  id: 't02',
  title: 'Login',
  check: 'el formulario guarda',
  detail: 'Contrato: POST /login devuelve 200.',
  lineIndex: 12,
}
const pendingBlock: WbsDesignBlock = {
  id: 't03',
  title: 'Logout',
  check: null,
  detail: '',
  lineIndex: 20,
}

describe('Arranque de hito: estado, no reglas', () => {
  const leaves = [
    { id: 't01', title: 'Modelo de usuario', done: true },
    { id: 't02', title: 'Login', done: false },
    { id: 't03', title: 'Logout', done: false },
  ]
  // por_hito is what these hydration cases cover; the default is por_tarea.
  const hitoConfig = { ...DEFAULT_CONFIG, sesion: 'por_hito' as const }
  const leaf = { id: 't02', title: 'Login', block: loginBlock }
  const base = {
    milestoneTitle: 'Autenticación',
    leaves,
    leaf,
    looseDesignText: null,
  }

  test('el arranque no repite las reglas que ya viven en la skill', () => {
    const msg = hydrationMessage({ ...base, config: hitoConfig })
    expect(msg).not.toContain('Modo navegador ACTIVO')
    expect(msg).not.toContain('tenés prohibido modificar código')
    expect(msg).not.toContain('no reabrís debates')
    expect(msg).not.toContain('/pair:done')
  })

  test('el arranque lleva el estado volátil: hito, config y conteo', () => {
    const msg = hydrationMessage({ ...base, config: hitoConfig })
    expect(msg).toContain('Hito actual: "Autenticación"')
    expect(msg).toContain('2 de 3 hojas pendientes')
    expect(msg).toContain('commit=por_tarea/auto')
    expect(msg).toContain('push=por_tarea/auto')
    expect(msg).toContain('sesion=por_hito')
    expect(msg).not.toContain('implementador')
  })

  test('por_hito indexa las hojas con id, título y estado, sin check', () => {
    const msg = hydrationMessage({ ...base, config: hitoConfig })
    expect(msg).toContain('- [x] t01 — Modelo de usuario')
    expect(msg).toContain('- [ ] t02 — Login')
    expect(msg).toContain('- [ ] t03 — Logout')
    expect(msg).toContain('/pair:task tNN')
    // The check lives in the design block, never on the leaf line.
    expect(msg).not.toContain('·')
    expect(msg).not.toContain('- [ ] t02 — Login · el formulario guarda')
  })

  test('por_hito carga solo el bloque de la hoja en curso, nunca la sección', () => {
    const msg = hydrationMessage({
      ...base,
      config: hitoConfig,
      context: '**Por qué este hito primero.** Hay un riesgo que ordena.',
    })
    expect(msg).toContain('Contexto del hito:')
    expect(msg).toContain('Por qué este hito primero')
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('### t02 — Login')
    expect(msg).toContain('Check: el formulario guarda')
    expect(msg).toContain('Contrato: POST /login devuelve 200.')
    expect(msg).not.toContain('### t03')
    expect(msg).not.toContain('## Diseño')
    expect(msg).not.toContain('pasos de la hoja')
  })

  test('por_tarea no indexa el hito: la sesión es esa hoja', () => {
    const msg = hydrationMessage({
      ...base,
      config: { ...hitoConfig, sesion: 'por_tarea' },
    })
    expect(msg).not.toContain('Hojas del hito')
    expect(msg).not.toContain('t01')
    expect(msg).not.toContain('t03')
    expect(msg).toContain('Hoja en curso: t02 — Login')
    expect(msg).toContain('Check: el formulario guarda')
  })

  test('por_tarea anuncia la hoja y propone los pasos de la hoja', () => {
    const msg = hydrationMessage({
      ...base,
      config: { ...hitoConfig, sesion: 'por_tarea' },
    })
    expect(msg).toContain('pasos de la hoja')
    expect(msg).toContain('no los persistas')
    expect(msg).not.toContain('plan de tarea')
  })

  test('sin bloque de diseño el arranque pide /pair:design y no lo inventa', () => {
    for (const block of [null, pendingBlock]) {
      const msg = hydrationMessage({
        ...base,
        config: hitoConfig,
        leaf: { id: 't03', title: 'Logout', block },
      })
      expect(msg).toContain('Hoja en curso: t03 — Logout')
      expect(msg).toContain('no tiene bloque de diseño con Check:')
      expect(msg).toContain('/pair:design')
      expect(msg).not.toContain('### t03')
    }
  })

  test('el texto suelto bajo ## Diseño se avisa en una línea y no se carga', () => {
    const msg = hydrationMessage({
      ...base,
      config: hitoConfig,
      looseDesignText: 'Notas viejas sobre autenticación\n\nmás texto',
    })
    expect(msg).toContain('texto fuera de un bloque ### tNN')
    expect(msg).toContain('Notas viejas sobre autenticación')
    expect(msg).not.toContain('más texto')
    expect(msg.match(/texto fuera de un bloque/gu)).toHaveLength(1)
  })

  test('sin texto suelto no hay warning', () => {
    const msg = hydrationMessage({ ...base, config: hitoConfig })
    expect(msg).not.toContain('texto fuera de un bloque')
  })
})

describe('Cierre de hito y cambios menores', () => {
  test('el cierre de hito no anuncia la Fase 3 como opcional', () => {
    const msg = milestoneCloseMessage('Autenticación', 4)
    expect(msg).not.toContain('opcional')
    expect(msg).toContain('/pair:design')
  })

  test('la hoja en curso se anuncia con su bloque de diseño', () => {
    const msg = leafAnnounceMessage('t02', 'Login', loginBlock)
    expect(msg).toContain('t02 — Login')
    expect(msg).toContain('### t02 — Login')
    expect(msg).toContain('Check: el formulario guarda')
    expect(msg).toContain('bloque de diseño de la hoja')
    expect(msg).not.toContain('Nota de Diseño del Hito')
  })

  test('el anuncio acepta la delegación en lenguaje natural', () => {
    const msg = leafAnnounceMessage('t02', 'Login', loginBlock)
    expect(msg).toContain('Check: el formulario guarda')
    expect(msg).toContain('bloque de diseño de la hoja')
    expect(msg).toContain('Si te delega la hoja en lenguaje natural')
    expect(msg).toContain('/pair:review')
    expect(msg).not.toContain('/pair:delegate')
  })

  test('la hoja ya completada se anuncia con su estado', () => {
    const msg = leafAnnounceMessage('t02', 'Login', loginBlock, true)
    expect(msg).toContain('t02 — Login (ya completada)')
    expect(msg).toContain('Check: el formulario guarda')
  })

  test('sin bloque, el anuncio de la hoja pide /pair:design', () => {
    const msg = leafAnnounceMessage('t02', 'Login', null)
    expect(msg).toContain('no tiene bloque de diseño con Check:')
    expect(msg).toContain('/pair:design')
    expect(msg).not.toContain('### t02')
  })

  test('la hoja agregada deja el Check: pendiente de /pair:design save', () => {
    const msg = leafAddedMessage(
      't05',
      'Endpoint de salud',
      'API',
      'por_hito',
    )
    expect(msg).toContain('t05 — Endpoint de salud')
    expect(msg).toContain('pendiente')
    expect(msg).toContain('/pair:design save')
    expect(msg).not.toContain('·')
  })

  test('con por_tarea el check pendiente se guarda antes de trabajar la hoja', () => {
    const msg = leafAddedMessage(
      't05',
      'Endpoint de salud',
      'API',
      'por_tarea',
    )
    expect(msg).toContain('antes de trabajar la hoja')
  })
})

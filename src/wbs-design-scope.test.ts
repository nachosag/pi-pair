import { describe, expect, test } from 'bun:test'

import {
  leafHasVerificacion,
  leafVerificacion,
  planBlockOf,
  planSectionIn,
} from './wbs-design.ts'
import { parseWbs } from './wbs.ts'

/**
 * Los ids de hoja se repiten entre hitos (un archivo puede tener varios): un
 * bloque pertenece a la hoja de su propio hito, nunca a un homónimo de otro.
 */
describe('planBlockOf: el bloque es del hito de la hoja', () => {
  test('una hoja sin bloque no toma el bloque homónimo de otro hito', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — Fundaciones',
        '',
        '- [ ] t01 — Sembrar repo',
        '',
        '## Hito 2 — API',
        '',
        '- [ ] t01 — Endpoint list',
        '',
        '## Plan',
        '',
        '### t01 — Endpoint list',
        '',
        'Verificación: código — GET /api devuelve 200',
      ].join('\n'),
    )
    // t01 resuelve en el Hito 1, que no tiene sección de plan.
    expect(doc.milestones[0]?.planBlocks).toEqual([])
    expect(planBlockOf(doc, 't01')).toBeNull()
    expect(leafVerificacion(doc, 't01')).toBeNull()
    expect(leafHasVerificacion(doc, 't01')).toBe(false)
  })

  test('la hoja de un hito no se asocia al bloque homónimo de otro', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — Fundaciones',
        '',
        '- [ ] t01 — Sembrar repo',
        '',
        '## Plan',
        '',
        '### t01 — Sembrar repo',
        '',
        'Verificación: código — la suite pasa',
        '',
        '### t02 — Bloque suelto del Hito 1',
        '',
        'Verificación: el del Hito 1',
        '',
        '## Hito 2 — API',
        '',
        '- [ ] t02 — Endpoint list',
        '',
        '## Plan',
        '',
        '### t02 — Endpoint list',
        '',
        'Verificación: código — GET /api devuelve 200',
      ].join('\n'),
    )
    expect(planBlockOf(doc, 't02')?.title).toBe('Endpoint list')
    expect(leafVerificacion(doc, 't02')).toBe('código — GET /api devuelve 200')
    expect(leafHasVerificacion(doc, 't02')).toBe(true)
  })
})

/**
 * Un solo escaneo de la sección de plan para todos los lectores: el parser, el
 * envelope de storage y las ediciones calientes de ./wbs-add.ts.
 */
describe('planSectionIn: un solo escaneo de la sección de plan', () => {
  test('sin heading de la sección no hay rango', () => {
    expect(planSectionIn(['## Hito 1 — X', '', '- [ ] t01 — A'])).toBeNull()
  })

  test('la sección va del heading al siguiente ## de nivel 2', () => {
    const lines = [
      '## Plan',
      '',
      '### t01 — A',
      '',
      'Verificación: el check',
      '',
      '## Hito 2 — Y',
    ]
    expect(planSectionIn(lines)).toEqual({ headingLine: 0, endLine: 6 })
  })

  test('al final del archivo termina en la última línea', () => {
    const lines = ['## Hito 1 — X', '', '## Plan', '', '### t01 — A']
    expect(planSectionIn(lines)).toEqual({ headingLine: 2, endLine: 5 })
    expect(planSectionIn(lines, 2)).toEqual({ headingLine: 2, endLine: 5 })
  })

  test('respeta la ventana del hito: fuera de ella no hay sección', () => {
    const lines = [
      '## Hito 1 — X',
      '',
      '- [ ] t01 — A',
      '## Hito 2 — Y',
      '',
      '## Plan',
      '',
      '### t02 — B',
      'Verificación: el de B',
    ]
    expect(planSectionIn(lines, 0, 4)).toBeNull()
    expect(planSectionIn(lines, 4)).toEqual({ headingLine: 5, endLine: 9 })
  })

  test('la sección vieja ## Diseño sigue leyéndose', () => {
    const lines = ['## Diseño', '', '### t01 — A', '', 'Check: el check']
    expect(planSectionIn(lines)).toEqual({ headingLine: 0, endLine: 5 })
  })

  test('con las dos secciones, el escaneo devuelve ## Plan', () => {
    const lines = [
      '## Diseño',
      '',
      '### t01 — A',
      'Check: el viejo',
      '',
      '## Plan',
      '',
      '### t01 — A',
      'Verificación: el nuevo',
    ]
    expect(planSectionIn(lines)).toEqual({ headingLine: 5, endLine: 9 })
    expect(planSectionIn(lines, 5)).toEqual({ headingLine: 5, endLine: 9 })
  })
})

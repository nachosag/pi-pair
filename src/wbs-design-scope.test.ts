import { describe, expect, test } from 'bun:test'

import {
  designBlockOf,
  designSectionIn,
  leafCheck,
  leafHasCheck,
} from './wbs-design.ts'
import { parseWbs } from './wbs.ts'

/**
 * Leaf ids repeat across milestones (one file may hold several): a block only
 * belongs to the leaf of its own milestone, never to a homonym elsewhere.
 */
describe('designBlockOf: el bloque es del hito de la hoja', () => {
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
        '## Diseño',
        '',
        '### t01 — Endpoint list',
        '',
        'Check: GET /api devuelve 200',
      ].join('\n'),
    )
    // t01 resolves in Hito 1, which has no design section at all.
    expect(doc.milestones[0]?.designBlocks).toEqual([])
    expect(designBlockOf(doc, 't01')).toBeNull()
    expect(leafCheck(doc, 't01')).toBeNull()
    expect(leafHasCheck(doc, 't01')).toBe(false)
  })

  test('la hoja de un hito no se asocia al bloque homónimo de otro', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — Fundaciones',
        '',
        '- [ ] t01 — Sembrar repo',
        '',
        '## Diseño',
        '',
        '### t01 — Sembrar repo',
        '',
        'Check: la suite pasa',
        '',
        '### t02 — Bloque suelto del Hito 1',
        '',
        'Check: el del Hito 1',
        '',
        '## Hito 2 — API',
        '',
        '- [ ] t02 — Endpoint list',
        '',
        '## Diseño',
        '',
        '### t02 — Endpoint list',
        '',
        'Check: GET /api devuelve 200',
      ].join('\n'),
    )
    expect(designBlockOf(doc, 't02')?.title).toBe('Endpoint list')
    expect(leafCheck(doc, 't02')).toBe('GET /api devuelve 200')
    expect(leafHasCheck(doc, 't02')).toBe(true)
  })
})

/**
 * One scan of the `## Diseño` section for every reader: the design parser, the
 * storage envelope and the hot leaf edits of ./wbs-add.ts.
 */
describe('designSectionIn: un solo escaneo de ## Diseño', () => {
  test('sin heading de la sección no hay rango', () => {
    expect(designSectionIn(['## Hito 1 — X', '', '- [ ] t01 — A'])).toBeNull()
  })

  test('la sección va del heading al siguiente ## de nivel 2', () => {
    const lines = [
      '## Diseño',
      '',
      '### t01 — A',
      '',
      'Check: el check',
      '',
      '## Hito 2 — Y',
    ]
    expect(designSectionIn(lines)).toEqual({ headingLine: 0, endLine: 6 })
  })

  test('al final del archivo termina en la última línea', () => {
    const lines = ['## Hito 1 — X', '', '## Diseño', '', '### t01 — A']
    expect(designSectionIn(lines)).toEqual({ headingLine: 2, endLine: 5 })
    expect(designSectionIn(lines, 2)).toEqual({ headingLine: 2, endLine: 5 })
  })

  test('respeta la ventana del hito: fuera de ella no hay sección', () => {
    const lines = [
      '## Hito 1 — X',
      '',
      '- [ ] t01 — A',
      '## Hito 2 — Y',
      '',
      '## Diseño',
      '',
      '### t02 — B',
      'Check: el de B',
    ]
    expect(designSectionIn(lines, 0, 4)).toBeNull()
    expect(designSectionIn(lines, 4)).toEqual({ headingLine: 5, endLine: 9 })
  })
})

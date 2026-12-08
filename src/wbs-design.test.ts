import { describe, expect, test } from 'bun:test'

import {
  leafHasVerificacion,
  leafVerificacion,
  planBlockOf,
  renderPlanBlock,
  stripPlanSection,
} from './wbs-design.ts'
import { parseWbs } from './wbs.ts'

const PLAN = `## Hito 1 — Fundaciones

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Sembrar el repo
- [x] t02 — CI
- [ ] t03 — Endpoint list

## Plan

### t01 — Sembrar el repo

Idea: un solo paquete con bun.
Motivo: menos ceremonia para arrancar.
Decisiones:
- tsconfig estricto desde el día uno
- sin dependencias de runtime
Verificación: código — \`bun test\` verde
  - \`parseWbs(text)\` devuelve el doc
Desvío:
- se sumó un script de lint

### t02 — CI

Verificación: visual — el workflow corre en el primer push

### t03 — Endpoint list

Verificación: código — GET /api devuelve 200
`

const at = (needle: string): number => PLAN.split('\n').indexOf(needle)

describe('parseWbs + ## Plan', () => {
  test('parsea un bloque de plan por hoja, con id y título', () => {
    const doc = parseWbs(PLAN)
    const blocks = doc.milestones[0]?.planBlocks ?? []
    expect(blocks.map((b) => b.id)).toEqual(['t01', 't02', 't03'])
    expect(blocks.map((b) => b.title)).toEqual([
      'Sembrar el repo',
      'CI',
      'Endpoint list',
    ])
    expect(blocks[0]?.lineIndex).toBe(at('### t01 — Sembrar el repo'))
  })

  test('lee idea, motivo, decisiones, verificación, detalle y desvío', () => {
    const block = planBlockOf(parseWbs(PLAN), 't01')
    expect(block?.idea).toBe('un solo paquete con bun.')
    expect(block?.motivo).toBe('menos ceremonia para arrancar.')
    expect(block?.decisiones).toEqual([
      'tsconfig estricto desde el día uno',
      'sin dependencias de runtime',
    ])
    expect(block?.verificacion).toBe('código — `bun test` verde')
    expect(block?.verificacionDetalle).toEqual([
      '- `parseWbs(text)` devuelve el doc',
    ])
    expect(block?.desvio).toEqual(['- se sumó un script de lint'])
    expect(block?.detail).toBe('')
    expect(block?.raw).toContain('Idea: un solo paquete con bun.')
  })

  test('una Decisiones: con texto en el mismo renglón no pierde la decisión', () => {
    const block = planBlockOf(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Plan',
          '',
          '### t01 — A',
          '',
          'Decisiones: una sola decisión',
          'Verificación: código — la suite pasa',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.decisiones).toEqual(['una sola decisión'])
  })

  test('un label ausente queda en null o lista vacía, nunca inventado', () => {
    const block = planBlockOf(parseWbs(PLAN), 't02')
    expect(block?.idea).toBeNull()
    expect(block?.motivo).toBeNull()
    expect(block?.decisiones).toEqual([])
    expect(block?.verificacionDetalle).toEqual([])
    expect(block?.desvio).toEqual([])
    expect(block?.verificacion).toBe(
      'visual — el workflow corre en el primer push',
    )
  })

  test('un bloque con solo Verificación: es un bloque válido', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        '### t01 — A',
        '',
        'Verificación: código — la suite pasa',
      ].join('\n'),
    )
    expect(leafHasVerificacion(doc, 't01')).toBe(true)
    expect(leafVerificacion(doc, 't01')).toBe('código — la suite pasa')
  })

  test('la Idea: sigue hasta el próximo label, aunque ocupe dos renglones', () => {
    const block = planBlockOf(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Plan',
          '',
          '### t01 — A',
          '',
          'Idea: una idea que se explica',
          'en dos renglones.',
          'Motivo: porque sí.',
          'Verificación: código — la suite pasa',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.idea).toBe('una idea que se explica en dos renglones.')
    expect(block?.motivo).toBe('porque sí.')
  })

  test('un blanco cierra el detalle de Verificación: la prosa sangrada no vuelve al detalle', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        '### t01 — A',
        '',
        'Verificación: código — la suite pasa',
        '',
        '  - el caso borde ya cubierto',
      ].join('\n'),
    )
    const block = planBlockOf(doc, 't01')
    expect(block?.verificacionDetalle).toEqual([])
    expect(block?.detail).toContain('el caso borde ya cubierto')
    // Round trip: reparsear lo renderizado no cuelga la prosa de Verificación:.
    const reparseado = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        renderPlanBlock(block!),
      ].join('\n'),
    )
    expect(planBlockOf(reparseado, 't01')?.verificacionDetalle).toEqual([])
  })

  test('la segunda Verificación: de un bloque queda como texto, no pisa la primera', () => {
    const block = planBlockOf(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Plan',
          '',
          '### t01 — A',
          '',
          'Verificación: la primera',
          '',
          'Verificación: la segunda',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.verificacion).toBe('la primera')
    expect(block?.detail).toContain('Verificación: la segunda')
  })
})

describe('stripPlanSection', () => {
  test('saca la sección de plan, vieja o nueva, y deja el resto', () => {
    const text = [
      '## Hito 1 — X',
      '',
      '- [ ] t01 — a',
      '',
      '## Diseño',
      '',
      '### t01 — a',
      '',
      'Check: el check',
      '',
      '- [ ] fake — inyectada',
      '',
      '## Hito 2 — Y',
      '',
      '- [ ] t02 — b',
      '',
      '## Plan',
      '',
      '### t02 — b',
      '',
      'Verificación: código — la suite pasa',
      '',
      'Otra nota al final.',
    ].join('\n')
    const stripped = stripPlanSection(text)
    expect(stripped).not.toContain('## Diseño')
    expect(stripped).not.toContain('## Plan')
    expect(stripped).not.toContain('Otra nota al final.')
    expect(stripped).not.toContain('fake — inyectada')
    expect(stripped).not.toContain('### t01 — a')
    expect(stripped).toContain('- [ ] t01 — a')
    expect(stripped).toContain('## Hito 2 — Y')
    expect(stripped).toContain('- [ ] t02 — b')
  })
})

describe('parseWbs + ## Plan: id y alcance', () => {
  test('planBlockOf, leafVerificacion y leafHasVerificacion resuelven por id', () => {
    const doc = parseWbs(PLAN)
    expect(planBlockOf(doc, 't03')?.title).toBe('Endpoint list')
    expect(leafVerificacion(doc, 't03')).toBe('código — GET /api devuelve 200')
    expect(leafHasVerificacion(doc, 't03')).toBe(true)
    expect(planBlockOf(doc, 't99')).toBeNull()
    expect(leafVerificacion(doc, 't99')).toBeNull()
    expect(leafHasVerificacion(doc, 't99')).toBe(false)
  })

  test('cada hito lee solo su propia sección de plan', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        '### t01 — A',
        '',
        'Verificación: el de A',
        '',
        '## Hito 2 — Y',
        '',
        '- [ ] t02 — B',
        '',
        '## Plan',
        '',
        '### t02 — B',
        '',
        'Verificación: el de B',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.planBlocks.map((b) => b.id)).toEqual(['t01'])
    expect(doc.milestones[1]?.planBlocks.map((b) => b.id)).toEqual(['t02'])
    expect(leafVerificacion(doc, 't02')).toBe('el de B')
  })
})

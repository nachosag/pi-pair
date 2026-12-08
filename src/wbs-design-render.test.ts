import { describe, expect, test } from 'bun:test'

import type { WbsPlanBlock } from './wbs-design.ts'

import {
  MISSING_VERIFICACION,
  blockHasVerificacion,
  parsePlanSection,
  renderPlanBlock,
} from './wbs-design.ts'

/** Un solo renderer para el bloque `### tNN`: la nota, `## Plan` y los mensajes. */
const block = (over: Partial<WbsPlanBlock>): WbsPlanBlock => ({
  id: 't01',
  title: 'Sembrar repo',
  idea: null,
  motivo: null,
  decisiones: [],
  verificacion: null,
  verificacionDetalle: [],
  desvio: [],
  detail: '',
  raw: '',
  lineIndex: 0,
  ...over,
})

describe('renderPlanBlock', () => {
  test('escribe idea, motivo, decisiones, verificación con su detalle y desvío', () => {
    expect(
      renderPlanBlock(
        block({
          idea: 'un solo paquete con bun.',
          motivo: 'menos ceremonia para arrancar.',
          decisiones: ['tsconfig estricto', 'sin dependencias de runtime'],
          verificacion: 'código — `bun test` verde',
          verificacionDetalle: ['- la suite entera pasa'],
          desvio: ['- se sumó un script de lint'],
        }),
      ),
    ).toBe(
      [
        '### t01 — Sembrar repo',
        '',
        'Idea: un solo paquete con bun.',
        'Motivo: menos ceremonia para arrancar.',
        'Decisiones:',
        '- tsconfig estricto',
        '- sin dependencias de runtime',
        'Verificación: código — `bun test` verde',
        '  - la suite entera pasa',
        'Desvío:',
        '  - se sumó un script de lint',
      ].join('\n'),
    )
  })

  test('sin idea, motivo, decisiones ni desvío no deja renglones de más', () => {
    expect(
      renderPlanBlock(
        block({ verificacion: 'visual — el tablero lo muestra' }),
      ),
    ).toBe(
      '### t01 — Sembrar repo\n\nVerificación: visual — el tablero lo muestra',
    )
    // Un label vacío (`Motivo:` sin texto) no se escribe como renglón suelto.
    expect(
      renderPlanBlock(block({ idea: '', motivo: '', verificacion: 'código' })),
    ).toBe('### t01 — Sembrar repo\n\nVerificación: código')
  })

  test('sin verificación escribe el placeholder, nunca una Verificación: vacía', () => {
    const text = renderPlanBlock(block({}))
    expect(MISSING_VERIFICACION).toBe('(falta)')
    expect(text).toBe('### t01 — Sembrar repo\n\nVerificación: (falta)')
  })

  test('el placeholder vuelve a leerse como verificación ausente', () => {
    const parsed = parsePlanSection(
      ['### t01 — Sembrar repo', '', `Verificación: ${MISSING_VERIFICACION}`],
      0,
    )
    expect(parsed.blocks[0]?.verificacion).toBeNull()
  })

  test('lo renderizado se vuelve a parsear igual', () => {
    const original = block({
      idea: 'una idea.',
      motivo: 'un motivo.',
      decisiones: ['una decisión'],
      verificacion: 'código — la suite pasa',
      verificacionDetalle: ['- el caso borde'],
      desvio: ['- nos desviamos'],
    })
    const parsed = parsePlanSection(renderPlanBlock(original).split('\n'), 0)
      .blocks[0]
    expect(parsed?.idea).toBe('una idea.')
    expect(parsed?.motivo).toBe('un motivo.')
    expect(parsed?.decisiones).toEqual(['una decisión'])
    expect(parsed?.verificacion).toBe('código — la suite pasa')
    expect(parsed?.verificacionDetalle).toEqual(['- el caso borde'])
    expect(parsed?.desvio).toEqual(['- nos desviamos'])
  })

  test('el Desvío: no se traga el detalle: el round-trip conserva los dos', () => {
    const original = block({
      verificacion: 'test unitario',
      desvio: ['- se cambió la solución'],
      detail: 'El contrato es X: la pieza gira.',
    })
    const parsed = parsePlanSection(renderPlanBlock(original).split('\n'), 0)
      .blocks[0]
    expect(parsed?.desvio).toEqual(['- se cambió la solución'])
    expect(parsed?.detail).toBe('El contrato es X: la pieza gira.')
  })

  test('un título vacío no deja el guion colgando en el heading', () => {
    expect(renderPlanBlock(block({ title: '', verificacion: 'código' }))).toBe(
      '### t01\n\nVerificación: código',
    )
  })

  test('blockHasVerificacion: solo una verificación real hace usable el bloque', () => {
    expect(blockHasVerificacion(null)).toBe(false)
    expect(blockHasVerificacion(block({}))).toBe(false)
    expect(blockHasVerificacion(block({ verificacion: 'la suite pasa' }))).toBe(
      true,
    )
  })
})

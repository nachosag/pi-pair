import { describe, expect, test } from 'bun:test'

import { leafHasVerificacion, planBlockOf } from './wbs-design.ts'
import { parseWbs } from './wbs.ts'

/**
 * El bloque tal como se lee de un `.pair/` real: el `Desvío:` y el detalle
 * técnico que ningún label se lleva, y el formato viejo (sección `## Diseño`,
 * etiqueta `Check:`) que se sigue leyendo. El parseo del formato nuevo está en
 * ./wbs-design.test.ts.
 */

describe('parseWbs + ## Plan: Desvío:, detalle y etiquetas', () => {
  test('el Desvío: termina en la primera línea en blanco', () => {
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
          'Verificación: test unitario',
          'Desvío: usamos Y en vez de X',
          '',
          'El contrato es X: la pieza gira.',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.desvio).toEqual(['usamos Y en vez de X'])
    expect(block?.detail).toBe('El contrato es X: la pieza gira.')
  })

  test('el Desvío: termina en la próxima etiqueta, sin renglón en blanco', () => {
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
          'Verificación: test unitario',
          'Desvío: usamos Y en vez de X',
          'Contratos: el contrato es X.',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.desvio).toEqual(['usamos Y en vez de X'])
    expect(block?.detail).toBe('Contratos: el contrato es X.')
  })

  test('detail conserva sus líneas en blanco internas', () => {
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
          'Verificación: test unitario',
          '',
          'Párrafo uno.',
          '',
          'Párrafo dos.',
        ].join('\n'),
      ),
      't01',
    )
    expect(block?.detail).toBe('Párrafo uno.\n\nPárrafo dos.')
  })

  test('un bloque sin Verificación: deja null y no cierra la hoja', () => {
    const doc = parseWbs(
      '## Hito 1 — X\n\n- [ ] t01 — A\n\n## Plan\n\n### t01 — A\n\nIdea: algo.\n',
    )
    expect(planBlockOf(doc, 't01')?.verificacion).toBeNull()
    expect(leafHasVerificacion(doc, 't01')).toBe(false)
  })

  test('un archivo sin sección de plan parsea sin bloques ni texto suelto', () => {
    const doc = parseWbs('## Hito 1 — X\n\n- [ ] t01 — Solo título\n')
    expect(doc.milestones[0]?.planBlocks).toEqual([])
    expect(doc.milestones[0]?.loosePlanText).toBe('')
    expect(leafHasVerificacion(doc, 't01')).toBe(false)
  })

  test('el texto suelto bajo ## Plan, fuera de bloque, se detecta', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        'Contexto que no es de ninguna hoja.',
        '',
        '### t01 — A',
        '',
        'Verificación: el check',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.loosePlanText).toBe(
      'Contexto que no es de ninguna hoja.',
    )
    expect(planBlockOf(doc, 't01')?.verificacion).toBe('el check')
  })

  test('un ### que no es bloque de hoja es texto suelto, no plan', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Plan',
        '',
        '### Convenciones',
        '',
        'Nada de esto es de una hoja.',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.planBlocks).toEqual([])
    expect(doc.milestones[0]?.loosePlanText).toContain('### Convenciones')
    expect(doc.milestones[0]?.loosePlanText).toContain(
      'Nada de esto es de una hoja.',
    )
  })
})

describe('compatibilidad con ## Diseño + Check: (S12)', () => {
  test('lee un bloque viejo y mapea Check: a la verificación', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        '### t01 — A',
        '',
        'Check: el check viejo',
        '',
        'Contratos: `parseWbs(text)` devuelve el doc.',
      ].join('\n'),
    )
    const block = planBlockOf(doc, 't01')
    expect(block?.verificacion).toBe('el check viejo')
    expect(block?.detail).toBe('Contratos: `parseWbs(text)` devuelve el doc.')
    expect(leafHasVerificacion(doc, 't01')).toBe(true)
  })

  test('una Verificación: presente manda sobre el Check: viejo aunque sea (falta)', () => {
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
        'Verificación: (falta)',
        'Check: la vieja',
      ].join('\n'),
    )
    // Misma lectura que la puerta: la verificación no está confirmada.
    expect(planBlockOf(doc, 't01')?.verificacion).toBe('(falta)')
    expect(leafHasVerificacion(doc, 't01')).toBe(false)
  })

  test('dentro de un bloque, Verificación: le gana a Check: en cualquier orden', () => {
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
        'Check: el viejo',
        'Idea: una idea.',
        'Verificación: el nuevo',
      ].join('\n'),
    )
    expect(planBlockOf(doc, 't01')?.verificacion).toBe('el nuevo')
    expect(planBlockOf(doc, 't01')?.idea).toBe('una idea.')
  })

  test('con las dos secciones en el archivo, gana ## Plan', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        '### t01 — A',
        '',
        'Check: el viejo',
        '',
        '## Plan',
        '',
        '### t01 — A',
        '',
        'Idea: la nueva.',
        'Verificación: código — el nuevo',
      ].join('\n'),
    )
    expect(planBlockOf(doc, 't01')?.verificacion).toBe('código — el nuevo')
    expect(planBlockOf(doc, 't01')?.idea).toBe('la nueva.')
  })

  test('el texto suelto bajo ## Diseño también se avisa', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        'Contexto viejo suelto.',
        '',
        '### t01 — A',
        '',
        'Check: el check',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.loosePlanText).toBe('Contexto viejo suelto.')
    expect(planBlockOf(doc, 't01')?.verificacion).toBe('el check')
  })
})

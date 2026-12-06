import { describe, expect, test } from 'bun:test'

import {
  designBlockOf,
  leafCheck,
  leafHasCheck,
  stripDesignSection,
} from './wbs-design.ts'
import { parseWbs } from './wbs.ts'

const DESIGN = `## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo
- [x] t02 — Add CI
- [ ] t03 — Endpoint list

## Diseño

### t01 — Set up repo

Check: \`bun test\` verde

Contratos: \`parseWbs(text)\` devuelve el doc.

### t02 — Add CI

Check: el workflow corre en el primer push

### t03 — Endpoint list

Check: GET /api devuelve 200
`

describe('parseWbs + ## Diseño', () => {
  test('parses one design block per leaf, keyed by leaf id', () => {
    const doc = parseWbs(DESIGN)
    const blocks = doc.milestones[0]?.designBlocks ?? []
    expect(blocks.map((b) => b.id)).toEqual(['t01', 't02', 't03'])
    expect(blocks.map((b) => b.title)).toEqual([
      'Set up repo',
      'Add CI',
      'Endpoint list',
    ])
    expect(blocks.map((b) => b.check)).toEqual([
      '`bun test` verde',
      'el workflow corre en el primer push',
      'GET /api devuelve 200',
    ])
    expect(blocks[0]?.detail).toBe(
      'Contratos: `parseWbs(text)` devuelve el doc.',
    )
    expect(blocks[0]?.lineIndex).toBe(10)
  })

  test('the first Check: line wins; a second one stays as detail', () => {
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
        'Check: el primero',
        'Check: el segundo',
        '',
        'Más detalle.',
      ].join('\n'),
    )
    const block = designBlockOf(doc, 't01')
    expect(block?.check).toBe('el primero')
    expect(block?.detail).toContain('Check: el segundo')
    expect(block?.detail).toContain('Más detalle.')
  })

  test('a block without Check: keeps check null instead of failing', () => {
    const doc = parseWbs(
      '## Hito 1 — X\n\n- [ ] t01 — A\n\n## Diseño\n\n### t01 — A\n\nCheck pendiente.\n',
    )
    expect(designBlockOf(doc, 't01')?.check).toBeNull()
    expect(leafHasCheck(doc, 't01')).toBe(false)
  })

  test('designBlockOf, leafCheck and leafHasCheck resolve by leaf id', () => {
    const doc = parseWbs(DESIGN)
    expect(designBlockOf(doc, 't03')?.title).toBe('Endpoint list')
    expect(leafCheck(doc, 't03')).toBe('GET /api devuelve 200')
    expect(leafHasCheck(doc, 't03')).toBe(true)
    expect(designBlockOf(doc, 't99')).toBeNull()
    expect(leafCheck(doc, 't99')).toBeNull()
    expect(leafHasCheck(doc, 't99')).toBe(false)
  })

  test('a file without ## Diseño parses with no blocks and no loose text', () => {
    const doc = parseWbs('## Hito 1 — X\n\n- [ ] t01 — Solo título\n')
    expect(doc.milestones[0]?.designBlocks).toEqual([])
    expect(doc.milestones[0]?.looseDesignText).toBe('')
    expect(leafHasCheck(doc, 't01')).toBe(false)
  })

  test('loose text under ## Diseño, outside a block, is detected', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        'Contexto que no es de ninguna hoja.',
        '',
        '### t01 — A',
        '',
        'Check: el check',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.looseDesignText).toBe(
      'Contexto que no es de ninguna hoja.',
    )
    expect(designBlockOf(doc, 't01')?.check).toBe('el check')
  })

  test('a ### heading that is not a leaf block is loose text, not design', () => {
    const doc = parseWbs(
      [
        '## Hito 1 — X',
        '',
        '- [ ] t01 — A',
        '',
        '## Diseño',
        '',
        '### Convenciones',
        '',
        'Nada de esto es de una hoja.',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.designBlocks).toEqual([])
    expect(doc.milestones[0]?.looseDesignText).toContain('### Convenciones')
    expect(doc.milestones[0]?.looseDesignText).toContain(
      'Nada de esto es de una hoja.',
    )
  })

  test('each milestone reads only its own ## Diseño section', () => {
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
        'Check: el de A',
        '',
        '## Hito 2 — Y',
        '',
        '- [ ] t02 — B',
        '',
        '## Diseño',
        '',
        '### t02 — B',
        '',
        'Check: el de B',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.designBlocks.map((b) => b.id)).toEqual(['t01'])
    expect(doc.milestones[1]?.designBlocks.map((b) => b.id)).toEqual(['t02'])
    expect(leafCheck(doc, 't02')).toBe('el de B')
  })
})

describe('stripDesignSection', () => {
  test('removes the ## Diseño section and keeps the rest', () => {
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
      '## Diseño',
      '',
      '### t02 — b',
      '',
      'Otra nota al final.',
    ].join('\n')
    const stripped = stripDesignSection(text)
    expect(stripped).not.toContain('## Diseño')
    expect(stripped).not.toContain('Otra nota al final.')
    expect(stripped).not.toContain('fake — inyectada')
    expect(stripped).not.toContain('### t01 — a')
    expect(stripped).toContain('- [ ] t01 — a')
    expect(stripped).toContain('## Hito 2 — Y')
    expect(stripped).toContain('- [ ] t02 — b')
  })
})

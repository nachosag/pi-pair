import { describe, expect, test } from 'bun:test'

import {
  addLeaf,
  currentMilestone,
  findLeafById,
  leafHasVerificacion,
  leafVerificacion,
  markLeafDone,
  milestoneContext,
  milestoneIsDone,
  nextLeafId,
  parseWbs,
  pendingLeaves,
} from './wbs.ts'

const SAMPLE = `# WBS — Demo

## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo
- [x] t02 — Add CI

### Sub-hito — API

- [ ] t03 — Endpoint list

## Plan

### t01 — Set up repo

Idea: un solo paquete con bun.
Verificación: código — \`bun test\` verde

### t02 — Add CI

Verificación: visual — el workflow corre en el primer push

### t03 — Endpoint list

Verificación: código — GET /api devuelve 200

## Hito 2 — UI

- [ ] t04 — Login screen

## Plan

### t04 — Login screen

Verificación: visual — el formulario guarda y recarga con la sesión
`

describe('parseWbs', () => {
  test('parses milestones, leaves, ids and done flags', () => {
    const doc = parseWbs(SAMPLE)
    expect(doc.milestones.map((m) => m.title)).toEqual(['Foundation', 'UI'])
    expect(doc.milestones[0]?.number).toBe(1)
    const leaves = doc.milestones[0]?.leaves ?? []
    expect(leaves.map((l) => l.id)).toEqual(['t01', 't02', 't03'])
    expect(leaves.map((l) => l.done)).toEqual([false, true, false])
    expect(doc.idlessLeaves).toBe(0)
  })

  test('keeps sub-hito leaves inside their milestone', () => {
    const doc = parseWbs(SAMPLE)
    expect(doc.milestones[0]?.leaves[2]?.title).toBe('Endpoint list')
  })

  test('a leaf is one line: title only, never a check', () => {
    const doc = parseWbs(SAMPLE)
    const leaf = doc.milestones[0]?.leaves[0]
    expect(leaf?.title).toBe('Set up repo')
    expect(leaf?.check).toBeNull()
    expect(leaf?.legacyFormat).toBe(false)
  })

  test('a legacy "título · check" leaf still parses, flagged as legacy', () => {
    const doc = parseWbs(
      '## Hito 1 — X\n\n- [ ] t01 — Set up repo · `bun test` verde\n',
    )
    const leaf = doc.milestones[0]?.leaves[0]
    expect(leaf?.title).toBe('Set up repo')
    expect(leaf?.check).toBe('`bun test` verde')
    expect(leaf?.legacyFormat).toBe(true)
  })

  test('flags indented detail under a leaf as legacy', () => {
    const doc = parseWbs(
      '## Hito 1 — X\n\n- [ ] t01 — A\n  Detalle viejo\n  más detalle\n- [ ] t02 — B\n',
    )
    expect(doc.milestones[0]?.leaves[0]?.hasDetail).toBe(true)
    expect(doc.milestones[0]?.leaves[1]?.hasDetail).toBe(false)
  })

  test('counts leaves without an ID', () => {
    const doc = parseWbs('## Hito 1 — X\n\n- [ ] hoja sin ID\n')
    expect(doc.idlessLeaves).toBe(1)
  })

  test('a plan checklist is not an execution leaf', () => {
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
        'Decisiones:',
        '- [ ] fake — inyectada',
      ].join('\n'),
    )
    expect(doc.milestones[0]?.leaves.map((l) => l.id)).toEqual(['t01'])
  })

  test('milestoneIsDone and pendingLeaves', () => {
    const doc = parseWbs(SAMPLE)
    expect(milestoneIsDone(doc.milestones[0]!)).toBe(false)
    const allDone = parseWbs('## Hito 1 — X\n\n- [x] t01 — a\n')
    expect(milestoneIsDone(allDone.milestones[0]!)).toBe(true)
    expect(pendingLeaves(doc.milestones[0]!).map((l) => l.id)).toEqual([
      't01',
      't03',
    ])
  })

  test('findLeafById', () => {
    const doc = parseWbs(SAMPLE)
    expect(findLeafById(doc, 't04')?.milestone.title).toBe('UI')
    expect(findLeafById(doc, 't99')).toBeNull()
  })

  test('the plan API is reachable from the envelope module', () => {
    // /pair:plan, /pair:arrancar y /pair:tarea importan todo desde './wbs.ts'.
    const doc = parseWbs(SAMPLE)
    expect(leafVerificacion(doc, 't01')).toBe('código — `bun test` verde')
    expect(leafHasVerificacion(doc, 't01')).toBe(true)
  })
})

describe('markLeafDone', () => {
  test('flips the checkbox and preserves everything else', () => {
    const result = markLeafDone(SAMPLE, 't01')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.text).toContain('- [x] t01 — Set up repo')
      expect(result.text).toContain('## Hito 2 — UI')
      expect(result.text).toContain('- [ ] t03 — Endpoint list')
      expect(result.text).toContain('### t01 — Set up repo')
      expect(result.text).toContain('Verificación: código — `bun test` verde')
    }
  })

  test('rejects already-done and unknown ids', () => {
    expect(markLeafDone(SAMPLE, 't02')).toMatchObject({ ok: false })
    expect(markLeafDone(SAMPLE, 't99')).toMatchObject({ ok: false })
  })
})

describe('addLeaf', () => {
  test('appends a one-line leaf with the next id, after the milestone last leaf', () => {
    const result = addLeaf(SAMPLE, 2, 'New task')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.id).toBe('t05')
      const line = result.text.split('\n').find((l) => l.includes('t05 —'))
      expect(line).toBe('- [ ] t05 — New task')
      expect(result.text.indexOf('- [ ] t05')).toBeGreaterThan(
        result.text.indexOf('- [ ] t04'),
      )
    }
  })

  test('opens the leaf plan block with a pending Verificación: placeholder', () => {
    const result = addLeaf(SAMPLE, 2, 'New task')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const doc = parseWbs(result.text)
    const block = doc.milestones[1]?.planBlocks.find((b) => b.id === 't05')
    expect(block?.title).toBe('New task')
    // El placeholder es trabajo pendiente, no una verificación: la puerta lo rechaza.
    expect(block?.verificacion).toBeNull()
    expect(leafHasVerificacion(doc, 't05')).toBe(false)
    // El bloque cae dentro de la sección del Hito 2, no en la del Hito 1.
    expect(doc.milestones[0]?.planBlocks.map((b) => b.id)).toEqual([
      't01',
      't02',
      't03',
    ])
  })

  test('a milestone without a plan section gets the section for its new block', () => {
    const result = addLeaf('## Hito 1 — X\n\n- [ ] t01 — A\n', 1, 'B')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.text).toContain('- [ ] t02 — B')
    expect(result.text).toContain('## Plan')
    expect(result.text).not.toContain('## Diseño')
    expect(result.text).toContain('### t02 — B')
    expect(result.text).toContain('Verificación: (falta)')
    expect(leafHasVerificacion(parseWbs(result.text), 't02')).toBe(false)
  })

  test('a leaf needs a title', () => {
    const result = addLeaf(SAMPLE, 2, '   ')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('título')
  })

  test('rejects unknown milestone numbers', () => {
    expect(addLeaf(SAMPLE, 9, 'x')).toMatchObject({ ok: false })
  })
})

describe('milestoneContext', () => {
  test('keeps the milestone prose and drops leaves, detail and plan', () => {
    const text = [
      '## Hito 1 — X',
      '',
      '**Por qué este hito primero.** Riesgo de distribución.',
      '',
      '- [ ] t01 — A',
      '  detalle viejo que se migra',
      '- [x] t02 — B',
      '',
      '## Plan',
      '',
      '### t01 — A',
      '',
      'Idea: la idea de A.',
      'Verificación: código — el check de A',
      '',
      'Contratos cerrados.',
    ].join('\n')
    const context = milestoneContext(text)
    expect(context).toContain('Por qué este hito primero')
    expect(context).not.toContain('t01')
    expect(context).not.toContain('detalle viejo')
    expect(context).not.toContain('Contratos cerrados.')
    expect(context).not.toContain('Verificación:')
    expect(context).not.toContain('## Hito 1')
  })
})

describe('currentMilestone and nextLeafId', () => {
  test('currentMilestone is the first with pending leaves', () => {
    const doc = parseWbs(SAMPLE)
    expect(currentMilestone(doc)?.title).toBe('Foundation')
    const done = parseWbs(
      '## Hito 1 — X\n\n- [x] t01 — a\n\n## Hito 2 — Y\n\n- [ ] t02 — b\n',
    )
    expect(currentMilestone(done)?.title).toBe('Y')
    expect(currentMilestone(parseWbs('## Hito 1 — X\n\n- [x] t01 — a\n'))).toBe(
      null,
    )
  })

  test('nextLeafId is zero-padded and above the max', () => {
    expect(nextLeafId(SAMPLE)).toBe('t05')
    expect(nextLeafId('no leaves here')).toBe('t01')
  })
})

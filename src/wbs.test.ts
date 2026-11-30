import { describe, expect, test } from 'bun:test'

import {
  addLeaf,
  currentMilestone,
  findLeafById,
  markLeafDone,
  milestoneContext,
  milestoneIsDone,
  nextLeafId,
  parseWbs,
  pendingLeaves,
  stripDesignSection,
} from './wbs.ts'

const SAMPLE = `# WBS — Demo

## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo · \`bun test\` verde
- [x] t02 — Add CI · el workflow corre en el primer push

### Sub-hito — API

- [ ] t03 — Endpoint list · GET /api devuelve 200

## Hito 2 — UI

- [ ] t04 — Login screen · el formulario guarda y recarga con la sesión
- [ ] hoja sin ID · con check
`

describe('parseWbs', () => {
  test('parses milestones, leaves, ids and done flags', () => {
    const doc = parseWbs(SAMPLE)
    expect(doc.milestones.map((m) => m.title)).toEqual(['Foundation', 'UI'])
    expect(doc.milestones[0]?.number).toBe(1)
    const leaves = doc.milestones[0]?.leaves ?? []
    expect(leaves.map((l) => l.id)).toEqual(['t01', 't02', 't03'])
    expect(leaves.map((l) => l.done)).toEqual([false, true, false])
    expect(doc.idlessLeaves).toBe(1)
  })

  test('keeps sub-hito leaves inside their milestone', () => {
    const doc = parseWbs(SAMPLE)
    expect(doc.milestones[0]?.leaves[2]?.title).toBe('Endpoint list')
  })

  test('splits the leaf into title and check on the middot', () => {
    const doc = parseWbs(SAMPLE)
    const leaf = doc.milestones[0]?.leaves[0]
    expect(leaf?.title).toBe('Set up repo')
    expect(leaf?.check).toBe('`bun test` verde')
  })

  test('a leaf without a check keeps check null', () => {
    const doc = parseWbs('## Hito 1 — X\n\n- [ ] t01 — Solo título\n')
    const leaf = doc.milestones[0]?.leaves[0]
    expect(leaf?.title).toBe('Solo título')
    expect(leaf?.check).toBeNull()
  })

  test('flags indented detail under a leaf as legacy', () => {
    const doc = parseWbs(
      '## Hito 1 — X\n\n- [ ] t01 — A · check\n  Detalle viejo\n  más detalle\n- [ ] t02 — B · check\n',
    )
    expect(doc.milestones[0]?.leaves[0]?.hasDetail).toBe(true)
    expect(doc.milestones[0]?.leaves[1]?.hasDetail).toBe(false)
  })

  test('milestoneIsDone and pendingLeaves', () => {
    const doc = parseWbs(SAMPLE)
    expect(milestoneIsDone(doc.milestones[0]!)).toBe(false)
    const allDone = parseWbs('## Hito 1 — X\n\n- [x] t01 — a · check\n')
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
})

describe('markLeafDone', () => {
  test('flips the checkbox and preserves everything else', () => {
    const result = markLeafDone(SAMPLE, 't01')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.text).toContain(
        '- [x] t01 — Set up repo · `bun test` verde',
      )
      expect(result.text).toContain('## Hito 2 — UI')
      expect(result.text).toContain(
        '- [ ] t03 — Endpoint list · GET /api devuelve 200',
      )
    }
  })

  test('rejects already-done and unknown ids', () => {
    expect(markLeafDone(SAMPLE, 't02')).toMatchObject({ ok: false })
    expect(markLeafDone(SAMPLE, 't99')).toMatchObject({ ok: false })
  })
})

describe('addLeaf', () => {
  test('appends one line with the next id, after the milestone last leaf', () => {
    const result = addLeaf(SAMPLE, 2, 'New task', 'la suite pasa')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.id).toBe('t05')
      expect(result.text).toContain('- [ ] t05 — New task · la suite pasa')
      expect(result.text.indexOf('- [ ] t05')).toBeGreaterThan(
        result.text.indexOf('- [ ] t04'),
      )
    }
  })

  test('a leaf needs its check', () => {
    const result = addLeaf(SAMPLE, 2, 'New task', '   ')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('check')
  })

  test('rejects unknown milestone numbers', () => {
    expect(addLeaf(SAMPLE, 9, 'x', 'y')).toMatchObject({ ok: false })
  })
})

describe('milestoneContext', () => {
  test('keeps the milestone prose and drops leaves, detail and design', () => {
    const text = [
      '## Hito 1 — X',
      '',
      '**Por qué este hito primero.** Riesgo de distribución.',
      '',
      '- [ ] t01 — A · check',
      '  detalle viejo que se migra',
      '- [x] t02 — B · check',
      '',
      '## Diseño',
      '',
      'Contratos cerrados.',
    ].join('\n')
    const context = milestoneContext(text)
    expect(context).toContain('Por qué este hito primero')
    expect(context).not.toContain('t01')
    expect(context).not.toContain('detalle viejo')
    expect(context).not.toContain('Contratos cerrados.')
    expect(context).not.toContain('## Hito 1')
  })
})

describe('currentMilestone and nextLeafId', () => {
  test('currentMilestone is the first with pending leaves', () => {
    const doc = parseWbs(SAMPLE)
    expect(currentMilestone(doc)?.title).toBe('Foundation')
    const done = parseWbs(
      '## Hito 1 — X\n\n- [x] t01 — a · c\n\n## Hito 2 — Y\n\n- [ ] t02 — b · c\n',
    )
    expect(currentMilestone(done)?.title).toBe('Y')
    expect(
      currentMilestone(parseWbs('## Hito 1 — X\n\n- [x] t01 — a · c\n')),
    ).toBeNull()
  })

  test('nextLeafId is zero-padded and above the max', () => {
    expect(nextLeafId(SAMPLE)).toBe('t05')
    expect(nextLeafId('no leaves here')).toBe('t01')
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
      'Contratos cerrados.',
      '',
      '- [ ] fake — inyectada',
      '',
      '## Hito 2 — Y',
      '',
      '- [ ] t02 — b',
      '',
      '## Diseño',
      '',
      'Otra nota al final.',
    ].join('\n')
    const stripped = stripDesignSection(text)
    expect(stripped).not.toContain('## Diseño')
    expect(stripped).not.toContain('Contratos cerrados.')
    expect(stripped).not.toContain('fake — inyectada')
    expect(stripped).not.toContain('Otra nota al final.')
    expect(stripped).toContain('- [ ] t01 — a')
    expect(stripped).toContain('## Hito 2 — Y')
    expect(stripped).toContain('- [ ] t02 — b')
  })
})

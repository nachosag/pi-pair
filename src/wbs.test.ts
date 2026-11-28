import { describe, expect, test } from 'bun:test'

import {
  addLeaf,
  currentMilestone,
  findLeafById,
  markLeafDone,
  milestoneIsDone,
  nextLeafId,
  parseWbs,
  pendingLeaves,
  stripDesignSection,
  validateWbs,
} from './wbs.ts'

const SAMPLE = `# WBS — Demo

## Hito 1 — Foundation

Free-form intro text the user wrote. Preserved verbatim.

- [ ] t01 — Set up repo
  Detail lines are free and indented.
- [x] t02 — Add CI

### Sub-hito — API

- [ ] t03 — Endpoint list

## Hito 2 — UI

- [ ] t04 — Login screen
- [ ] no id leaf without title case below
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
})

describe('validateWbs', () => {
  test('errors on missing milestones, empty milestones, empty titles', () => {
    const noMilestones = validateWbs(parseWbs('only free text'))
    expect(noMilestones.some((i) => i.kind === 'error')).toBe(true)

    const emptyMilestone = validateWbs(
      parseWbs('## Hito 1 — X\n\nfree text only\n'),
    )
    expect(
      emptyMilestone.some((i) =>
        i.message.includes('no tiene tareas atómicas'),
      ),
    ).toBe(true)

    const issues = validateWbs(parseWbs(SAMPLE))
    expect(issues.some((i) => i.message.includes('sin ID'))).toBe(true)

    const emptyTitle = validateWbs(parseWbs('## Hito 1 — X\n\n- [ ] t01 —\n'))
    expect(emptyTitle.some((i) => i.message.includes('sin título'))).toBe(true)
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
    }
  })

  test('rejects already-done and unknown ids', () => {
    expect(markLeafDone(SAMPLE, 't02')).toMatchObject({ ok: false })
    expect(markLeafDone(SAMPLE, 't99')).toMatchObject({ ok: false })
  })
})

describe('addLeaf', () => {
  test("appends after the milestone's last leaf with the next id", () => {
    const result = addLeaf(SAMPLE, 2, 'New task', 'with detail\nover two lines')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.id).toBe('t05')
      expect(result.text).toContain('- [ ] t05 — New task')
      expect(result.text.indexOf('- [ ] t05')).toBeGreaterThan(
        result.text.indexOf('- [ ] t04'),
      )
      expect(result.text).toContain('  with detail')
    }
  })

  test('rejects unknown milestone numbers', () => {
    expect(addLeaf(SAMPLE, 9, 'x')).toMatchObject({ ok: false })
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
    expect(
      currentMilestone(parseWbs('## Hito 1 — X\n\n- [x] t01 — a\n')),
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

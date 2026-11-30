import { describe, expect, test } from 'bun:test'

import { validateWbs } from './wbs-validate.ts'
import { parseWbs } from './wbs.ts'

const SAMPLE = `## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo · \`bun test\` verde
- [ ] hoja sin ID · con check
`

describe('validateWbs', () => {
  test('errors on missing milestones, empty milestones, empty titles', () => {
    const noMilestones = validateWbs(parseWbs('only free text'))
    expect(noMilestones.some((i) => i.kind === 'error')).toBe(true)

    const emptyMilestone = validateWbs(parseWbs('## Hito 1 — X\n\nfree text\n'))
    expect(
      emptyMilestone.some((i) =>
        i.message.includes('no tiene tareas atómicas'),
      ),
    ).toBe(true)

    const issues = validateWbs(parseWbs(SAMPLE))
    expect(issues.some((i) => i.message.includes('sin ID'))).toBe(true)

    const emptyTitle = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — · check\n'),
    )
    expect(emptyTitle.some((i) => i.message.includes('sin título'))).toBe(true)
  })

  test('a leaf without a check is an error naming the leaf', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — Sin check\n'),
    )
    const error = issues.find(
      (i) => i.kind === 'error' && i.message.includes('sin check'),
    )
    expect(error?.message).toContain('t01')
    expect(error?.message).toContain('línea 3')
  })

  test('the fully formed sample has no errors', () => {
    expect(
      validateWbs(parseWbs(SAMPLE)).filter((i) => i.kind === 'error'),
    ).toEqual([])
  })

  test('legacy indented detail warns and points at the design note', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A · check\n  detalle viejo\n'),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('## Diseño')
  })
})

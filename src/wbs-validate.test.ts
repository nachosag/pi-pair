import { describe, expect, test } from 'bun:test'

import { validateWbs } from './wbs-validate.ts'
import { parseWbs } from './wbs.ts'

const TEMPLATE = `## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo
- [ ] t02 — Add CI

## Diseño

### t01 — Set up repo

Check: \`bun test\` verde

Contratos: \`parseWbs(text)\` devuelve el doc.

### t02 — Add CI

Check: el workflow corre en el primer push
`

describe('validateWbs', () => {
  test('the template is clean: no errors and no warnings', () => {
    expect(validateWbs(parseWbs(TEMPLATE))).toEqual([])
  })

  test('a leaf without a Check: in its block is not an error', () => {
    // The check gate belongs to /pair:design save, not to /pair:wbs save.
    const noDesign = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — Sin check\n'),
    )
    expect(noDesign).toEqual([])

    const pendingCheck = validateWbs(
      parseWbs(
        '## Hito 1 — X\n\n- [ ] t01 — A\n\n## Diseño\n\n### t01 — A\n\nCheck pendiente.\n',
      ),
    )
    expect(pendingCheck).toEqual([])
  })

  test('errors on missing milestones, empty milestones and empty titles', () => {
    const noMilestones = validateWbs(parseWbs('only free text'))
    expect(noMilestones.some((i) => i.kind === 'error')).toBe(true)

    const emptyMilestone = validateWbs(parseWbs('## Hito 1 — X\n\nfree text\n'))
    expect(
      emptyMilestone.some((i) =>
        i.message.includes('no tiene tareas atómicas'),
      ),
    ).toBe(true)

    const emptyTitle = validateWbs(parseWbs('## Hito 1 — X\n\n- [ ] t01 —\n'))
    expect(emptyTitle.some((i) => i.message.includes('sin título'))).toBe(true)
  })

  test('a leaf without an ID warns but does not block the save', () => {
    const issues = validateWbs(parseWbs('## Hito 1 — X\n\n- [ ] hoja sin ID\n'))
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('sin ID')
  })

  test('duplicate leaf ids in the same milestone are an error', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A\n- [ ] t01 — B\n'),
    )
    const error = issues.find(
      (i) => i.kind === 'error' && i.message.includes('repetido'),
    )
    expect(error?.message).toContain('t01')
  })

  test('legacy "título · check" leaves warn with the migration format', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A · el check viejo\n'),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('t01')
    expect(warning?.message).toContain(' · ')
    expect(warning?.message).toContain('## Diseño')
  })

  test('legacy indented detail warns and points at the design block', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A\n  detalle viejo\n'),
    )
    const warning = issues.find(
      (i) => i.kind === 'warning' && i.message.includes('detalle'),
    )
    expect(warning?.message).toContain('## Diseño')
  })

  test('text under ## Diseño outside a ### tNN block warns', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Diseño',
          '',
          'Contexto suelto que nadie carga.',
          '',
          '### t01 — A',
          '',
          'Check: el check',
        ].join('\n'),
      ),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('## Diseño')
    expect(warning?.message).toContain('### tNN')
    expect(issues.filter((i) => i.kind === 'error')).toEqual([])
  })

  test('a design block whose id matches no leaf is an error', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Diseño',
          '',
          '### t09 — Hoja fantasma',
          '',
          'Check: el check',
        ].join('\n'),
      ),
    )
    const error = issues.find(
      (i) => i.kind === 'error' && i.message.includes('t09'),
    )
    expect(error?.message).toContain('línea 7')
  })
})

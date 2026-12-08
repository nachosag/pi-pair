import { describe, expect, test } from 'bun:test'

import { validateWbs } from './wbs-validate.ts'
import { parseWbs } from './wbs.ts'

const TEMPLATE = `## Hito 1 — Foundation

**Por qué este hito primero.** Hay un riesgo que ordena el trabajo.

- [ ] t01 — Set up repo
- [ ] t02 — Add CI

## Plan

### t01 — Set up repo

Idea: un solo paquete con bun.
Verificación: código — \`bun test\` verde

### t02 — Add CI

Verificación: visual — el workflow corre en el primer push
`

describe('validateWbs', () => {
  test('the template is clean: no errors and no warnings', () => {
    expect(validateWbs(parseWbs(TEMPLATE))).toEqual([])
  })

  test('a leaf without a Verificación: in its block is not an error', () => {
    // La puerta de la verificación es de /pair:plan guardar, no del guardado de la WBS.
    const noPlan = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — Sin plan\n'),
    )
    expect(noPlan).toEqual([])

    const pending = validateWbs(
      parseWbs(
        '## Hito 1 — X\n\n- [ ] t01 — A\n\n## Plan\n\n### t01 — A\n\nVerificación: (falta)\n',
      ),
    )
    expect(pending).toEqual([])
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

  test('legacy "título · verificación" leaves warn with the migration format', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A · el check viejo\n'),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('t01')
    expect(warning?.message).toContain(' · ')
    expect(warning?.message).toContain('## Plan')
  })

  test('legacy indented detail warns and points at the plan block', () => {
    const issues = validateWbs(
      parseWbs('## Hito 1 — X\n\n- [ ] t01 — A\n  detalle viejo\n'),
    )
    const warning = issues.find(
      (i) => i.kind === 'warning' && i.message.includes('detalle'),
    )
    expect(warning?.message).toContain('## Plan')
  })

  test('text under ## Plan outside a ### tNN block warns', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Plan',
          '',
          'Contexto suelto que nadie carga.',
          '',
          '### t01 — A',
          '',
          'Verificación: el check',
        ].join('\n'),
      ),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('## Plan')
    expect(warning?.message).toContain('### tNN')
    expect(issues.filter((i) => i.kind === 'error')).toEqual([])
  })

  test('text under the legacy ## Diseño outside a block warns too', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Diseño',
          '',
          'Contexto suelto viejo.',
          '',
          '### t01 — A',
          '',
          'Check: el check',
        ].join('\n'),
      ),
    )
    const warning = issues.find((i) => i.kind === 'warning')
    expect(warning?.message).toContain('## Plan')
    expect(issues.filter((i) => i.kind === 'error')).toEqual([])
  })

  test('a plan block whose id matches no leaf is an error', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A',
          '',
          '## Plan',
          '',
          '### t09 — Hoja fantasma',
          '',
          'Verificación: el check',
        ].join('\n'),
      ),
    )
    const error = issues.find(
      (i) => i.kind === 'error' && i.message.includes('t09'),
    )
    expect(error?.message).toContain('línea 7')
  })

  test('los mensajes de la WBS hablan de plan y verificación, no de Check', () => {
    const issues = validateWbs(
      parseWbs(
        [
          '## Hito 1 — X',
          '',
          '- [ ] t01 — A · el check viejo',
          '  detalle viejo',
          '',
          '## Plan',
          '',
          'Contexto suelto.',
        ].join('\n'),
      ),
    )
    for (const issue of issues) {
      const message = issue.message.toLowerCase()
      expect(message).not.toContain('check')
      expect(message).not.toContain('diseñ')
      expect(message).not.toContain('design')
      expect(message).not.toContain('start')
    }
  })
})

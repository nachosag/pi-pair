import { describe, expect, test } from 'bun:test'

import { legacyPlanSections } from './wbs-plan.ts'

describe('legacyPlanSections', () => {
  test('encuentra cada ## Diseño, incluso un heading justo en el fin de la anterior', () => {
    const lines = [
      '## Hito 1 — X',
      '',
      '## Diseño',
      '',
      '### t01 — A',
      '',
      'Check: uno',
      '## Diseño',
      '',
      '### t02 — B',
      '',
      'Check: dos',
      '## Otro',
    ]
    const sections = legacyPlanSections(lines)
    // El orden devuelto es el de aparición (adelante → atrás):
    // `dropLegacySections` lo invierte para splicear de atrás hacia adelante.
    expect(sections.map((s) => `${s.headingLine}-${s.endLine}`)).toEqual([
      '2-7',
      '7-12',
    ])
  })
})

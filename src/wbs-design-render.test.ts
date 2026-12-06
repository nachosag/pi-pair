import { describe, expect, test } from 'bun:test'

import {
  MISSING_CHECK,
  blockHasCheck,
  parseDesignSection,
  renderDesignBlock,
} from './wbs-design.ts'

/** One renderer for the `### tNN` block: the note, `## Diseño` and the messages. */
describe('renderDesignBlock', () => {
  test('escribe el bloque tal como va en la nota y bajo ## Diseño', () => {
    expect(
      renderDesignBlock({
        id: 't01',
        title: 'Sembrar repo',
        check: 'el check',
        detail: 'Contrato: POST /login devuelve 200.',
        lineIndex: 0,
      }),
    ).toBe(
      '### t01 — Sembrar repo\n\nCheck: el check\n\nContrato: POST /login devuelve 200.',
    )
  })

  test('sin detalle no deja renglones de más', () => {
    expect(
      renderDesignBlock({
        id: 't02',
        title: 'CI',
        check: 'el workflow corre',
        detail: '',
        lineIndex: 0,
      }),
    ).toBe('### t02 — CI\n\nCheck: el workflow corre')
  })

  test('sin check escribe el placeholder, nunca un Check: vacío', () => {
    const text = renderDesignBlock({
      id: 't03',
      title: 'Endpoint list',
      check: null,
      detail: '',
      lineIndex: 0,
    })
    expect(MISSING_CHECK).toBe('(falta)')
    expect(text).toBe('### t03 — Endpoint list\n\nCheck: (falta)')
  })

  test('el placeholder vuelve a leerse como check ausente', () => {
    const parsed = parseDesignSection(
      ['### t03 — Endpoint list', '', `Check: ${MISSING_CHECK}`],
      0,
    )
    expect(parsed.blocks[0]?.check).toBeNull()
  })

  test('blockHasCheck: solo un check real hace usable el bloque', () => {
    expect(blockHasCheck(null)).toBe(false)
    expect(
      blockHasCheck({
        id: 't01',
        title: 'A',
        check: null,
        detail: '',
        lineIndex: 0,
      }),
    ).toBe(false)
    expect(
      blockHasCheck({
        id: 't01',
        title: 'A',
        check: 'la suite pasa',
        detail: '',
        lineIndex: 0,
      }),
    ).toBe(true)
  })
})

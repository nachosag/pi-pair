import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { savePlanNote } from './store.ts'

const WBS = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
].join('\n')

type Scope = { sesion: 'por_hito' | 'por_tarea'; leafId: string | null }

function wbsText(root: string): string {
  return fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8')
}

/**
 * Toda nota rechazada tiene que dejar el archivo del hito byte a byte igual: la
 * puerta corre antes de la escritura, así que no se persiste nada.
 */
function rejected(note: string, scope: Scope): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-gate-'))
  try {
    fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
    fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), WBS, 'utf8')
    const result = savePlanNote(root, 1, note, scope)
    expect(result.ok).toBe(false)
    expect(wbsText(root)).toBe(WBS)
    return result.ok ? '' : result.error
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

const porTarea = (leafId: string | null): Scope => ({
  sesion: 'por_tarea',
  leafId,
})
const porHito: Scope = { sesion: 'por_hito', leafId: null }
const blk = (id: string, verificacion: string): string =>
  `### ${id} — Hoja ${id}\n\nVerificación: ${verificacion}`

describe('la puerta de la Verificación: distingue cada falla', () => {
  test('un bloque sin Verificación: se rechaza por la verificación que le falta', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nIdea: una idea.\nMotivo: un motivo.',
      porTarea('t01'),
    )
    expect(error).toContain('no tiene su Verificación:')
    expect(error).not.toContain('no entra en un renglón')
  })

  test('una Verificación: vacía se rechaza como vacía', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nVerificación:',
      porTarea('t01'),
    )
    expect(error).toContain('está vacía')
    expect(error).not.toContain('no entra en un renglón')
  })

  test('una Verificación: que sigue en el renglón de abajo no entra en un renglón', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nVerificación: los tests pasan\ny el build también',
      porTarea('t01'),
    )
    expect(error).toContain('no entra en un renglón')
  })

  test('una Verificación: con pasos indentados debajo pasa la puerta', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-gate-'))
    try {
      fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        WBS,
        'utf8',
      )
      const note = [
        '### t01 — Hoja t01',
        '',
        'Idea: una idea.',
        'Verificación: visual — el tablero muestra la pieza',
        '  1. apretá X',
        '  2. andá hasta W',
      ].join('\n')
      expect(savePlanNote(root, 1, note, porTarea('t01'))).toEqual({ ok: true })
      const text = wbsText(root)
      expect(text).toContain(
        'Verificación: visual — el tablero muestra la pieza',
      )
      expect(text).toContain('  1. apretá X')
      expect(text).toContain('  2. andá hasta W')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('un bloque con solo la Verificación: pasa: la hoja delegada no necesita plan', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-gate-'))
    try {
      fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        WBS,
        'utf8',
      )
      const note = '### t01 — Hoja t01\n\nVerificación: la suite pasa'
      expect(savePlanNote(root, 1, note, porTarea('t01'))).toEqual({ ok: true })
      const text = wbsText(root)
      expect(text).toContain('Verificación: la suite pasa')
      expect(text).not.toContain('Idea:')
      expect(text).not.toContain('Decisiones:')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('un renglón pegado tras una línea en blanco tampoco entra en un renglón', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nVerificación: test unitario\n\n- render.test.ts: dibuja el tablero',
      porTarea('t01'),
    )
    expect(error).toContain('indentá')
  })

  test('el placeholder (falta) no es una verificación y no pasa la puerta', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nVerificación: (falta)',
      porTarea('t01'),
    )
    expect(error).toContain('está vacía')
  })

  test('una nota vieja con Check: pasa la puerta', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nCheck: el check viejo',
      porTarea('t02'),
    )
    // Pasa la puerta de la verificación y falla solo por la hoja en curso.
    expect(error).not.toContain('no tiene su Verificación:')
    expect(error).toContain('t02')
  })

  test('la hoja en curso que quedó sin bloque conserva su mensaje', () => {
    const error = rejected(blk('t01', 'la suite pasa'), porTarea('t02'))
    expect(error).toContain('t02')
    expect(error).toContain('no tiene su bloque con una Verificación:')
  })

  test('una nota correcta sigue entrando', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-gate-'))
    try {
      fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'wbs', 'hito-01.md'),
        WBS,
        'utf8',
      )
      const result = savePlanNote(root, 1, blk('t01', 'ok'), porHito)
      expect(result).toMatchObject({ ok: false })
      expect(savePlanNote(root, 1, blk('t01', 'ok'), porTarea('t01'))).toEqual({
        ok: true,
      })
      expect(wbsText(root)).toContain('Verificación: ok')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('por_tarea sin hoja en curso', () => {
  test('no escribe y lo dice sin nombrar una hoja null', () => {
    const error = rejected(blk('t01', 'ok'), porTarea(null))
    expect(error).toContain('sesion=por_tarea')
    expect(error).not.toContain('null')
    // El comando para elegir la hoja es el nuevo, en español.
    expect(error).toContain('/pair:tarea tNN')
  })
})

describe('los mensajes de la puerta hablan de plan y verificación', () => {
  test('no dicen Check, diseño ni start', () => {
    const messages = [
      rejected('### t01 — Hoja t01\n\nIdea: una idea.', porTarea('t01')),
      rejected('### t01 — Hoja t01\n\nVerificación:', porTarea('t01')),
      rejected(
        '### t01 — Hoja t01\n\nVerificación: los tests pasan\ny el build',
        porTarea('t01'),
      ),
      rejected(blk('t01', 'la suite pasa'), porTarea('t02')),
      rejected(blk('t01', 'la suite pasa'), porTarea(null)),
      rejected('## Contratos\n\n- `parseWbs(text)`', porHito),
      rejected(
        `Contratos: \`parseWbs(text)\`.\n\n${blk('t01', 'ok')}`,
        porHito,
      ),
      rejected(blk('t09', 'x'), porHito),
    ]
    for (const message of messages) {
      expect(message.toLowerCase()).not.toContain('check')
      expect(message.toLowerCase()).not.toContain('diseñ')
      expect(message.toLowerCase()).not.toContain('design')
      expect(message.toLowerCase()).not.toContain('start')
      expect(message.toLowerCase()).toContain('plan')
    }
  })
})

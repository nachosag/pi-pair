import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { saveDesignNote } from './store.ts'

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
 * Every rejected note must leave the milestone file byte-identical: the gate
 * runs before the write, so nothing is persisted.
 */
function rejected(note: string, scope: Scope): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-gate-'))
  try {
    fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
    fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), WBS, 'utf8')
    const result = saveDesignNote(root, 1, note, scope)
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
const blk = (id: string, check: string): string =>
  `### ${id} — Hoja ${id}\n\nCheck: ${check}`

describe('la puerta del Check: distingue cada falla', () => {
  test('un bloque sin Check: se rechaza por el Check: que le falta', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nContrato: POST /login devuelve 200.',
      porTarea('t01'),
    )
    expect(error).toContain('no tiene su Check:')
    expect(error).not.toContain('no entra en un renglón')
  })

  test('un Check: vacío se rechaza como vacío', () => {
    const error = rejected('### t01 — Hoja t01\n\nCheck:', porTarea('t01'))
    expect(error).toContain('está vacío')
    expect(error).not.toContain('no entra en un renglón')
  })

  test('un Check: que sigue en la línea de abajo no entra en un renglón', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nCheck: los tests pasan\n  y el build',
      porTarea('t01'),
    )
    expect(error).toContain('no entra en un renglón')
  })

  test('el placeholder (falta) no es un check y no pasa la puerta', () => {
    const error = rejected(
      '### t01 — Hoja t01\n\nCheck: (falta)',
      porTarea('t01'),
    )
    expect(error).toContain('está vacío')
  })

  test('la hoja en curso que quedó sin bloque conserva su mensaje', () => {
    const error = rejected(blk('t01', 'la suite pasa'), porTarea('t02'))
    expect(error).toContain('t02')
    expect(error).toContain('no tiene su bloque con un Check:')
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
      const result = saveDesignNote(root, 1, blk('t01', 'ok'), porHito)
      expect(result).toMatchObject({ ok: false })
      expect(
        saveDesignNote(root, 1, blk('t01', 'ok'), porTarea('t01')),
      ).toEqual({ ok: true })
      expect(wbsText(root)).toContain('Check: ok')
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
  })
})

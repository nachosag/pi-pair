import { describe, expect, test } from 'bun:test'

import type { Sesion } from './config.ts'

import { planGate } from './store-design.ts'
import { parseWbs } from './wbs.ts'

/**
 * La puerta de atomicidad: si el archivo que el agente ya escribió deja cada
 * hoja en alcance con su `Verificación:` real. No escribe nada — el que
 * commitea es el comando, y solo cuando esto responde `ok`.
 */

const HITO = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
]

const BLOCK = (id: string, verificacion: string): string[] => [
  '',
  `### ${id} — Hoja ${id}`,
  '',
  `Verificación: ${verificacion}`,
]

/** Las dos hojas con verificación real de un renglón. */
const COMPLETE = [
  ...HITO,
  '',
  '## Plan',
  ...BLOCK('t01', 'código — la suite pasa'),
  ...BLOCK('t02', 'consola — el workflow imprime ok'),
].join('\n')

/** La hoja t02 todavía sin bloque: /pair:wbs agregar se lo abre pendiente. */
const ONE_MISSING = [
  ...HITO,
  '',
  '## Plan',
  ...BLOCK('t01', 'los tests pasan'),
].join('\n')

/** La hoja t02 con el placeholder que deja una hoja nueva. */
const PLACEHOLDER = [
  ...HITO,
  '',
  '## Plan',
  ...BLOCK('t01', 'los tests pasan'),
  ...BLOCK('t02', '(falta)'),
].join('\n')

/** Un `.pair/` escrito por la versión anterior: `## Diseño` y `Check:`. */
const LEGACY = [
  ...HITO,
  '',
  '## Diseño',
  '',
  '### t01 — Hoja t01',
  '',
  'Check: el ADR existe',
  '',
  '### t02 — Hoja t02',
  '',
  'Check: el workflow corre',
].join('\n')

type Scope = { sesion: Sesion; leafId: string | null }

const porHito: Scope = { sesion: 'por_hito', leafId: null }
const porTarea = (leafId: string | null): Scope => ({
  sesion: 'por_tarea',
  leafId,
})

function gate(
  text: string,
  scope: Scope,
): { ok: true } | { ok: false; error: string } {
  return planGate(parseWbs(text), scope)
}

function rejected(text: string, scope: Scope): string {
  const result = gate(text, scope)
  expect(result.ok).toBe(false)
  return result.ok ? '' : result.error
}

describe('la puerta exige la Verificación: de cada hoja en alcance', () => {
  test('con todas las hojas del hito planificadas pasa', () => {
    expect(gate(COMPLETE, porHito)).toEqual({ ok: true })
  })

  test('una hoja sin bloque no pasa y el mensaje la nombra', () => {
    const error = rejected(ONE_MISSING, porHito)
    expect(error).toContain('t02')
    expect(error).toContain('Verificación:')
    expect(error).not.toContain('null')
  })

  test('el placeholder (falta) no es una verificación real', () => {
    const error = rejected(PLACEHOLDER, porHito)
    expect(error).toContain('t02')
    expect(error).toContain('(falta)')
  })

  test('con por_hito nombra también las demás hojas que faltan', () => {
    const error = rejected([...HITO, ''].join('\n'), porHito)
    expect(error).toContain('t01')
    expect(error).toContain('t02')
  })

  test('por_tarea valida solo la hoja en curso', () => {
    expect(gate(ONE_MISSING, porTarea('t01'))).toEqual({ ok: true })
  })

  test('por_tarea con la hoja en curso sin verificación la nombra', () => {
    const error = rejected(ONE_MISSING, porTarea('t02'))
    expect(error).toContain('t02')
    expect(error).toContain('Verificación:')
  })

  test('por_tarea sin hoja en curso no escribe nada y lo dice sin hoja null', () => {
    const error = rejected(COMPLETE, porTarea(null))
    expect(error).toContain('sesion=por_tarea')
    expect(error).toContain('/pair:tarea tNN')
    expect(error).not.toContain('null')
  })

  test('lee el formato viejo: ## Diseño con Check: pasa la puerta', () => {
    expect(gate(LEGACY, porHito)).toEqual({ ok: true })
  })
})

describe('los mensajes de la puerta hablan de plan y verificación', () => {
  test('no hablan de nota, check ni diseño', () => {
    const leafMessages = [
      rejected(ONE_MISSING, porHito),
      rejected(PLACEHOLDER, porHito),
      rejected(ONE_MISSING, porTarea('t02')),
    ]
    const scopeMessage = rejected(COMPLETE, porTarea(null))
    for (const message of [...leafMessages, scopeMessage]) {
      const lower = message.toLowerCase()
      expect(lower).not.toContain('nota')
      expect(lower).not.toContain('check')
      expect(lower).not.toContain('diseñ')
      expect(lower).toContain('plan')
    }
    for (const message of leafMessages) {
      expect(message.toLowerCase()).toContain('verificación')
    }
  })
})

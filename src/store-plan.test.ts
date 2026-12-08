import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import type { WbsPlanBlock } from './wbs.ts'

import {
  addLeafToMilestone,
  readMilestoneFiles,
  readPlanNote,
  savePlanNote,
} from './store.ts'

/**
 * El guardado del plan: mergear la nota por id de hoja, la puerta de atomicidad
 * y la reescritura del formato viejo (`## Diseño` + `Check:`) al nuevo. La
 * lectura y las hojas de la WBS están en ./store.test.ts.
 */

function tmpRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pair-store-'))
}

function seedWbs(root: string): void {
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-01.md'),
    [
      '## Hito 1 — Fundaciones',
      '',
      '- [ ] t01 — Elegir stack',
      '- [ ] t02 — Scaffold del repo',
    ].join('\n'),
    'utf8',
  )
}

type Scope = { sesion: 'por_hito' | 'por_tarea'; leafId: string | null }
type Note = { ok: true } | { ok: false; error: string }
const porTarea = (leafId: string): Scope => ({ sesion: 'por_tarea', leafId })
const porHito: Scope = { sesion: 'por_hito', leafId: null }

function blk(id: string, verificacion: string): string {
  return `### ${id} — Hoja ${id}\n\nVerificación: ${verificacion}`
}

function seedDesign(): string {
  const root = tmpRoot()
  seedWbs(root)
  return root
}

function hitoText(root: string): string {
  return fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8')
}

function saveNote(root: string, note: string, scope: Scope): Note {
  return savePlanNote(root, 1, note, scope)
}

function rejectNote(root: string, note: string, scope: Scope): string {
  const before = hitoText(root)
  const r = saveNote(root, note, scope)
  expect(r.ok).toBe(false)
  expect(hitoText(root)).toBe(before)
  return r.ok ? '' : r.error
}

function blocksOf(root: string): WbsPlanBlock[] {
  return readMilestoneFiles(root).files[0]!.doc.milestones[0]!.planBlocks
}

const LEGACY = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
  '',
  '## Diseño',
  '',
  '### t01 — Sembrar repo',
  '',
  'Check: el ADR existe',
  '',
  'Contratos: `parseWbs(text)` devuelve el doc.',
  '',
  '### t02 — CI',
  '',
  'Check: el workflow corre',
].join('\n')

function seedLegacy(): string {
  const root = tmpRoot()
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-01.md'),
    LEGACY,
    'utf8',
  )
  return root
}

describe('Nota de Plan: merge por id y puerta de atomicidad', () => {
  test('escribe ## Plan y readPlanNote lo devuelve', () => {
    const root = seedDesign()
    const r = saveNote(root, blk('t01', 'el ADR existe'), porTarea('t01'))
    expect(r.ok).toBe(true)
    expect(hitoText(root)).toContain('## Plan')
    expect(hitoText(root)).not.toContain('## Diseño')
    const { files } = readMilestoneFiles(root)
    expect(readPlanNote(files[0]!)).toContain('Verificación: el ADR existe')
  })

  test('mergea por id: guardar una hoja conserva el bloque de la otra', () => {
    const root = seedDesign()
    saveNote(root, blk('t01', 'v1'), porTarea('t01'))
    saveNote(root, blk('t02', 'v2'), porTarea('t02'))
    saveNote(root, blk('t01', 'v3'), porTarea('t01'))
    const got = blocksOf(root).map((b) => `${b.id}:${b.verificacion}`)
    expect(got).toEqual(['t01:v3', 't02:v2'])
  })

  test('rechaza un bloque huérfano sin escribir nada', () => {
    const error = rejectNote(seedDesign(), blk('t09', 'x'), porTarea('t09'))
    expect(error).toContain('t09')
  })

  test('con por_hito toda hoja necesita su bloque con una Verificación:', () => {
    const error = rejectNote(seedDesign(), blk('t01', 'ok'), porHito)
    expect(error).toContain('t02')
    expect(error).toContain('/pair:wbs agregar')
  })

  test('con por_tarea alcanza con el bloque de la hoja en curso', () => {
    const root = seedDesign()
    const r = saveNote(root, blk('t01', 'el ADR existe'), porTarea('t01'))
    expect(r.ok).toBe(true)
    expect(blocksOf(root).map((b) => b.id)).toEqual(['t01'])
  })

  test('con por_tarea la hoja en curso sin bloque no aprueba', () => {
    const error = rejectNote(seedDesign(), blk('t01', 'ok'), porTarea('t02'))
    expect(error).toContain('t02')
    expect(error).toContain('/pair:wbs agregar')
  })

  test('rechaza una Verificación: de dos renglones o vacía', () => {
    const dos =
      '### t01 — Hoja t01\n\nVerificación: los tests pasan\ny el build'
    const error = rejectNote(seedDesign(), dos, porTarea('t01'))
    expect(error).toContain('t01')
    expect(error).toContain('no entra en un renglón')
    const vacío = '### t01 — Hoja t01\n\nVerificación:\nlos tests pasan'
    expect(rejectNote(seedDesign(), vacío, porTarea('t01'))).toContain(
      'renglón',
    )
  })

  test('rechaza texto suelto fuera de los bloques', () => {
    const note = `Contratos: \`parseWbs(text)\`.\n\n${blk('t01', 'ok')}`
    const error = rejectNote(seedDesign(), note, porTarea('t01'))
    expect(error).toContain('fuera de los bloques')
  })

  test('una nota sin bloques ### tNN no es una nota de plan', () => {
    expect(saveNote(seedDesign(), 'versión 1', porHito).ok).toBe(false)
  })

  test('rechaza notas con headings de nivel 2 (romperían ## Plan)', () => {
    const note = '## Contratos\n\n- `parseWbs(text)`'
    expect(rejectNote(seedDesign(), note, porHito)).toContain('##')
  })

  test('el checklist del bloque no se parsea como hoja de la WBS', () => {
    const root = seedDesign()
    // El checklist indentado es detalle de la verificación, no una hoja.
    const note = `${blk('t01', 'ok')}\n  - [ ] fake — inyectada`
    expect(saveNote(root, note, porTarea('t01')).ok).toBe(true)
    const leaves = readMilestoneFiles(root).files[0]!.doc.milestones[0]!.leaves
    expect(leaves.map((l) => l.title)).not.toContain('fake — inyectada')
    expect(leaves).toHaveLength(2)
  })

  test('agregar una hoja le abre su bloque pendiente sin tocar los demás', () => {
    const root = seedDesign()
    saveNote(root, blk('t01', 'ok'), porTarea('t01'))
    addLeafToMilestone(root, 1, 'Hoja nueva')
    saveNote(root, blk('t02', 'corre'), porTarea('t02'))
    expect(hitoText(root)).toContain('- [ ] t03 — Hoja nueva')
    expect(hitoText(root)).toContain('### t02 — Hoja t02')
    const blocks =
      readMilestoneFiles(root).files[0]!.doc.milestones[0]!.planBlocks
    // El cambio menor queda abierto: su bloque no tiene verificación hasta /pair:plan guardar.
    expect(blocks.find((b) => b.id === 't03')?.verificacion).toBeNull()
  })
})

describe('guardar reescribe el formato viejo al nuevo (S12)', () => {
  test('renombra ## Diseño a ## Plan y mapea Check: a Verificación:', () => {
    const root = seedLegacy()
    // La nota es el bloque viejo tal cual está en el archivo: se guarda sin
    // cambiar nada y sale en el formato nuevo, sin perder el detalle.
    const r = savePlanNote(
      root,
      1,
      '### t01 — Sembrar repo\n\nCheck: el ADR existe\n\nContratos: `parseWbs(text)` devuelve el doc.',
      porTarea('t01'),
    )
    expect(r.ok).toBe(true)
    const text = hitoText(root)
    expect(text).toContain('## Plan')
    expect(text).not.toContain('## Diseño')
    expect(text).not.toContain('Check:')
    expect(text).toContain('Verificación: el ADR existe')
    // El bloque de la otra hoja también se reescribe, sin perder su contenido.
    expect(text).toContain('Verificación: el workflow corre')
    expect(text).toContain('- [ ] t02 — CI')
    expect(text).toContain('Contratos: `parseWbs(text)` devuelve el doc.')
  })

  test('leer el archivo viejo devuelve la verificación mapeada', () => {
    const root = seedLegacy()
    const { files } = readMilestoneFiles(root)
    const blocks = files[0]!.doc.milestones[0]!.planBlocks
    expect(blocks.map((b) => `${b.id}:${b.verificacion}`)).toEqual([
      't01:el ADR existe',
      't02:el workflow corre',
    ])
    expect(readPlanNote(files[0]!)).toContain('Check: el ADR existe')
  })

  test('el detalle viejo no se convierte en ítem del Desvío:', () => {
    const root = seedLegacy()
    const r = savePlanNote(
      root,
      1,
      '### t01 — Sembrar repo\n\nCheck: el ADR existe\n\nContratos: `parseWbs(text)` devuelve el doc.\nDesvío: se sumó un script de lint',
      porTarea('t01'),
    )
    expect(r.ok).toBe(true)
    const block = blocksOf(root).find((b) => b.id === 't01')
    expect(block?.desvio).toEqual(['se sumó un script de lint'])
    expect(block?.detail).toBe('Contratos: `parseWbs(text)` devuelve el doc.')
  })

  test('con las dos secciones en el archivo, guardar deja solo ## Plan', () => {
    const root = tmpRoot()
    fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
    fs.writeFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      [
        '## Hito 1 — Base',
        '',
        '- [ ] t01 — Sembrar repo',
        '',
        '## Diseño',
        '',
        '### t01 — Sembrar repo',
        '',
        'Check: el viejo',
        '',
        '## Plan',
        '',
        '### t01 — Sembrar repo',
        '',
        'Idea: la nueva.',
        'Verificación: el nuevo',
      ].join('\n'),
      'utf8',
    )
    const r = savePlanNote(
      root,
      1,
      '### t01 — Sembrar repo\n\nIdea: la nueva.\nVerificación: el nuevo',
      porTarea('t01'),
    )
    expect(r.ok).toBe(true)
    const text = hitoText(root)
    expect(text).not.toContain('## Diseño')
    expect(text).not.toContain('Check: el viejo')
    expect(text.match(/## Plan/gu)).toHaveLength(1)
    expect(text).toContain('Verificación: el nuevo')
  })

  test('una hoja agregada a un hito viejo no pierde los bloques viejos', () => {
    const root = seedLegacy()
    addLeafToMilestone(root, 1, 'Hoja nueva')
    const { files } = readMilestoneFiles(root)
    const blocks = files[0]!.doc.milestones[0]!.planBlocks
    expect(blocks.map((b) => b.id)).toEqual(['t01', 't02', 't03'])
    expect(blocks.find((b) => b.id === 't01')?.verificacion).toBe(
      'el ADR existe',
    )
    expect(blocks.find((b) => b.id === 't03')?.verificacion).toBeNull()
  })
})

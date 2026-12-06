import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  addLeafToMilestone,
  currentMilestoneFile,
  findMilestoneFile,
  markLeafDoneInMilestone,
  prdExists,
  prdSections,
  readDesignNote,
  readMilestoneFiles,
  saveDesignNote,
  syncWbsIndex,
} from './store.ts'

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
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-02.md'),
    ['## Hito 2 — API', '', '- [ ] t01 — Endpoint de usuarios'].join('\n'),
    'utf8',
  )
}

describe('readMilestoneFiles', () => {
  test('lee un archivo por hito, ordenado, con número y título', () => {
    const root = tmpRoot()
    seedWbs(root)
    const { files, issues } = readMilestoneFiles(root)
    expect(issues).toEqual([])
    expect(files.map((f) => f.number)).toEqual([1, 2])
    expect(files[0]?.title).toBe('Fundaciones')
    expect(files[0]?.doc.milestones[0]?.leaves).toHaveLength(2)
  })

  test('ignora el índice y reporta archivos sin hito', () => {
    const root = tmpRoot()
    seedWbs(root)
    fs.writeFileSync(
      path.join(root, '.pair', 'wbs', 'index.md'),
      '# WBS — Índice\n',
      'utf8',
    )
    fs.writeFileSync(
      path.join(root, '.pair', 'wbs', 'hito-03.md'),
      'texto suelto sin heading de hito\n',
      'utf8',
    )
    const { files, issues } = readMilestoneFiles(root)
    expect(files.map((f) => f.number)).toEqual([1, 2])
    expect(issues.some((i) => i.message.includes('hito-03.md'))).toBe(true)
  })
})

describe('findMilestoneFile / currentMilestoneFile', () => {
  test('resuelve por número, hN y substring de título', () => {
    const root = tmpRoot()
    seedWbs(root)
    expect(findMilestoneFile(root, '2')?.title).toBe('API')
    expect(findMilestoneFile(root, 'h1')?.title).toBe('Fundaciones')
    expect(findMilestoneFile(root, 'api')?.number).toBe(2)
    expect(findMilestoneFile(root, 'nope')).toBeNull()
  })

  test('el hito actual es el primero con hojas pendientes', () => {
    const root = tmpRoot()
    seedWbs(root)
    expect(currentMilestoneFile(root)?.number).toBe(1)
    markLeafDoneInMilestone(root, 1, 't01')
    markLeafDoneInMilestone(root, 1, 't02')
    expect(currentMilestoneFile(root)?.number).toBe(2)
  })
})

describe('leaf mutations sync the index', () => {
  test('markLeafDoneInMilestone marca la hoja y actualiza el índice', () => {
    const root = tmpRoot()
    seedWbs(root)
    syncWbsIndex(root)
    const result = markLeafDoneInMilestone(root, 1, 't01')
    expect(result.ok).toBe(true)
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      'utf8',
    )
    expect(text).toContain('- [x] t01')
    const index = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'index.md'),
      'utf8',
    )
    expect(index).toContain('[ ] [Hito 1')
    expect(index).toContain('1/2')
  })

  test('addLeafToMilestone agrega hoja de una línea con id propio del archivo', () => {
    const root = tmpRoot()
    seedWbs(root)
    const result = addLeafToMilestone(root, 2, 'Endpoint de equipos')
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.id).toBe('t02')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-02.md'),
      'utf8',
    )
    expect(text).toContain('- [ ] t02 — Endpoint de equipos')
    // The check lives in the new leaf's design block, pending by design.
    expect(text).toContain('### t02 — Endpoint de equipos')
    expect(text).toContain('Check:')
  })

  test('addLeafToMilestone rechaza una hoja sin título y no escribe', () => {
    const root = tmpRoot()
    seedWbs(root)
    const before = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-02.md'),
      'utf8',
    )
    const result = addLeafToMilestone(root, 2, '  ')
    expect(result.ok).toBe(false)
    const after = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-02.md'),
      'utf8',
    )
    expect(after).toBe(before)
  })

  test('hoja inexistente o hito inexistente falla sin escribir', () => {
    const root = tmpRoot()
    seedWbs(root)
    expect(markLeafDoneInMilestone(root, 1, 't99').ok).toBe(false)
    expect(markLeafDoneInMilestone(root, 9, 't01').ok).toBe(false)
    expect(addLeafToMilestone(root, 9, 'x').ok).toBe(false)
  })
})

type Scope = { sesion: 'por_hito' | 'por_tarea'; leafId: string | null }
type Note = { ok: true } | { ok: false; error: string }
const porTarea = (leafId: string): Scope => ({ sesion: 'por_tarea', leafId })
const porHito: Scope = { sesion: 'por_hito', leafId: null }

function blk(id: string, check: string): string {
  return `### ${id} — Hoja ${id}\n\nCheck: ${check}`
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
  return saveDesignNote(root, 1, note, scope)
}

function rejectNote(root: string, note: string, scope: Scope): string {
  const before = hitoText(root)
  const r = saveNote(root, note, scope)
  expect(r.ok).toBe(false)
  expect(hitoText(root)).toBe(before)
  return r.ok ? '' : r.error
}

function blocksOf(root: string): { id: string; check: string | null }[] {
  return readMilestoneFiles(root).files[0]!.doc.milestones[0]!.designBlocks
}

describe('Nota de Diseño: merge por id y puerta de atomicidad', () => {
  test('escribe ## Diseño y readDesignNote lo devuelve', () => {
    const root = seedDesign()
    const r = saveNote(root, blk('t01', 'el ADR existe'), porTarea('t01'))
    expect(r.ok).toBe(true)
    expect(hitoText(root)).toContain('## Diseño')
    const { files } = readMilestoneFiles(root)
    expect(readDesignNote(files[0]!)).toContain('Check: el ADR existe')
  })

  test('mergea por id: guardar una hoja conserva el bloque de la otra', () => {
    const root = seedDesign()
    saveNote(root, blk('t01', 'v1'), porTarea('t01'))
    saveNote(root, blk('t02', 'v2'), porTarea('t02'))
    saveNote(root, blk('t01', 'v3'), porTarea('t01'))
    const got = blocksOf(root).map((b) => `${b.id}:${b.check}`)
    expect(got).toEqual(['t01:v3', 't02:v2'])
  })

  test('rechaza un bloque huérfano sin escribir nada', () => {
    const error = rejectNote(seedDesign(), blk('t09', 'x'), porTarea('t09'))
    expect(error).toContain('t09')
  })

  test('con por_hito toda hoja necesita su bloque con un Check:', () => {
    const error = rejectNote(seedDesign(), blk('t01', 'ok'), porHito)
    expect(error).toContain('t02')
    expect(error).toContain('/pair:change menor')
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
    expect(error).toContain('/pair:change menor')
  })

  test('rechaza un Check: que no entra en un renglón o quedó vacío', () => {
    const dos = '### t01 — Hoja t01\n\nCheck: los tests pasan\n  y el build'
    const error = rejectNote(seedDesign(), dos, porTarea('t01'))
    expect(error).toContain('t01')
    expect(error).toContain('no entra en un renglón')
    const vacío = '### t01 — Hoja t01\n\nCheck:\nlos tests pasan'
    expect(rejectNote(seedDesign(), vacío, porTarea('t01'))).toContain(
      'renglón',
    )
  })

  test('rechaza texto suelto fuera de los bloques', () => {
    const note = `Contratos: \`parseWbs(text)\`.\n\n${blk('t01', 'ok')}`
    const error = rejectNote(seedDesign(), note, porTarea('t01'))
    expect(error).toContain('fuera de los bloques')
  })

  test('una nota sin bloques ### tNN no es una nota de diseño', () => {
    expect(saveNote(seedDesign(), 'versión 1', porHito).ok).toBe(false)
  })

  test('rechaza notas con headings de nivel 2 (romperían ## Diseño)', () => {
    const note = '## Contratos\n\n- `parseWbs(text)`'
    expect(rejectNote(seedDesign(), note, porHito)).toContain('##')
  })

  test('el checklist del bloque no se parsea como hoja de la WBS', () => {
    const root = seedDesign()
    const note = `${blk('t01', 'ok')}\n\n- [ ] fake — inyectada`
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
      readMilestoneFiles(root).files[0]!.doc.milestones[0]!.designBlocks
    // The minor change stays open: its block has no Check: until /pair:design save.
    expect(blocks.find((b) => b.id === 't03')?.check).toBeNull()
  })
})

describe('PRD directory', () => {
  test('prdExists y prdSections leen .pair/prd/', () => {
    const root = tmpRoot()
    expect(prdExists(root)).toBe(false)
    fs.mkdirSync(path.join(root, '.pair', 'prd'), { recursive: true })
    expect(prdExists(root)).toBe(false)
    fs.writeFileSync(
      path.join(root, '.pair', 'prd', 'index.md'),
      '# PRD — Índice\n',
      'utf8',
    )
    fs.writeFileSync(
      path.join(root, '.pair', 'prd', '01-objetivo.md'),
      '# Objetivo\n',
      'utf8',
    )
    expect(prdExists(root)).toBe(true)
    expect(prdSections(root)).toEqual(['01-objetivo.md'])
  })
})

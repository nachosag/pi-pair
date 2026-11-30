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
      '- [ ] t01 — Elegir stack · la decisión queda escrita',
      '- [ ] t02 — Scaffold del repo · `bun test` corre verde',
    ].join('\n'),
    'utf8',
  )
  fs.writeFileSync(
    path.join(root, '.pair', 'wbs', 'hito-02.md'),
    [
      '## Hito 2 — API',
      '',
      '- [ ] t01 — Endpoint de usuarios · GET /usuarios responde 200',
    ].join('\n'),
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
    const result = addLeafToMilestone(
      root,
      2,
      'Endpoint de equipos',
      'GET /equipos responde 200',
    )
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.id).toBe('t02')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-02.md'),
      'utf8',
    )
    expect(text).toContain(
      '- [ ] t02 — Endpoint de equipos · GET /equipos responde 200',
    )
  })

  test('addLeafToMilestone rechaza una hoja sin check y no escribe', () => {
    const root = tmpRoot()
    seedWbs(root)
    const before = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-02.md'),
      'utf8',
    )
    const result = addLeafToMilestone(root, 2, 'Sin check', '  ')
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
    expect(addLeafToMilestone(root, 9, 'x', 'y').ok).toBe(false)
  })
})

describe('design note lives inside the milestone file', () => {
  test('saveDesignNote agrega sección ## Diseño y readDesignNote la devuelve', () => {
    const root = tmpRoot()
    seedWbs(root)
    saveDesignNote(root, 1, 'Contratos: `parseWbs(text)`.')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      'utf8',
    )
    expect(text).toContain('## Diseño')
    expect(text).toContain('Contratos: `parseWbs(text)`.')
    const { files } = readMilestoneFiles(root)
    expect(readDesignNote(files[0]!)).toBe('Contratos: `parseWbs(text)`.')
  })

  test('rechaza notas con headings de nivel 2 (romperían la sección ## Diseño)', () => {
    const root = tmpRoot()
    seedWbs(root)
    const result = saveDesignNote(root, 1, '## Contratos\n\n- `parseWbs(text)`')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('##')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      'utf8',
    )
    expect(text).not.toContain('## Contratos')
  })

  test('el checklist dentro de la nota no se parsea como tareas de la WBS', () => {
    const root = tmpRoot()
    seedWbs(root)
    saveDesignNote(root, 1, 'Ideas sueltas:\n\n- [ ] fake — tarea inyectada')
    const { files } = readMilestoneFiles(root)
    const leaves = files[0]!.doc.milestones[0]!.leaves
    expect(leaves.map((l) => l.title)).not.toContain('fake — tarea inyectada')
    expect(leaves).toHaveLength(2)
  })

  test('agregar una hoja tras guardar nota no la pone dentro de ## Diseño', () => {
    const root = tmpRoot()
    seedWbs(root)
    // Nota con checklist inyectado: antes hacía que addLeaf insertara
    // debajo de ## Diseño y el próximo save borrara la hoja.
    saveDesignNote(root, 1, 'Ideas:\n\n- [ ] fake — tarea inyectada')
    addLeafToMilestone(root, 1, 'Hoja nueva', 'el check corre')
    saveDesignNote(root, 1, 'Nota v2')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      'utf8',
    )
    expect(text).toContain('- [ ] t03 — Hoja nueva')
    expect(text).toContain('Nota v2')
  })

  test('una segunda nota reemplaza la anterior sin duplicar', () => {
    const root = tmpRoot()
    seedWbs(root)
    saveDesignNote(root, 1, 'versión 1')
    saveDesignNote(root, 1, 'versión 2')
    const text = fs.readFileSync(
      path.join(root, '.pair', 'wbs', 'hito-01.md'),
      'utf8',
    )
    expect(text.match(/## Diseño/gu)).toHaveLength(1)
    expect(text).not.toContain('versión 1')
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

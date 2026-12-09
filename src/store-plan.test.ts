import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import type { MilestoneFile } from './store.ts'

import { planRange, readMilestoneFiles, readPlanNote } from './store.ts'

/**
 * La lectura del plan del hito, incluida la del formato viejo (`## Diseño` +
 * `Check:`): los bloques los escribe el agente en el archivo, así que lo que
 * queda del storage es leer lo que el archivo tiene.
 */

const PLAN = [
  '## Hito 1 — Fundaciones',
  '',
  '- [ ] t01 — Elegir stack',
  '',
  '## Plan',
  '',
  '### t01 — Elegir stack',
  '',
  'Idea: la idea elegida.',
  'Verificación: el ADR existe',
].join('\n')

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

function tmpRoot(text: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-store-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), text, 'utf8')
  return root
}

function milestone(root: string): MilestoneFile {
  return readMilestoneFiles(root).files[0]!
}

describe('readPlanNote: la sección de plan del archivo', () => {
  test('devuelve el cuerpo de ## Plan tal como está escrito', () => {
    const root = tmpRoot(PLAN)
    try {
      expect(readPlanNote(milestone(root))).toContain(
        'Verificación: el ADR existe',
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('sin sección de plan devuelve null', () => {
    const root = tmpRoot(['## Hito 1 — Base', '', '- [ ] t01 — CI'].join('\n'))
    try {
      expect(readPlanNote(milestone(root))).toBeNull()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('el formato viejo se sigue leyendo', () => {
  test('## Diseño con Check: se lee como el plan del hito', () => {
    const root = tmpRoot(LEGACY)
    try {
      const blocks = milestone(root).doc.milestones[0]!.planBlocks
      expect(blocks.map((b) => `${b.id}:${b.verificacion}`)).toEqual([
        't01:el ADR existe',
        't02:el workflow corre',
      ])
      expect(readPlanNote(milestone(root))).toContain('Check: el ADR existe')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('el detalle viejo no se convierte en ítem del Desvío:', () => {
    const root = tmpRoot(LEGACY)
    try {
      const block = milestone(root).doc.milestones[0]!.planBlocks.find(
        (b) => b.id === 't01',
      )
      expect(block?.desvio).toEqual([])
      expect(block?.detail).toBe('Contratos: `parseWbs(text)` devuelve el doc.')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('planRange: los bordes de la sección', () => {
  test('planRange encuentra ## Plan y, sin sección, devuelve [-1, -1]', () => {
    const lines = PLAN.split('\n')
    const [at, end] = planRange(lines)
    expect(lines[at]).toBe('## Plan')
    expect(end).toBe(lines.length)
    expect(planRange(['## Hito 1 — Base', '', '- [ ] t01 — CI'])).toEqual([
      -1, -1,
    ])
  })
})

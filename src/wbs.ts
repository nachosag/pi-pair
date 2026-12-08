/**
 * WBS markdown envelope for Pair.
 *
 * Pair imposes no rigid template for WBS _content_ (workflow.md: "no existen
 * plantillas rígidas"), but the harness must read state: milestones are level-2
 * headings starting with "Hito", deeper headings are sub-milestones, and atomic
 * leaves are one-line checklist items (`- [ ] tNN — título`). The verificación
 * is not on the leaf: it lives in the leaf's plan block under `## Plan` (see
 * ./wbs-design.ts), with the idea, the motive, the decisions and the free
 * detail. Everything else is preserved verbatim.
 *
 * Parsing stays lenient with the previous `título · verificación` format, with
 * legacy indented detail and with the old `## Diseño` + `Check:` section, so
 * existing `.pair/wbs/` files keep reading; the first two are flagged here and
 * warned by the format gate, and `## Plan` wins when both sections exist. None
 * of it is ever rejected.
 */

import type { WbsPlanBlock } from './wbs-design.ts'

import { withPendingPlanBlock } from './wbs-add.ts'
import {
  LEAF_ID,
  PLAN_SECTION_HEADING,
  SECTION_HEADING,
  normalizeLeafId,
  readPlan,
  stripPlanSection,
} from './wbs-design.ts'

export interface WbsLeaf {
  id: string | null
  title: string
  /** Legacy `título · check` value; only kept so old files still read. */
  check: string | null
  /** True when the line still uses the legacy ` · ` separator. */
  legacyFormat: boolean
  done: boolean
  /** Legacy detail indented under the leaf; no longer read, only warned. */
  hasDetail: boolean
  lineIndex: number
}

export interface WbsMilestone {
  number: number | null
  title: string
  startLine: number
  endLine: number // exclusive
  leaves: WbsLeaf[]
  planBlocks: WbsPlanBlock[]
  /** Text under `## Plan` outside every block: warned, never loaded. */
  loosePlanText: string
}

export interface WbsDoc {
  milestones: WbsMilestone[]
  idlessLeaves: number
}

const MILESTONE_HEADING = /^##\s+Hito\b(.*)$/u
const LEAF_ITEM = /^(\s*)-\s*\[([ xX])\]\s*(.*)$/u
const INDENTED = /^\s{2,}\S/u
/**
 * Legacy title/check separator. The title may not contain it, so the first one
 * splits.
 */
const LEAF_SEAM = /\s*·\s*/u

function parseLeaf(
  rest: string,
  lineIndex: number,
  done: boolean,
  hasDetail: boolean,
): WbsLeaf {
  const idMatch = rest.match(LEAF_ID)
  const id = idMatch ? normalizeLeafId(idMatch[1] ?? '') : null
  const body = idMatch ? (idMatch[2] ?? '') : rest
  const seam = LEAF_SEAM.exec(body)
  const base = { id, done, hasDetail, lineIndex }
  if (!seam) {
    return { ...base, title: body.trim(), check: null, legacyFormat: false }
  }
  const check = body.slice(seam.index + seam[0].length).trim()
  return {
    ...base,
    title: body.slice(0, seam.index).trim(),
    check: check === '' ? null : check,
    legacyFormat: true,
  }
}

export function parseWbs(text: string): WbsDoc {
  const lines = text.split('\n')
  const milestones: WbsMilestone[] = []
  let idlessLeaves = 0
  let current: WbsMilestone | null = null
  // The plan section lives inside the milestone file but is free text:
  // checklist syntax inside it is NOT WBS state, only plan blocks are read.
  let inPlan = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (PLAN_SECTION_HEADING.test(line)) {
      inPlan = true
      continue
    }
    if (inPlan) {
      if (!SECTION_HEADING.test(line)) continue
      inPlan = false
    }
    const heading = line.match(MILESTONE_HEADING)
    if (heading) {
      if (current) current.endLine = i
      const rawTitle = (heading[1] ?? '').trim()
      const numMatch = rawTitle.match(/^(\d+)\s*(?:[—–:]\s*)?(.*)$/u)
      current = {
        number: numMatch ? Number(numMatch[1]) : null,
        title: numMatch ? (numMatch[2] ?? '').trim() || rawTitle : rawTitle,
        startLine: i,
        endLine: lines.length,
        leaves: [],
        planBlocks: [],
        loosePlanText: '',
      }
      milestones.push(current)
      continue
    }
    const leaf = line.match(LEAF_ITEM)
    if (leaf && current) {
      const parsed = parseLeaf(
        (leaf[3] ?? '').trim(),
        i,
        (leaf[2] ?? ' ') !== ' ',
        INDENTED.test(lines[i + 1] ?? ''),
      )
      if (parsed.id === null) idlessLeaves++
      current.leaves.push(parsed)
    }
    // Sub-milestone headings and free text are preserved in the raw lines;
    // only execution state (leaves and plan blocks) is structured.
  }
  for (const milestone of milestones) {
    const plan = readPlan(lines, milestone.startLine, milestone.endLine)
    if (!plan) continue
    milestone.planBlocks = plan.blocks
    milestone.loosePlanText = plan.loosePlanText
  }
  return { milestones, idlessLeaves }
}

/**
 * The milestone prose without its leaves, their legacy detail or the plan note:
 * what /pair:arrancar shows as the milestone context. This is the only place a
 * milestone carries prose, so it is read whole and once.
 */
export function milestoneContext(text: string): string {
  const kept: string[] = []
  let inLeafBlock = false
  for (const line of stripPlanSection(text).split('\n')) {
    if (LEAF_ITEM.test(line)) {
      inLeafBlock = true
      continue
    }
    if (inLeafBlock) {
      if (line.trim() === '' || INDENTED.test(line)) continue
      inLeafBlock = false
    }
    if (MILESTONE_HEADING.test(line)) continue
    kept.push(line)
  }
  return kept
    .join('\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .trim()
}

export function milestoneIsDone(m: WbsMilestone): boolean {
  return m.leaves.length > 0 && m.leaves.every((l) => l.done)
}

export function pendingLeaves(m: WbsMilestone): WbsLeaf[] {
  return m.leaves.filter((l) => !l.done)
}

export function nextLeafId(text: string): string {
  let max = 0
  for (const line of text.split('\n')) {
    const match = line.match(LEAF_ITEM)
    if (!match) continue
    const id = ((match[3] ?? '').trim().match(/^t(\d+)\b/u) ?? [])[1]
    if (id !== undefined) max = Math.max(max, Number(id))
  }
  return normalizeLeafId(String(max + 1))
}

/** Flip a leaf's checkbox from pending to completed. */
export function markLeafDone(
  text: string,
  id: string,
): { ok: true; text: string } | { ok: false; error: string } {
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const leaf = line.match(LEAF_ITEM)
    if (!leaf) continue
    const parsed = parseLeaf(
      (leaf[3] ?? '').trim(),
      i,
      (leaf[2] ?? ' ') !== ' ',
      false,
    )
    if (parsed.id !== id) continue
    if (parsed.done)
      return { ok: false, error: `La hoja ${id} ya estaba completada.` }
    lines[i] = line.replace(/\[([ xX])\]/u, '[x]')
    return { ok: true, text: lines.join('\n') }
  }
  return { ok: false, error: `No encontré la hoja ${id} en la WBS.` }
}

/** Append a one-line leaf under a milestone and open its pending plan block. */
export function addLeaf(
  text: string,
  milestoneNumber: number,
  title: string,
): { ok: true; text: string; id: string } | { ok: false; error: string } {
  const doc = parseWbs(text)
  const milestone = doc.milestones.find((m) => m.number === milestoneNumber)
  if (!milestone)
    return {
      ok: false,
      error: `No encontré el Hito ${milestoneNumber} en la WBS.`,
    }
  const cleanTitle = title.replaceAll(/\s+/gu, ' ').trim()
  if (cleanTitle === '') {
    return { ok: false, error: 'La hoja necesita un título.' }
  }
  if (LEAF_SEAM.test(cleanTitle)) {
    return {
      ok: false,
      error: 'El título no puede contener el separador " · ".',
    }
  }
  const id = nextLeafId(text)
  const insertAt = Math.max(
    milestone.startLine + 1,
    ...milestone.leaves.map((l) => l.lineIndex + 1),
  )
  const lines = text.split('\n')
  lines.splice(insertAt, 0, `- [ ] ${id} — ${cleanTitle}`)
  // The new leaf line shifts everything below it, the milestone end included.
  const range = {
    startLine: milestone.startLine,
    endLine: milestone.endLine + 1,
  }
  const out = withPendingPlanBlock(lines, range, id, cleanTitle).join('\n')
  return { ok: true, text: out, id }
}

/**
 * First milestone that still has pending leaves, for /pair:arrancar without
 * args.
 */
export function currentMilestone(doc: WbsDoc): WbsMilestone | null {
  return doc.milestones.find((m) => !milestoneIsDone(m)) ?? null
}

export function findLeafById(
  doc: WbsDoc,
  id: string,
): { milestone: WbsMilestone; leaf: WbsLeaf } | null {
  for (const milestone of doc.milestones) {
    const leaf = milestone.leaves.find((l) => l.id === id)
    if (leaf) return { milestone, leaf }
  }
  return null
}

// The plan API lives in ./wbs-design.ts; re-exported so callers keep a single
// envelope import (`from './wbs.ts'`), as /pair:plan, /pair:arrancar and
// /pair:tarea already do.
export {
  leafHasVerificacion,
  leafVerificacion,
  planBlockOf,
  stripPlanSection,
} from './wbs-design.ts'
export type { WbsPlanBlock }

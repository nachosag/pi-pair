/**
 * The `## Diseño` section of a milestone file: one `### tNN — título` block per
 * leaf, with its one-line `Check:` and the free technical detail.
 *
 * It is the only place a leaf's design lives: the leaf line says what to do and
 * nothing else. Anything under `## Diseño` that is not a `### tNN` block is
 * loose text — it is detected so the harness can warn about it, and it is never
 * loaded as design.
 *
 * This module imports types only from ./wbs.ts, so the envelope can depend on
 * the design parsing without an import cycle.
 */

import type { WbsDoc } from './wbs.ts'

/** One `### tNN — título` block of the milestone's `## Diseño` section. */
export interface WbsDesignBlock {
  /** Only `### tNN` headings open a block, so the id is never missing. */
  id: string
  title: string
  /** The first `Check:` line: the leaf's done / not-done rule. */
  check: string | null
  /** Free technical detail: contracts, edge cases, boundaries. */
  detail: string
  lineIndex: number
}

export const DESIGN_HEADING = /^##\s+Diseño\b/u
export const SECTION_HEADING = /^##\s+/u
const BLOCK_HEADING = /^###\s+(.*)$/u
const CHECK_LINE = /^\s*Check:\s*(.*)$/u
/**
 * What a rendered block carries when its leaf has no check yet. It is a
 * placeholder, never a check: the parser reads it back as a missing check, so a
 * note repeating it cannot pass the atomicity gate (./store-design.ts).
 */
export const MISSING_CHECK = '(falta)'
/** Leaf id and its optional separator: `tNN`, `tNN — título`, `tNN - título`. */
export const LEAF_ID = /^t(\d+)\b\s*(?:[—–-]\s*)?(.*)$/u

/** `t3` → `t03`: leaf ids are compared and printed zero-padded. */
export function normalizeLeafId(raw: string): string {
  return `t${String(Number(raw)).padStart(2, '0')}`
}

/**
 * One `## Diseño` section: its `### tNN` blocks plus any text sitting outside a
 * block (kept only so the format gate can warn about it).
 */
export function parseDesignSection(
  lines: string[],
  startLine: number,
): { blocks: WbsDesignBlock[]; looseDesignText: string } {
  const blocks: WbsDesignBlock[] = []
  const loose: string[] = []
  let block: WbsDesignBlock | null = null
  let sawCheck = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const heading = line.match(BLOCK_HEADING)
    if (heading) {
      const rest = (heading[1] ?? '').trim()
      const idMatch = rest.match(LEAF_ID)
      if (!idMatch) {
        // `## Diseño` is blocks per leaf and nothing else: any other heading is
        // free text, and free text there is warned.
        block = null
        loose.push(line)
        continue
      }
      block = {
        id: normalizeLeafId(idMatch[1] ?? ''),
        title: (idMatch[2] ?? '').trim(),
        check: null,
        detail: '',
        lineIndex: startLine + i,
      }
      blocks.push(block)
      sawCheck = false
      continue
    }
    if (!block) {
      if (line.trim() !== '') loose.push(line)
      continue
    }
    const check = line.match(CHECK_LINE)
    if (check && !sawCheck) {
      const value = (check[1] ?? '').trim()
      block.check = value === '' || value === MISSING_CHECK ? null : value
      sawCheck = true
      continue
    }
    block.detail = block.detail === '' ? line : `${block.detail}\n${line}`
  }
  for (const b of blocks) b.detail = b.detail.trim()
  const looseDesignText = loose
    .join('\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .trim()
  return { blocks, looseDesignText }
}

/** The `## Diseño` section inside a window of the file lines. */
export interface DesignSection {
  /** Index of the `## Diseño` heading line. */
  headingLine: number
  /** First line after the section, exclusive: the next `##` heading or `end`. */
  endLine: number
}

/**
 * The `## Diseño` section inside `lines[from, end)`: its heading line and where
 * it ends (exclusive). `null` when that window has no such heading.
 *
 * This is the only scan of the section. The design parser, the storage envelope
 * (./store.ts) and the hot leaf edits (./wbs-add.ts) all call it, so the three
 * agree on the boundary: the section runs from its heading to the next level-2
 * heading, or to the end of the window.
 */
export function designSectionIn(
  lines: string[],
  from = 0,
  end = lines.length,
): DesignSection | null {
  const stop = Math.min(end, lines.length)
  let headingLine = -1
  for (let i = from; i < stop; i++) {
    if (DESIGN_HEADING.test(lines[i] ?? '')) {
      headingLine = i
      break
    }
  }
  if (headingLine === -1) return null
  let endLine = headingLine + 1
  while (endLine < stop && !SECTION_HEADING.test(lines[endLine] ?? ''))
    endLine++
  return { headingLine, endLine }
}

/** The `## Diseño` section of one milestone, read from its own line range. */
export function readDesign(
  lines: string[],
  startLine: number,
  endLine: number,
): { blocks: WbsDesignBlock[]; looseDesignText: string } | null {
  const section = designSectionIn(lines, startLine, endLine)
  if (section === null) return null
  const from = section.headingLine + 1
  return parseDesignSection(lines.slice(from, section.endLine), from)
}

/**
 * Milestone text without the `## Diseño` section (the design is passed
 * separately, so including it in the slice would duplicate it).
 */
export function stripDesignSection(text: string): string {
  const kept: string[] = []
  let inDesign = false
  for (const line of text.split('\n')) {
    if (DESIGN_HEADING.test(line)) {
      inDesign = true
      continue
    }
    if (inDesign) {
      if (SECTION_HEADING.test(line)) inDesign = false
      else continue
    }
    kept.push(line)
  }
  return kept
    .join('\n')
    .replace(/\n{3,}$/u, '\n')
    .trim()
}

/**
 * The `## Diseño` block of one leaf, if the milestone file has it.
 *
 * Leaf ids repeat across milestones (one file may hold several), so the block
 * is looked up only in the milestone that owns the leaf: a homonym block in
 * another milestone is not this leaf's design. The owning milestone is the
 * first that has the leaf, the same order ./wbs.ts `findLeafById` uses.
 */
export function designBlockOf(
  doc: WbsDoc,
  leafId: string,
): WbsDesignBlock | null {
  for (const milestone of doc.milestones) {
    if (!milestone.leaves.some((l) => l.id === leafId)) continue
    return milestone.designBlocks.find((b) => b.id === leafId) ?? null
  }
  return null
}

/** The leaf's one-line check, read from its design block. */
export function leafCheck(doc: WbsDoc, leafId: string): string | null {
  return designBlockOf(doc, leafId)?.check ?? null
}

/**
 * Whether a block can be used as the leaf's contract: it needs its real
 * one-line check. A missing check reads as `null` in the block, never as the
 * placeholder, so every caller that refuses an undesigned leaf shares this one
 * rule.
 */
export function blockHasCheck(
  block: WbsDesignBlock | null,
): block is WbsDesignBlock & { check: string } {
  return block !== null && block.check !== null
}

/** Whether the leaf has its check, i.e. whether it can be worked and closed. */
export function leafHasCheck(doc: WbsDoc, leafId: string): boolean {
  return blockHasCheck(designBlockOf(doc, leafId))
}

/**
 * One `### tNN` block as text, for the note, `## Diseño` and the messages: the
 * single renderer, so a leaf without a check is always written the same way —
 * the `(falta)` placeholder, which reads back as a missing check.
 */
export function renderDesignBlock(block: WbsDesignBlock): string {
  return [
    `### ${block.id} — ${block.title}`,
    '',
    `Check: ${block.check ?? MISSING_CHECK}`,
    ...(block.detail === '' ? [] : ['', block.detail]),
  ].join('\n')
}

/**
 * Hot edits to a milestone file: `/pair:wbs add "Título"` adds the one-line
 * leaf (`- [ ] tNN — título`) and opens its `### tNN — título` design block
 * under `## Diseño` with no check: the `Check: (falta)` placeholder.
 *
 * The placeholder is deliberate. It is pending work, not a check: the design
 * gate (./store-design.ts) rejects it and this leaf cannot be worked or closed
 * until a real one-line check is written with `/pair:design save` — exactly
 * what workflow.md asks of a leaf added in Fase 2.
 *
 * It reads the design section scan and the block renderer from ./wbs-design.ts
 * and nothing else, so the envelope (./wbs.ts) can depend on it without an
 * import cycle.
 */

import type { DesignSection } from './wbs-design.ts'

import { designSectionIn, renderDesignBlock } from './wbs-design.ts'

/** A milestone's own line range in its file, end exclusive. */
export interface DesignRange {
  startLine: number
  endLine: number
}

/** Insert position inside the section: before its trailing blank lines. */
function sectionInsertAt(lines: string[], section: DesignSection): number {
  let at = section.endLine
  while (at > section.headingLine + 1 && (lines[at - 1] ?? '').trim() === '')
    at--
  return at
}

/** The file lines with the milestone's last content line. */
function lastContentLine(lines: string[], range: DesignRange): number {
  const end = Math.min(range.endLine, lines.length)
  let last = range.startLine
  for (let i = range.startLine; i < end; i++) {
    if ((lines[i] ?? '').trim() !== '') last = i
  }
  return last
}

/**
 * The file lines with `### id — title` (no check yet: the `Check: (falta)`
 * placeholder) appended to the milestone's `## Diseño` section, creating the
 * section when it does not exist yet.
 */
export function withPendingDesignBlock(
  lines: string[],
  range: DesignRange,
  id: string,
  title: string,
): string[] {
  // The pending block is a rendered block with no check: the placeholder says so
  // and the design gate keeps the leaf closed until a real Check: is saved.
  const block = renderDesignBlock({
    id,
    title,
    check: null,
    detail: '',
    lineIndex: 0,
  }).split('\n')
  const out = [...lines]
  const section = designSectionIn(
    out,
    range.startLine,
    Math.min(range.endLine, out.length),
  )
  if (section === null) {
    out.splice(
      lastContentLine(out, range) + 1,
      0,
      '',
      '## Diseño',
      '',
      ...block,
    )
    return out
  }
  out.splice(sectionInsertAt(out, section), 0, '', ...block)
  return out
}

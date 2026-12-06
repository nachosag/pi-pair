/**
 * Hot edits to a milestone file: a minor change (`/pair:change menor "Título"`)
 * adds the one-line leaf (`- [ ] tNN — título`) and opens its `### tNN —
 * título` design block under `## Diseño` with an empty `Check:`.
 *
 * The empty `Check:` is deliberate. It is pending work, not a check: the design
 * gate (./store-design.ts) rejects a note that leaves it empty and this leaf
 * cannot be worked or closed until a real one-line check is written with
 * `/pair:design save` — exactly what workflow.md asks of a minor change.
 *
 * It reads the section headings from ./wbs-design.ts and nothing else, so the
 * envelope (./wbs.ts) can depend on it without an import cycle.
 */

import { DESIGN_HEADING, SECTION_HEADING } from './wbs-design.ts'

/** A milestone's own line range in its file, end exclusive. */
export interface DesignRange {
  startLine: number
  endLine: number
}

function designHeadingAt(lines: string[], range: DesignRange): number {
  const end = Math.min(range.endLine, lines.length)
  for (let i = range.startLine; i < end; i++) {
    if (DESIGN_HEADING.test(lines[i] ?? '')) return i
  }
  return -1
}

/** The file lines with the milestone's last blank line before `at` trimmed. */
function sectionInsertAt(lines: string[], at: number): number {
  let end = at + 1
  while (end < lines.length && !SECTION_HEADING.test(lines[end] ?? '')) end++
  // Before the section's trailing blank lines, so spacing stays regular.
  while (end > at + 1 && (lines[end - 1] ?? '').trim() === '') end--
  return end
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
 * The file lines with `### id — title` (empty `Check:`) appended to the
 * milestone's `## Diseño` section, creating the section when it does not exist
 * yet.
 */
export function withPendingDesignBlock(
  lines: string[],
  range: DesignRange,
  id: string,
  title: string,
): string[] {
  const block = [`### ${id} — ${title}`, '', 'Check:']
  const out = [...lines]
  const at = designHeadingAt(out, range)
  if (at === -1) {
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
  out.splice(sectionInsertAt(out, at), 0, '', ...block)
  return out
}

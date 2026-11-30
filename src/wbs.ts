/**
 * WBS markdown envelope for Pair.
 *
 * Pair imposes no rigid template for WBS _content_ (workflow.md: "no existen
 * plantillas rígidas"), but the harness must read state: milestones are level-2
 * headings starting with "Hito", sub-milestones are deeper headings, and atomic
 * leaves are checklist items with an id (`- [ ] t01 — Title`). Everything else
 * is free-form text and preserved verbatim.
 */

export interface WbsLeaf {
  id: string | null
  title: string
  /** One line answering done / not done. Null is an error, not a style choice. */
  check: string | null
  done: boolean
  /** Legacy free detail indented under the leaf; no longer read, only warned. */
  hasDetail: boolean
  lineIndex: number
}

export interface WbsMilestone {
  number: number | null
  title: string
  startLine: number
  endLine: number // exclusive
  leaves: WbsLeaf[]
}

export interface WbsDoc {
  milestones: WbsMilestone[]
  idlessLeaves: number
}

const MILESTONE_HEADING = /^##\s+Hito\b(.*)$/u
const DESIGN_HEADING = /^##\s+Diseño\b/u
const LEAF_ITEM = /^(\s*)-\s*\[([ xX])\]\s*(.*)$/u
const INDENTED = /^\s{2,}\S/u
/** Title/check separator. The title may not contain it, so the first one splits. */
const LEAF_SEAM = /\s*·\s*/u

function parseLeaf(
  rest: string,
  lineIndex: number,
  done: boolean,
  hasDetail: boolean,
): WbsLeaf {
  const idMatch = rest.match(/^t(\d+)\b\s*(?:[—–-]\s*)?(.*)$/u)
  const id = idMatch ? `t${String(Number(idMatch[1])).padStart(2, '0')}` : null
  const body = idMatch ? (idMatch[2] ?? '') : rest
  const seam = LEAF_SEAM.exec(body)
  if (!seam) {
    return { id, title: body.trim(), check: null, done, hasDetail, lineIndex }
  }
  const check = body.slice(seam.index + seam[0].length).trim()
  return {
    id,
    title: body.slice(0, seam.index).trim(),
    check: check === '' ? null : check,
    done,
    hasDetail,
    lineIndex,
  }
}

export function parseWbs(text: string): WbsDoc {
  const lines = text.split('\n')
  const milestones: WbsMilestone[] = []
  let idlessLeaves = 0
  let current: WbsMilestone | null = null
  // The milestone design note (## Diseño) lives inside the milestone file but
  // is free text: checklist syntax inside it is NOT WBS state.
  let inDesign = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (DESIGN_HEADING.test(line)) {
      inDesign = true
      continue
    }
    if (inDesign) {
      if (/^##\s+/u.test(line)) inDesign = false
      else continue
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
      }
      milestones.push(current)
      continue
    }
    const leaf = line.match(LEAF_ITEM)
    if (leaf && current) {
      let hasDetail = false
      for (let j = i + 1; j < lines.length; j++) {
        if (!INDENTED.test(lines[j] ?? '')) break
        hasDetail = true
      }
      const parsed = parseLeaf(
        (leaf[3] ?? '').trim(),
        i,
        (leaf[2] ?? ' ') !== ' ',
        hasDetail,
      )
      if (parsed.id === null) idlessLeaves++
      current.leaves.push(parsed)
    }
    // Sub-milestone headings and free text are preserved in the raw lines;
    // only execution state (leaves) is structured.
  }
  return { milestones, idlessLeaves }
}

/**
 * Milestone text without the `## Diseño` section (the note is passed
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
      if (/^##\s+/u.test(line)) inDesign = false
      else continue
    }
    kept.push(line)
  }
  return kept
    .join('\n')
    .replace(/\n{3,}$/u, '\n')
    .trim()
}

export function milestoneIsDone(m: WbsMilestone): boolean {
  return m.leaves.length > 0 && m.leaves.every((l) => l.done)
}

export function pendingLeaves(m: WbsMilestone): WbsLeaf[] {
  return m.leaves.filter((l) => !l.done)
}

/**
 * The milestone prose without its leaves, their legacy detail or the design
 * note: what /pair:start shows as the milestone context. This is the only place
 * a milestone carries prose, so it is read whole and once.
 */
export function milestoneContext(text: string): string {
  const kept: string[] = []
  let inLeafBlock = false
  for (const line of stripDesignSection(text).split('\n')) {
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

export function nextLeafId(text: string): string {
  let max = 0
  for (const line of text.split('\n')) {
    const match = line.match(LEAF_ITEM)
    if (!match) continue
    const id = ((match[3] ?? '').trim().match(/^t(\d+)\b/u) ?? [])[1]
    if (id !== undefined) max = Math.max(max, Number(id))
  }
  return `t${String(max + 1).padStart(2, '0')}`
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
    const rest = (leaf[3] ?? '').trim()
    const wasDone = (leaf[2] ?? ' ') !== ' '
    const parsed = parseLeaf(rest, i, wasDone, false)
    if (parsed.id !== id) continue
    if (parsed.done)
      return { ok: false, error: `La hoja ${id} ya estaba completada.` }
    lines[i] = line.replace(/\[([ xX])\]/u, '[x]')
    return { ok: true, text: lines.join('\n') }
  }
  return { ok: false, error: `No encontré la hoja ${id} en la WBS.` }
}

/** Append a one-line leaf under a milestone, after its last leaf. */
export function addLeaf(
  text: string,
  milestoneNumber: number,
  title: string,
  check: string,
): { ok: true; text: string; id: string } | { ok: false; error: string } {
  const doc = parseWbs(text)
  const milestone = doc.milestones.find((m) => m.number === milestoneNumber)
  if (!milestone)
    return {
      ok: false,
      error: `No encontré el Hito ${milestoneNumber} en la WBS.`,
    }
  const cleanTitle = title.replaceAll(/\s+/gu, ' ').trim()
  const cleanCheck = check.replaceAll(/\s+/gu, ' ').trim()
  if (cleanTitle === '') {
    return { ok: false, error: 'La hoja necesita un título.' }
  }
  if (LEAF_SEAM.test(cleanTitle)) {
    return {
      ok: false,
      error:
        'El título no puede contener el separador " · ": separa el título del check.',
    }
  }
  if (cleanCheck === '') {
    return {
      ok: false,
      error:
        "La hoja necesita su check: el formato es '- [ ] tNN — título · check'.",
    }
  }
  const id = nextLeafId(text)
  const lines = text.split('\n')
  let insertAt = milestone.startLine + 1
  for (const leaf of milestone.leaves) {
    insertAt = Math.max(insertAt, leaf.lineIndex + 1)
  }
  lines.splice(insertAt, 0, `- [ ] ${id} — ${cleanTitle} · ${cleanCheck}`)
  return { ok: true, text: lines.join('\n'), id }
}

/** First milestone that still has pending leaves, for /pair:start without args. */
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

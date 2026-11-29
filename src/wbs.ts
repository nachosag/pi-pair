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
  done: boolean
  lineIndex: number
}

export interface WbsMilestone {
  number: number | null
  title: string
  startLine: number
  endLine: number // exclusive
  leaves: WbsLeaf[]
}

export interface WbsIssue {
  kind: 'error' | 'warning'
  message: string
}

export interface WbsDoc {
  milestones: WbsMilestone[]
  idlessLeaves: number
}

const MILESTONE_HEADING = /^##\s+Hito\b(.*)$/u
const DESIGN_HEADING = /^##\s+Diseño\b/u
const LEAF_ITEM = /^(\s*)-\s*\[([ xX])\]\s*(.*)$/u

function parseLeaf(rest: string, lineIndex: number, done: boolean): WbsLeaf {
  const idMatch = rest.match(/^t(\d+)\b\s*(?:[—–-]\s*)?(.*)$/u)
  if (idMatch) {
    const n = Number(idMatch[1])
    return {
      id: `t${String(n).padStart(2, '0')}`,
      title: idMatch[2] ?? '',
      done,
      lineIndex,
    }
  }
  return { id: null, title: rest, done, lineIndex }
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
      const parsed = parseLeaf(
        (leaf[3] ?? '').trim(),
        i,
        (leaf[2] ?? ' ') !== ' ',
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

export function validateWbs(doc: WbsDoc): WbsIssue[] {
  const issues: WbsIssue[] = []
  if (doc.milestones.length === 0) {
    issues.push({
      kind: 'error',
      message: "La WBS no tiene hitos (secciones '## Hito ...').",
    })
  }
  for (const m of doc.milestones) {
    if (m.leaves.length === 0) {
      issues.push({
        kind: 'error',
        message: `El hito "${m.title}" no tiene tareas atómicas (hojas). Un hito solo se cierra cuando todas sus hojas están completas, así que necesita al menos una: la WBS es incremental, así que creá el archivo del hito recién cuando lo desgloses.`,
      })
    }
    for (const leaf of m.leaves) {
      if (leaf.title.trim() === '') {
        issues.push({
          kind: 'error',
          message: `Hoja sin título en el hito "${m.title}" (línea ${leaf.lineIndex + 1}).`,
        })
      }
      if (leaf.id === null) {
        issues.push({
          kind: 'warning',
          message: `Hoja sin ID en el hito "${m.title}" (línea ${leaf.lineIndex + 1}); se auto-asigna al agregar una tarea.`,
        })
      }
    }
  }
  return issues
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
    const parsed = parseLeaf(rest, i, wasDone)
    if (parsed.id !== id) continue
    if (parsed.done)
      return { ok: false, error: `La hoja ${id} ya estaba completada.` }
    lines[i] = line.replace(/\[([ xX])\]/u, '[x]')
    return { ok: true, text: lines.join('\n') }
  }
  return { ok: false, error: `No encontré la hoja ${id} en la WBS.` }
}

/** Append a leaf under a milestone, after its last leaf (or at its section end). */
export function addLeaf(
  text: string,
  milestoneNumber: number,
  title: string,
  detail?: string,
): { ok: true; text: string; id: string } | { ok: false; error: string } {
  const doc = parseWbs(text)
  const milestone = doc.milestones.find((m) => m.number === milestoneNumber)
  if (!milestone)
    return {
      ok: false,
      error: `No encontré el Hito ${milestoneNumber} en la WBS.`,
    }
  const id = nextLeafId(text)
  const lines = text.split('\n')
  let insertAt = milestone.startLine + 1
  for (const leaf of milestone.leaves) {
    insertAt = Math.max(insertAt, leaf.lineIndex + 1)
  }
  const block = [`- [ ] ${id} — ${title}`]
  if (detail && detail.trim() !== '') {
    for (const detailLine of detail.split('\n')) block.push(`  ${detailLine}`)
  }
  lines.splice(insertAt, 0, ...block)
  return { ok: true, text: lines.join('\n'), id }
}

/** First milestone that still has pending leaves, for /pair:start without args. */
export function currentMilestone(doc: WbsDoc): WbsMilestone | null {
  return doc.milestones.find((m) => !milestoneIsDone(m)) ?? null
}

/** Free detail lines indented under a leaf (its self-contained body). */
export function leafDetail(text: string, lineIndex: number): string {
  const lines = text.split('\n')
  const detail: string[] = []
  for (let i = lineIndex + 1; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (line.trim() === '' || !/^\s{2,}\S/u.test(line)) break
    detail.push(line.trim())
  }
  return detail.join('\n')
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

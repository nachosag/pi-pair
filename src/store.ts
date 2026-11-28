import fs from 'node:fs'
import path from 'node:path'

import {
  milestoneFilePath,
  prdDirPath,
  wbsDirPath,
  wbsIndexPath,
  wbsMilestoneFiles,
} from './config.ts'
import {
  type WbsDoc,
  type WbsIssue,
  type WbsLeaf,
  addLeaf,
  findLeafById,
  markLeafDone,
  milestoneIsDone,
  parseWbs,
  pendingLeaves,
  validateWbs,
} from './wbs.ts'

/**
 * File-per-milestone WBS storage.
 *
 * The WBS is the directory `.pair/wbs/`: one file per milestone (`hito-NN.md`,
 * keeping the minimal envelope of workflow.md: a `## Hito N` heading plus
 * checklist leaves) and one harness-maintained index (`index.md`). Milestone
 * files keep IDs scoped to their own file, so the pure-text helpers in wbs.ts
 * work unchanged on each file.
 */

export interface MilestoneFile {
  path: string
  fileName: string
  number: number | null
  title: string
  text: string
  doc: WbsDoc
}

const MILESTONE_FILE = /^hito-(\d{2,})\.md$/u

function readMilestoneFile(file: string): MilestoneFile {
  const fileName = path.basename(file)
  const text = fs.readFileSync(file, 'utf8')
  const doc = parseWbs(text)
  const milestone = doc.milestones[0] ?? null
  return {
    path: file,
    fileName,
    number: milestone?.number ?? Number(fileName.match(MILESTONE_FILE)?.[1]),
    title: milestone?.title ?? fileName,
    text,
    doc,
  }
}

export function readMilestoneFiles(root: string): {
  files: MilestoneFile[]
  issues: WbsIssue[]
} {
  const files: MilestoneFile[] = []
  const issues: WbsIssue[] = []
  for (const file of wbsMilestoneFiles(root)) {
    const mf = readMilestoneFile(file)
    if (mf.doc.milestones.length !== 1) {
      issues.push({
        kind: 'error',
        message: `${mf.fileName}: debe contener exactamente una sección '## Hito N — título'.`,
      })
      continue
    }
    files.push(mf)
    for (const issue of validateWbs(mf.doc)) {
      issues.push({ ...issue, message: `${mf.fileName}: ${issue.message}` })
    }
  }
  return { files, issues }
}

function findFile(
  files: MilestoneFile[],
  selector: string,
): MilestoneFile | null {
  const needle = selector.trim().toLowerCase()
  return (
    files.find((f) => f.number !== null && `h${f.number}` === needle) ??
    files.find((f) => String(f.number) === needle) ??
    files.find((f) => f.title.toLowerCase().includes(needle)) ??
    files.find((f) =>
      `${f.number ?? ''} ${f.title}`.toLowerCase().includes(needle),
    ) ??
    null
  )
}

/** Resolve a milestone selector (number, 'hN' or title substring) to its file. */
export function findMilestoneFile(
  root: string,
  selector: string,
): MilestoneFile | null {
  return findFile(readMilestoneFiles(root).files, selector)
}

/** First milestone file that still has pending leaves (no selector given). */
export function currentMilestoneFile(root: string): MilestoneFile | null {
  const { files } = readMilestoneFiles(root)
  const current = files.find((f) => {
    const m = f.doc.milestones[0]
    return m ? !milestoneIsDone(m) : false
  })
  return current ?? null
}

/** Leaf by ID within one milestone document (IDs are scoped to their file). */
export function findLeafByIdInFile(
  mf: { doc: WbsDoc },
  id: string,
): WbsLeaf | null {
  return findLeafById(mf.doc, id)?.leaf ?? null
}

/** The session's active milestone, matched by number first, then title. */
export function findActiveMilestoneFile(
  root: string,
  ref: { number: number | null; title: string } | null,
): MilestoneFile | null {
  if (!ref) return null
  const { files } = readMilestoneFiles(root)
  if (ref.number !== null) {
    const byNumber = files.find((f) => f.number === ref.number)
    if (byNumber) return byNumber
  }
  return files.find((f) => f.title === ref.title) ?? null
}

export function createMilestoneFile(
  root: string,
  milestoneNumber: number,
  title: string,
): { ok: true; path: string } | { ok: false; error: string } {
  const file = milestoneFilePath(root, milestoneNumber)
  if (fs.existsSync(file)) {
    return {
      ok: false,
      error: `Ya existe ${path.basename(file)}; no creo hitos duplicados.`,
    }
  }
  fs.mkdirSync(wbsDirPath(root), { recursive: true })
  fs.writeFileSync(file, `## Hito ${milestoneNumber} — ${title}\n`, 'utf8')
  syncWbsIndex(root)
  return { ok: true, path: file }
}

function writeBack(root: string, mf: MilestoneFile, text: string): void {
  fs.writeFileSync(mf.path, text, 'utf8')
  syncWbsIndex(root)
}

/** Flip a leaf's checkbox in its milestone file and refresh the index. */
export function markLeafDoneInMilestone(
  root: string,
  milestoneNumber: number,
  leafId: string,
): { ok: true } | { ok: false; error: string } {
  const mf = readMilestoneFiles(root).files.find(
    (f) => f.number === milestoneNumber,
  )
  if (!mf)
    return { ok: false, error: `No encontré el Hito ${milestoneNumber}.` }
  const result = markLeafDone(mf.text, leafId)
  if (!result.ok) return result
  writeBack(root, mf, result.text)
  return { ok: true }
}

/** Append a leaf to a milestone file and refresh the index. */
export function addLeafToMilestone(
  root: string,
  milestoneNumber: number,
  title: string,
  detail?: string,
): { ok: true; id: string } | { ok: false; error: string } {
  const mf = readMilestoneFiles(root).files.find(
    (f) => f.number === milestoneNumber,
  )
  if (!mf) {
    return {
      ok: false,
      error: `No encontré el Hito ${milestoneNumber} en la WBS.`,
    }
  }
  const result = addLeaf(mf.text, milestoneNumber, title, detail)
  if (!result.ok) return result
  writeBack(root, mf, result.text)
  return { ok: true, id: result.id }
}

const DESIGN_HEADING = /^##\s+Diseño\b.*$/u

/**
 * Persist the milestone design note (Nota de Diseño del Hito) as a `## Diseño`
 * section inside the milestone's own file, replacing any previous note.
 */
export function saveDesignNote(
  root: string,
  milestoneNumber: number,
  note: string,
): { ok: true } | { ok: false; error: string } {
  const mf = readMilestoneFiles(root).files.find(
    (f) => f.number === milestoneNumber,
  )
  if (!mf)
    return { ok: false, error: `No encontré el Hito ${milestoneNumber}.` }
  if (note.split('\n').some((l) => /^##\s/u.test(l.trim()))) {
    return {
      ok: false,
      error:
        'La nota no puede contener headings de nivel 2 (##): romperían la sección ## Diseño del hito. Usá ### o texto plano.',
    }
  }
  const lines = mf.text.split('\n')
  const headingAt = lines.findIndex((l) => DESIGN_HEADING.test(l))
  const section = ['## Diseño', '', ...note.trim().split('\n'), '']
  if (headingAt === -1) {
    const trimmed = mf.text.trimEnd()
    writeBack(root, mf, `${trimmed}\n\n${section.join('\n').trimEnd()}\n`)
    return { ok: true }
  }
  let end = headingAt + 1
  while (end < lines.length && !/^##\s+/u.test(lines[end] ?? '')) end++
  lines.splice(headingAt, end - headingAt, ...section)
  writeBack(root, mf, lines.join('\n'))
  return { ok: true }
}

/** Free text under the milestone file's `## Diseño` section, if any. */
export function readDesignNote(mf: MilestoneFile): string | null {
  const lines = mf.text.split('\n')
  const headingAt = lines.findIndex((l) => DESIGN_HEADING.test(l))
  if (headingAt === -1) return null
  const note: string[] = []
  for (let i = headingAt + 1; i < lines.length; i++) {
    if (/^##\s+/u.test(lines[i] ?? '')) break
    note.push(lines[i] ?? '')
  }
  const text = note.join('\n').trim()
  return text === '' ? null : text
}

/** Regenerate `.pair/wbs/index.md` from the milestone files. */
export function syncWbsIndex(root: string): void {
  const { files } = readMilestoneFiles(root)
  const dir = wbsDirPath(root)
  fs.mkdirSync(dir, { recursive: true })
  const lines = ['# WBS — Índice', '']
  for (const mf of files) {
    const milestone = mf.doc.milestones[0]
    if (!milestone) continue
    const done = milestoneIsDone(milestone)
    const total = milestone.leaves.length
    const label = `Hito ${mf.number ?? '?'} — ${mf.title}`
    const progress =
      total > 0
        ? ` — ${total - pendingLeaves(milestone).length}/${total} hojas`
        : ''
    lines.push(`- [${done ? 'x' : ' '}] [${label}](${mf.fileName})${progress}`)
  }
  fs.writeFileSync(wbsIndexPath(root), `${lines.join('\n')}\n`, 'utf8')
}

/** PRD sections (one file per section); the index file is not a section. */
export function prdSections(root: string): string[] {
  const dir = prdDirPath(root)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'index.md')
    .toSorted()
}

export function prdExists(root: string): boolean {
  return prdSections(root).length > 0
}

// Re-exports so commands keep a single storage import.
export { findLeafById, milestoneIsDone, pendingLeaves, validateWbs }

/**
 * The milestone design note (`## Diseño`: one `### tNN` block per leaf) as a
 * pure text transform: merging a note by leaf id plus the atomicity gate that
 * decides whether a save can happen at all.
 *
 * It imports types only from its siblings, so the storage envelope (store.ts)
 * can depend on the note rules without an import cycle — the same shape as
 * wbs.ts / wbs-design.ts.
 */

import type { Sesion } from './config.ts'

import {
  MISSING_CHECK,
  parseDesignSection,
  renderDesignBlock,
} from './wbs-design.ts'

export type Fail = { ok: false; error: string }

/** `sesion` decides how many leaves one save must leave designed. */
export interface DesignScope {
  sesion: Sesion
  /** Leaf in curso: the only one validated with `por_tarea`. */
  leafId: string | null
}

const CHECK_LINE = /^\s*Check:\s*(.*)$/u
const fail = (error: string): Fail => ({ ok: false, error })

/**
 * Merge the note's blocks into the section by leaf id: `por_tarea` saves one
 * leaf at a time, so the blocks of the other leaves must survive the save (a
 * whole-section replace used to wipe them). The file's loose text is kept.
 */
function mergeDesign(note: string, section: string[]): string[] {
  const prev = parseDesignSection(section, 0)
  const incoming = parseDesignSection(note.split('\n'), 0).blocks
  const byId = new Map(incoming.map((b) => [b.id, b] as const))
  const blocks = prev.blocks.map((b) => byId.get(b.id) ?? b)
  const added = incoming.filter((b) => !prev.blocks.some((o) => o.id === b.id))
  const all = blocks.concat(added).map((b) => renderDesignBlock(b))
  return [prev.looseDesignText, ...all]
    .filter((part) => part !== '')
    .join('\n\n')
    .split('\n')
}

/**
 * Each designed leaf needs a non-empty `Check:` on one physical line. The three
 * ways a block fails that are distinct failures and say which one it is: a
 * block with no `Check:` line, an empty one, and a check that continues on the
 * indented line below.
 */
function noteGate(note: string): string | null {
  const lines = note.split('\n')
  const blocks = parseDesignSection(lines, 0).blocks
  for (const [i, b] of blocks.entries()) {
    const body = lines.slice(b.lineIndex + 1, blocks[i + 1]?.lineIndex)
    const at = body.findIndex((line) => CHECK_LINE.test(line))
    if (at === -1)
      return `El bloque ### ${b.id} no tiene su Check: agregá un renglón "Check: <la regla que responde hecho / no hecho>" antes de aprobar el diseño.`
    const check = (body[at] ?? '').replace(CHECK_LINE, '$1').trim()
    if (check === '' || check === MISSING_CHECK)
      return `El Check: de la hoja ${b.id} está vacío: escribí en un renglón la regla que responde hecho / no hecho (hoja nueva: /pair:wbs add <título>).`
    const next = body[at + 1] ?? ''
    // A continuation line right under `Check:` is a check that needs two lines.
    if (next.trim() !== '' && /^\s/u.test(next))
      return `El Check: de la hoja ${b.id} no entra en un renglón: un solo renglón sin continuación, o la hoja se parte antes de aprobar el diseño (hoja nueva: /pair:wbs add <título>).`
  }
  return null
}

/**
 * Validate a design note and merge it into the `## Diseño` section body: the
 * whole gate of `/pair:design save`. Nothing is written here, so a rejected
 * note leaves the milestone file byte-identical — the caller only writes the
 * returned body when this returns `ok`.
 */
export function designNoteUpdate(opts: {
  note: string
  /** The current `## Diseño` body, without its heading. */
  section: string[]
  /** Leaf ids of the milestone, in file order. */
  leaves: string[]
  scope: DesignScope
  milestoneNumber: number
}): { ok: true; body: string[] } | Fail {
  const noteLines = opts.note.split('\n')
  const parsed = parseDesignSection(noteLines, 0)
  const heading = noteLines.some((l) => /^##\s/u.test(l.trim()))
  if (heading)
    return fail(
      'La nota no puede contener headings de nivel 2 (##): romperían la sección ## Diseño del hito. Cada bloque empieza con ### tNN — título.',
    )
  if (parsed.looseDesignText !== '')
    return fail(
      'La nota lleva texto fuera de los bloques ### tNN: ## Diseño lleva solo bloques, uno por hoja; el texto suelto no se guarda.',
    )
  const orphan = parsed.blocks.find((b) => !opts.leaves.includes(b.id))?.id
  if (orphan)
    return fail(
      `El bloque ${orphan} no es una hoja del Hito ${opts.milestoneNumber}: el id tiene que ser el de una hoja de la WBS (tNN).`,
    )
  const gate = noteGate(opts.note)
  if (gate) return fail(gate)
  // por_tarea approves the leaf in curso only: without one there is nothing to
  // approve, and `null` is not a leaf id.
  const inPlay = opts.scope.leafId
  if (opts.scope.sesion === 'por_tarea' && inPlay === null)
    return fail(
      'No hay hoja en curso que diseñar: sesion=por_tarea diseña una hoja por vez. Elegí la hoja con /pair:task tNN y volvé a guardar.',
    )
  const merged = mergeDesign(opts.note, opts.section)
  const blocks = parseDesignSection(merged, 0).blocks
  const wanted = opts.scope.sesion === 'por_hito' ? opts.leaves : [inPlay]
  const left = wanted.find((id) => !blocks.some((b) => b.id === id && b.check))
  if (left !== undefined)
    return fail(
      `La hoja ${left} no tiene su bloque con un Check: de un renglón en ## Diseño: diseñala, o partila antes de aprobar el diseño (hoja nueva: /pair:wbs add <título>).`,
    )
  return { ok: true, body: merged }
}

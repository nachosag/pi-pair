/**
 * La nota de plan del hito (`## Plan`: un bloque `### tNN` por hoja) como
 * transformación de texto puro: mergear una nota por id de hoja más la puerta
 * de atomicidad que decide si un guardado puede ocurrir.
 *
 * Importa tipos solo de sus hermanos, así el envelope de storage (store.ts)
 * puede depender de las reglas de la nota sin un ciclo de imports — la misma
 * forma que wbs.ts / wbs-design.ts.
 */

import type { Sesion } from './config.ts'

import {
  MISSING_VERIFICACION,
  blockHasVerificacion,
  isPlanLabel,
  parsePlanSection,
  renderPlanBlock,
} from './wbs-design.ts'

export type Fail = { ok: false; error: string }

/** `sesion` decide cuántas hojas tiene que dejar planificadas un guardado. */
export interface PlanScope {
  sesion: Sesion
  /** Hoja en curso: la única que se valida con `por_tarea`. */
  leafId: string | null
}

const VERIFICACION_LINE = /^\s*Verificación:\s*(.*)$/u
/** El label viejo: se sigue leyendo en las notas y se escribe como verificación. */
const LEGACY_CHECK_LINE = /^\s*Check:\s*(.*)$/u
const INDENTED = /^\s+\S/u
const fail = (error: string): Fail => ({ ok: false, error })

/**
 * Mergea los bloques de la nota en la sección por id de hoja: `por_tarea`
 * guarda una hoja por vez, así que los bloques de las otras hojas tienen que
 * sobrevivir al guardado (reemplazar la sección entera los borraba). El texto
 * suelto del archivo se conserva. Todo sale renderizado en el formato nuevo:
 * una sección vieja se reescribe con
 * `Idea:`/`Motivo:`/`Decisiones:`/`Verificación:`.
 */
function mergePlan(note: string, section: string[]): string[] {
  const prev = parsePlanSection(section, 0)
  const incoming = parsePlanSection(note.split('\n'), 0).blocks
  const byId = new Map(incoming.map((b) => [b.id, b] as const))
  const blocks = prev.blocks.map((b) => byId.get(b.id) ?? b)
  const added = incoming.filter((b) => !prev.blocks.some((o) => o.id === b.id))
  const all = blocks.concat(added).map((b) => renderPlanBlock(b))
  return [prev.loosePlanText, ...all]
    .filter((part) => part !== '')
    .join('\n\n')
    .split('\n')
}

/**
 * Cada hoja planificada necesita su `Verificación:` no vacía en un solo
 * renglón. Los pasos o los tests significativos van indentados debajo y no
 * cuentan: los tres modos de fallar son distintos y cada mensaje dice cuál es
 * —un bloque sin la línea, una vacía, y una que sigue en el renglón de abajo—.
 */
function noteGate(note: string): string | null {
  const lines = note.split('\n')
  const blocks = parsePlanSection(lines, 0).blocks
  for (const [i, b] of blocks.entries()) {
    const body = lines.slice(b.lineIndex + 1, blocks[i + 1]?.lineIndex)
    const at = body.findIndex(
      (line) => VERIFICACION_LINE.test(line) || LEGACY_CHECK_LINE.test(line),
    )
    if (at === -1)
      return `El bloque ### ${b.id} no tiene su Verificación: agregá un renglón "Verificación: <el tipo y cómo se verifica>" antes de aprobar el plan.`
    const value = ((body[at] ?? '').match(VERIFICACION_LINE) ??
      (body[at] ?? '').match(LEGACY_CHECK_LINE) ??
      [])[1]
    const text = (value ?? '').trim()
    if (text === '' || text === MISSING_VERIFICACION)
      return `La Verificación: de la hoja ${b.id} está vacía: escribí en un renglón el tipo y cómo se verifica antes de aprobar el plan (hoja nueva: /pair:wbs agregar <título>).`
    // Cualquier renglón suelto debajo —aunque haya una línea en blanco en el
    // medio— es una verificación que necesita dos líneas: el detalle no se pega,
    // se indenta debajo. Los blancos y lo indentado son detalle y pasan.
    const suelto = body
      .slice(at + 1)
      .find(
        (line) =>
          line.trim() !== '' && !INDENTED.test(line) && !isPlanLabel(line),
      )
    if (suelto !== undefined)
      return `La Verificación: de la hoja ${b.id} no entra en un renglón: un solo renglón, e indentá debajo los tests o pasos antes de aprobar el plan (hoja nueva: /pair:wbs agregar <título>).`
  }
  return null
}

/**
 * Valida una nota de plan y la mergea en el cuerpo de la sección `## Plan`: la
 * puerta entera de `/pair:plan guardar`. Acá no se escribe nada, así que una
 * nota rechazada deja el archivo del hito byte a byte igual — el caller solo
 * escribe el cuerpo devuelto cuando esto responde `ok`.
 */
export function planNoteUpdate(opts: {
  note: string
  /** El cuerpo actual de la sección de plan, sin su heading. */
  section: string[]
  /** Ids de las hojas del hito, en orden de archivo. */
  leaves: string[]
  scope: PlanScope
  milestoneNumber: number
}): { ok: true; body: string[] } | Fail {
  const noteLines = opts.note.split('\n')
  const parsed = parsePlanSection(noteLines, 0)
  const heading = noteLines.some((l) => /^##\s/u.test(l.trim()))
  if (heading)
    return fail(
      'La nota no puede contener headings de nivel 2 (##): romperían la sección ## Plan del hito. Cada bloque empieza con ### tNN — título.',
    )
  if (parsed.loosePlanText !== '')
    return fail(
      'La nota lleva texto fuera de los bloques ### tNN: ## Plan lleva solo bloques, uno por hoja; el texto suelto no se guarda.',
    )
  const orphan = parsed.blocks.find((b) => !opts.leaves.includes(b.id))?.id
  if (orphan)
    return fail(
      `El bloque ${orphan} no es una hoja del Hito ${opts.milestoneNumber}: el plan solo lleva bloques de hojas de la WBS (tNN).`,
    )
  const gate = noteGate(opts.note)
  if (gate) return fail(gate)
  // por_tarea aprueba solo la hoja en curso: sin una no hay nada que aprobar, y
  // `null` no es un id de hoja.
  const inPlay = opts.scope.leafId
  if (opts.scope.sesion === 'por_tarea' && inPlay === null)
    return fail(
      'No hay hoja en curso con un plan que guardar: sesion=por_tarea planifica una hoja por vez. Elegí la hoja con /pair:tarea tNN y volvé a guardar.',
    )
  const merged = mergePlan(opts.note, opts.section)
  const blocks = parsePlanSection(merged, 0).blocks
  const wanted = opts.scope.sesion === 'por_hito' ? opts.leaves : [inPlay]
  const left = wanted.find(
    (id) => !blocks.some((b) => b.id === id && blockHasVerificacion(b)),
  )
  if (left !== undefined)
    return fail(
      `La hoja ${left} no tiene su bloque con una Verificación: de un renglón en ## Plan: planificala, o partila antes de aprobar el plan (hoja nueva: /pair:wbs agregar <título>).`,
    )
  return { ok: true, body: merged }
}

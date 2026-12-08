/**
 * El formato del plan en disco: los bordes de la sección `## Plan` (y de la
 * vieja `## Diseño`) y el vocabulario de un bloque `### tNN` —sus etiquetas, el
 * id de hoja y el placeholder de la verificación pendiente—.
 *
 * Vive aparte de ./wbs-design.ts solo por el tope de líneas del repo, y por
 * capas: acá abajo no se sabe nada de `WbsDoc` ni de bloques parseados, así que
 * el parser y el renderer de ./wbs-design.ts pueden depender de este módulo sin
 * un ciclo de imports. ./wbs-design.ts lo re-exporta, así que ningún llamador
 * cambia de import.
 */

/** La sección del formato nuevo. */
export const PLAN_HEADING = /^##\s+Plan\b/u
/** La sección del formato viejo: se lee, no se escribe. */
export const LEGACY_PLAN_HEADING = /^##\s+Diseño\b/u
/** Cualquiera de las dos secciones, para saltarlas al leer el resto del hito. */
export const PLAN_SECTION_HEADING = /^##\s+(?:Plan|Diseño)\b/u
export const SECTION_HEADING = /^##\s+/u

/** Id de hoja y su separador opcional: `tNN`, `tNN — título`, `tNN - título`. */
export const LEAF_ID = /^t(\d+)\b\s*(?:[—–-]\s*)?(.*)$/u

/** `t3` → `t03`: los ids de hoja se comparan e imprimen con relleno. */
export function normalizeLeafId(raw: string): string {
  return `t${String(Number(raw)).padStart(2, '0')}`
}

/**
 * Lo que se escribe cuando la hoja todavía no tiene verificación. Es un
 * pendiente, nunca una verificación: el parser lo lee de vuelta como ausente,
 * así que una nota que lo repite no pasa la puerta (./store-design.ts).
 */
export const MISSING_VERIFICACION = '(falta)'

export const BLOCK_HEADING = /^###\s+(.*)$/u

export const IDEA_LINE = /^\s*Idea:\s*(.*)$/u
export const MOTIVO_LINE = /^\s*Motivo:\s*(.*)$/u
export const DECISIONES_LINE = /^\s*Decisiones:\s*(.*)$/u
export const VERIFICACION_LINE = /^\s*Verificación:\s*(.*)$/u
/** El label viejo: se lee como la verificación de la hoja. */
export const LEGACY_CHECK_LINE = /^\s*Check:\s*(.*)$/u
export const DESVIO_LINE = /^\s*Desvío:\s*(.*)$/u
export const BULLET = /^\s*-\s+(.*)$/u
/** Una etiqueta ajena a las conocidas: una palabra y dos puntos (`Contratos:`). */
export const LABEL_LIKE = /^\s*[\p{L}][\p{L}\p{N}_-]*:/u
export const INDENTED = /^\s+\S/u

/**
 * Si la línea es una etiqueta del bloque: los labels conocidos (`Idea:`,
 * `Verificación:`…) o una palabra suelta seguida de dos puntos, como
 * `Contratos:`, que corta un `Desvío:` y no es una continuación de la
 * verificación. Una prosa con dos puntos adentro (`El contrato es X: …`) no es
 * una etiqueta: la etiqueta es una sola palabra.
 */
export function isPlanLabel(line: string): boolean {
  return (
    IDEA_LINE.test(line) ||
    MOTIVO_LINE.test(line) ||
    DECISIONES_LINE.test(line) ||
    VERIFICACION_LINE.test(line) ||
    LEGACY_CHECK_LINE.test(line) ||
    DESVIO_LINE.test(line) ||
    LABEL_LIKE.test(line)
  )
}

export type BlockMode =
  | 'idea'
  | 'motivo'
  | 'decisiones'
  | 'verificacion'
  | 'desvio'
  | 'detail'

/** Une el texto de una etiqueta que sigue en el renglón de abajo. */
export function joinWrapped(prev: string | null, value: string): string {
  const next = value.trim()
  if (next === '') return prev ?? ''
  return prev === null || prev === '' ? next : `${prev} ${next}`
}

/** La sección de plan dentro de una ventana de líneas del archivo. */
export interface PlanSection {
  /** Índice de la línea del heading. */
  headingLine: number
  /** Primera línea después de la sección, exclusiva: el próximo `##` o `end`. */
  endLine: number
}

/** Dónde termina una sección que empieza en `headingLine`. */
function endOfSection(
  lines: string[],
  headingLine: number,
  stop: number,
): number {
  let endLine = headingLine + 1
  while (endLine < stop && !SECTION_HEADING.test(lines[endLine] ?? ''))
    endLine++
  return endLine
}

/**
 * La sección de plan dentro de `lines[from, end)`: su heading y dónde termina
 * (exclusivo). `null` cuando esa ventana no tiene ninguna.
 *
 * `## Plan` gana: si el archivo (o la ventana del hito) tiene las dos
 * secciones, el escaneo devuelve la nueva, y el formato viejo solo se usa
 * cuando no hay `## Plan`. Este es el único escaneo de la sección: el parser,
 * el envelope de storage (./store.ts) y las ediciones calientes de las hojas
 * (./wbs-add.ts) lo llaman, así que los tres coinciden en el borde.
 */
export function planSectionIn(
  lines: string[],
  from = 0,
  end = lines.length,
): PlanSection | null {
  const stop = Math.min(end, lines.length)
  let legacy = -1
  for (let i = from; i < stop; i++) {
    const line = lines[i] ?? ''
    if (PLAN_HEADING.test(line)) {
      return { headingLine: i, endLine: endOfSection(lines, i, stop) }
    }
    if (legacy === -1 && LEGACY_PLAN_HEADING.test(line)) legacy = i
  }
  if (legacy === -1) return null
  return { headingLine: legacy, endLine: endOfSection(lines, legacy, stop) }
}

/**
 * Todas las secciones de plan viejo del archivo, de adelante para atrás: el
 * orden de aparición, con cada `endLine` apuntando al heading de la próxima (o
 * al fin del archivo). `dropLegacySections` (./store-plan.ts) las consume al
 * revés, para splicear de atrás hacia adelante sin correr los índices.
 */
export function legacyPlanSections(lines: string[]): PlanSection[] {
  const sections: PlanSection[] = []
  for (let i = 0; i < lines.length; i++) {
    if (!LEGACY_PLAN_HEADING.test(lines[i] ?? '')) continue
    const endLine = endOfSection(lines, i, lines.length)
    sections.push({ headingLine: i, endLine })
  }
  return sections
}

/**
 * El texto del hito sin su sección de plan, vieja o nueva (el plan se pasa
 * aparte, así que incluirlo en la copia lo duplicaría).
 */
export function stripPlanSection(text: string): string {
  const kept: string[] = []
  let inPlan = false
  for (const line of text.split('\n')) {
    if (PLAN_SECTION_HEADING.test(line)) {
      inPlan = true
      continue
    }
    if (inPlan) {
      if (SECTION_HEADING.test(line)) inPlan = false
      else continue
    }
    kept.push(line)
  }
  return kept
    .join('\n')
    .replace(/\n{3,}$/u, '\n')
    .trim()
}

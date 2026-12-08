/**
 * Ediciones calientes de un archivo de hito: `/pair:wbs agregar "Título"`
 * agrega la hoja de una línea (`- [ ] hNN — título`) y abre su bloque `### tNN
 * — título` en la sección de plan del hito con la `Verificación: (falta)`
 * pendiente.
 *
 * El placeholder es deliberado. Es trabajo pendiente, no una verificación: la
 * puerta del plan (./store-design.ts) lo rechaza y esta hoja no se puede
 * trabajar ni cerrar hasta que se escriba su verificación real de un renglón
 * con `/pair:plan guardar` — exactamente lo que workflow.md le pide a una hoja
 * agregada en Fase 2.
 *
 * Lee el escaneo de la sección y el renderer del bloque desde ./wbs-design.ts y
 * nada más, así el envelope (./wbs.ts) puede depender de él sin un ciclo de
 * imports.
 */

import type { PlanSection } from './wbs-design.ts'

import { planSectionIn, renderPlanBlock } from './wbs-design.ts'

/** El rango de líneas de un hito en su archivo, fin exclusivo. */
export interface PlanRange {
  startLine: number
  endLine: number
}

/** Posición de inserción dentro de la sección: antes de sus líneas en blanco. */
function sectionInsertAt(lines: string[], section: PlanSection): number {
  let at = section.endLine
  while (at > section.headingLine + 1 && (lines[at - 1] ?? '').trim() === '')
    at--
  return at
}

/** La última línea con contenido del archivo dentro del rango del hito. */
function lastContentLine(lines: string[], range: PlanRange): number {
  const end = Math.min(range.endLine, lines.length)
  let last = range.startLine
  for (let i = range.startLine; i < end; i++) {
    if ((lines[i] ?? '').trim() !== '') last = i
  }
  return last
}

/**
 * Las líneas del archivo con `### id — title` (sin verificación todavía: el
 * placeholder `Verificación: (falta)`) agregado al final de la sección de plan
 * del hito, creándola con el heading nuevo cuando no existe.
 */
export function withPendingPlanBlock(
  lines: string[],
  range: PlanRange,
  id: string,
  title: string,
): string[] {
  // El bloque pendiente es un bloque renderizado sin verificación: el
  // placeholder lo dice y la puerta del plan mantiene la hoja cerrada hasta que
  // se guarde una Verificación: real.
  const block = renderPlanBlock({
    id,
    title,
    idea: null,
    motivo: null,
    decisiones: [],
    verificacion: null,
    verificacionDetalle: [],
    desvio: [],
    detail: '',
    raw: '',
    lineIndex: 0,
  }).split('\n')
  const out = [...lines]
  // Si el hito solo tiene la sección vieja, el bloque nuevo cae ahí: el heading
  // se renombra recién al guardar el plan, y así ningún bloque viejo se pierde.
  const section = planSectionIn(
    out,
    range.startLine,
    Math.min(range.endLine, out.length),
  )
  if (section === null) {
    out.splice(lastContentLine(out, range) + 1, 0, '', '## Plan', '', ...block)
    return out
  }
  out.splice(sectionInsertAt(out, section), 0, '', ...block)
  return out
}

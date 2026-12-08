/**
 * La sección de plan dentro del archivo del hito: sus bordes y la limpieza de
 * las secciones viejas `## Diseño`. Índices de línea y texto puro, nada de
 * disco, así que ./store.ts —el envelope que lee y escribe— puede depender de
 * acá sin un ciclo de imports. ./store.ts lo re-exporta, así que ningún
 * llamador cambia de import.
 */

import { legacyPlanSections, planSectionIn } from './wbs-plan.ts'

/**
 * `## Plan` bounds inside the file; a legacy `## Diseño` stands in when there
 * is no `## Plan`.
 */
export function planRange(lines: string[]): [number, number] {
  const section = planSectionIn(lines)
  return section === null ? [-1, -1] : [section.headingLine, section.endLine]
}

/**
 * Remove every legacy `## Diseño` section left over, so the file keeps one
 * plan.
 */
export function dropLegacySections(lines: string[]): string[] {
  const sections = legacyPlanSections(lines)
  const out = [...lines]
  for (const section of sections.toReversed()) {
    // Se lleva el renglón en blanco de arriba, para no dejar un hueco doble.
    const up = section.headingLine > 0 && out[section.headingLine - 1] === ''
    const start = up ? section.headingLine - 1 : section.headingLine
    out.splice(start, section.endLine - start)
  }
  return out
}

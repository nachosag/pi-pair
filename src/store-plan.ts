/**
 * La sección de plan dentro del archivo del hito: sus bordes. Índices de línea
 * y texto puro, nada de disco, así que ./store.ts —el envelope que lee y
 * escribe— puede depender de acá sin un ciclo de imports. ./store.ts lo
 * re-exporta, así que ningún llamador cambia de import.
 */

import { planSectionIn } from './wbs-plan.ts'

/**
 * `## Plan` bounds inside the file; a legacy `## Diseño` stands in when there
 * is no `## Plan`.
 */
export function planRange(lines: string[]): [number, number] {
  const section = planSectionIn(lines)
  return section === null ? [-1, -1] : [section.headingLine, section.endLine]
}

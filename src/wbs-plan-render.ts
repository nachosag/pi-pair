/**
 * El bloque `### tNN` como texto: el único renderer, el que usan la nota, `##
 * Plan` y los mensajes. Recibe un bloque ya parseado y no sabe de `WbsDoc`, así
 * que el parser de ./wbs-design.ts puede depender de este módulo sin un ciclo
 * de imports. ./wbs-design.ts lo re-exporta, así que ningún llamador cambia de
 * import. El formato en disco —secciones y etiquetas— vive abajo, en
 * ./wbs-plan.ts.
 */

import type { WbsPlanBlock } from './wbs-design.ts'

import { MISSING_VERIFICACION } from './wbs-plan.ts'

/**
 * Un bloque `### tNN` como texto, para la nota, `## Plan` y los mensajes: el
 * único renderer, así una hoja sin verificación se escribe siempre igual —el
 * placeholder `(falta)`, que vuelve a leerse como ausente.
 */
export function renderPlanBlock(block: WbsPlanBlock): string {
  const body: string[] = []
  if (block.idea !== null && block.idea !== '') body.push(`Idea: ${block.idea}`)
  if (block.motivo !== null && block.motivo !== '')
    body.push(`Motivo: ${block.motivo}`)
  if (block.decisiones.length > 0)
    body.push('Decisiones:', ...block.decisiones.map((d) => `- ${d}`))
  body.push(`Verificación: ${block.verificacion ?? MISSING_VERIFICACION}`)
  for (const line of block.verificacionDetalle) body.push(`  ${line}`)
  if (block.desvio.length > 0)
    body.push('Desvío:', ...block.desvio.map((l) => `  ${l}`))
  if (block.detail !== '') body.push('', block.detail)
  const heading =
    block.title === '' ? `### ${block.id}` : `### ${block.id} — ${block.title}`
  return [heading, '', ...body].join('\n')
}

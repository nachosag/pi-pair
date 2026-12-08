/**
 * El bloque `### tNN` de un hito: la idea elegida, su motivo, las decisiones ya
 * tomadas y la `Verificación:` de un renglón con su detalle indentado. Parsear,
 * buscar y verificar un bloque vive acá; el renderer, en ./wbs-plan-render.ts,
 * y el formato en disco —secciones y etiquetas— en ./wbs-plan.ts. Este módulo
 * re-exporta los dos, así que ningún llamador cambia de import.
 *
 * Es el único lugar donde vive el plan de una hoja: la línea de la hoja dice
 * qué hacer y nada más. El formato viejo (`## Diseño`, `Check:`) se sigue
 * leyendo, con `## Plan` ganando si están las dos.
 */

import type { WbsDoc } from './wbs.ts'

import {
  BLOCK_HEADING,
  BULLET,
  type BlockMode,
  DECISIONES_LINE,
  DESVIO_LINE,
  IDEA_LINE,
  INDENTED,
  LEAF_ID,
  LEGACY_CHECK_LINE,
  MISSING_VERIFICACION,
  MOTIVO_LINE,
  VERIFICACION_LINE,
  isPlanLabel,
  joinWrapped,
  normalizeLeafId,
  planSectionIn,
} from './wbs-plan.ts'

/** Un bloque `### tNN — título` de la sección de plan del hito. */
export interface WbsPlanBlock {
  /** Solo un heading `### tNN` abre un bloque, así que el id nunca falta. */
  id: string
  title: string
  /**
   * `Idea:` (el enfoque elegido) y `Motivo:` (por qué se eligió): pueden
   * faltar.
   */
  idea: string | null
  motivo: string | null
  /** Ítems de `Decisiones:`, uno por línea `- `. Vacío si el label no está. */
  decisiones: string[]
  /** La línea `Verificación:` (o el viejo `Check:`) y su detalle indentado. */
  verificacion: string | null
  verificacionDetalle: string[]
  /**
   * `Desvío:` tal como se escribió y el detalle técnico que ningún label se
   * lleva.
   */
  desvio: string[]
  detail: string
  /** El bloque tal como se escribió y el índice de su heading `### tNN`. */
  raw: string
  lineIndex: number
}

/**
 * Los bloques `### tNN` de una sección de plan, más el texto que quedó fuera de
 * bloque (solo se guarda para que la puerta de formato avise).
 */
export function parsePlanSection(
  lines: string[],
  startLine: number,
): { blocks: WbsPlanBlock[]; loosePlanText: string } {
  const blocks: WbsPlanBlock[] = []
  const loose: string[] = []
  let block: WbsPlanBlock | null = null
  let raw: string[] = []
  let detail: string[] = []
  let mode: BlockMode = 'detail'
  let legacyCheck: string | null = null
  let legacyCheckSeen = false
  let sawLegacyCheck = false
  let sawVerificacion = false

  const closeBlock = (): void => {
    if (!block) return
    // Con una `Verificación:` presente —aun `(falta)`— el `Check:` no aporta.
    const placeholder = sawVerificacion && legacyCheckSeen
    block.verificacion = placeholder
      ? (block.verificacion ?? MISSING_VERIFICACION)
      : (block.verificacion ?? legacyCheck)
    block.detail = detail.join('\n').trim()
    block.raw = raw.join('\n').trim()
    block = null
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const heading = line.match(BLOCK_HEADING)
    if (heading) {
      closeBlock()
      const idMatch = (heading[1] ?? '').trim().match(LEAF_ID)
      if (!idMatch) {
        // La sección es un bloque por hoja: otro heading es texto suelto.
        loose.push(line)
        continue
      }
      block = {
        id: normalizeLeafId(idMatch[1] ?? ''),
        title: (idMatch[2] ?? '').trim(),
        idea: null,
        motivo: null,
        decisiones: [],
        verificacion: null,
        verificacionDetalle: [],
        desvio: [],
        detail: '',
        raw: '',
        lineIndex: startLine + i,
      }
      blocks.push(block)
      raw = []
      detail = []
      mode = 'detail'
      legacyCheck = null
      legacyCheckSeen = false
      sawLegacyCheck = false
      sawVerificacion = false
      continue
    }
    if (!block) {
      if (line.trim() !== '') loose.push(line)
      continue
    }
    raw.push(line)
    if (line.trim() === '') {
      // Un blanco corta el `Desvío:` y el detalle de `Verificación:`; el
      // detalle conserva sus párrafos.
      if (mode === 'desvio' || mode === 'verificacion') mode = 'detail'
      detail.push('')
      continue
    }

    const decisions = line.match(DECISIONES_LINE)
    if (decisions) {
      mode = 'decisiones'
      // `Decisiones: una sola` en el mismo renglón es una decisión, no se pierde.
      const value = (decisions[1] ?? '').trim()
      if (value !== '') block.decisiones.push(value)
      continue
    }
    const desvio = line.match(DESVIO_LINE)
    if (desvio) {
      mode = 'desvio'
      const value = (desvio[1] ?? '').trim()
      if (value !== '') block.desvio.push(value)
      continue
    }
    const idea = line.match(IDEA_LINE)
    if (idea) {
      mode = 'idea'
      block.idea = joinWrapped(block.idea, idea[1] ?? '')
      continue
    }
    const motivo = line.match(MOTIVO_LINE)
    if (motivo) {
      mode = 'motivo'
      block.motivo = joinWrapped(block.motivo, motivo[1] ?? '')
      continue
    }
    const verificacion = line.match(VERIFICACION_LINE)
    const check = verificacion ? null : line.match(LEGACY_CHECK_LINE)
    if (verificacion || check) {
      const text = ((verificacion ?? check)?.[1] ?? '').trim()
      const value = text === '' || text === MISSING_VERIFICACION ? null : text
      // La primera de cada etiqueta gana y una repetida queda como detalle; el
      // `Check:` viejo nunca le gana a una `Verificación:`, aunque sea `(falta)`.
      if (verificacion) {
        if (sawVerificacion) {
          mode = 'detail'
          detail.push(line.trimEnd())
        } else {
          sawVerificacion = true
          block.verificacion = value
          mode = 'verificacion'
        }
      } else {
        legacyCheckSeen = true
        if (sawVerificacion || sawLegacyCheck) {
          mode = 'detail'
          detail.push(line.trimEnd())
        } else {
          sawLegacyCheck = true
          legacyCheck = value
          mode = 'verificacion'
        }
      }
      continue
    }

    switch (mode) {
      case 'idea':
        block.idea = joinWrapped(block.idea, line)
        break
      case 'motivo':
        block.motivo = joinWrapped(block.motivo, line)
        break
      case 'decisiones': {
        const item = line.match(BULLET)
        if (item) block.decisiones.push((item[1] ?? '').trim())
        else detail.push(line.trimEnd())
        break
      }
      case 'verificacion':
        if (INDENTED.test(line)) block.verificacionDetalle.push(line.trim())
        else detail.push(line.trimEnd())
        break
      case 'desvio':
        // Una etiqueta ajena cierra el Desvío: la prosa técnica no es desviación.
        if (isPlanLabel(line)) {
          mode = 'detail'
          detail.push(line.trimEnd())
        } else {
          block.desvio.push(line.trim())
        }
        break
      default:
        detail.push(line.trimEnd())
    }
  }
  closeBlock()

  const joined = loose
    .join('\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .trim()
  return { blocks, loosePlanText: joined }
}

/** La sección de plan de un hito, leída de su propio rango de líneas. */
export function readPlan(
  lines: string[],
  startLine: number,
  endLine: number,
): { blocks: WbsPlanBlock[]; loosePlanText: string } | null {
  const section = planSectionIn(lines, startLine, endLine)
  if (section === null) return null
  const from = section.headingLine + 1
  return parsePlanSection(lines.slice(from, section.endLine), from)
}

/**
 * El bloque de plan de una hoja, si el archivo del hito lo tiene. Se busca solo
 * en el hito dueño de la hoja (los ids se repiten entre hitos): un homónimo de
 * otro hito no es el plan de esta hoja, y el dueño es el primero que la tiene,
 * el mismo orden que ./wbs.ts `findLeafById`.
 */
export function planBlockOf(doc: WbsDoc, leafId: string): WbsPlanBlock | null {
  for (const milestone of doc.milestones) {
    if (!milestone.leaves.some((l) => l.id === leafId)) continue
    return milestone.planBlocks.find((b) => b.id === leafId) ?? null
  }
  return null
}

/** La verificación de un renglón de la hoja, leída de su bloque de plan. */
export function leafVerificacion(doc: WbsDoc, leafId: string): string | null {
  return planBlockOf(doc, leafId)?.verificacion ?? null
}

/**
 * Si el bloque sirve como contrato de la hoja: necesita su `Verificación:` real
 * de un renglón. Ausente y placeholder se leen igual —no confirmada—, una sola
 * regla para todo caller que rechaza una hoja sin planificar.
 */
export function blockHasVerificacion(
  block: WbsPlanBlock | null,
): block is WbsPlanBlock & { verificacion: string } {
  return (
    block !== null &&
    block.verificacion !== null &&
    block.verificacion !== MISSING_VERIFICACION
  )
}

/** Si la hoja tiene su verificación, o sea si se puede trabajar y cerrar. */
export function leafHasVerificacion(doc: WbsDoc, leafId: string): boolean {
  return blockHasVerificacion(planBlockOf(doc, leafId))
}

// El renderer (./wbs-plan-render.ts) y el formato en disco (./wbs-plan.ts) se
// re-exportan para que los llamadores sigan importando todo desde acá.
export * from './wbs-plan-render.ts'
export * from './wbs-plan.ts'

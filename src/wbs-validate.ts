/**
 * The format gate of the WBS: what makes a milestone file runnable.
 *
 * It is a pass over the parsed document, not part of parsing: the envelope is
 * read leniently (free text is preserved verbatim) and only this gate decides
 * that a milestone file is structurally sound. It checks structure only —unique
 * leaf IDs, titles that say what to do, no legacy `título · verificación` line,
 * no legacy indented detail, `## Plan` made only of `### tNN` blocks, every
 * block backed by a leaf—. The verificación of each leaf is NOT validated here:
 * the atomicity gate lives in `/pair:plan guardar` (Fase 3), not in the WBS
 * save.
 */

import type { WbsDoc } from './wbs.ts'

export interface WbsIssue {
  kind: 'error' | 'warning'
  message: string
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
    const seen = new Set<string>()
    const leafIds = new Set<string>()
    for (const leaf of m.leaves) {
      const where = `en el hito "${m.title}" (línea ${leaf.lineIndex + 1})`
      if (leaf.id !== null) leafIds.add(leaf.id)
      if (leaf.title.trim() === '') {
        issues.push({
          kind: 'error',
          message: `Hoja sin título ${where}.`,
        })
      }
      if (leaf.id === null) {
        issues.push({
          kind: 'warning',
          message: `Hoja sin ID ${where}; se auto-asigna al agregar una tarea.`,
        })
      } else if (seen.has(leaf.id)) {
        issues.push({
          kind: 'error',
          message: `Hoja con ID repetido ${where}: ${leaf.id} ya aparece en este hito, y los IDs de hoja son únicos.`,
        })
      } else {
        seen.add(leaf.id)
      }
      if (leaf.legacyFormat) {
        issues.push({
          kind: 'warning',
          message: `Hoja ${leaf.id ?? 'sin ID'} con formato viejo 'título · verificación' ${where}: la hoja es una línea '- [ ] tNN — título' y la verificación vive en su bloque '### tNN' de '## Plan'.`,
        })
      }
      if (leaf.hasDetail) {
        issues.push({
          kind: 'warning',
          message: `Hoja ${leaf.id ?? 'sin ID'} con detalle debajo ${where}: la hoja es una línea y el detalle técnico largo vive en su bloque '### tNN' de '## Plan'.`,
        })
      }
    }
    for (const block of m.planBlocks) {
      if (leafIds.has(block.id)) continue
      issues.push({
        kind: 'error',
        message: `El bloque '### ${block.id} — ${block.title}' (línea ${block.lineIndex + 1}) del hito "${m.title}" no corresponde a ninguna hoja: '## Plan' solo contiene bloques de las hojas del hito.`,
      })
    }
    if (m.loosePlanText !== '') {
      issues.push({
        kind: 'warning',
        message: `Texto suelto bajo '## Plan' fuera de un bloque '### tNN' en el hito "${m.title}": no se carga al arrancar la sesión. Movelo a la prosa del encabezado del hito o a un bloque '### tNN'.`,
      })
    }
  }
  return issues
}

/**
 * The format gate of the WBS: what makes a milestone file runnable.
 *
 * It is a pass over the parsed document, not part of parsing: the envelope is
 * read leniently (free text is preserved verbatim) and only this gate decides
 * that a leaf without a check is not a leaf. That is the whole mechanical
 * contract of format C; every other atomicity rule is a consequence of a check
 * that fits in one line.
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
    for (const leaf of m.leaves) {
      const where = `en el hito "${m.title}" (línea ${leaf.lineIndex + 1})`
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
      }
      if (leaf.check === null) {
        issues.push({
          kind: 'error',
          message: `Hoja ${leaf.id ?? 'sin ID'} sin check ${where}: la hoja es 'título · check', y el check es la única línea que responde hecho / no hecho.`,
        })
      }
      if (leaf.hasDetail) {
        issues.push({
          kind: 'warning',
          message: `Hoja ${leaf.id ?? 'sin ID'} con detalle debajo ${where}: la hoja es una línea y el detalle técnico largo vive en la sección '## Diseño' del hito.`,
        })
      }
    }
  }
  return issues
}

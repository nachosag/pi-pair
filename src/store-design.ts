/**
 * La puerta de atomicidad del plan del hito: cada hoja en alcance necesita su
 * `Verificación:` real de un renglón en su bloque `### tNN` de `## Plan`.
 *
 * Los bloques los escribe el agente en el archivo del hito durante la
 * conversación; esto solo los valida —nada de disco, nada de texto de nota—,
 * así que `/pair:plan guardar` commitea únicamente cuando la puerta pasa.
 * Importa tipos solo de sus hermanos, la misma forma que wbs.ts /
 * wbs-design.ts.
 */

import type { Sesion } from './config.ts'
import type { WbsDoc } from './wbs.ts'

import { leafHasVerificacion } from './wbs-design.ts'

export type Fail = { ok: false; error: string }

/** `sesion` decide cuántas hojas tiene que dejar planificadas un guardado. */
export interface PlanScope {
  sesion: Sesion
  /** Hoja en curso: la única que se valida con `por_tarea`. */
  leafId: string | null
}

const fail = (error: string): Fail => ({ ok: false, error })

/**
 * Los ids que la puerta exige planificados, en orden de archivo: con `por_hito`
 * todas las hojas con id —una hoja sin id no se planifica ni se cierra— y con
 * `por_tarea` solo la hoja en curso.
 */
function scopeIds(doc: WbsDoc, scope: PlanScope): string[] {
  if (scope.sesion === 'por_tarea')
    return scope.leafId === null ? [] : [scope.leafId]
  return (doc.milestones[0]?.leaves ?? []).flatMap((l) =>
    l.id === null ? [] : [l.id],
  )
}

/**
 * La puerta de `/pair:plan guardar` sobre el archivo ya escrito: nombra la
 * primera hoja en alcance que no tiene su `Verificación:` real y lista las
 * demás que también faltan. El placeholder `(falta)` de una hoja nueva no
 * cuenta como verificación (./wbs-design.ts).
 */
export function planGate(doc: WbsDoc, scope: PlanScope): { ok: true } | Fail {
  // por_tarea aprueba solo la hoja en curso: sin una no hay nada que validar, y
  // `null` no es un id de hoja.
  if (scope.sesion === 'por_tarea' && scope.leafId === null)
    return fail(
      'No hay hoja en curso con un plan que guardar: sesion=por_tarea planifica una hoja por vez. Elegí la hoja con /pair:tarea tNN y volvé a /pair:plan guardar.',
    )
  const missing = scopeIds(doc, scope).filter(
    (id) => !leafHasVerificacion(doc, id),
  )
  const [first] = missing
  if (first === undefined) return { ok: true }
  const also =
    missing.length > 1 ? ` También faltan: ${missing.slice(1).join(', ')}.` : ''
  return fail(
    `La hoja ${first} no tiene su Verificación: real en su bloque ### ${first} de ## Plan: escribí el renglón "Verificación: <el tipo y cómo se verifica>" en el archivo del hito —el placeholder (falta) no cuenta— y volvé a /pair:plan guardar.${also}`,
  )
}

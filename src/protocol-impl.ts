import type { PairConfig, Sesion } from './config.ts'

import {
  type WbsPlanBlock,
  blockHasVerificacion,
  renderPlanBlock,
} from './wbs-design.ts'

/**
 * Phase 4 protocol messages: the `/pair:arrancar` hydration, the leaf announce
 * and the closing messages. They speak Spanish because the Pair spec
 * (workflow.md) is Spanish and these texts quote its rules; they are
 * model-facing protocol, not code.
 *
 * They live apart from the phase messages (./protocol.ts) only to keep both
 * modules under the repo line cap; ./protocol.ts re-exports them, so callers
 * and tests keep importing `./protocol.ts`.
 */

function configLine(config: PairConfig): string {
  return [
    `commit=${config.frecuencia_commit}/${config.modo_commit}`,
    `push=${config.frecuencia_push}/${config.modo_push}`,
    `sesion=${config.sesion}`,
  ].join(', ')
}

/**
 * What the harness says when the leaf cannot be worked: no plan, no
 * `Verificación:`. Having the línea is the gate; the plan itself is optional
 * (S4, S7), so this points at the one thing that has to exist and at the two
 * ways to write it: `/pair:plan`, or the AI proposing the line to the human.
 */
const NO_VERIFICACION =
  'La hoja no tiene su Verificación: en un bloque ### tNN de ## Plan, así que no se trabaja ni se cierra, y no la inventes: pedí /pair:plan. Si te delega la hoja, proponé vos la línea Verificación: —el tipo y cómo se verifica, en un renglón—, el humano la confirma o la corrige, y la guardás con /pair:plan guardar antes de implementar.'

const START_POR_HITO =
  'Arranque: decí en una línea qué se hace hoy y esperá. El humano trabaja y pregunta; no expliques el mecanismo, no propongas pasos ni adelantes los siguientes.'

const START_POR_TAREA =
  'Arranque: anunciá la hoja en curso en una línea y proponé los pasos de la hoja derivados de su plan —su idea, sus decisiones y su verificación—; avanzás de a un paso y no los persistas. El humano trabaja y pregunta; no expliques el mecanismo.'

/** The leaf line of an announce, with its state when it is already done. */
function leafLine(leafId: string, title: string, done: boolean): string {
  return done ? `${leafId} — ${title} (ya completada)` : `${leafId} — ${title}`
}

/** The block as it is written under `## Plan`, or null when it is not usable. */
function readyBlock(block: WbsPlanBlock | null): string | null {
  return blockHasVerificacion(block) ? renderPlanBlock(block) : null
}

/** One line naming text under `## Plan` that belongs to no leaf block. */
function looseWarning(loose: string): string {
  const first = (loose.split('\n')[0] ?? '').trim()
  const cut = first.length > 60 ? `${first.slice(0, 60)}…` : first
  return `Aviso: bajo ## Plan hay texto fuera de un bloque ### tNN; no se carga y no es el plan de ninguna hoja. Empieza con: "${cut}". Movelo al bloque de su hoja con /pair:plan guardar.`
}

/**
 * Session hydration for /pair:arrancar. It carries volatile state only: the
 * milestone, its prose, the leaves as a one-line index (id, title and state,
 * never a verificación: it lives in the plan block) and the plan block of the
 * leaf in curso — idea, motive, decisions, verificación and its detail, in that
 * order, never the whole `## Plan` section. With `sesion=por_tarea` there is no
 * index: the session is that leaf.
 *
 * The protocol rules live in skills/pair/SKILL.md, which Pi loads on every
 * /pair:* command: repeating them here turned the kickoff into a wall of text.
 * The closing instruction is the point of the format — with `por_hito` the
 * session answers which leaf is today's and stops; with `por_tarea` it also
 * proposes the steps of the leaf, derived from its plan and never persisted.
 */
export function hydrationMessage(opts: {
  config: PairConfig
  milestoneTitle: string
  context?: string
  leaves: { id: string | null; title: string; done: boolean }[]
  /** The leaf in curso and its plan block, if the milestone has it. */
  leaf: { id: string; title: string; block: WbsPlanBlock | null } | null
  /** Text under `## Plan` outside every `### tNN` block: warned, not loaded. */
  loosePlanText: string | null
}): string {
  const pending = opts.leaves.filter((l) => !l.done).length
  const lines = [
    '[Pair — arranque de hito]',
    `Hito actual: "${opts.milestoneTitle}" (${pending} de ${opts.leaves.length} hojas pendientes).`,
    '',
    `Configuración activa: ${configLine(opts.config)}.`,
  ]
  if (opts.context !== undefined && opts.context.trim() !== '') {
    lines.push('', 'Contexto del hito:', '', opts.context.trim())
  }
  if (opts.loosePlanText !== null) {
    lines.push('', looseWarning(opts.loosePlanText))
  }
  if (opts.config.sesion === 'por_hito') {
    lines.push(
      '',
      'Hojas del hito (una con /pair:tarea tNN):',
      '',
      ...opts.leaves.map(
        (l) => `- [${l.done ? 'x' : ' '}] ${l.id ?? 's/ID'} — ${l.title}`,
      ),
    )
  }
  if (opts.leaf) {
    lines.push(
      '',
      `Hoja en curso: ${opts.leaf.id} — ${opts.leaf.title}`,
      '',
      readyBlock(opts.leaf.block) ?? NO_VERIFICACION,
    )
  }
  lines.push(
    '',
    opts.config.sesion === 'por_tarea' ? START_POR_TAREA : START_POR_HITO,
  )
  return lines.join('\n')
}

export function leafAnnounceMessage(
  leafId: string,
  leafTitle: string,
  block: WbsPlanBlock | null,
  done = false,
): string {
  return [
    '[Pair — hoja en curso]',
    leafLine(leafId, leafTitle, done),
    '',
    readyBlock(block) ?? NO_VERIFICACION,
    '',
    'El humano implementa y vos navegás: contestá lo que pregunta y no adelantes pasos. Si te delega la hoja en lenguaje natural, la implementás vos con el bloque de plan de la hoja como guía: cambio acotado, sin extras, y después la revisa él (/pair:revisar). Puerta de calidad: /pair:revisar.',
  ].join('\n')
}

export function milestoneCloseMessage(
  milestoneTitle: string,
  leafCount: number,
): string {
  return [
    '[Pair — cierre de hito]',
    `"${milestoneTitle}" tiene sus ${leafCount} hojas completas.`,
    '',
    'Verificación rápida de integración del conjunto: ejecutá las verificaciones del proyecto (build, tests) y repasá que las hojas del hito funcionen juntas. Reportá el resultado.',
    'Si algo falla, proponé la corrección: el ajuste lo hace quien implementó la hoja.',
    'La WBS es incremental: el próximo hito todavía no está desglosado. Abrí una sesión nueva y desglosalo con /pair:wbs (Fase 2); después, si el humano quiere, hace su plan con /pair:plan (Fase 3, opcional: la Verificación: es lo único obligatorio, y sin plan la IA la propone y el humano la confirma) y recién ahí arrancá con /pair:arrancar.',
  ].join('\n')
}

export function leafAddedMessage(
  id: string,
  title: string,
  milestoneTitle: string,
  sesion: Sesion,
): string {
  const when =
    sesion === 'por_hito'
      ? 'El cambio no se cierra hasta guardar una Verificación: de un renglón con /pair:plan guardar; el plan del hito queda completo antes de la Fase 4.'
      : 'El cambio no se cierra hasta guardar una Verificación: de un renglón con /pair:plan guardar, antes de trabajar la hoja.'
  return [
    '[Pair — hoja agregada]',
    `Nueva hoja ${id} — ${title} agregada al hito "${milestoneTitle}" con estado pendiente, y su bloque ### ${id} creado en ## Plan con la Verificación: (falta) pendiente.`,
    '',
    when,
    'Una parte propuso, la otra validó, se agregó a la WBS y se continúa en la misma sesión.',
  ].join('\n')
}

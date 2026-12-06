import type { PairConfig, Sesion } from './config.ts'
import type { WbsDesignBlock } from './wbs-design.ts'

/**
 * Phase 4 protocol messages: the `/pair:start` hydration, the leaf announce and
 * the closing messages. They speak Spanish because the Pair spec (workflow.md)
 * is Spanish and these texts quote its rules; they are model-facing protocol,
 * not code.
 *
 * They live apart from the phase messages (./protocol.ts) only to keep both
 * modules under the repo line cap; ./protocol.ts re-exports them, so callers
 * and tests keep importing `./protocol.ts`.
 */

function configLine(config: PairConfig): string {
  return [
    `implementador=${config.implementador}`,
    `commit=${config.frecuencia_commit}/${config.modo_commit}`,
    `push=${config.frecuencia_push}/${config.modo_push}`,
    `sesion=${config.sesion}`,
  ].join(', ')
}

/** What the harness says when the leaf cannot be worked: no block, no Check:. */
const NO_DESIGN =
  'La hoja no tiene bloque de diseño con Check:. No lo inventes: pedí /pair:design y guardá el bloque con /pair:design save antes de trabajarla.'

const START_POR_HITO =
  'Arranque: decí en una línea qué se hace hoy y esperá. El humano trabaja y pregunta; no expliques el mecanismo, no propongas pasos ni adelantes los siguientes.'

const START_POR_TAREA =
  'Arranque: anunciá la hoja en curso en una línea y proponé los pasos de la hoja derivados de su bloque de diseño; avanzás de a un paso y no los persistas. El humano trabaja y pregunta; no expliques el mecanismo.'

/** The leaf line of an announce, with its state when it is already done. */
function leafLine(leafId: string, title: string, done: boolean): string {
  return done ? `${leafId} — ${title} (ya completada)` : `${leafId} — ${title}`
}

/** The block as it is written under `## Diseño`, or null when it is not usable. */
function readyBlock(block: WbsDesignBlock | null): string | null {
  if (!block || block.check === null) return null
  return [
    `### ${block.id} — ${block.title}`,
    '',
    `Check: ${block.check}`,
    ...(block.detail === '' ? [] : ['', block.detail]),
  ].join('\n')
}

/** One line naming text under `## Diseño` that belongs to no leaf block. */
function looseWarning(loose: string): string {
  const first = (loose.split('\n')[0] ?? '').trim()
  const cut = first.length > 60 ? `${first.slice(0, 60)}…` : first
  return `Aviso: bajo ## Diseño hay texto fuera de un bloque ### tNN; no se carga y no es diseño de ninguna hoja. Empieza con: "${cut}". Movelo al bloque de su hoja con /pair:design save.`
}

/**
 * Session hydration for /pair:start. It carries volatile state only: the
 * milestone, its prose, the leaves as a one-line index (id, title and state,
 * never a check: the check lives in the design block) and the design block of
 * the leaf in curso — never the whole `## Diseño` section. With
 * `sesion=por_tarea` there is no index: the session is that leaf.
 *
 * The protocol rules live in skills/pair/SKILL.md, which Pi loads on every
 * /pair:* command: repeating them here turned the kickoff into a wall of text.
 * The closing instruction is the point of the format — with `por_hito` the
 * session answers which leaf is today's and stops; with `por_tarea` it also
 * proposes the steps of the leaf, which are never persisted.
 */
export function hydrationMessage(opts: {
  config: PairConfig
  milestoneTitle: string
  context?: string
  leaves: { id: string | null; title: string; done: boolean }[]
  /** The leaf in curso and its design block, if the milestone has it. */
  leaf: { id: string; title: string; block: WbsDesignBlock | null } | null
  /** Text under `## Diseño` outside every `### tNN` block: warned, not loaded. */
  looseDesignText: string | null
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
  if (opts.looseDesignText !== null) {
    lines.push('', looseWarning(opts.looseDesignText))
  }
  if (opts.config.sesion === 'por_hito') {
    lines.push(
      '',
      'Hojas del hito (una con /pair:task tNN):',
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
      readyBlock(opts.leaf.block) ?? NO_DESIGN,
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
  block: WbsDesignBlock | null,
  done = false,
): string {
  return [
    '[Pair — hoja en curso]',
    leafLine(leafId, leafTitle, done),
    '',
    readyBlock(block) ?? NO_DESIGN,
    '',
    'El humano implementa y vos navegás: contestá lo que pregunta y no adelantes pasos. El contrato es el bloque de diseño de la hoja. Puerta de calidad: /pair:review.',
  ].join('\n')
}

export function iaImplementLeafMessage(
  leafId: string,
  leafTitle: string,
  block: WbsDesignBlock | null,
  done = false,
): string {
  return [
    '[Pair — implementación IA]',
    `Hoja en curso: ${leafLine(leafId, leafTitle, done)}`,
    '',
    readyBlock(block) ?? NO_DESIGN,
    '',
    'Modo implementador IA: implementás exclusivamente esta hoja, con el bloque de diseño de la hoja como contrato. Cambio acotado, sin extras. Cuando terminés, avisá para que el humano la revise (la revisión es de él: /pair:review).',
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
    'Verificación rápida de integración del conjunto: ejecutá los checks del proyecto (build, tests) y repasá que las hojas del hito funcionen juntas. Reportá el resultado.',
    'Si algo falla, proponé la corrección — sin editar código si el implementador es el humano.',
    'La WBS es incremental: el próximo hito todavía no está desglosado. Abrí una sesión nueva y desglosalo con /pair:wbs (Fase 2); después diseñalo con /pair:design (Fase 3 obligatoria: ninguna hoja arranca sin su bloque con Check:) y recién ahí arrancá con /pair:start.',
  ].join('\n')
}

export function changeMinorMessage(
  id: string,
  title: string,
  milestoneTitle: string,
  sesion: Sesion,
): string {
  const when =
    sesion === 'por_hito'
      ? 'El cambio no se cierra hasta guardar un Check: de un renglón con /pair:design save; el diseño del hito queda completo antes de la Fase 4.'
      : 'El cambio no se cierra hasta guardar un Check: de un renglón con /pair:design save, antes de trabajar la hoja.'
  return [
    '[Pair — cambio menor, en caliente]',
    `Nueva hoja ${id} — ${title} agregada al hito "${milestoneTitle}" con estado pendiente, y su bloque ### ${id} creado en ## Diseño con el Check: pendiente.`,
    '',
    when,
    'Una parte propuso, la otra validó, se agregó a la WBS y se continúa en la misma sesión.',
  ].join('\n')
}

export function changeMajorMessage(): string {
  return [
    '[Pair — cambio mayor: cambio de alcance]',
    'No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:',
    '1. Actualizá el PRD (.pair/prd/) con la ampliación o modificación de alcance.',
    '2. En una sesión limpia, agregá los nuevos hitos correspondientes a la WBS (.pair/wbs/).',
    '3. Retomá el ciclo por hito (Fases 3 y 4): /pair:design y /pair:start en sesiones nuevas.',
    '',
    'Si el cambio puede esperar, anotalo y cerrá primero el trabajo en curso.',
  ].join('\n')
}

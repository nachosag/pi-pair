import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairConfig } from '../config.ts'
import type { PairSessionState } from '../state.ts'

import { closeGitNotes } from '../commit-notes.ts'
import { milestoneCloseMessage, reviewCrossMessage } from '../protocol.ts'
import {
  findActiveMilestoneFile,
  findLeafByIdInFile,
  markLeafDoneInMilestone,
} from '../store.ts'
import {
  type WbsDoc,
  type WbsLeaf,
  leafHasVerificacion,
  pendingLeaves,
} from '../wbs.ts'
import { requireConfig } from './setup.ts'

function resolveLeaf(
  mf: { doc: WbsDoc },
  args: string,
  state: PairSessionState,
): WbsLeaf | null {
  const wanted = args.trim()
  if (wanted) return findLeafByIdInFile(mf, wanted)
  if (state.currentLeafId) {
    const found = findLeafByIdInFile(mf, state.currentLeafId)
    if (found) return found
  }
  const milestone = mf.doc.milestones[0]
  return milestone ? (pendingLeaves(milestone)[0] ?? null) : null
}

/** Git notes of a close, appended to the notify only when there are some. */
function notesSuffix(notes: string[]): string {
  return notes.length > 0 ? ` ${notes.join(' ')}` : ''
}

/**
 * Whether the milestone close has a commit/push cycle of its own to run.
 *
 * One /pair:listo runs at most one cycle: closeGitNotes commits only for the
 * frequency it is given (and pushes for that frequency, or when it committed).
 * With frecuencia_commit=por_hito the leaf close does nothing and the cycle
 * belongs to the milestone close. With por_tarea the leaf close already ran it,
 * so a second cycle would only repeat its push, or re-ask for a commit the
 * human just declined. Commits off is the exception: nothing was committed, so
 * the por_hito push still belongs to this close.
 */
function milestoneCloseNeedsCycle(config: PairConfig): boolean {
  if (config.frecuencia_commit === 'por_hito') return true
  return config.modo_commit === 'off' && config.frecuencia_push === 'por_hito'
}

export function registerQualityCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:revisar', {
    description:
      'Pair puerta de calidad: revisión cruzada de la hoja en curso, con el desvío de la idea',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      if (!mf) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:arrancar.',
          'error',
        )
        return
      }
      const leaf = resolveLeaf(mf, args, state)
      if (!leaf || leaf.id === null) {
        ctx.ui.notify(
          'No pude resolver la hoja a revisar (pasale el ID: /pair:revisar t01).',
          'error',
        )
        return
      }
      // Message-neutral: whoever did not implement the leaf reviews it.
      pi.sendUserMessage(reviewCrossMessage(leaf.id, leaf.title))
    },
  })

  pi.registerCommand('pair:listo', {
    description:
      'Pair cierre de hoja: marca completada y commitea según config; en la última hoja cierra el hito',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      if (!mf) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:arrancar.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      const leaf = resolveLeaf(mf, args, state)
      if (!leaf || leaf.id === null) {
        ctx.ui.notify(
          'No pude resolver la hoja a cerrar (pasale el ID: /pair:listo t01).',
          'error',
        )
        return
      }
      if (leaf.done) {
        ctx.ui.notify(`La hoja ${leaf.id} ya estaba completada.`, 'error')
        return
      }
      // S2: the leaf closes with its Verificación: in a `## Plan` block. The
      // harness cannot judge the verificación semantically; a real
      // `Verificación:` —non-empty, not the `(falta)` placeholder— is the gate.
      // The plan itself is optional (S4, S7).
      if (!leafHasVerificacion(mf.doc, leaf.id)) {
        ctx.ui.notify(
          `La hoja ${leaf.id} no tiene su Verificación: en un bloque ### tNN de ## Plan, así que no se cierra: pedí /pair:plan; si te delega la hoja, proponé la línea, el humano la confirma, la escribís en su bloque y la guardás con /pair:plan guardar.`,
          'error',
        )
        return
      }
      const result = markLeafDoneInMilestone(
        ctx.cwd,
        mf.number ?? milestone.number ?? -1,
        leaf.id,
      )
      if (!result.ok) {
        ctx.ui.notify(result.error, 'error')
        return
      }
      state.currentLeafId = null
      // The last pending leaf closes the milestone in the same handler: the
      // integration-verification message plus the por_hito close, so closing a
      // milestone never needs a second command. The count comes from the doc
      // captured before markLeafDoneInMilestone wrote the file, so the leaf just
      // closed still counts as pending: hence the `- 1`.
      const pendingAfterClose = pendingLeaves(milestone).length - 1
      const closesMilestone = pendingAfterClose === 0
      if (closesMilestone) {
        pi.sendUserMessage(
          milestoneCloseMessage(milestone.title, milestone.leaves.length),
        )
      }
      const notes = await closeGitNotes(ctx, cfg.config, {
        frequency: 'por_tarea',
        workMessage: `pair: ${leaf.id} — ${leaf.title}`,
        docsSubject: `hito ${mf.number ?? milestone.number}, ${leaf.id} completada`,
      })
      // The two closeGitNotes calls do not mean "always two commits": config
      // gating decides which one fires. Each commits only for its own frequency,
      // and the second one runs only when it has a cycle left to do.
      if (closesMilestone) {
        if (milestoneCloseNeedsCycle(cfg.config)) {
          notes.push(
            ...(await closeGitNotes(ctx, cfg.config, {
              frequency: 'por_hito',
              workMessage: `pair: cierre del hito "${milestone.title}"`,
              docsSubject: `cierre del hito ${mf.number ?? milestone.number}`,
            })),
          )
        }
        state.milestone = null
        ctx.ui.notify(
          `${leaf.id} completada en la WBS. Hito "${milestone.title}" cerrado: verificá la integración con la IA antes de seguir.${notesSuffix(notes)}`,
          'info',
        )
        return
      }
      const milestoneNote =
        cfg.config.sesion === 'por_tarea'
          ? ' Cerrá esta sesión: la hoja siguiente va en una conversación nueva con /pair:arrancar.'
          : ` Hojas pendientes del hito: ${pendingAfterClose}.`
      ctx.ui.notify(
        `${leaf.id} completada en la WBS.${milestoneNote}${notesSuffix(notes)}`,
        'info',
      )
    },
  })
}

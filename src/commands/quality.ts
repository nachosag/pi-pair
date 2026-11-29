import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { ModoCommit, PairConfig } from '../config.ts'
import type { PairSessionState } from '../state.ts'

import { disableNavigatorMode, enableNavigatorMode } from '../blocking.ts'
import { gitCommit, gitDiffStat } from '../git.ts'
import {
  milestoneCloseMessage,
  reviewAiImplementedNotice,
  reviewHumanImplementedMessage,
} from '../protocol.ts'
import {
  findActiveMilestoneFile,
  findLeafByIdInFile,
  markLeafDoneInMilestone,
} from '../store.ts'
import { type WbsDoc, type WbsLeaf, pendingLeaves } from '../wbs.ts'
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

/** Commit per modo_commit (auto | manual | off). Returns a human-readable note. */
async function commitPerMode(
  ctx: ExtensionCommandContext,
  message: string,
  modo: ModoCommit,
): Promise<string> {
  if (modo === 'off') return 'Commits off: gestioná el commit vos.'
  if (modo === 'manual') {
    const ok = await ctx.ui.confirm('Commit de Pair', `¿Commiteo "${message}"?`)
    if (!ok) return 'Commit salteado (modo manual).'
  }
  const result = await gitCommit(ctx.cwd, message)
  return result.ok
    ? `Commit: ${result.output.split('\n')[0] ?? result.output}`
    : `Commit falló: ${result.output}`
}

export function registerQualityCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:review', {
    description: 'Pair puerta de calidad: review cruzado de la hoja en curso',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      if (!mf) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const leaf = resolveLeaf(mf, args, state)
      if (!leaf || leaf.id === null) {
        ctx.ui.notify(
          'No pude resolver la hoja a revisar (pasale el ID: /pair:review t01).',
          'error',
        )
        return
      }
      const implementer =
        state.leafImplementer.get(leaf.id) ?? cfg.config.implementador
      if (implementer === 'humano') {
        pi.sendUserMessage(reviewHumanImplementedMessage(leaf.id, leaf.title))
      } else {
        const diff = await gitDiffStat(ctx.cwd)
        ctx.ui.notify(
          `${reviewAiImplementedNotice(leaf.id)}\n${diff.ok ? diff.output.slice(0, 2000) : ''}`,
          'info',
        )
      }
    },
  })

  pi.registerCommand('pair:done', {
    description:
      'Pair cierre de hoja: marca completada y commitea según config',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      if (!mf) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      const leaf = resolveLeaf(mf, args, state)
      if (!leaf || leaf.id === null) {
        ctx.ui.notify(
          'No pude resolver la hoja a cerrar (pasale el ID: /pair:done t01).',
          'error',
        )
        return
      }
      if (leaf.done) {
        ctx.ui.notify(`La hoja ${leaf.id} ya estaba completada.`, 'error')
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
      state.leafImplementer.delete(leaf.id)
      let note = ''
      if (cfg.config.frecuencia_commit === 'por_tarea') {
        note = await commitPerMode(
          ctx,
          `pair: ${leaf.id} — ${leaf.title}`,
          cfg.config.modo_commit,
        )
      }
      const remaining = pendingLeaves(milestone).length - 1
      const milestoneNote =
        remaining === 0
          ? ' El hito está completo: cerralo con /pair:milestone-close.'
          : cfg.config.sesion === 'por_tarea'
            ? ' Cerrá esta sesión: la hoja siguiente va en una conversación nueva con /pair:start.'
            : ` Hojas pendientes del hito: ${remaining}.`
      ctx.ui.notify(
        `${leaf.id} completada en la WBS.${milestoneNote}${note ? ` ${note}` : ''}`,
        'info',
      )
    },
  })

  pi.registerCommand('pair:milestone-close', {
    description:
      'Pair cierre de hito: verificación de integración y commit por_hito',
    handler: async (_args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      if (!mf) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      const pending = pendingLeaves(milestone)
      if (pending.length > 0) {
        ctx.ui.notify(
          `El hito "${milestone.title}" todavía tiene hojas pendientes: ${pending.map((l) => l.id).join(', ')}.`,
          'error',
        )
        return
      }
      pi.sendUserMessage(
        milestoneCloseMessage(milestone.title, milestone.leaves.length),
      )
      let note = ''
      if (cfg.config.frecuencia_commit === 'por_hito') {
        note = await commitPerMode(
          ctx,
          `pair: cierre del hito "${milestone.title}"`,
          cfg.config.modo_commit,
        )
      }
      state.milestone = null
      state.currentLeafId = null
      ctx.ui.notify(
        `Hito "${milestone.title}" cerrado. Verificá la integración con la IA antes de seguir.${note ? ` ${note}` : ''}`,
        'info',
      )
    },
  })

  pi.registerCommand('pair:delegate', {
    description:
      'Pair delegación puntual: habilita edición para la hoja en curso',
    getArgumentCompletions: (prefix: string) => {
      const options = ['on', 'off']
      const hits = options.filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg: { config: PairConfig } | null = requireConfig(ctx)
      if (!cfg) return
      const mode = args.trim().toLowerCase()
      if (mode === 'on') {
        disableNavigatorMode(pi, state.navigator)
        state.delegationArmed = true
        ctx.ui.notify(
          'Edición habilitada para la hoja en curso: la IA la implementa y después la revisás vos (/pair:review).',
          'info',
        )
      } else if (mode === 'off') {
        state.delegationArmed = false
        if (cfg.config.implementador === 'humano') {
          enableNavigatorMode(pi, state.navigator)
          ctx.ui.notify('Modo navegador restaurado.', 'info')
        } else {
          ctx.ui.notify(
            'Delegación desarmada (implementador=ia: la IA sigue con edición habilitada).',
            'info',
          )
        }
      } else {
        const iaMode = cfg.config.implementador === 'ia'
        const status = state.delegationArmed
          ? 'armada: la próxima hoja la implementa la IA y la revisás vos'
          : iaMode
            ? 'no armada (implementador=ia: la IA ya implementa cada hoja con edición habilitada)'
            : 'no armada'
        ctx.ui.notify(
          `Delegación ${status}. Formato: /pair:delegate on | off`,
          'info',
        )
      }
    },
  })
}

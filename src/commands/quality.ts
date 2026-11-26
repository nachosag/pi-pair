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
  type WbsDoc,
  type WbsLeaf,
  type WbsMilestone,
  findLeafById,
  markLeafDone,
  milestoneIsDone,
  parseWbs,
  pendingLeaves,
} from '../wbs.ts'
import { readWbs, requireConfig, writeWbs } from './setup.ts'

function findActiveMilestone(
  doc: WbsDoc,
  state: PairSessionState,
): WbsMilestone | null {
  if (!state.milestone) return null
  return doc.milestones.find((m) => m.title === state.milestone?.title) ?? null
}

function resolveLeaf(
  doc: WbsDoc,
  milestone: WbsMilestone,
  args: string,
  state: PairSessionState,
): WbsLeaf | null {
  const wanted = args.trim()
  if (wanted) {
    const found = findLeafById(doc, wanted)
    return found && found.milestone.title === milestone.title
      ? found.leaf
      : null
  }
  if (state.currentLeafId) {
    const found = findLeafById(doc, state.currentLeafId)
    if (found && found.milestone.title === milestone.title) return found.leaf
  }
  return pendingLeaves(milestone)[0] ?? null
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
      const text = readWbs(ctx)
      if (text === null) return
      const doc = parseWbs(text)
      const milestone = findActiveMilestone(doc, state)
      if (!milestone) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const leaf = resolveLeaf(doc, milestone, args, state)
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
      const text = readWbs(ctx)
      if (text === null) return
      const doc = parseWbs(text)
      const milestone = findActiveMilestone(doc, state)
      if (!milestone) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const leaf = resolveLeaf(doc, milestone, args, state)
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
      const result = markLeafDone(text, leaf.id)
      if (!result.ok) {
        ctx.ui.notify(result.error, 'error')
        return
      }
      writeWbs(ctx, result.text)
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
      const updated = parseWbs(result.text)
      const updatedMilestone = updated.milestones.find(
        (m) => m.title === milestone.title,
      )
      const remaining = updatedMilestone
        ? pendingLeaves(updatedMilestone).length
        : 0
      const milestoneNote =
        remaining === 0
          ? ' El hito está completo: cerralo con /pair:milestone-close.'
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
      const text = readWbs(ctx)
      if (text === null) return
      const doc = parseWbs(text)
      const milestone = findActiveMilestone(doc, state)
      if (!milestone) {
        ctx.ui.notify(
          'No hay hito activo: abrí la sesión de hito con /pair:start.',
          'error',
        )
        return
      }
      const pending = pendingLeaves(milestone)
      if (!milestoneIsDone(milestone)) {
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
      state.milestonePlanAgreed = false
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
          'Delegación armada: edición habilitada. La próxima hoja (/pair:task) la implementa la IA y la revisión será tuya.',
          'info',
        )
      } else if (mode === 'off') {
        state.delegationArmed = false
        if (cfg.config.implementador === 'humano')
          enableNavigatorMode(pi, state.navigator)
        ctx.ui.notify('Delegación desarmada: volvé al modo navegador.', 'info')
      } else {
        ctx.ui.notify(
          `Delegación: ${state.delegationArmed ? 'armada (IA implementa la próxima hoja)' : 'desarmada'}. Usá /pair:delegate on|off.`,
          'info',
        )
      }
    },
  })
}

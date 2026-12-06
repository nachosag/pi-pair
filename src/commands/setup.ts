import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'

import { commitDocsNow } from '../commit-notes.ts'
import {
  PAIR_PRD_DIR,
  PAIR_WBS_DIR,
  type PairConfig,
  applyConfigArgs,
  loadConfig,
  saveConfig,
} from '../config.ts'
import { leafAddedMessage, prdPhaseMessage, wbsPhaseMessage } from '../protocol.ts'
import {
  addLeafToMilestone,
  currentMilestoneFile,
  findActiveMilestoneFile,
  prdExists,
  readMilestoneFiles,
} from '../store.ts'

/** Shared helpers for command modules. */

export function requireConfig(
  ctx: ExtensionCommandContext,
): { config: PairConfig } | null {
  const load = loadConfig(ctx.cwd)
  if (!load.ok) {
    ctx.ui.notify(
      `.pair/config.json inválido:\n${load.errors.join('\n')}`,
      'error',
    )
    return null
  }
  return { config: load.config }
}

function configSummary(config: PairConfig): string {
  return [
    `frecuencia_commit=${config.frecuencia_commit}`,
    `modo_commit=${config.modo_commit}`,
    `frecuencia_push=${config.frecuencia_push}`,
    `modo_push=${config.modo_push}`,
    `sesion=${config.sesion}`,
  ].join('\n')
}

/**
 * The leaf-add target: the session's milestone when there is one, otherwise the
 * first milestone of the WBS that still has pending leaves (Fase 2 sessions run
 * before /pair:start, so there is often no session milestone yet).
 */
function leafTarget(
  root: string,
  state: PairSessionState,
): { number: number; title: string } | null {
  const active = findActiveMilestoneFile(root, state.milestone)
  const milestone =
    active?.doc.milestones[0] ??
    currentMilestoneFile(root)?.doc.milestones[0] ??
    null
  if (!milestone || milestone.number === null) return null
  return { number: milestone.number, title: milestone.title }
}

/** `/pair:wbs add "Título"` may arrive with the quotes typed. */
function unquote(raw: string): string {
  return raw.replace(/^"(.*)"$/u, '$1').trim()
}

export function registerSetupCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:config', {
    description: 'Pair: leer o setear configuración (clave=valor ...)',
    getArgumentCompletions: (prefix: string) => {
      const options = [
        'frecuencia_commit=por_tarea',
        'frecuencia_commit=por_hito',
        'modo_commit=auto',
        'modo_commit=manual',
        'modo_commit=off',
        'frecuencia_push=por_tarea',
        'frecuencia_push=por_hito',
        'modo_push=auto',
        'modo_push=manual',
        'modo_push=off',
        'sesion=por_hito',
        'sesion=por_tarea',
      ]
      const hits = options.filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const load = loadConfig(ctx.cwd)
      if (!load.ok) {
        ctx.ui.notify(
          `.pair/config.json inválido:\n${load.errors.join('\n')}`,
          'error',
        )
        return
      }
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens.length === 0) {
        ctx.ui.notify(
          `Configuración Pair${load.explicit ? '' : ' (defaults, sin .pair/config.json)'}:\n${configSummary(load.config)}`,
          'info',
        )
        return
      }
      const result = applyConfigArgs(load.config, tokens)
      if (!result.ok) {
        ctx.ui.notify(result.errors.join('\n'), 'error')
        return
      }
      saveConfig(ctx.cwd, result.config)
      ctx.ui.notify(
        `.pair/config.json actualizado:\n${configSummary(result.config)}`,
        'info',
      )
    },
  })

  pi.registerCommand('pair:prd', {
    description:
      'Pair Fase 1: PRD; con `save` commitea los docs y cierra la fase',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['save', 'delegar'].filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens[0] === 'save') {
        const cfg = requireConfig(ctx)
        if (!cfg) return
        if (!prdExists(ctx.cwd)) {
          ctx.ui.notify('No hay PRD en .pair/prd/ para guardar.', 'error')
          return
        }
        ctx.ui.notify(
          await commitDocsNow(ctx, cfg.config, tokens.slice(1).join(' '), [
            PAIR_PRD_DIR,
          ]),
          'info',
        )
        return
      }
      const hasPrd = prdExists(ctx.cwd)
      const iaDrafts = /\b(delegar|redacta)\b/iu.test(args)
      pi.setSessionName('Pair — PRD')
      pi.sendUserMessage(prdPhaseMessage(hasPrd, iaDrafts))
    },
  })

  pi.registerCommand('pair:wbs', {
    description:
      'Pair Fase 2: desglose y validación; con `add <título>` agrega una hoja al hito, con `save` commitea los docs',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['add', 'save', '1', '3'].filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens[0] === 'add') {
        const cfg = requireConfig(ctx)
        if (!cfg) return
        const title = unquote(tokens.slice(1).join(' '))
        if (title === '') {
          ctx.ui.notify(
            'Formato: /pair:wbs add <título>. El título no lleva check: el comando le crea su bloque ### tNN en ## Diseño con el Check: pendiente.',
            'error',
          )
          return
        }
        const target = leafTarget(ctx.cwd, state)
        if (!target) {
          ctx.ui.notify(
            'No encontré un hito con número en .pair/wbs/ donde agregar la hoja: desglosá el hito primero (Fase 2).',
            'error',
          )
          return
        }
        const result = addLeafToMilestone(ctx.cwd, target.number, title)
        if (!result.ok) {
          ctx.ui.notify(result.error, 'error')
          return
        }
        pi.sendUserMessage(
          leafAddedMessage(
            result.id,
            title,
            target.title,
            cfg.config.sesion,
          ),
        )
        return
      }
      if (tokens[0] === 'save') {
        const cfg = requireConfig(ctx)
        if (!cfg) return
        const { files, issues } = readMilestoneFiles(ctx.cwd)
        if (files.length === 0) {
          ctx.ui.notify('No hay hitos en .pair/wbs/ para guardar.', 'error')
          return
        }
        const errors = issues.filter((i) => i.kind === 'error')
        if (errors.length > 0) {
          ctx.ui.notify(
            `No guardo una WBS con invariantes rotas:\n${errors.map((e) => e.message).join('\n')}`,
            'error',
          )
          return
        }
        ctx.ui.notify(
          await commitDocsNow(ctx, cfg.config, tokens.slice(1).join(' '), [
            PAIR_WBS_DIR,
          ]),
          'info',
        )
        return
      }
      const hasPrd = prdExists(ctx.cwd)
      const windowArg = Math.trunc(Number(args.trim()))
      const window =
        Number.isInteger(windowArg) && windowArg > 0 ? windowArg : 1
      pi.setSessionName('Pair — WBS')
      const { files, issues } = readMilestoneFiles(ctx.cwd)
      if (files.length === 0) {
        const summary =
          issues.length > 0
            ? issues.map((i) => `[${i.kind}] ${i.message}`).join('\n')
            : 'No encuentro hitos en .pair/wbs/.'
        if (issues.some((i) => i.kind === 'error')) {
          ctx.ui.notify(summary, 'error')
        }
        pi.sendUserMessage(
          `${wbsPhaseMessage(hasPrd, window)}\n\nValidación de la WBS actual (.pair/wbs/):\n${summary}`,
        )
        return
      }
      const leaves = files.flatMap((f) =>
        f.doc.milestones.flatMap((m) => m.leaves),
      )
      const pending = leaves.filter((l) => !l.done).length
      const summary =
        issues.length === 0
          ? `WBS válida: ${files.length} hitos, ${leaves.length} hojas (${pending} pendientes) en .pair/wbs/.`
          : issues.map((i) => `[${i.kind}] ${i.message}`).join('\n')
      const hasErrors = issues.some((i) => i.kind === 'error')
      if (hasErrors) ctx.ui.notify(summary, 'error')
      pi.sendUserMessage(
        `${wbsPhaseMessage(hasPrd, window)}\n\nValidación de la WBS actual (.pair/wbs/):\n${summary}`,
      )
    },
  })
}

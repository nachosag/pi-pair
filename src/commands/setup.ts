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
  loadConfig,
} from '../config.ts'
import {
  leafAddedMessage,
  prdPhaseMessage,
  wbsPhaseMessage,
} from '../protocol.ts'
import {
  addLeafToMilestone,
  currentMilestoneFile,
  findActiveMilestoneFile,
  prdExists,
  readMilestoneFiles,
} from '../store.ts'
import { registerConfigCommand } from './config-command.ts'

/** Shared helpers for command modules. */

/**
 * Verbs the protocol family knows: a bare old or sibling verb is never a hito
 * selector nor a window number, so it gets an answer instead of a false
 * negative.
 */
const FAMILY_VERBS: ReadonlySet<string> = new Set([
  'save',
  'add',
  'agregar',
  'delegar',
])

/** `/pair:plan save` is a verb, not a milestone selector. */
export function isFamilyVerb(word: string): boolean {
  return FAMILY_VERBS.has(word)
}

/** Names the retired verb and the Spanish one the command takes instead. */
export function renamedVerbMessage(
  command: string,
  old: string,
  current: string,
): string {
  return `"${old}" no es un subcomando de ${command}: el verbo es "${current}".`
}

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

/**
 * The leaf-add target: the session's milestone when there is one, otherwise the
 * first milestone of the WBS that still has pending leaves (Fase 2 sessions run
 * before /pair:arrancar, so there is often no session milestone yet).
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

/** `/pair:wbs agregar "Título"` may arrive with the quotes typed. */
function unquote(raw: string): string {
  return raw.replace(/^"(.*)"$/u, '$1').trim()
}

export function registerSetupCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  registerConfigCommand(pi)

  pi.registerCommand('pair:prd', {
    description:
      'Pair Fase 1: PRD; con `guardar` commitea los docs y cierra la fase',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['guardar', 'delegar'].filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens[0] === 'save') {
        ctx.ui.notify(
          renamedVerbMessage('/pair:prd', tokens[0], 'guardar'),
          'error',
        )
        return
      }
      if (tokens[0] === 'guardar') {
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
      'Pair Fase 2: desglose y validación; con `agregar <título>` agrega una hoja al hito, con `guardar` commitea los docs',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['agregar', 'guardar', '1', '3'].filter((o) =>
        o.startsWith(prefix),
      )
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens[0] === 'add' || tokens[0] === 'save') {
        ctx.ui.notify(
          renamedVerbMessage(
            '/pair:wbs',
            tokens[0],
            tokens[0] === 'add' ? 'agregar' : 'guardar',
          ),
          'error',
        )
        return
      }
      if (tokens[0] === 'agregar') {
        const cfg = requireConfig(ctx)
        if (!cfg) return
        const title = unquote(tokens.slice(1).join(' '))
        if (title === '') {
          ctx.ui.notify(
            'Formato: /pair:wbs agregar <título>. El título no lleva verificación: el comando le crea su bloque ### tNN en ## Plan con la Verificación: (falta) pendiente.',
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
          leafAddedMessage(result.id, title, target.title, cfg.config.sesion),
        )
        return
      }
      if (tokens[0] === 'guardar') {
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

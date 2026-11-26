import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import fs from 'node:fs'

import {
  type PairConfig,
  applyConfigArgs,
  loadConfig,
  prdPath,
  saveConfig,
  wbsPath,
} from '../config.ts'
import { prdPhaseMessage, wbsPhaseMessage } from '../protocol.ts'
import { parseWbs, validateWbs } from '../wbs.ts'

/** Shared helpers for command modules. */

export function requireConfig(
  ctx: ExtensionCommandContext,
): { config: PairConfig } | null {
  const load = loadConfig(ctx.cwd)
  if (!load.ok) {
    ctx.ui.notify(
      `pair/config.json inválido:\n${load.errors.join('\n')}`,
      'error',
    )
    return null
  }
  return { config: load.config }
}

export function readWbsText(cwd: string): string | null {
  const file = wbsPath(cwd)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
}

export function readWbs(ctx: ExtensionCommandContext): string | null {
  const text = readWbsText(ctx.cwd)
  if (text === null) {
    ctx.ui.notify(
      'No encuentro pair/WBS.md. Corré /pair:wbs primero (Fase 2).',
      'error',
    )
  }
  return text
}

export function writeWbs(ctx: ExtensionCommandContext, text: string): void {
  fs.mkdirSync(`${ctx.cwd}/pair`, { recursive: true })
  fs.writeFileSync(wbsPath(ctx.cwd), text, 'utf8')
}

function configSummary(config: PairConfig): string {
  return [
    `implementador=${config.implementador}`,
    `granularidad_planeamiento=${config.granularidad_planeamiento}`,
    `frecuencia_commit=${config.frecuencia_commit}`,
    `modo_commit=${config.modo_commit}`,
  ].join('\n')
}

export function registerSetupCommands(pi: ExtensionAPI): void {
  pi.registerCommand('pair:config', {
    description: 'Pair: leer o setear configuración (clave=valor ...)',
    getArgumentCompletions: (prefix: string) => {
      const options = [
        'implementador=humano',
        'implementador=ia',
        'granularidad_planeamiento=por_tarea',
        'granularidad_planeamiento=por_hito',
        'frecuencia_commit=por_tarea',
        'frecuencia_commit=por_hito',
        'modo_commit=auto',
        'modo_commit=manual',
        'modo_commit=off',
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
          `pair/config.json inválido:\n${load.errors.join('\n')}`,
          'error',
        )
        return
      }
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      if (tokens.length === 0) {
        ctx.ui.notify(
          `Configuración Pair${load.explicit ? '' : ' (defaults, sin pair/config.json)'}:\n${configSummary(load.config)}`,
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
        `pair/config.json actualizado:\n${configSummary(result.config)}`,
        'info',
      )
    },
  })

  pi.registerCommand('pair:prd', {
    description: 'Pair Fase 1: acotamiento y validación cruzada del PRD',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const hasPrd = fs.existsSync(prdPath(ctx.cwd))
      const iaDrafts = /\b(delegar|redacta)\b/iu.test(args)
      pi.setSessionName('Pair — PRD')
      pi.sendUserMessage(prdPhaseMessage(hasPrd, iaDrafts))
    },
  })

  pi.registerCommand('pair:wbs', {
    description: 'Pair Fase 2: desglose de trabajo y validación de invariantes',
    handler: async (_args: string, ctx: ExtensionCommandContext) => {
      const hasPrd = fs.existsSync(prdPath(ctx.cwd))
      pi.setSessionName('Pair — WBS')
      const file = wbsPath(ctx.cwd)
      if (fs.existsSync(file)) {
        const doc = parseWbs(fs.readFileSync(file, 'utf8'))
        const issues = validateWbs(doc)
        const leaves = doc.milestones.flatMap((m) => m.leaves)
        const pending = leaves.filter((l) => !l.done).length
        const summary =
          issues.length === 0
            ? `WBS válida: ${doc.milestones.length} hitos, ${leaves.length} hojas (${pending} pendientes).`
            : issues.map((i) => `[${i.kind}] ${i.message}`).join('\n')
        const hasErrors = issues.some((i) => i.kind === 'error')
        if (hasErrors) ctx.ui.notify(summary, 'error')
        pi.sendUserMessage(
          `${wbsPhaseMessage(hasPrd)}\n\nValidación de la WBS actual (pair/WBS.md):\n${summary}`,
        )
      } else {
        pi.sendUserMessage(wbsPhaseMessage(hasPrd))
      }
    },
  })
}

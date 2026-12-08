/**
 * The `/pair:config` command: read the effective configuration or set keys with
 * `clave=valor ...`. It lives in its own module so the setup commands module
 * stays under the oxlint per-file and per-function line limits.
 */

import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import {
  type PairConfig,
  applyConfigArgs,
  loadConfig,
  saveConfig,
} from '../config.ts'

function configSummary(config: PairConfig): string {
  return [
    `frecuencia_commit=${config.frecuencia_commit}`,
    `modo_commit=${config.modo_commit}`,
    `frecuencia_push=${config.frecuencia_push}`,
    `modo_push=${config.modo_push}`,
    `sesion=${config.sesion}`,
  ].join('\n')
}

export function registerConfigCommand(pi: ExtensionAPI): void {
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
}

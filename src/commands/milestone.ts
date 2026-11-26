import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { Implementador } from '../config.ts'
import type { PairSessionState } from '../state.ts'

import { enableNavigatorMode } from '../blocking.ts'
import {
  changeMajorMessage,
  changeMinorMessage,
  hydrationMessage,
  iaImplementLeafMessage,
  leafAnnounceMessage,
  planningByMilestoneMessage,
  planningByTaskMessage,
} from '../protocol.ts'
import {
  type WbsDoc,
  type WbsLeaf,
  type WbsMilestone,
  addLeaf,
  currentMilestone,
  findLeafById,
  leafDetail,
  milestoneSlice,
  parseWbs,
  pendingLeaves,
  validateWbs,
} from '../wbs.ts'
import { readWbs, readWbsText, requireConfig, writeWbs } from './setup.ts'

function findActiveMilestone(
  doc: WbsDoc,
  state: PairSessionState,
): WbsMilestone | null {
  if (!state.milestone) return null
  return doc.milestones.find((m) => m.title === state.milestone?.title) ?? null
}

export function registerMilestoneCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  registerStartCommand(pi, state)
  registerTaskCommand(pi, state)
  registerChangeCommand(pi, state)
}

function registerStartCommand(pi: ExtensionAPI, state: PairSessionState): void {
  pi.registerCommand('pair:start', {
    description:
      'Pair Fase 3: hidratar la sesión con el hito actual (PRD excluido)',
    getArgumentCompletions: (prefix: string) => {
      const text = readWbsText(process.cwd())
      if (text === null) return null
      const doc = parseWbs(text)
      const items = doc.milestones.map((m) => ({
        value: String(m.number ?? m.title),
        label: `Hito ${m.number ?? '?'} — ${m.title}`,
      }))
      const hits = items.filter((i) => i.value.startsWith(prefix))
      return hits.length > 0 ? hits : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const text = readWbs(ctx)
      if (text === null) return
      const doc = parseWbs(text)
      const errors = validateWbs(doc).filter((i) => i.kind === 'error')
      if (errors.length > 0) {
        ctx.ui.notify(
          `La WBS tiene invariantes rotas (corregilas con /pair:wbs):\n${errors.map((e) => e.message).join('\n')}`,
          'error',
        )
        return
      }
      const selector = args.trim()
      const milestone = selector
        ? (findLeafById(doc, selector)?.milestone ??
          doc.milestones.find((m) => String(m.number) === selector) ??
          doc.milestones.find((m) =>
            m.title.toLowerCase().includes(selector.toLowerCase()),
          ) ??
          null)
        : currentMilestone(doc)
      if (!milestone) {
        ctx.ui.notify(
          selector
            ? `No encontré el hito "${selector}".`
            : 'No quedan hitos pendientes en la WBS 🎉',
          'error',
        )
        return
      }
      const slice =
        milestoneSlice(text, String(milestone.number ?? milestone.title)) ??
        milestoneSlice(text, milestone.title) ??
        ''
      // Disposable sessions: every /pair:start resets protocol state.
      state.milestone = { number: milestone.number, title: milestone.title }
      state.currentLeafId = null
      state.leafImplementer = new Map()
      state.milestonePlanAgreed = false
      const navigatorActive = cfg.config.implementador === 'humano'
      if (navigatorActive) enableNavigatorMode(pi, state.navigator)
      pi.setSessionName(`Pair — Hito: ${milestone.title}`)
      pi.sendUserMessage(
        hydrationMessage({
          config: cfg.config,
          milestoneTitle: milestone.title,
          slice,
          pendingCount: pendingLeaves(milestone).length,
          navigatorActive,
        }),
      )
      ctx.ui.notify(
        navigatorActive
          ? 'Modo navegador activo: edición bloqueada por el harness. Delegación puntual: /pair:delegate on.'
          : 'Modo implementador IA activo.',
        'info',
      )
    },
  })
}

function registerTaskCommand(pi: ExtensionAPI, state: PairSessionState): void {
  pi.registerCommand('pair:task', {
    description:
      'Pair Fase 3: planeamiento y hoja en curso (según granularidad)',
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
      let leaf: WbsLeaf | undefined
      const wanted = args.trim()
      if (wanted) {
        const found = findLeafById(doc, wanted)
        leaf =
          found && found.milestone.title === milestone.title
            ? found.leaf
            : undefined
        if (!leaf) {
          ctx.ui.notify(
            `No encontré la hoja ${wanted} en el hito "${milestone.title}".`,
            'error',
          )
          return
        }
      } else {
        leaf = pendingLeaves(milestone)[0]
      }
      if (!leaf || leaf.id === null) {
        ctx.ui.notify(
          leaf
            ? 'La hoja no tiene ID; corregila con /pair:wbs (se auto-asignan al agregar tareas).'
            : 'No quedan hojas pendientes en este hito. Cerralo con /pair:milestone-close.',
          leaf ? 'error' : 'info',
        )
        return
      }
      // Implementer bookkeeping: a pending delegation marks this leaf as IA's.
      const implementer: Implementador = state.delegationArmed
        ? 'ia'
        : cfg.config.implementador
      state.delegationArmed = false
      state.leafImplementer.set(leaf.id, implementer)
      state.currentLeafId = leaf.id
      if (implementer === 'humano') enableNavigatorMode(pi, state.navigator)
      const detail = leafDetail(text, leaf.lineIndex)
      if (
        cfg.config.granularidad_planeamiento === 'por_hito' &&
        !state.milestonePlanAgreed
      ) {
        state.milestonePlanAgreed = true
        pi.sendUserMessage(
          planningByMilestoneMessage(
            milestone.title,
            pendingLeaves(milestone).length,
          ),
        )
        return
      }
      if (implementer === 'ia') {
        pi.sendUserMessage(iaImplementLeafMessage(leaf.id, leaf.title, detail))
      } else if (cfg.config.granularidad_planeamiento === 'por_hito') {
        pi.sendUserMessage(leafAnnounceMessage(leaf.id, leaf.title, detail))
      } else {
        pi.sendUserMessage(planningByTaskMessage(leaf.id, leaf.title, detail))
      }
    },
  })
}

function registerChangeCommand(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:change', {
    description:
      'Pair gestión de cambios: menor (en caliente) o mayor (alcance)',
    getArgumentCompletions: (prefix: string) => {
      const options = ['menor', 'mayor']
      const hits = options.filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const text = readWbs(ctx)
      if (text === null) return
      const [kind, ...rest] = args.trim().split(/\s+/)
      const body = rest.join(' ')
      if (kind !== 'menor') {
        // "mayor" or no kind: treat as major scope change guidance.
        pi.sendUserMessage(changeMajorMessage())
        return
      }
      const milestone = findActiveMilestone(parseWbs(text), state)
      if (!milestone || milestone.number === null) {
        ctx.ui.notify(
          'Un cambio menor necesita un hito activo con número (/pair:start). Si el cambio no puede esperar al hito siguiente, es cambio mayor.',
          'error',
        )
        return
      }
      const sep = body.indexOf('::')
      const title = (sep === -1 ? body : body.slice(0, sep)).trim()
      const detail = sep === -1 ? '' : body.slice(sep + 2).trim()
      if (title === '') {
        ctx.ui.notify(
          'Formato: /pair:change menor "Título de la hoja" :: detalle libre (acordado antes con la otra parte).',
          'error',
        )
        return
      }
      const result = addLeaf(text, milestone.number, title, detail)
      if (!result.ok) {
        ctx.ui.notify(result.error, 'error')
        return
      }
      writeWbs(ctx, result.text)
      pi.sendUserMessage(
        changeMinorMessage(title, detail, result.id, milestone.title),
      )
    },
  })
}

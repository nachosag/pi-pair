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
} from '../protocol.ts'
import {
  type MilestoneFile,
  addLeafToMilestone,
  findActiveMilestoneFile,
  findLeafByIdInFile,
  readMilestoneFiles,
} from '../store.ts'
import {
  type WbsLeaf,
  designBlockOf,
  findLeafById,
  milestoneContext,
  pendingLeaves,
} from '../wbs.ts'
import { requireConfig } from './setup.ts'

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
      'Pair Fase 4: hidrata el hito (o la hoja) y el bloque de diseño de la hoja en curso (PRD excluido)',
    getArgumentCompletions: (prefix: string) => {
      const { files } = readMilestoneFiles(process.cwd())
      const items = files.map((f) => ({
        value: String(f.number ?? f.fileName),
        label: `Hito ${f.number ?? '?'} — ${f.title}`,
      }))
      const hits = items.filter((i) => i.value.startsWith(prefix))
      return hits.length > 0 ? hits : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const { files, issues } = readMilestoneFiles(ctx.cwd)
      if (files.length === 0) {
        const detail =
          issues.length > 0
            ? `:\n${issues.map((i) => `[${i.kind}] ${i.message}`).join('\n')}`
            : '. Corré /pair:wbs primero (Fase 2).'
        ctx.ui.notify(
          `No encontré hitos utilizables en .pair/wbs/${detail}`,
          'error',
        )
        return
      }
      const errors = issues.filter((i) => i.kind === 'error')
      if (errors.length > 0) {
        ctx.ui.notify(
          `La WBS tiene invariantes rotas (corregilas con /pair:wbs):\n${errors.map((e) => e.message).join('\n')}`,
          'error',
        )
        return
      }
      const selector = args.trim().toLowerCase()
      let mf: MilestoneFile | null = null
      if (selector) {
        mf = files.find((f) => findLeafById(f.doc, selector) !== null) ?? null
        if (!mf) {
          mf =
            files.find((f) => String(f.number) === selector) ??
            files.find((f) => `h${f.number}` === selector) ??
            files.find((f) => f.title.toLowerCase().includes(selector)) ??
            null
        }
      } else {
        mf =
          files.find((f) => {
            const m = f.doc.milestones[0]
            return m ? pendingLeaves(m).length > 0 : false
          }) ?? null
      }
      if (!mf) {
        ctx.ui.notify(
          selector
            ? `No encontré el hito "${selector}".`
            : 'No hay ningún hito pendiente desglosado. La WBS es incremental: corré /pair:wbs en una sesión nueva (Fase 2) para desglosar el próximo, y después /pair:start.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      // Disposable sessions: every /pair:start resets protocol state.
      state.milestone = { number: mf.number, title: mf.title }
      state.currentLeafId = null
      state.leafImplementer = new Map()
      const navigatorActive = cfg.config.implementador === 'humano'
      const nextLeaf = pendingLeaves(milestone).find((l) => l.id !== null)
      // The design is hydrated per leaf, in both modes: only this leaf's block
      // enters, never the whole `## Diseño` section (S6).
      const leaf =
        nextLeaf && nextLeaf.id
          ? {
              id: nextLeaf.id,
              title: nextLeaf.title,
              block: designBlockOf(mf.doc, nextLeaf.id),
            }
          : null
      if (navigatorActive) enableNavigatorMode(pi, state.navigator)
      pi.setSessionName(`Pair — Hito: ${mf.title}`)
      pi.sendUserMessage(
        hydrationMessage({
          config: cfg.config,
          milestoneTitle: mf.title,
          context: milestoneContext(mf.text),
          leaves: milestone.leaves,
          leaf,
          looseDesignText:
            milestone.looseDesignText === '' ? null : milestone.looseDesignText,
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
      'Pair Fase 4: hoja en curso con su bloque de diseño (el nodo hoja a implementar)',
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
      let leaf: WbsLeaf | null = null
      const wanted = args.trim()
      if (wanted) {
        leaf = findLeafByIdInFile(mf, wanted)
        if (!leaf) {
          ctx.ui.notify(
            `No encontré la hoja ${wanted} en el hito "${mf.title}".`,
            'error',
          )
          return
        }
      } else {
        leaf = pendingLeaves(milestone)[0] ?? null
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
      // The next block is loaded on demand, when this leaf becomes current.
      const block = designBlockOf(mf.doc, leaf.id)
      if (implementer === 'ia') {
        pi.sendUserMessage(
          iaImplementLeafMessage(leaf.id, leaf.title, block, leaf.done),
        )
      } else {
        pi.sendUserMessage(
          leafAnnounceMessage(leaf.id, leaf.title, block, leaf.done),
        )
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
      const [kind, ...rest] = args.trim().split(/\s+/u)
      if (kind !== 'menor') {
        // "mayor" or no kind: treat as major scope change guidance.
        pi.sendUserMessage(changeMajorMessage())
        return
      }
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const mf = findActiveMilestoneFile(ctx.cwd, state.milestone)
      const milestone = mf?.doc.milestones[0]
      if (!mf || !milestone || milestone.number === null) {
        ctx.ui.notify(
          'Un cambio menor necesita un hito activo con número (/pair:start). Si el cambio no puede esperar al hito siguiente, es cambio mayor.',
          'error',
        )
        return
      }
      const title = unquote(rest.join(' '))
      if (title === '') {
        ctx.ui.notify(
          'Formato: /pair:change menor "Título de la hoja". El título no lleva check: el comando le crea su bloque ### tNN en ## Diseño con el Check: pendiente.',
          'error',
        )
        return
      }
      const result = addLeafToMilestone(ctx.cwd, milestone.number, title)
      if (!result.ok) {
        ctx.ui.notify(result.error, 'error')
        return
      }
      pi.sendUserMessage(
        changeMinorMessage(
          result.id,
          title,
          milestone.title,
          cfg.config.sesion,
        ),
      )
    },
  })
}

/** `/pair:change menor "Título"` may arrive with the quotes typed. */
function unquote(raw: string): string {
  return raw.replace(/^"(.*)"$/u, '$1').trim()
}

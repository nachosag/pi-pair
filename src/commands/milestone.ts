import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'

import { hydrationMessage, leafAnnounceMessage } from '../protocol.ts'
import {
  type MilestoneFile,
  findActiveMilestoneFile,
  findLeafByIdInFile,
  readMilestoneFiles,
} from '../store.ts'
import {
  type WbsLeaf,
  findLeafById,
  milestoneContext,
  pendingLeaves,
  planBlockOf,
} from '../wbs.ts'
import { requireConfig } from './setup.ts'

export function registerMilestoneCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  registerStartCommand(pi, state)
  registerTaskCommand(pi, state)
}

function registerStartCommand(pi: ExtensionAPI, state: PairSessionState): void {
  pi.registerCommand('pair:arrancar', {
    description:
      'Pair Fase 4: arranca la sesión con el hito (o la hoja) y el bloque de plan de la hoja en curso (PRD excluido)',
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
            : 'No hay ningún hito pendiente desglosado. La WBS es incremental: corré /pair:wbs en una sesión nueva (Fase 2) para desglosar el próximo, y después /pair:arrancar.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      // Disposable sessions: every /pair:arrancar resets protocol state.
      state.milestone = { number: mf.number, title: mf.title }
      state.currentLeafId = null
      const nextLeaf = pendingLeaves(milestone).find((l) => l.id !== null)
      // The plan is hydrated per leaf, in both granularities: only this leaf's
      // block enters — idea, motive, decisions and verificación, in that
      // order — never the whole `## Plan` section (S6).
      const leaf =
        nextLeaf && nextLeaf.id
          ? {
              id: nextLeaf.id,
              title: nextLeaf.title,
              block: planBlockOf(mf.doc, nextLeaf.id),
            }
          : null
      pi.setSessionName(`Pair — Hito: ${mf.title}`)
      pi.sendUserMessage(
        hydrationMessage({
          config: cfg.config,
          milestoneTitle: mf.title,
          context: milestoneContext(mf.text),
          leaves: milestone.leaves,
          leaf,
          loosePlanText:
            milestone.loosePlanText === '' ? null : milestone.loosePlanText,
        }),
      )
    },
  })
}

function registerTaskCommand(pi: ExtensionAPI, state: PairSessionState): void {
  pi.registerCommand('pair:tarea', {
    description:
      'Pair Fase 4: hoja en curso con su bloque de plan (el nodo hoja a implementar)',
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
            : 'No quedan hojas pendientes en este hito: si el hito no está cerrado, cerralo con /pair:listo.',
          leaf ? 'error' : 'info',
        )
        return
      }
      state.currentLeafId = leaf.id
      // The next block is loaded on demand, when this leaf becomes current.
      const block = planBlockOf(mf.doc, leaf.id)
      pi.sendUserMessage(
        leafAnnounceMessage(leaf.id, leaf.title, block, leaf.done),
      )
    },
  })
}

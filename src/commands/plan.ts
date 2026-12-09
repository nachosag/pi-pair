import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'
import type { MilestoneFile } from '../store.ts'

import { commitDocsNow } from '../commit-notes.ts'
import { PAIR_WBS_DIR } from '../config.ts'
import { planPhaseMessage, planSavedMessage } from '../protocol.ts'
import { planGate } from '../store-design.ts'
import {
  currentMilestoneFile,
  findActiveMilestoneFile,
  findMilestoneFile,
} from '../store.ts'
import { renderPlanBlock } from '../wbs-design.ts'
import {
  type WbsLeaf,
  type WbsPlanBlock,
  leafHasVerificacion,
  milestoneContext,
  pendingLeaves,
  planBlockOf,
  stripPlanSection,
} from '../wbs.ts'
import { isFamilyVerb, renamedVerbMessage, requireConfig } from './setup.ts'

/**
 * Leaf in curso: the one /pair:tarea picked in this session, else the first
 * leaf still pending (`por_tarea` plans one leaf at a time).
 *
 * An id-less leaf is never in curso: with no `currentLeafId` it used to match
 * `l.id === null` and hydration carried id `null`. Only leaves with an id are
 * planned, worked or closed.
 */
function leafInPlay(
  state: PairSessionState,
  mf: MilestoneFile,
): WbsLeaf | null {
  const m = mf.doc.milestones[0]
  const leaves = m?.leaves ?? []
  const current = state.currentLeafId
  const mine =
    current === null ? undefined : leaves.find((l) => l.id === current)
  const next =
    m === undefined ? null : pendingLeaves(m).find((l) => l.id !== null)
  return mine ?? next ?? leaves.find((l) => l.id !== null) ?? null
}

/** The leaf's block as it is written in the note, or null when there is none. */
function blockText(block: WbsPlanBlock | null): string | null {
  return block === null ? null : renderPlanBlock(block)
}

/**
 * Pair Fase 3: Plan (opcional). /pair:plan hydrates the current milestone and
 * its leaves without a `Verificación:`, or —with `sesion=por_tarea`— just the
 * leaf in curso and its block. The agent writes the `### tNN` blocks into the
 * milestone file while the conversation goes; `/pair:plan guardar` is bare and
 * is the atomicity gate: it validates that every leaf in scope has its real
 * `Verificación:` (non-empty, not the `(falta)` placeholder) in `## Plan` and
 * commits. The plan text never travels as a command argument.
 */
export function registerPlanCommand(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:plan', {
    description:
      'Pair Fase 3: plan de la hoja o del hito (opcional); `guardar` valida la Verificación: de cada hoja en ## Plan y commitea',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['guardar'].filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const sesion = cfg.config.sesion
      const [verb] = args.trim().split(/\s+/u)
      const isSave = verb === 'guardar'
      // A retired or sibling verb (`save`, `add`, `agregar`, `delegar`) is not a
      // selector: "no encontré el hito save" would hide the real fix.
      if (verb !== undefined && verb !== '' && !isSave && isFamilyVerb(verb)) {
        ctx.ui.notify(
          renamedVerbMessage('/pair:plan', verb, 'guardar'),
          'error',
        )
        return
      }
      // guardar va pelado: los bloques ### tNN los escribe el agente en el
      // archivo del hito, así que cualquier texto detrás del verbo es un error.
      const stray = isSave
        ? args
            .trim()
            .replace(/^guardar\b/u, '')
            .trim()
        : ''
      // guardar: the target milestone comes from the session state (committed by
      // a prior /pair:plan hydrate); hydrate: an explicit selector wins.
      const selector = isSave ? '' : (verb ?? '')
      const resolved = selector ? findMilestoneFile(ctx.cwd, selector) : null
      if (selector && !resolved) {
        ctx.ui.notify(
          `No encontré el hito "${selector}": pasame número o título (ej. /pair:plan 2).`,
          'error',
        )
        return
      }
      const mf =
        resolved ??
        findActiveMilestoneFile(ctx.cwd, state.milestone) ??
        currentMilestoneFile(ctx.cwd)
      if (!mf) {
        ctx.ui.notify(
          'No encontré el hito a planificar: corré /pair:arrancar (o pasame el hito: /pair:plan 2) después de /pair:wbs.',
          'error',
        )
        return
      }
      // Bind the selection to the session so a following guardar targets it.
      state.milestone = { number: mf.number, title: mf.title }
      const milestone = mf.doc.milestones[0]!
      const leaf = leafInPlay(state, mf)
      if (isSave) {
        if (stray !== '') {
          ctx.ui.notify(
            `\`guardar\` va sin texto: los bloques ### tNN los escribe el agente en el archivo del hito (## Plan) durante la conversación, y /pair:plan guardar solo valida la Verificación: de cada hoja y commitea. Editá ${mf.fileName} y volvé a correr /pair:plan guardar.`,
            'error',
          )
          return
        }
        const gate = planGate(mf.doc, {
          sesion,
          leafId: sesion === 'por_tarea' ? (leaf?.id ?? null) : null,
        })
        if (!gate.ok) {
          ctx.ui.notify(gate.error, 'error')
          return
        }
        const gitNote = await commitDocsNow(
          ctx,
          cfg.config,
          `Plan — hito ${mf.number ?? milestone.number}`,
          [PAIR_WBS_DIR],
        )
        pi.sendUserMessage(planSavedMessage(mf.title, mf.fileName, gitNote))
        return
      }
      if (sesion === 'por_tarea' && !leaf) {
        ctx.ui.notify(
          milestone.leaves.some((l) => l.id === null)
            ? 'La hoja en curso no tiene ID, así que no se planifica por hoja: corregila con /pair:wbs (los IDs se auto-asignan al agregar tareas) y volvé a /pair:plan.'
            : 'sesion=por_tarea planifica una hoja, y este hito no tiene ninguna: desglosalo con /pair:wbs (Fase 2).',
          'error',
        )
        return
      }
      state.currentLeafId = leaf?.id ?? null
      pi.setSessionName('Pair — Plan')
      const leaves = milestone.leaves.filter((l) => l.id !== null)
      pi.sendUserMessage(
        planPhaseMessage({
          milestoneTitle: mf.title,
          sesion,
          missing:
            sesion === 'por_hito'
              ? leaves
                  .filter((l) => !leafHasVerificacion(mf.doc, l.id!))
                  .map((l) => ({ id: l.id, title: l.title }))
              : [],
          leaf:
            sesion === 'por_tarea' && leaf
              ? {
                  id: leaf.id!,
                  title: leaf.title,
                  block: blockText(planBlockOf(mf.doc, leaf.id!)),
                }
              : null,
          slice:
            sesion === 'por_hito'
              ? stripPlanSection(mf.text)
              : milestoneContext(mf.text),
        }),
      )
    },
  })
}

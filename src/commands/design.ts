import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'
import type { MilestoneFile } from '../store.ts'

import { commitDocsNow } from '../commit-notes.ts'
import { PAIR_WBS_DIR } from '../config.ts'
import { designPhaseMessage, designSavedMessage } from '../protocol.ts'
import {
  currentMilestoneFile,
  findActiveMilestoneFile,
  findMilestoneFile,
  saveDesignNote,
} from '../store.ts'
import { renderDesignBlock } from '../wbs-design.ts'
import {
  type WbsDesignBlock,
  type WbsLeaf,
  designBlockOf,
  leafHasCheck,
  milestoneContext,
  pendingLeaves,
  stripDesignSection,
} from '../wbs.ts'
import { requireConfig } from './setup.ts'

/**
 * Leaf in curso: the one /pair:task picked in this session, else the first leaf
 * still pending (`por_tarea` designs one leaf at a time).
 *
 * An id-less leaf is never in curso: with no `currentLeafId` it used to match
 * `l.id === null` and hydration carried id `null`. Only leaves with an id are
 * designed, worked or closed.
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
function blockText(block: WbsDesignBlock | null): string | null {
  return block === null ? null : renderDesignBlock(block)
}

/**
 * Pair Fase 3: Diseño Técnico (obligatoria). /pair:design hydrates the current
 * milestone and its leaves without a `Check:`, or —with `sesion=por_tarea`—
 * just the leaf in curso and its block. /pair:design save <nota> is the
 * atomicity gate: it merges the note's `### tNN` blocks into `## Diseño` by
 * leaf id and refuses to write unless every leaf in scope has a one-line
 * `Check:`.
 */
export function registerDesignCommand(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:design', {
    description:
      'Pair Fase 3: diseño técnico obligatorio, por hito o por hoja según sesion; `save <nota>` mergea los bloques ### tNN y valida el Check:',
    getArgumentCompletions: (prefix: string) => {
      const hits = ['save'].filter((o) => o.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const sesion = cfg.config.sesion
      const [verb] = args.trim().split(/\s+/u)
      const isSave = verb === 'save'
      // The note keeps its line breaks: one `### tNN` block per line range.
      const note = isSave
        ? args
            .trim()
            .replace(/^save\b/u, '')
            .trim()
        : ''
      // save: the target milestone comes from the session state (committed by a
      // prior /pair:design hydrate); hydrate: an explicit selector wins.
      const selector = isSave ? '' : (verb ?? '')
      const resolved = selector ? findMilestoneFile(ctx.cwd, selector) : null
      if (selector && !resolved) {
        ctx.ui.notify(
          `No encontré el hito "${selector}": pasame número o título (ej. /pair:design 2).`,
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
          'No encontré el hito a diseñar: corré /pair:start (o pasame el hito: /pair:design 2) después de /pair:wbs.',
          'error',
        )
        return
      }
      // Bind the selection to the session so a following save targets it.
      state.milestone = { number: mf.number, title: mf.title }
      const milestone = mf.doc.milestones[0]!
      const leaf = leafInPlay(state, mf)
      if (isSave) {
        if (note === '') {
          ctx.ui.notify(
            'Formato: /pair:design save <nota>, con un bloque ### tNN — título por hoja, su Check: de un renglón y el detalle.',
            'error',
          )
          return
        }
        const result = saveDesignNote(
          ctx.cwd,
          mf.number ?? milestone.number ?? -1,
          note,
          {
            sesion,
            leafId: sesion === 'por_tarea' ? (leaf?.id ?? null) : null,
          },
        )
        if (!result.ok) {
          ctx.ui.notify(result.error, 'error')
          return
        }
        const gitNote = await commitDocsNow(
          ctx,
          cfg.config,
          `Nota de Diseño — hito ${mf.number ?? milestone.number}`,
          [PAIR_WBS_DIR],
        )
        pi.sendUserMessage(designSavedMessage(mf.title, mf.fileName, gitNote))
        return
      }
      if (sesion === 'por_tarea' && !leaf) {
        ctx.ui.notify(
          milestone.leaves.some((l) => l.id === null)
            ? 'La hoja en curso no tiene ID, así que no se diseña por hoja: corregila con /pair:wbs (los IDs se auto-asignan al agregar tareas) y volvé a /pair:design.'
            : 'sesion=por_tarea diseña una hoja, y este hito no tiene ninguna: desglosalo con /pair:wbs (Fase 2).',
          'error',
        )
        return
      }
      state.currentLeafId = leaf?.id ?? null
      pi.setSessionName('Pair — Diseño')
      const leaves = milestone.leaves.filter((l) => l.id !== null)
      pi.sendUserMessage(
        designPhaseMessage({
          milestoneTitle: mf.title,
          sesion,
          missing:
            sesion === 'por_hito'
              ? leaves
                  .filter((l) => !leafHasCheck(mf.doc, l.id!))
                  .map((l) => ({ id: l.id, title: l.title }))
              : [],
          leaf:
            sesion === 'por_tarea' && leaf
              ? {
                  id: leaf.id!,
                  title: leaf.title,
                  block: blockText(designBlockOf(mf.doc, leaf.id!)),
                }
              : null,
          slice:
            sesion === 'por_hito'
              ? stripDesignSection(mf.text)
              : milestoneContext(mf.text),
        }),
      )
    },
  })
}

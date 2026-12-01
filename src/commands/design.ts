import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'

import { commitDocsNow } from '../commit-notes.ts'
import { PAIR_WBS_DIR } from '../config.ts'
import { designPhaseMessage, designSavedMessage } from '../protocol.ts'
import {
  currentMilestoneFile,
  findActiveMilestoneFile,
  findMilestoneFile,
  readDesignNote,
  saveDesignNote,
} from '../store.ts'
import { stripDesignSection } from '../wbs.ts'
import { requireConfig } from './setup.ts'

/**
 * Pair Fase 3: Diseño Técnico de Hito (Just-in-Time Design). Optional for
 * trivial milestones: /pair:design hydrates the current milestone, guides the
 * design conversation (contracts, behavior, boundaries) and persists the Nota
 * de Diseño del Hito as a '## Diseño' section inside the milestone's own file.
 */
export function registerDesignCommand(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerCommand('pair:design', {
    description:
      'Pair Fase 3: diseño técnico del hito (guarda la Nota de Diseño en el archivo del hito)',
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const tokens = args.trim().split(/\s+/).filter(Boolean)
      const isSave = tokens[0] === 'save'
      // save: the note is everything after 'save'; the target milestone comes
      // from the session state (committed by a prior /pair:design hydrate).
      const hydrateSelector = isSave ? '' : (tokens[0] ?? '')
      const note = isSave ? tokens.slice(1).join(' ').trim() : ''
      const resolved = hydrateSelector
        ? findMilestoneFile(ctx.cwd, hydrateSelector)
        : null
      if (hydrateSelector && !resolved) {
        ctx.ui.notify(
          `No encontré el hito "${hydrateSelector}": pasame número o título (ej. /pair:design 2).`,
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
      if (isSave) {
        if (note === '') {
          ctx.ui.notify(
            'Formato: /pair:design save <nota de diseño>. La nota queda como sección ## Diseño dentro del archivo del hito.',
            'error',
          )
          return
        }
        const result = saveDesignNote(ctx.cwd, milestone.number ?? -1, note)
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
      pi.sendUserMessage(
        designPhaseMessage({
          milestoneTitle: mf.title,
          slice: stripDesignSection(mf.text),
          designNote: readDesignNote(mf),
        }),
      )
    },
  })
}

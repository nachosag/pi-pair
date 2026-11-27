import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import type { PairSessionState } from '../state.ts'

import { designPhaseMessage, designSavedMessage } from '../protocol.ts'
import {
  currentMilestoneFile,
  findActiveMilestoneFile,
  findMilestoneFile,
  readDesignNote,
  saveDesignNote,
} from '../store.ts'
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
      const [verb, ...rest] = args.trim().split(/\s+/)
      const selector = verb === 'save' ? '' : verb
      const mf =
        (selector ? findMilestoneFile(ctx.cwd, selector) : null) ??
        findActiveMilestoneFile(ctx.cwd, state.milestone) ??
        currentMilestoneFile(ctx.cwd)
      if (!mf) {
        ctx.ui.notify(
          'No encontré el hito a diseñar: corré /pair:start (o pasame el hito: /pair:design 2) después de /pair:wbs.',
          'error',
        )
        return
      }
      const milestone = mf.doc.milestones[0]!
      if (verb === 'save') {
        const note = rest.join(' ').trim()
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
        pi.sendUserMessage(designSavedMessage(mf.title, mf.fileName))
        return
      }
      pi.sendUserMessage(
        designPhaseMessage({
          milestoneTitle: mf.title,
          slice: mf.text.trim(),
          designNote: readDesignNote(mf),
        }),
      )
    },
  })
}

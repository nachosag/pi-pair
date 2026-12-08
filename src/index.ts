import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import { registerMilestoneCommands } from './commands/milestone.ts'
import { registerPlanCommand } from './commands/plan.ts'
import { registerQualityCommands } from './commands/quality.ts'
import { registerSetupCommands } from './commands/setup.ts'
import { wbsMilestoneFiles } from './config.ts'
import { createSessionState } from './state.ts'

/**
 * Pi-pair: the Pair workflow protocol as a Pi extension.
 *
 * Pair keeps the human and the agent in sync with disposable sessions and a
 * living WBS (.pair/wbs/: one file per milestone plus an index) as the only
 * persistent state. Every phase and milestone starts a fresh conversation;
 * /pair:arrancar rehydrates from disk.
 */
export default function pairExtension(pi: ExtensionAPI): void {
  const state = createSessionState()

  pi.on('session_start', async (_event, ctx) => {
    // Sessions are disposable: reset in-memory protocol state on every start.
    state.milestone = null
    state.currentLeafId = null
    if (wbsMilestoneFiles(ctx.cwd).length > 0) {
      ctx.ui.notify(
        'Pair: hay una WBS en .pair/wbs/ — abrí el hito con /pair:arrancar [hito].',
        'info',
      )
    }
  })

  registerSetupCommands(pi, state)
  registerMilestoneCommands(pi, state)
  registerPlanCommand(pi, state)
  registerQualityCommands(pi, state)
}

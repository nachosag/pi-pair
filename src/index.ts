import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import { registerDesignCommand } from './commands/design.ts'
import { registerMilestoneCommands } from './commands/milestone.ts'
import { registerQualityCommands } from './commands/quality.ts'
import { registerSetupCommands } from './commands/setup.ts'
import { registerStepCommands } from './commands/step.ts'
import { wbsMilestoneFiles } from './config.ts'
import { createSessionState } from './state.ts'

/**
 * Pi-pair: the Pair workflow protocol as a Pi extension.
 *
 * Pair keeps the human and the agent in sync with disposable sessions and a
 * living WBS (.pair/wbs/: one file per milestone plus an index) as the only
 * persistent state. Every phase and milestone starts a fresh conversation;
 * /pair:start rehydrates from disk.
 */
export default function pairExtension(pi: ExtensionAPI): void {
  const state = createSessionState()

  pi.on('session_start', async (_event, ctx) => {
    // Sessions are disposable: reset in-memory protocol state on every start.
    state.milestone = null
    state.currentLeafId = null
    state.leafImplementer = new Map()
    state.delegationArmed = false
    if (wbsMilestoneFiles(ctx.cwd).length > 0) {
      ctx.ui.notify(
        'Pair: hay una WBS en .pair/wbs/ — abrí el hito con /pair:start [hito].',
        'info',
      )
    }
  })

  registerSetupCommands(pi)
  registerMilestoneCommands(pi, state)
  registerStepCommands(pi, state)
  registerDesignCommand(pi, state)
  registerQualityCommands(pi, state)
}

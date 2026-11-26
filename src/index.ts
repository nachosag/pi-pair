import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import fs from 'node:fs'

import { registerMilestoneCommands } from './commands/milestone.ts'
import { registerQualityCommands } from './commands/quality.ts'
import { registerSetupCommands } from './commands/setup.ts'
import { wbsPath } from './config.ts'
import { createSessionState } from './state.ts'

/**
 * Pi-pair: the Pair workflow protocol as a Pi extension.
 *
 * Pair keeps the human and the agent in sync with disposable sessions and a
 * living WBS (pair/WBS.md) as the only persistent state. Every phase and
 * milestone starts a fresh conversation; /pair:start rehydrates from disk.
 */
export default function pairExtension(pi: ExtensionAPI): void {
  const state = createSessionState()

  pi.on('session_start', async (_event, ctx) => {
    // Sessions are disposable: reset in-memory protocol state on every start.
    state.milestone = null
    state.currentLeafId = null
    state.leafImplementer = new Map()
    state.milestonePlanAgreed = false
    state.delegationArmed = false
    if (fs.existsSync(wbsPath(ctx.cwd))) {
      ctx.ui.notify(
        'Pair: hay una WBS en pair/WBS.md — abrí el hito con /pair:start [hito].',
        'info',
      )
    }
  })

  registerSetupCommands(pi)
  registerMilestoneCommands(pi, state)
  registerQualityCommands(pi, state)
}

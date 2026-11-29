import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

/**
 * Navigator mode: hard tool blocking for implementador=humano (workflow.md S6:
 * "tiene prohibido modificar código sin permiso explícito"). The harness
 * removes mutating tools via setActiveTools instead of asking the model
 * nicely.
 *
 * The set covers direct writers (edit, write) and the indirect paths that would
 * bypass them: codemode can reach other tools, and a subagent is a writer on
 * the model's behalf, so the whole subagent family goes (a child of any kind is
 * capability the navigator does not need to read code).
 *
 * Known leak, kept deliberately in v1: both shells (`bash`, `powershell`) stay
 * active because investigating a stack the human does not know — running the
 * compiler, the tests, the package manager, introspection commands — is the
 * navigator's whole job, and they can write files through them. Ceiling and
 * upgrade path: replace them in navigator mode with a sandboxed exec tool that
 * keeps reads and whitelisted commands, or move the whole session to a
 * disposable container.
 */
const MUTATING_TOOLS: ReadonlySet<string> = new Set([
  'edit',
  'write',
  'codemode',
  'subagent_run',
  'subagent_continue',
  'subagent_send_message',
  'subagent_result',
  'subagent_status',
  'subagent_cancel',
])

export interface NavigatorState {
  active: boolean
  savedTools: string[] | null
}

export function createNavigatorState(): NavigatorState {
  return { active: false, savedTools: null }
}

export function enableNavigatorMode(
  pi: ExtensionAPI,
  state: NavigatorState,
): void {
  if (state.active) return
  state.savedTools = pi.getActiveTools()
  pi.setActiveTools(
    (state.savedTools ?? []).filter((tool) => !MUTATING_TOOLS.has(tool)),
  )
  state.active = true
}

export function disableNavigatorMode(
  pi: ExtensionAPI,
  state: NavigatorState,
): void {
  if (!state.active || state.savedTools === null) return
  pi.setActiveTools(state.savedTools)
  state.active = false
  state.savedTools = null
}

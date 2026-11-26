import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

/**
 * Navigator mode: hard tool blocking for implementador=humano (workflow.md S6:
 * "tiene prohibido modificar código sin permiso explícito"). The harness
 * removes mutating tools via setActiveTools instead of asking the model
 * nicely.
 *
 * Known leak, kept deliberately in v1: `bash` can still write files, but the
 * navigator role needs builds and tests, so removing bash would break the
 * workflow. Ceiling and upgrade path: replace bash in navigator mode with a
 * sandboxed read-only exec tool that whitelists build/test commands.
 */
const MUTATING_TOOLS: ReadonlySet<string> = new Set([
  'edit',
  'write',
  'powershell',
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

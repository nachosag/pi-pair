export interface MilestoneRef {
  number: number | null
  title: string
}

/** Per-session Pair state. Reset on session_start: sessions are disposable. */
export interface PairSessionState {
  milestone: MilestoneRef | null
  currentLeafId: string | null
}

export function createSessionState(): PairSessionState {
  return {
    milestone: null,
    currentLeafId: null,
  }
}

import type { NavigatorState } from "./blocking.ts";
import { createNavigatorState } from "./blocking.ts";
import type { Implementador } from "./config.ts";

export interface MilestoneRef {
  number: number | null;
  title: string;
}

/** Per-session Pair state. Reset on session_start: sessions are disposable. */
export interface PairSessionState {
  navigator: NavigatorState;
  milestone: MilestoneRef | null;
  currentLeafId: string | null;
  /** leaf id -> who implemented it, to pick the review direction. */
  leafImplementer: Map<string, Implementador>;
  /** por_hito: whether the milestone-level plan was already agreed. */
  milestonePlanAgreed: boolean;
  /** /pair:delegate on armed the next leaf as IA-implemented. */
  delegationArmed: boolean;
}

export function createSessionState(): PairSessionState {
  return {
    navigator: createNavigatorState(),
    milestone: null,
    currentLeafId: null,
    leafImplementer: new Map(),
    milestonePlanAgreed: false,
    delegationArmed: false,
  };
}

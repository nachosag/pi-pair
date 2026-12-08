/**
 * Test harness for the /pair:plan command. It lives in its own module so the
 * plan suites share one setup instead of duplicating it, and no test file
 * outgrows the oxlint per-file line limit.
 *
 * Not imported by the extension: only test files import this.
 */

import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  type MilestoneRef,
  type PairSessionState,
  createSessionState,
} from '../state.ts'
import { registerPlanCommand } from './plan.ts'

export const WBS = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '- [ ] t02 — CI',
  '',
  '## Plan',
  '',
  '### t01 — Sembrar repo',
  '',
  'Idea: un repo mínimo',
  'Motivo: alcanza para arrancar',
  'Verificación: código — la suite pasa',
].join('\n')

/** A leaf line without id: it cannot be planned or closed per leaf. */
export const IDLESS = ['## Hito 1 — Base', '', '- [ ] Arreglar el CI'].join(
  '\n',
)

export const IDLESS_PENDING = [
  '## Hito 1 — Base',
  '',
  '- [x] t01 — Sembrar repo',
  '- [ ] Arreglar el CI',
  '',
  '## Plan',
  '',
  '### t01 — Sembrar repo',
  '',
  'Verificación: la suite pasa',
].join('\n')

/** A `.pair/` written by the previous version: `## Diseño` and `Check:`. */
export const LEGACY = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — Sembrar repo',
  '',
  '## Diseño',
  '',
  '### t01 — Sembrar repo',
  '',
  'Check: la suite pasa',
].join('\n')

export interface Command {
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
  getArgumentCompletions?: (
    prefix: string,
  ) => { value: string; label: string }[] | null
}

export interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  command: () => Command
  run: (args: string) => Promise<void>
  wbs: () => string
  dispose: () => void
}

export function harness(config: object = {}, wbs: string = WBS): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-plan-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ modo_commit: 'off', modo_push: 'off', ...config }),
    'utf8',
  )
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  let command: Command | null = null
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const pi = {
    registerCommand: (_name: string, def: Command) => {
      command = def
    },
    sendUserMessage: (message: string) => {
      sent.push(message)
    },
    setSessionName: () => {},
    getActiveTools: () => ['read', 'edit'],
    setActiveTools: () => {},
  } as unknown as ExtensionAPI
  const ctx = {
    cwd: root,
    ui: {
      notify: (message: string, type?: string) => {
        notes.push({ message, type })
      },
    },
  } as unknown as ExtensionCommandContext
  const state = createSessionState()
  state.milestone = { number: 1, title: 'Base' }
  registerPlanCommand(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    command: () => command!,
    run: async (args) => {
      await command!.handler(args, ctx)
    },
    wbs: () =>
      fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8'),
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

/**
 * The session's milestone, read through a function: a test that assigns `null`
 * to `state.milestone` would narrow the declared type and fail the assertion.
 */
export function milestoneRef(state: PairSessionState): MilestoneRef | null {
  return state.milestone
}

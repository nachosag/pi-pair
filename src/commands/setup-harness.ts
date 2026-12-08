/**
 * Test harness for the setup commands (/pair:config, /pair:prd, /pair:wbs). It
 * lives in its own module so the setup suites share one setup instead of
 * duplicating it, and no test file outgrows the oxlint per-file line limit.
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

import { type PairSessionState, createSessionState } from '../state.ts'
import { registerSetupCommands } from './setup.ts'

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
  'Verificación: la suite pasa',
  '',
  '### t02 — CI',
  '',
  'Verificación: el workflow corre',
  '',
].join('\n')

export interface Command {
  description?: string
  getArgumentCompletions?:
    | ((prefix: string) => { value: string; label: string }[] | null)
    | undefined
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

export interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  command: (name: string) => Command
  run: (name: string, args: string) => Promise<void>
  dispose: () => void
}

export function harness(
  config: object = {},
  wbs: string | null = WBS,
): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-wbs-cmd-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ sesion: 'por_hito', ...config }),
    'utf8',
  )
  if (wbs !== null) {
    fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  }
  const commands = new Map<string, Command>()
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const pi = {
    registerCommand: (name: string, def: Command) => {
      commands.set(name, def)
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
  registerSetupCommands(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    command: (name) => {
      const command = commands.get(name)
      if (!command) throw new Error(`comando no registrado: ${name}`)
      return command
    },
    run: async (name, args) => {
      await commands.get(name)!.handler(args, ctx)
    },
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

export function wbsText(root: string): string {
  return fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8')
}

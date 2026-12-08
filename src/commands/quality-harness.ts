/**
 * Test harness for the /pair:listo and /pair:revisar commands. It lives in its
 * own module so the close-path suites (quality.test.ts and
 * quality-close.test.ts) share one setup instead of duplicating it, and no test
 * file outgrows the oxlint per-file line limit.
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
import { registerQualityCommands } from './quality.ts'

export interface Command {
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>
}

export interface Harness {
  root: string
  state: PairSessionState
  /** Messages the command handed to the model, in order. */
  sent: string[]
  notes: { message: string; type?: string | undefined }[]
  confirms: string[]
  run: (name: string, args: string) => Promise<void>
  wbs: () => string
  dispose: () => void
}

export const WBS = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — A',
  '',
  '## Plan',
  '',
  '### t01 — A',
  '',
  'Verificación: la suite pasa',
  '',
].join('\n')

export const TWO_LEAVES = [
  '## Hito 1 — Base',
  '',
  '- [ ] t01 — A',
  '- [ ] t02 — B',
  '',
  '## Plan',
  '',
  '### t01 — A',
  '',
  'Verificación: la suite pasa',
  '',
  '### t02 — B',
  '',
  'Verificación: B anda',
  '',
].join('\n')

/**
 * `modo_commit` off by default keeps these tests out of git: they are about the
 * gate and the close. A config may switch to `manual` to observe which commit
 * frequency fires (the confirmation text names it) and answer `false`.
 */
export function harness(wbs: string, config: object = {}): Harness {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-done-'))
  fs.mkdirSync(path.join(root, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, '.pair', 'config.json'),
    JSON.stringify({ modo_commit: 'off', modo_push: 'off', ...config }),
    'utf8',
  )
  fs.writeFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), wbs, 'utf8')
  const commands = new Map<string, Command>()
  const sent: string[] = []
  const notes: { message: string; type?: string | undefined }[] = []
  const confirms: string[] = []
  const pi = {
    registerCommand: (name: string, def: Command) => {
      commands.set(name, def)
    },
    sendUserMessage: (message: string) => {
      sent.push(message)
    },
    getActiveTools: () => ['read', 'edit'],
    setActiveTools: () => {},
  } as unknown as ExtensionAPI
  const ctx = {
    cwd: root,
    ui: {
      notify: (message: string, type?: string) => {
        notes.push({ message, type })
      },
      confirm: async (_title: string, body: string) => {
        confirms.push(body)
        return false
      },
    },
  } as unknown as ExtensionCommandContext
  const state = createSessionState()
  // /pair:listo resolves the milestone from the session, as /pair:arrancar leaves it.
  state.milestone = { number: 1, title: 'Base' }
  registerQualityCommands(pi, state)
  return {
    root,
    state,
    sent,
    notes,
    confirms,
    run: async (name: string, args: string) => {
      const command = commands.get(name)
      if (!command) throw new Error(`comando no registrado: ${name}`)
      await command.handler(args, ctx)
    },
    wbs: () =>
      fs.readFileSync(path.join(root, '.pair', 'wbs', 'hito-01.md'), 'utf8'),
    dispose: () => {
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

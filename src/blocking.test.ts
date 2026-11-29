import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import { describe, expect, test } from 'bun:test'

import {
  createNavigatorState,
  disableNavigatorMode,
  enableNavigatorMode,
} from './blocking.ts'

/** Every tool a default Pi session may have active, writers included. */
const ALL = [
  'read',
  'grep',
  'find',
  'ls',
  'bash',
  'edit',
  'write',
  'powershell',
  'codemode',
  'subagent_run',
  'subagent_continue',
  'subagent_send_message',
  'subagent_result',
]

function fakePi(): { pi: ExtensionAPI; active: () => string[] } {
  let active = [...ALL]
  const pi = {
    getActiveTools: () => [...active],
    setActiveTools: (names: string[]) => {
      active = [...names]
    },
  }
  return { pi: pi as unknown as ExtensionAPI, active: () => active }
}

describe('modo navegador: bloqueo duro por set activo', () => {
  test('quita las herramientas de edición directas', () => {
    const { pi, active } = fakePi()
    enableNavigatorMode(pi, createNavigatorState())
    expect(active()).not.toContain('edit')
    expect(active()).not.toContain('write')
  })

  test('quita los caminos indirectos de escritura', () => {
    const { pi, active } = fakePi()
    enableNavigatorMode(pi, createNavigatorState())
    expect(active()).not.toContain('codemode')
    for (const tool of [
      'subagent_run',
      'subagent_continue',
      'subagent_send_message',
      'subagent_result',
      'subagent_status',
      'subagent_cancel',
    ]) {
      expect(active()).not.toContain(tool)
    }
  })

  test('conserva lectura y ambos shells', () => {
    const { pi, active } = fakePi()
    enableNavigatorMode(pi, createNavigatorState())
    for (const tool of ['read', 'grep', 'bash', 'powershell']) {
      expect(active()).toContain(tool)
    }
  })

  test('habilitar dos veces no pierde el set original', () => {
    const { pi, active } = fakePi()
    const state = createNavigatorState()
    enableNavigatorMode(pi, state)
    enableNavigatorMode(pi, state)
    disableNavigatorMode(pi, state)
    expect(active()).toEqual(ALL)
  })

  test('deshabilitar restaura exactamente el set original', () => {
    const { pi, active } = fakePi()
    const state = createNavigatorState()
    enableNavigatorMode(pi, state)
    disableNavigatorMode(pi, state)
    expect(active()).toEqual(ALL)
  })
})

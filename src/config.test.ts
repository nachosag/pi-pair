import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  DEFAULT_CONFIG,
  PAIR_PRD_DIR,
  PAIR_WBS_DIR,
  applyConfigArgs,
  loadConfig,
} from './config.ts'

describe('configuración de sesión', () => {
  test('por defecto la sesión trabaja el hito entero', () => {
    expect(DEFAULT_CONFIG.sesion).toBe('por_hito')
  })

  test('sesion=por_tarea se acepta', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, ['sesion=por_tarea'])
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.config.sesion).toBe('por_tarea')
  })

  test('un valor inválido se rechaza nombrando los válidos', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, ['sesion=por_dia'])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.join('\n')).toContain('por_hito | por_tarea')
    }
  })

  test('un config.json viejo sin sesion carga con el default', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-config-'))
    try {
      fs.mkdirSync(path.join(root, '.pair'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'config.json'),
        `${JSON.stringify({
          implementador: 'ia',
          frecuencia_commit: 'por_hito',
          modo_commit: 'off',
        })}\n`,
        'utf8',
      )
      const result = loadConfig(root)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.config.sesion).toBe('por_hito')
        expect(result.config.implementador).toBe('ia')
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('por defecto no pushea: publicar es decisión del proyecto', () => {
    expect(DEFAULT_CONFIG.modo_push).toBe('off')
    expect(DEFAULT_CONFIG.frecuencia_push).toBe('por_tarea')
  })

  test('los directorios de fase son pathspecs con barras normales', () => {
    expect(PAIR_PRD_DIR).toBe('.pair/prd')
    expect(PAIR_WBS_DIR).toBe('.pair/wbs')
  })

  test('modo_push y frecuencia_push se aceptan', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, [
      'modo_push=auto',
      'frecuencia_push=por_hito',
    ])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.modo_push).toBe('auto')
      expect(result.config.frecuencia_push).toBe('por_hito')
    }
  })

  test('un modo_push inválido se rechaza nombrando los válidos', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, ['modo_push=siempre'])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.join('\n')).toContain('auto | manual | off')
    }
  })

  test('un config.json sin claves de push carga con los defaults', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-config-'))
    try {
      fs.mkdirSync(path.join(root, '.pair'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'config.json'),
        `${JSON.stringify({
          implementador: 'ia',
          frecuencia_commit: 'por_tarea',
          modo_commit: 'auto',
          sesion: 'por_tarea',
        })}\n`,
        'utf8',
      )
      const result = loadConfig(root)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.config.modo_push).toBe('off')
        expect(result.config.frecuencia_push).toBe('por_tarea')
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

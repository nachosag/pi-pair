import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  DEFAULT_CONFIG,
  PAIR_PRD_DIR,
  PAIR_WBS_DIR,
  type PairConfig,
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

describe('combos de configuración', () => {
  // Cada base arranca con los valores del combo contrario: si el combo no los
  // pisara todos, el test lo ve.
  const BASE_FOR_HUMANO_COMBO: PairConfig = {
    implementador: 'ia',
    frecuencia_commit: 'por_hito',
    modo_commit: 'off',
    frecuencia_push: 'por_hito',
    modo_push: 'manual',
    sesion: 'por_hito',
  }

  const BASE_FOR_IA_COMBO: PairConfig = {
    implementador: 'humano',
    frecuencia_commit: 'por_tarea',
    modo_commit: 'auto',
    frecuencia_push: 'por_tarea',
    modo_push: 'auto',
    sesion: 'por_tarea',
  }

  test('combo=humano expande implementador, frecuencias y sesión', () => {
    const result = applyConfigArgs(BASE_FOR_HUMANO_COMBO, ['combo=humano'])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config).toEqual({
        implementador: 'humano',
        frecuencia_commit: 'por_tarea',
        modo_commit: 'off',
        frecuencia_push: 'por_tarea',
        modo_push: 'manual',
        sesion: 'por_tarea',
      })
    }
  })

  test('combo=ia expande implementador, frecuencias y sesión', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, ['combo=ia'])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config).toEqual({
        implementador: 'ia',
        frecuencia_commit: 'por_hito',
        modo_commit: 'auto',
        frecuencia_push: 'por_hito',
        modo_push: 'auto',
        sesion: 'por_hito',
      })
    }
  })

  test('una clave posterior al combo le pisa el valor', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, [
      'combo=ia',
      'sesion=por_tarea',
    ])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.sesion).toBe('por_tarea')
      expect(result.config.implementador).toBe('ia')
      expect(result.config.frecuencia_commit).toBe('por_hito')
      expect(result.config.frecuencia_push).toBe('por_hito')
    }
  })

  test('un combo posterior pisa las claves que ya se habían seteado', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, [
      'sesion=por_tarea',
      'combo=ia',
    ])
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.config.sesion).toBe('por_hito')
  })

  test('un combo posterior a otro combo pisa sus valores', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, [
      'combo=ia',
      'combo=humano',
    ])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.implementador).toBe('humano')
      expect(result.config.frecuencia_commit).toBe('por_tarea')
      expect(result.config.frecuencia_push).toBe('por_tarea')
      expect(result.config.sesion).toBe('por_tarea')
      expect(result.config.modo_commit).toBe('auto')
      expect(result.config.modo_push).toBe('auto')
    }
  })

  test('un combo inválido se rechaza nombrando los válidos', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, ['combo=mixto'])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toEqual([
        'combo debe ser uno de: humano | ia (recibí "mixto")',
      ])
    }
  })

  test('el combo no agrega la clave combo a la config guardada', () => {
    const result = applyConfigArgs(BASE_FOR_IA_COMBO, ['combo=humano'])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(Object.keys(result.config).toSorted()).toEqual([
        'frecuencia_commit',
        'frecuencia_push',
        'implementador',
        'modo_commit',
        'modo_push',
        'sesion',
      ])
    }
  })

  test('un config.json con clave combo sigue rechazándose', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-config-'))
    try {
      fs.mkdirSync(path.join(root, '.pair'), { recursive: true })
      fs.writeFileSync(
        path.join(root, '.pair', 'config.json'),
        `${JSON.stringify({ ...DEFAULT_CONFIG, combo: 'ia' })}\n`,
        'utf8',
      )
      const result = loadConfig(root)
      expect(result.ok).toBe(false)
      if (!result.ok)
        expect(result.errors).toEqual(['clave desconocida: combo'])
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

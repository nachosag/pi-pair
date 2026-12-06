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

function seedConfig(raw: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pair-config-'))
  fs.mkdirSync(path.join(root, '.pair'), { recursive: true })
  fs.writeFileSync(path.join(root, '.pair', 'config.json'), raw, 'utf8')
  return root
}

describe('configuración de sesión', () => {
  test('por defecto la sesión trabaja la hoja, no el hito entero', () => {
    expect(DEFAULT_CONFIG.sesion).toBe('por_tarea')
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

  test('un config.json viejo sin las claves de push carga con los defaults', () => {
    const root = seedConfig(
      JSON.stringify({
        frecuencia_commit: 'por_tarea',
        modo_commit: 'auto',
        sesion: 'por_hito',
      }),
    )
    try {
      const result = loadConfig(root)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.config.modo_push).toBe('auto')
        expect(result.config.frecuencia_push).toBe('por_tarea')
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('los defaults dejan el commit y el push atados al cierre', () => {
    expect(DEFAULT_CONFIG.modo_commit).toBe('auto')
    expect(DEFAULT_CONFIG.frecuencia_commit).toBe('por_tarea')
    expect(DEFAULT_CONFIG.modo_push).toBe('auto')
    expect(DEFAULT_CONFIG.frecuencia_push).toBe('por_tarea')
  })

  test('los directorios de fase son pathspecs con barras normales', () => {
    expect(PAIR_PRD_DIR).toBe('.pair/prd')
    expect(PAIR_WBS_DIR).toBe('.pair/wbs')
  })

  test('modo_push y frecuencia_push se aceptan', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, [
      'modo_push=manual',
      'frecuencia_push=por_hito',
    ])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.config.modo_push).toBe('manual')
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
})

describe('config legacy: las claves removidas se ignoran al cargar', () => {
  test('un config.json con implementador y combo sigue cargando sin error', () => {
    const root = seedConfig(
      JSON.stringify({
        implementador: 'ia',
        combo: 'humano',
        frecuencia_commit: 'por_hito',
        frecuencia_push: 'por_hito',
      }),
    )
    try {
      const result = loadConfig(root)
      expect(result.ok).toBe(true)
      if (result.ok) {
        // Missing keys take the new defaults; the removed ones are dropped.
        expect(result.config).toEqual({
          frecuencia_commit: 'por_hito',
          modo_commit: 'auto',
          frecuencia_push: 'por_hito',
          modo_push: 'auto',
          sesion: 'por_tarea',
        })
        expect(result.explicit).toBe(true)
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('una clave desconocida rompe la carga en vez de caer al default', () => {
    const root = seedConfig(JSON.stringify({ region: 'ar' }))
    try {
      const result = loadConfig(root)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.errors).toEqual([
          'clave desconocida: region (válidas: frecuencia_commit, modo_commit, frecuencia_push, modo_push, sesion)',
        ])
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('una clave válida mal escrita se rechaza, no se adivina', () => {
    const root = seedConfig(JSON.stringify({ sesio: 'por_hito' }))
    try {
      const result = loadConfig(root)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.errors).toEqual([
          'clave desconocida: sesio (válidas: frecuencia_commit, modo_commit, frecuencia_push, modo_push, sesion)',
        ])
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('la clave removida se rechaza en la línea de comandos', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, ['implementador=ia'])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toEqual([
        'clave desconocida: implementador (válidas: frecuencia_commit, modo_commit, frecuencia_push, modo_push, sesion)',
      ])
    }
  })

  test('los combos ya no son azúcar de la línea de comandos', () => {
    const result = applyConfigArgs(DEFAULT_CONFIG, ['combo=ia'])
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.errors[0]).toContain('clave desconocida: combo')
  })
})

import fs from 'node:fs'
import path from 'node:path'

export type Implementador = 'humano' | 'ia'
export type Granularidad = 'por_tarea' | 'por_hito'
export type Frecuencia = 'por_tarea' | 'por_hito'
export type ModoCommit = 'auto' | 'manual' | 'off'

export interface PairConfig {
  implementador: Implementador
  granularidad_planeamiento: Granularidad
  frecuencia_commit: Frecuencia
  modo_commit: ModoCommit
}

export const DEFAULT_CONFIG: PairConfig = {
  implementador: 'humano',
  granularidad_planeamiento: 'por_tarea',
  frecuencia_commit: 'por_tarea',
  modo_commit: 'auto',
}

export const PAIR_DIR = 'pair'
export const CONFIG_FILE = 'config.json'
export const PRD_FILE = 'PRD.md'
export const WBS_FILE = 'WBS.md'

const ALLOWED: Record<keyof PairConfig, readonly string[]> = {
  implementador: ['humano', 'ia'],
  granularidad_planeamiento: ['por_tarea', 'por_hito'],
  frecuencia_commit: ['por_tarea', 'por_hito'],
  modo_commit: ['auto', 'manual', 'off'],
}

const CONFIG_KEYS = Object.keys(ALLOWED) as (keyof PairConfig)[]

export function configPath(root: string): string {
  return path.join(root, PAIR_DIR, CONFIG_FILE)
}

export function prdPath(root: string): string {
  return path.join(root, PAIR_DIR, PRD_FILE)
}

export function wbsPath(root: string): string {
  return path.join(root, PAIR_DIR, WBS_FILE)
}

function setKey<K extends keyof PairConfig>(
  config: PairConfig,
  key: K,
  value: PairConfig[K],
): void {
  config[key] = value
}

export type LoadResult =
  | { ok: true; config: PairConfig; explicit: boolean }
  | { ok: false; errors: string[] }

/**
 * Load pair/config.json. A missing file is not an error: the caller falls back
 * to DEFAULT_CONFIG. A present-but-invalid file is an error so the human fixes
 * it instead of Pair silently running on guesses.
 */
export function loadConfig(root: string): LoadResult {
  const file = configPath(root)
  if (!fs.existsSync(file)) {
    return { ok: true, config: { ...DEFAULT_CONFIG }, explicit: false }
  }
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return {
      ok: false,
      errors: [`pair/config.json no es JSON válido: ${String(error)}`],
    }
  }
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, errors: ['pair/config.json debe ser un objeto'] }
  }
  const record = raw as Record<string, unknown>
  const errors: string[] = []
  const config = { ...DEFAULT_CONFIG }
  for (const key of CONFIG_KEYS) {
    const value = record[key]
    if (value === undefined) continue
    if (typeof value !== 'string' || !ALLOWED[key].includes(value)) {
      errors.push(
        `${key} debe ser uno de: ${ALLOWED[key].join(' | ')} (recibí ${JSON.stringify(value)})`,
      )
      continue
    }
    setKey(config, key, value as PairConfig[typeof key])
  }
  const unknownKeys = Object.keys(record).filter(
    (k) => !CONFIG_KEYS.includes(k as keyof PairConfig),
  )
  for (const key of unknownKeys) {
    errors.push(`clave desconocida: ${key}`)
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, config, explicit: true }
}

export function saveConfig(root: string, config: PairConfig): void {
  fs.mkdirSync(path.join(root, PAIR_DIR), { recursive: true })
  fs.writeFileSync(
    configPath(root),
    `${JSON.stringify(config, null, 2)}\n`,
    'utf8',
  )
}

/**
 * Parse `clave=valor` pairs (as typed after /pair:config) on top of an existing
 * config. Unknown keys and bad values are reported, not guessed.
 */
export function applyConfigArgs(base: PairConfig, args: string[]): LoadResult {
  const config = { ...base }
  const errors: string[] = []
  for (const arg of args) {
    const eq = arg.indexOf('=')
    if (eq === -1) {
      errors.push(`formato esperado clave=valor, recibí ${JSON.stringify(arg)}`)
      continue
    }
    const key = arg.slice(0, eq) as keyof PairConfig
    const value = arg.slice(eq + 1)
    if (!CONFIG_KEYS.includes(key)) {
      errors.push(
        `clave desconocida: ${key} (válidas: ${CONFIG_KEYS.join(', ')})`,
      )
      continue
    }
    if (!ALLOWED[key].includes(value)) {
      errors.push(
        `${key} debe ser uno de: ${ALLOWED[key].join(' | ')} (recibí ${JSON.stringify(value)})`,
      )
      continue
    }
    setKey(config, key, value as PairConfig[typeof key])
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, config, explicit: true }
}

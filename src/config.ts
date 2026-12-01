import fs from 'node:fs'
import path from 'node:path'

export type Implementador = 'humano' | 'ia'
export type Frecuencia = 'por_tarea' | 'por_hito'
export type ModoCommit = 'auto' | 'manual' | 'off'
export type ModoPush = 'auto' | 'manual' | 'off'
export type Sesion = 'por_hito' | 'por_tarea'

export interface PairConfig {
  implementador: Implementador
  frecuencia_commit: Frecuencia
  modo_commit: ModoCommit
  frecuencia_push: Frecuencia
  modo_push: ModoPush
  sesion: Sesion
}

export const DEFAULT_CONFIG: PairConfig = {
  implementador: 'humano',
  frecuencia_commit: 'por_tarea',
  modo_commit: 'auto',
  frecuencia_push: 'por_tarea',
  modo_push: 'off',
  sesion: 'por_hito',
}

export const PAIR_DIR = '.pair'
export const CONFIG_FILE = 'config.json'
export const WBS_DIR = 'wbs'
export const WBS_INDEX_FILE = 'index.md'
export const PRD_DIR = 'prd'
export const PRD_INDEX_FILE = 'index.md'

/**
 * Repo-relative document directories, one per phase. Built with forward slashes
 * on purpose: they are also git pathspecs, and `path.join` would emit
 * backslashes on Windows.
 */
export const PAIR_PRD_DIR = `${PAIR_DIR}/${PRD_DIR}`
export const PAIR_WBS_DIR = `${PAIR_DIR}/${WBS_DIR}`

const ALLOWED: Record<keyof PairConfig, readonly string[]> = {
  implementador: ['humano', 'ia'],
  frecuencia_commit: ['por_tarea', 'por_hito'],
  modo_commit: ['auto', 'manual', 'off'],
  frecuencia_push: ['por_tarea', 'por_hito'],
  modo_push: ['auto', 'manual', 'off'],
  sesion: ['por_hito', 'por_tarea'],
}

const CONFIG_KEYS = Object.keys(ALLOWED) as (keyof PairConfig)[]

/**
 * Shorthands accepted only on the command line (never in .pair/config.json):
 * each one expands in place to a full preset of the configurable keys.
 */
const COMBOS: Record<string, Partial<PairConfig>> = {
  humano: {
    implementador: 'humano',
    frecuencia_commit: 'por_tarea',
    frecuencia_push: 'por_tarea',
    sesion: 'por_tarea',
  },
  ia: {
    implementador: 'ia',
    frecuencia_commit: 'por_hito',
    frecuencia_push: 'por_hito',
    sesion: 'por_hito',
  },
}

const COMBO_OPTIONS = Object.keys(COMBOS)

export function configPath(root: string): string {
  return path.join(root, PAIR_DIR, CONFIG_FILE)
}

export function prdDirPath(root: string): string {
  return path.join(root, PAIR_DIR, PRD_DIR)
}

export function prdIndexPath(root: string): string {
  return path.join(prdDirPath(root), PRD_INDEX_FILE)
}

export function wbsDirPath(root: string): string {
  return path.join(root, PAIR_DIR, WBS_DIR)
}

export function wbsIndexPath(root: string): string {
  return path.join(wbsDirPath(root), WBS_INDEX_FILE)
}

/** One file per milestone: .pair/wbs/hito-NN.md (number is 1-based). */
export function milestoneFilePath(
  root: string,
  milestoneNumber: number,
): string {
  return path.join(
    wbsDirPath(root),
    `hito-${String(milestoneNumber).padStart(2, '0')}.md`,
  )
}

export function wbsMilestoneFiles(root: string): string[] {
  const dir = wbsDirPath(root)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => /^hito-\d{2,}\.md$/u.test(f))
    .toSorted()
    .map((f) => path.join(dir, f))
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
 * Load .pair/config.json. A missing file is not an error: the caller falls back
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
      errors: [`.pair/config.json no es JSON válido: ${String(error)}`],
    }
  }
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, errors: ['.pair/config.json debe ser un objeto'] }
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
    const rawKey = arg.slice(0, eq)
    const value = arg.slice(eq + 1)
    if (rawKey === 'combo') {
      const combo = COMBOS[value]
      if (combo === undefined) {
        errors.push(
          `combo debe ser uno de: ${COMBO_OPTIONS.join(' | ')} (recibí ${JSON.stringify(value)})`,
        )
        continue
      }
      Object.assign(config, combo)
      continue
    }
    const key = rawKey as keyof PairConfig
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

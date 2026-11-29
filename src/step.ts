/**
 * A Pair step: the unit of attention below a WBS leaf.
 *
 * The leaf is atomic for _work_ (one review, one commit). A step is atomic for
 * _attention_: one outcome the human can finish and verify without switching
 * context. It is never persisted — steps are tactics of a session, not
 * contract.
 *
 * The harness owns the shape: `pair_step` accepts exactly one step, so a plan
 * cannot be delivered through it, and the card is rendered here so the labels
 * are stable across sessions and models.
 */

import { realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, normalize, sep } from 'node:path'

export interface PairStep {
  /** What the human does, in one sentence. */
  x: string
  /** The mechanism in problem space: input, the decision that matters, the trap. */
  como: string
  /** Files the human works in. */
  z: string[]
  /** The verifiable finish line. */
  w: string
  /** Candidate helpers: vocabulary in code space, not a procedure. */
  tools?: string[] | undefined
}

export type StepValidation =
  | { ok: true; step: PairStep }
  | { ok: false; errors: string[] }

const MAX = {
  x: 160,
  como: 400,
  comoLines: 4,
  w: 200,
  files: 4,
  tools: 8,
  tool: 120,
} as const

/**
 * Tripwire against pseudocode: a mechanism written as code stops being a
 * translation exercise and becomes a transcript. The signal is a parenthesis
 * glued to a word (`readFile(`, `user)`), which prose never produces; a
 * clarifying parenthesis with spaces around it stays legal. Assignments,
 * braces, semicolons, backticks and `$` are code-only too.
 */
const CODE_SYNTAX = /\w\(|\)\w|!\w|[{};=`$]|=>/u

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * A step may only point at files inside the project: absolute paths and `..`
 * traversal are rejected here (pure check), and existence is delegated so the
 * caller decides what "the project" is.
 */
function escapesProject(path: string): boolean {
  return isAbsolute(path) || normalize(path).startsWith('..')
}

/**
 * Default checker: the path must be a regular file whose _real_ location is
 * inside `root`. `statSync` follows symlinks, so containment is decided on the
 * resolved path: a link pointing outside the project is not a project file.
 */
export function fileChecker(root: string): (path: string) => boolean {
  return (path) => {
    if (escapesProject(path)) return false
    try {
      const realRoot = realpathSync(root)
      const real = realpathSync(join(root, normalize(path)))
      if (real !== realRoot && !real.startsWith(realRoot + sep)) return false
      return statSync(real).isFile()
    } catch {
      return false
    }
  }
}

export function validateStep(
  input: unknown,
  pathExists: (path: string) => boolean,
): StepValidation {
  const errors: string[] = []
  const raw = (input ?? {}) as Record<string, unknown>

  const x = text(raw['x'])
  if (x === '') errors.push('Tarea: no puede estar vacía.')
  else if (x.includes('\n')) errors.push('Tarea: una sola línea.')
  else if (x.length > MAX.x) errors.push(`Tarea: máximo ${MAX.x} caracteres.`)

  const como = text(raw['como'])
  if (como === '') errors.push('Cómo funciona: no puede estar vacío.')
  else {
    if (como.split('\n').length > MAX.comoLines) {
      errors.push(`Cómo funciona: máximo ${MAX.comoLines} líneas.`)
    }
    if (como.length > MAX.como) {
      errors.push(`Cómo funciona: máximo ${MAX.como} caracteres.`)
    }
    if (CODE_SYNTAX.test(como)) {
      errors.push(
        'Cómo funciona: describí el mecanismo en prosa, sin código (nada de paréntesis, iguales, llaves, punto y coma, backticks ni $).',
      )
    }
  }

  const w = text(raw['w'])
  if (w === '') errors.push('Listo cuando: no puede estar vacío.')
  else if (w.includes('\n')) errors.push('Listo cuando: una sola línea.')
  else if (w.length > MAX.w) {
    errors.push(`Listo cuando: máximo ${MAX.w} caracteres.`)
  }

  const z = Array.isArray(raw['z'])
    ? (raw['z'] as unknown[]).map((v) => text(v)).filter((p) => p !== '')
    : []
  if (z.length === 0) errors.push('Archivos: indicá al menos uno.')
  else if (z.length > MAX.files) {
    errors.push(
      `Archivos: máximo ${MAX.files}. Más archivos, el paso no era uno.`,
    )
  } else {
    for (const path of z) {
      if (escapesProject(path)) {
        errors.push(
          `Archivos: "${path}" queda fuera del proyecto; usá una ruta relativa adentro.`,
        )
      } else if (!pathExists(path)) {
        errors.push(`Archivos: "${path}" no es un archivo del proyecto.`)
      }
    }
  }

  const tools = Array.isArray(raw['tools'])
    ? (raw['tools'] as unknown[]).map((v) => text(v)).filter((t) => t !== '')
    : undefined
  if (tools && tools.length > MAX.tools) {
    errors.push(`Herramientas: máximo ${MAX.tools}.`)
  }
  if (tools?.some((tool) => tool.length > MAX.tool)) {
    errors.push(`Herramientas: cada una, máximo ${MAX.tool} caracteres.`)
  }

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, step: { x, como, z, w, tools } }
}

const LABEL_WIDTH = 15
const WRAP_AT = 62

function wrap(value: string, width: number): string[] {
  const lines: string[] = []
  for (const raw of value.split('\n')) {
    let line = ''
    for (const word of raw.trim().split(/\s+/u)) {
      if (line === '') line = word
      else if (line.length + 1 + word.length <= width) line += ` ${word}`
      else {
        lines.push(line)
        line = word
      }
    }
    lines.push(line)
  }
  return lines
}

/** The card the human reads. Labels are prose: the model never sees them. */
export function renderStepCard(heading: string, step: PairStep): string {
  const title = `Paso · ${heading}`
  const rows: string[] = []
  const pad = ' '.repeat(LABEL_WIDTH)
  const put = (label: string, body: string[]): void => {
    body.forEach((line, index) => {
      rows.push(
        index === 0 ? `${label.padEnd(LABEL_WIDTH)}${line}` : `${pad}${line}`,
      )
    })
  }

  put('Tarea', [step.x])
  put('Cómo funciona', wrap(step.como, WRAP_AT))
  put('Archivos', [step.z.join(' · ')])
  put('Listo cuando', [step.w])
  if (step.tools && step.tools.length > 0) {
    put('Herramientas', wrap(step.tools.join(' · '), WRAP_AT))
  }

  const rule = '─'.repeat(Math.max(title.length, 56))
  return [title, rule, ...rows].join('\n')
}

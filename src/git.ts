import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

import { PAIR_DIR, PRD_DIR, WBS_DIR } from './config.ts'

const exec = promisify(execFile)

export interface GitResult {
  ok: boolean
  /** Process exit code; `0` on success. Probes rely on it being `1`. */
  code: number
  output: string
}

/** A commit attempt: an empty tree is a skip, not a failure. */
export type CommitOutcome =
  | { status: 'committed'; output: string }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; output: string }

/** What a docs commit would do, so a confirmation can show it up front. */
export interface PairDocsPlan {
  /** Repo-relative paths that would be committed. */
  paths: string[]
  /** Final commit message, scope included. */
  message: string
  /** Set when there is nothing to commit for these paths. */
  skipReason?: string
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const { stderr } = error as { stderr?: unknown }
  return typeof stderr === 'string' && stderr.trim() !== ''
    ? stderr.trim()
    : error.message
}

function exitCode(error: unknown): number {
  const code = (error as { code?: unknown }).code
  return typeof code === 'number' ? code : 1
}

export async function runGit(root: string, args: string[]): Promise<GitResult> {
  try {
    const { stdout, stderr } = await exec('git', args, { cwd: root })
    return { ok: true, code: 0, output: (stdout || stderr).trim() }
  } catch (error) {
    return { ok: false, code: exitCode(error), output: errorMessage(error) }
  }
}

/** `git diff --cached --quiet`: exit 0 means clean, 1 means there is work. */
async function hasStagedChanges(
  root: string,
  pathspecs: string[] = [],
): Promise<boolean | null> {
  const probe =
    pathspecs.length > 0
      ? ['diff', '--cached', '--quiet', '--', ...pathspecs]
      : ['diff', '--cached', '--quiet']
  const result = await runGit(root, probe)
  if (result.ok) return false
  return result.code === 1 ? true : null
}

/**
 * Stage and commit the work, leaving `.pair/` out: the protocol state gets its
 * own `docs(pair)` commit (see gitCommitPairDocs), so a code review never drags
 * PRD or WBS noise.
 *
 * The exclusion is a `reset` after a plain `add -A`, not an exclude pathspec on
 * `add`: naming an ignored `.pair/` on the command line makes `git add` exit 1
 * with a "use -f" hint, which would break every project that gitignores it.
 */
export async function gitCommit(
  root: string,
  message: string,
): Promise<CommitOutcome> {
  const add = await runGit(root, ['add', '-A'])
  if (!add.ok) return { status: 'failed', output: add.output }
  const unstage = await runGit(root, ['reset', '-q', '--', PAIR_DIR])
  if (!unstage.ok) return { status: 'failed', output: unstage.output }
  const staged = await hasStagedChanges(root)
  if (staged === null) {
    return { status: 'failed', output: 'no pude leer el índice de git' }
  }
  if (!staged) {
    return { status: 'skipped', reason: 'no hay cambios para commitear' }
  }
  const commit = await runGit(root, ['commit', '-m', message])
  if (!commit.ok) return { status: 'failed', output: commit.output }
  return { status: 'committed', output: commit.output }
}

/** `.pair/`-relative path of a porcelain entry; the XY prefix may be trimmed. */
const PAIR_ENTRY = new RegExp(`${PAIR_DIR.replaceAll('.', '\\.')}/(\\S+)`, 'gu')

/** Directory inside `.pair/` that a porcelain line points at, as a label. */
function pairScope(porcelain: string): string {
  const labels: string[] = []
  for (const match of porcelain.matchAll(PAIR_ENTRY)) {
    const child = match[1] ?? ''
    const label = child.startsWith(PRD_DIR)
      ? 'PRD'
      : child.startsWith(WBS_DIR)
        ? 'WBS'
        : 'config'
    if (!labels.includes(label)) labels.push(label)
  }
  return labels.length > 0 ? labels.join(' + ') : 'estado'
}

/**
 * What a docs commit would stage and say. Missing or gitignored paths drop out;
 * when nothing is left the plan carries a skip reason instead of a message.
 */
export async function pairDocsPlan(
  root: string,
  subject: string,
  paths: string[] = [PAIR_DIR],
): Promise<PairDocsPlan> {
  const existing = paths.filter((entry) =>
    fs.existsSync(path.join(root, entry)),
  )
  if (existing.length === 0) {
    return {
      paths: [],
      message: '',
      skipReason: `no hay ${PAIR_DIR}/ para commitear`,
    }
  }
  // Pattern-based check (`--no-index`): tracked files inside an ignored
  // `.pair/` would otherwise report "not ignored" and we would force them in.
  const checked = await Promise.all(
    existing.map(async (entry) => {
      const ignored = await runGit(root, [
        'check-ignore',
        '--no-index',
        '--',
        entry,
      ])
      return ignored.ok && ignored.output !== '' ? null : entry
    }),
  )
  const wanted = checked.filter((entry): entry is string => entry !== null)
  if (wanted.length === 0) {
    return {
      paths: [],
      message: '',
      skipReason: `${PAIR_DIR}/ está en .gitignore`,
    }
  }
  const changed = await runGit(root, ['status', '--porcelain', '--', ...wanted])
  if (changed.output === '') {
    return {
      paths: wanted,
      message: '',
      skipReason: `sin cambios en ${PAIR_DIR}/`,
    }
  }
  const scope = pairScope(changed.output)
  return {
    paths: wanted,
    message:
      subject === ''
        ? `docs(pair): ${scope}`
        : `docs(pair): ${scope} — ${subject}`,
  }
}

/**
 * Commit `.pair/` on its own: the PRD and the WBS are the persistent state of
 * the protocol, and they are documents, not implementation. A project that
 * gitignores `.pair/` keeps that decision: nothing is forced with `add -f`.
 *
 * `paths` narrows the commit to one phase's documents (`/pair:prd guardar`), so
 * saving the PRD never carries the WBS along with it.
 */
export async function gitCommitPairDocs(
  root: string,
  subject: string,
  paths: string[] = [PAIR_DIR],
): Promise<CommitOutcome> {
  const plan = await pairDocsPlan(root, subject, paths)
  if (plan.skipReason !== undefined) {
    return { status: 'skipped', reason: plan.skipReason }
  }
  const add = await runGit(root, ['add', '-A', '--', ...plan.paths])
  if (!add.ok) return { status: 'failed', output: add.output }
  const staged = await hasStagedChanges(root, plan.paths)
  if (staged === null) {
    return { status: 'failed', output: 'no pude leer el índice de git' }
  }
  if (!staged) {
    return { status: 'skipped', reason: `sin cambios en ${PAIR_DIR}/` }
  }
  const commit = await runGit(root, [
    'commit',
    '-m',
    plan.message,
    '--',
    ...plan.paths,
  ])
  if (!commit.ok) return { status: 'failed', output: commit.output }
  return { status: 'committed', output: commit.output }
}

export async function gitDiffStat(root: string): Promise<GitResult> {
  return runGit(root, ['diff', '--stat', 'HEAD'])
}

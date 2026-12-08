import type { ExtensionCommandContext } from '@earendil-works/pi-coding-agent'

import type { ModoCommit, ModoPush, PairConfig } from './config.ts'

import { gitPush, gitPushTarget, redactCredentials } from './git-push.ts'
import {
  type CommitOutcome,
  gitCommit,
  gitCommitPairDocs,
  pairDocsPlan,
} from './git.ts'

/**
 * Git notes for the close command (/pair:listo, which also closes the milestone
 * when the leaf was the last pending one) and for the explicit phase saves
 * (/pair:prd guardar, /pair:wbs guardar, /pair:plan guardar).
 *
 * A close can produce two commits: the work, and the protocol docs (`.pair/`:
 * PRD, WBS, config), which are documents rather than implementation — a code
 * review should not drag them. A push follows its own frequency, independent of
 * the commit one, and `off` stays silent.
 *
 * Order matters and the report is honest about it: a failed work commit stops
 * the docs commit and the push, so an auto-push never publishes a branch whose
 * work commit was rejected (by a hook, for instance).
 */

/** What a step did, so a later step can decide whether to continue. */
interface CommitReport {
  status: 'committed' | 'skipped' | 'declined' | 'failed'
  note: string
}

function describeCommit(outcome: CommitOutcome, what: string): CommitReport {
  if (outcome.status === 'committed') {
    return {
      status: 'committed',
      note: `${what}: ${outcome.output.split('\n')[0] ?? outcome.output}`,
    }
  }
  if (outcome.status === 'skipped') {
    return { status: 'skipped', note: `${what} salteado: ${outcome.reason}.` }
  }
  return { status: 'failed', note: `${what} falló: ${outcome.output}` }
}

/** Commit per modo_commit (auto | manual | off). */
async function commitPerMode(
  ctx: ExtensionCommandContext,
  message: string,
  modo: ModoCommit,
): Promise<CommitReport> {
  if (modo === 'off') {
    return { status: 'skipped', note: 'Commits off: gestioná el commit vos.' }
  }
  if (modo === 'manual') {
    const ok = await ctx.ui.confirm('Commit de Pair', `¿Commiteo "${message}"?`)
    if (!ok)
      return { status: 'declined', note: 'Commit salteado (modo manual).' }
  }
  return describeCommit(await gitCommit(ctx.cwd, message), 'Commit')
}

/** Commit the PRD and the WBS on their own; `.pair/` ignored is respected. */
async function commitDocsPerMode(
  ctx: ExtensionCommandContext,
  subject: string,
  modo: ModoCommit,
  paths?: string[],
): Promise<CommitReport> {
  if (modo === 'off') {
    return {
      status: 'skipped',
      note: 'Docs sin commitear: gestioná el commit vos.',
    }
  }
  const plan = await pairDocsPlan(ctx.cwd, subject, paths)
  if (plan.skipReason !== undefined) {
    return { status: 'skipped', note: `Docs salteado: ${plan.skipReason}.` }
  }
  if (modo === 'manual') {
    const ok = await ctx.ui.confirm(
      'Commit de docs de Pair',
      `¿Commiteo "${plan.message}" en ${plan.paths.join(', ')}?`,
    )
    if (!ok) {
      return {
        status: 'declined',
        note: 'Commit de docs salteado (modo manual).',
      }
    }
  }
  return describeCommit(
    await gitCommitPairDocs(ctx.cwd, subject, paths),
    'Docs',
  )
}

/**
 * Commit one phase's documents on demand. Saving is an explicit human action,
 * so it does not wait for `frecuencia_commit`; `modo_commit` still applies.
 */
export async function commitDocsNow(
  ctx: ExtensionCommandContext,
  config: PairConfig,
  subject: string,
  paths: string[],
): Promise<string> {
  const report = await commitDocsPerMode(
    ctx,
    subject,
    config.modo_commit,
    paths,
  )
  if (report.status !== 'committed') return report.note
  const push = await pushPerMode(ctx, config.modo_push)
  return push === '' ? report.note : `${report.note} ${push}`
}

/**
 * Push per modo_push. `off` returns no note: the human decides when to publish.
 * `auto` is the default.
 */
async function pushPerMode(
  ctx: ExtensionCommandContext,
  modo: ModoPush,
): Promise<string> {
  if (modo === 'off') return ''
  const target = await gitPushTarget(ctx.cwd)
  // An unresolvable destination is not something to confirm: say what is wrong.
  if (!target.ok) return `Push falló: ${redactCredentials(target.output)}`
  if (modo === 'manual') {
    const ok = await ctx.ui.confirm(
      'Push de Pair',
      `¿Pusheo la rama ${target.target.branch} a "${target.target.remote}"?`,
    )
    if (!ok) return 'Push salteado (modo manual).'
  }
  const result = await gitPush(ctx.cwd, target.target)
  // Notes are printed and, on /pair:plan guardar, handed to the model: never the
  // raw output, which repeats the remote URL.
  const where = result.remote === undefined ? '' : ` a ${result.remote}`
  if (result.ok) return `Push${where}: ${target.target.branch} publicada.`
  return `Push${where} falló: ${redactCredentials(result.output.split('\n')[0] ?? result.output)}`
}

export interface CloseTargets {
  frequency: 'por_tarea' | 'por_hito'
  workMessage: string
  docsSubject: string
}

/** Commits of one close (work, then docs) plus the push of its frequency. */
export async function closeGitNotes(
  ctx: ExtensionCommandContext,
  config: PairConfig,
  targets: CloseTargets,
): Promise<string[]> {
  const notes: string[] = []
  let committed = false
  if (config.frecuencia_commit === targets.frequency) {
    const work = await commitPerMode(
      ctx,
      targets.workMessage,
      config.modo_commit,
    )
    notes.push(work.note)
    if (work.status === 'failed' || work.status === 'declined') {
      notes.push('Docs y push salteados: el commit del trabajo no se hizo.')
      return notes
    }
    committed = work.status === 'committed'
    const docs = await commitDocsPerMode(
      ctx,
      targets.docsSubject,
      config.modo_commit,
    )
    notes.push(docs.note)
    // A docs problem leaves the work commit already made: publishing it is the
    // honest outcome, and the docs commit can be redone on the next close.
    committed = committed || docs.status === 'committed'
  }
  // A commit nobody publishes is a pairing mistake: with frecuencia_commit
  // por_hito and frecuencia_push por_tarea the commits only happen at the other
  // frequency, so publishing also follows any close that actually committed.
  if (config.frecuencia_push === targets.frequency || committed) {
    const push = await pushPerMode(ctx, config.modo_push)
    if (push !== '') notes.push(push)
  }
  return notes
}

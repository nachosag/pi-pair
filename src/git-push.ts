import { type GitResult, runGit } from './git.ts'

/**
 * Push side of the git layer: where a push would go and the push itself.
 *
 * Kept apart from the commit side because the two answer different questions —
 * one is bookkeeping, the other publishes — and because a wrong remote guess is
 * the most expensive mistake this package can make: what gets reported and
 * confirmed is exactly the remote and the branch that get pushed.
 */

/** A push that names the remote it actually used. */
export interface PushResult extends GitResult {
  remote?: string
}

export interface PushTarget {
  remote: string
  branch: string
}

type Resolved = { ok: true; target: PushTarget } | { ok: false; output: string }

function lines(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

async function configGet(root: string, key: string): Promise<string | null> {
  const result = await runGit(root, ['config', '--get', key])
  if (!result.ok) return null
  const value = result.output.trim()
  return value === '' ? null : value
}

/**
 * Where `git push` would go, following Git's own precedence: the branch's
 * `pushRemote`, then `remote.pushDefault`, then the branch's `remote`. Only
 * then a guess — and with several remotes and no `origin` there is no guess: it
 * is refused so nobody publishes to a remote they did not choose.
 *
 * A branch whose `remote` is the local-repository sentinel `.` has no real
 * remote: it keeps looking instead of pushing into itself.
 */
export async function gitPushTarget(root: string): Promise<Resolved> {
  const branch = await runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (!branch.ok) {
    return {
      ok: false,
      output: 'no hay commits todavía: no hay rama que pushear',
    }
  }
  if (branch.output === 'HEAD') {
    return { ok: false, output: 'HEAD desacoplado: no hay rama que pushear' }
  }
  const name = branch.output
  const pushRemote = await configGet(root, `branch.${name}.pushRemote`)
  if (pushRemote !== null) {
    return { ok: true, target: { remote: pushRemote, branch: name } }
  }
  const pushDefault = await configGet(root, 'remote.pushDefault')
  if (pushDefault !== null) {
    return { ok: true, target: { remote: pushDefault, branch: name } }
  }
  const branchRemote = await configGet(root, `branch.${name}.remote`)
  // The local-repository sentinel is not a destination: it is a local tracking
  // ref. Guessing a remote here would publish where the branch never pointed,
  // so this refuses instead of falling through to origin.
  if (branchRemote === '.') {
    return {
      ok: false,
      output: `la rama ${name} trackea un ref local (branch.${name}.remote='.'): configurá branch.${name}.pushRemote o remote.pushDefault para pushear`,
    }
  }
  if (branchRemote !== null) {
    return { ok: true, target: { remote: branchRemote, branch: name } }
  }
  const remotes = await runGit(root, ['remote'])
  if (!remotes.ok) return { ok: false, output: remotes.output }
  const list = lines(remotes.output)
  if (list.length === 0) {
    return {
      ok: false,
      output: 'no hay remoto configurado (git remote add origin <url>)',
    }
  }
  if (list.includes('origin')) {
    return { ok: true, target: { remote: 'origin', branch: name } }
  }
  if (list.length === 1) {
    return { ok: true, target: { remote: list[0]!, branch: name } }
  }
  return {
    ok: false,
    output: `hay varios remotos (${list.join(', ')}) y ninguno es origin: elegí uno con branch.${name}.pushRemote, remote.pushDefault o branch.${name}.remote`,
  }
}

/**
 * Strip credentials from anything a remote URL might have carried, so a note we
 * print or hand to the model never leaks userinfo.
 */
export function redactCredentials(text: string): string {
  return text.replaceAll(/([a-z][\w+.-]*:\/\/)[^/@\s]+@/gu, '$1***@')
}

/**
 * Push the current branch to the resolved remote, always with an explicit
 * refspec: a bare `git push` re-derives its destination from config and could
 * publish somewhere other than the remote just reported and confirmed.
 *
 * `-u` only when the branch has no upstream: it rewrites
 * `branch.<name>.remote`/`merge`, and a push-only remote (a fork) must not take
 * over fetching. There is no force path on purpose: a diverged remote is a
 * human decision.
 *
 * `target` lets a caller push exactly what it resolved and confirmed, instead
 * of resolving again and risking a different destination.
 */
export async function gitPush(
  root: string,
  target?: PushTarget,
): Promise<PushResult> {
  const resolved: Resolved =
    target === undefined ? await gitPushTarget(root) : { ok: true, target }
  if (!resolved.ok) return { ok: false, code: 1, output: resolved.output }
  // Configured upstream, not a resolvable `@{u}`: an unfetched remote still has
  // it. `-u` here would rewrite the fetch side of somebody's fork setup.
  const merge = await configGet(root, `branch.${resolved.target.branch}.merge`)
  const remote = await configGet(
    root,
    `branch.${resolved.target.branch}.remote`,
  )
  const hasUpstream = merge !== null || remote !== null
  // Fully qualified on both sides: a branch name is not a refspec, and a name
  // starting with '+' would be read as a force marker.
  const full = `refs/heads/${resolved.target.branch}`
  const refspec = [resolved.target.remote, `${full}:${full}`]
  const result = await runGit(
    root,
    hasUpstream ? ['push', ...refspec] : ['push', '-u', ...refspec],
  )
  return { ...result, remote: resolved.target.remote }
}

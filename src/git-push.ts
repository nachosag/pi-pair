import { type GitResult, runGit } from './git.ts'

/**
 * Push side of the git layer: where a push would go and the push itself.
 *
 * Kept apart from the commit side because the two answer different questions —
 * one is bookkeeping, the other publishes — and because a wrong remote guess is
 * the most expensive mistake this package can make.
 */

/** A push that names the remote it actually used. */
export interface PushResult extends GitResult {
  remote?: string
}

export interface PushTarget {
  remote: string
  branch: string
}

function lines(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

/**
 * Where `git push` would go, following Git's own precedence: the explicit
 * `remote.pushDefault`, then the branch's configured remote, and only then a
 * guess — and with several remotes and no `origin` there is no guess: it is
 * refused so nobody publishes to a remote they did not choose.
 */
export async function gitPushTarget(
  root: string,
): Promise<{ ok: true; target: PushTarget } | { ok: false; output: string }> {
  const branch = await runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (!branch.ok) return { ok: false, output: branch.output }
  if (branch.output === 'HEAD') {
    return { ok: false, output: 'HEAD desacoplado: no hay rama que pushear' }
  }
  const name = branch.output
  const pushDefault = await runGit(root, [
    'config',
    '--get',
    'remote.pushDefault',
  ])
  if (pushDefault.ok && pushDefault.output !== '') {
    return { ok: true, target: { remote: pushDefault.output, branch: name } }
  }
  const branchRemote = await runGit(root, [
    'config',
    '--get',
    `branch.${name}.remote`,
  ])
  if (
    branchRemote.ok &&
    branchRemote.output !== '' &&
    branchRemote.output !== '.'
  ) {
    return { ok: true, target: { remote: branchRemote.output, branch: name } }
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
    output: `hay varios remotos (${list.join(', ')}) y ninguno es origin: elegí uno con remote.pushDefault o branch.${name}.remote`,
  }
}

/**
 * Push the current branch: `-u` on the first push, plain push afterwards. A
 * missing remote or a detached HEAD is reported, never guessed, and there is no
 * force path on purpose: a diverged remote is a human decision.
 */
export async function gitPush(root: string): Promise<PushResult> {
  const target = await gitPushTarget(root)
  if (!target.ok) return { ok: false, code: 1, output: target.output }
  const upstream = await runGit(root, [
    'rev-parse',
    '--abbrev-ref',
    '--symbolic-full-name',
    '@{u}',
  ])
  const result = upstream.ok
    ? await runGit(root, ['push'])
    : await runGit(root, [
        'push',
        '-u',
        target.target.remote,
        target.target.branch,
      ])
  return { ...result, remote: target.target.remote }
}

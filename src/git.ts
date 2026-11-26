import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)

export interface GitResult {
  ok: boolean
  output: string
}

/** Stage everything and commit in the user's project repo. */
export async function gitCommit(
  root: string,
  message: string,
): Promise<GitResult> {
  try {
    await exec('git', ['add', '-A'], { cwd: root })
    const { stdout, stderr } = await exec('git', ['commit', '-m', message], {
      cwd: root,
    })
    return { ok: true, output: (stdout || stderr).trim() }
  } catch (error) {
    const output = error instanceof Error ? error.message : String(error)
    return { ok: false, output }
  }
}

export async function gitDiffStat(root: string): Promise<GitResult> {
  try {
    const { stdout } = await exec('git', ['diff', '--stat', 'HEAD'], {
      cwd: root,
    })
    return { ok: true, output: stdout.trim() }
  } catch (error) {
    const output = error instanceof Error ? error.message : String(error)
    return { ok: false, output }
  }
}

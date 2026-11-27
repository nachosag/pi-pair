/**
 * SDK smoke test for the pi-pair extension: loads src/index.ts and asserts the
 * deterministic protocol mechanics in an in-memory session (no model calls:
 * /pair:config and /pair:done answer via notify; commands run inside
 * prompt()):
 *
 * - /pair:start with implementador=humano removes the edit tool (hard block)
 * - /pair:delegate on restores editing, off re-blocks
 * - /pair:done marks the leaf done in .pair/wbs/hito-01.md
 * - /pair:change menor appends a new leaf with the next id
 */
import {
  DefaultResourceLoader,
  SessionManager,
  createAgentSession,
  getAgentDir,
} from '@earendil-works/pi-coding-agent'
import fs from 'node:fs'
import path from 'node:path'

const cwd = fs.mkdtempSync('/tmp/pair-smoke-')
const repoRoot = path.resolve(import.meta.dir, '..')

const resourceLoader = new DefaultResourceLoader({
  cwd,
  agentDir: getAgentDir(),
  additionalExtensionPaths: [path.join(repoRoot, 'src', 'index.ts')],
})
await resourceLoader.reload()

const { session } = await createAgentSession({
  cwd,
  resourceLoader,
  sessionManager: SessionManager.inMemory(),
})

let failures = 0

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

try {
  fs.mkdirSync(path.join(cwd, '.pair', 'wbs'), { recursive: true })
  fs.writeFileSync(
    path.join(cwd, '.pair', 'wbs', 'hito-01.md'),
    '## Hito 1 — Base\n\n- [ ] t01 — Sembrar repo\n- [ ] t02 — CI\n',
  )
  fs.writeFileSync(path.join(cwd, '.pair', 'config.json'), '{}\n')

  await session.prompt('/pair:start 1')
  check(
    '/pair:start blocks editing tools (implementador=humano)',
    !session.getActiveToolNames().includes('edit'),
  )

  await session.prompt('/pair:delegate on')
  check(
    '/pair:delegate on restores editing tools',
    session.getActiveToolNames().includes('edit'),
  )

  await session.prompt('/pair:delegate off')
  check(
    '/pair:delegate off re-blocks editing tools',
    !session.getActiveToolNames().includes('edit'),
  )

  await session.prompt('/pair:done t01')
  const wbs = fs.readFileSync(
    path.join(cwd, '.pair', 'wbs', 'hito-01.md'),
    'utf8',
  )
  check('/pair:done marks t01 done in the WBS', wbs.includes('- [x] t01'))
  check('/pair:done leaves t02 pending', wbs.includes('- [ ] t02'))

  await session.prompt(
    '/pair:change menor Tarea nueva :: detalle libre de la hoja',
  )
  const wbs2 = fs.readFileSync(
    path.join(cwd, '.pair', 'wbs', 'hito-01.md'),
    'utf8',
  )
  check(
    '/pair:change menor appends t03',
    wbs2.includes('- [ ] t03 — Tarea nueva'),
  )
  check(
    '/pair:change menor keeps detail',
    wbs2.includes('detalle libre de la hoja'),
  )

  process.exitCode = failures === 0 ? 0 : 1
} finally {
  session.dispose()
  fs.rmSync(cwd, { recursive: true, force: true })
}

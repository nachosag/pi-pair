# review-followups

Apply the two deferred native-review finding sets of branch `pair-sin-grilletes` as
one correction feature. Source documents: `odd/reviews/2026-12-06-harness-design-check-sync.md`
(9 findings, lineage `review-f77ad689009bec5b`) and the "Follow-ups guardados" section of
`odd/tasks/pair-sin-grilletes.md` (8 findings, lineage `review-dff20d7bfcf0edf4`).
Both reviews were approved and their authority burned; these are non-blocking follow-ups,
not review continuations. Read until `## Log` before working.

## Specs

### Set B — pair-sin-grilletes follow-ups

- **S1** (R3-003, reliability, src/config.ts:107-110): `loadConfig` silently ignores ALL
  unknown keys, broader than the requested backcompat; a mistyped valid key (e.g. `sesio`)
  now loads with its default where the baseline rejected with "clave desconocida",
  contradicting the retained "no silent guesses" comment. Fix: ignore only the removed
  keys (`implementador`, `combo`) and keep rejecting unknown ones. The doc comment above
  `loadConfig` must be updated to match the new behavior.
- **S2** (R3-002, reliability, src/commands/quality.test.ts:165-189): the auto-close path
  is only tested with `frecuencia_commit=por_hito` + `modo_commit=manual`; the
  default-config double-close path has no externally observable assertion. Add a
  default-config test asserting the observable outcome (leaf + milestone close in one
  `/pair:done`, work commit then docs commit).
- **S3** (R3-001, reliability WARNING, src/commands/quality.ts:134-141): the auto
  milestone-close runs a second `closeGitNotes` (por_hito) after the leaf's (por_tarea)
  even under default config; its outcome there is unproved. With `modo_commit=manual` it
  re-prompts for a commit right after the user declined the leaf commit. Fix the
  behavior so a declined leaf commit is not immediately re-prompted; prove the default
  path with the S2 test.
- **S4** (R2-002, readability, src/commands/quality.ts:136): the two back-to-back
  `closeGitNotes` calls (por_tarea, then por_hito) read as "always two commits"; add a
  comment saying config gating decides which fires.
- **S5** (R2-001, readability, src/commands/quality.ts:152): the non-close branch
  recomputes the remaining-leaf count inline (`pendingLeaves(milestone).length - 1`),
  duplicating the arithmetic bound to `closesMilestone`; both sites must stay in sync.
  Extract one shared computation.
- **S6** (R3-004, reliability, src/commands/quality.ts:120-128): `closesMilestone` is
  computed from the in-memory doc captured before the leaf was marked done in the WBS
  file; pin that stale-doc assumption with a comment.
- **S7** (R2-04 from Set A, src/commands/quality.test.ts): `registerQualityCommands` was
  reported registered twice with the first registration dead setup. Current code shows
  one registration site; verify during implementation whether a dead/duplicate
  registration still exists in the test file and remove it if so; record the verdict in
  the Log.

### Set A — harness design-check sync follow-ups

- **S8** (R2-003 from Set B, readability, src/commands/milestone.ts:163): the no-pending
  branch of `/pair:task` asserts "la última hoja lo cerró con /pair:done", a cause the
  command does not verify; stale session state names the wrong cause. The message must
  state an action, not a cause.
- **S9** (R3-1, src/wbs-design.ts:141-150): `designBlockOf` (and `leafCheck` /
  `leafHasCheck`) resolve the block by id across all milestones in the file, not in the
  milestone of the leaf. With several milestones reusing ids, `/pair:done`, `/pair:start`
  and `/pair:task` can associate the leaf with another milestone's block. Fix: scope the
  resolution to the leaf's own milestone and update all callers.
- **S10** (R3-2 / R2-02, src/commands/design.ts:35, src/store-design.ts:104-110): with
  `sesion=por_tarea` and an id-less leaf, `leafInPlay` picks it because `currentLeafId`
  is `null` and `l.id === null` matches. Hydration then uses id `null` and the `save`
  fails with "La hoja null no tiene su bloque con un Check:". Fix: an id-less leaf must
  not match a null `currentLeafId`; hydrate must report it correctly.
- **S11** (R3-4 / R2-01, src/store-design.ts:52-74): `noteGate` uses `body.at(at)` with
  `at = -1` when the block has no `Check:` line and collapses three failures (no `Check:`,
  empty `Check:`, two-line `Check:`) into "El Check: de la hoja tNN no entra en un
  renglón"; the correct message of `designNoteUpdate` becomes unreachable for notes.
  Fix: distinguish the three cases and surface the right message for each.
- **S12** (R2-03, src/protocol-impl.ts:39-48, src/commands/design.ts `blockText`,
  src/store-design.ts `renderBlock`): three renderers of the `### tNN` block with
  divergent missing-check semantics (`null`, `Check: (falta)`, omit the line). The
  `(falta)` placeholder passes the atomicity gate if the note repeats it. Unify into one
  renderer with one missing-check semantic.
- **S13** (R2-05, src/store.ts:195-202, src/wbs-design.ts `readDesign`, src/wbs-add.ts
  `designHeadingAt`/`sectionInsertAt`): the `## Diseño` section scan is triplicated with
  divergent boundaries. Unify into one scan exported from `src/wbs-design.ts` and reuse
  it at all three sites.

### Discarded

- A-R3-3 (`/pair:change menor` old-syntax fold) is dead: `/pair:change` no longer exists
  after commit `af2584f`. Do not implement.

### Constraints

- Non-trivial logic changes get tests first (RED → GREEN) using `bun test`; comments-only
  findings (S4, S6, S8) need no new test but must not break existing ones.
- `oxlint` enforces max 300 lines per file with `denyWarnings`; `src/store.test.ts` and
  `src/commands/milestone.test.ts` sit at the limit — split into sibling modules rather
  than disabling the rule.
- Pi's bash wrapper mis-parses oxlint terminal output (spurious exit 1): verify lint via
  file redirect.
- Commands to pass: `pnpm test`, `pnpm typecheck`, `pnpm lint` (redirected), `pnpm
format:check`.

## Tasks

- **T1** — S1-S7 — config + quality surface (`src/config.ts`, `src/commands/quality.ts`,
  `src/commands/quality.test.ts`) — commit 1 (S1-S3 behavior) + commit 2 (S4-S7
  comments/refactor). Risk: item 3 (config load contract change).
- **T2** — S8 — message fix in `src/commands/milestone.ts`. Risk: none. Commit: see
  Log L4.
- **T3** — S9-S13 — design domain (`src/wbs-design.ts`, `src/store-design.ts`,
  `src/commands/design.ts`, `src/protocol-impl.ts`, `src/store.ts`, `src/wbs-add.ts` +
  sibling tests). Risk: item 3 (shared helpers other behavior also uses). Commit: see
  Log L4.

## Log

- **L1** (user, verbatim): «bro, tenemos muchas revisiones pendientes, a laburar» —
  resume the two deferred finding sets saved on 2026-12-06 after
  «guarda las revisiones para más adelante».
- **L2** (exploration, 2026-12-06): A-R3-3 verified dead (no `/pair:change` in src);
  all other findings still present in current code. S7's duplicate-registration
  symptom no longer matches the recorded line; verify during implementation.
- **L3** (verification, 2026-12-06): T1 RED/GREEN recorded (config: 11 pass / 2 fail →
  13 pass; close suite: 1 fail → 9 pass; S2 was missing coverage of already-correct
  behavior, pre-fix pass recorded). T3 differential on base tree: 9 new-test failures
  pre-fix, 0 post-fix; 24 focused tests green. T2 message-only, no test pinned the old
  wording. S7 verdict: no dead/duplicate `registerQualityCommands` registration ever
  existed (one import + one call). Full mixed-tree: `pnpm test` 177 pass / 0 fail,
  `pnpm typecheck` exit 0, `pnpm lint` exit 0 (redirected), `pnpm format:check` exit 0
  after targeted `oxfmt --write` on the 8 files with pre-existing drift (parent-owned;
  writers only formatted their own files).
- **L4** (commits, 2026-12-06): T1 `fix(pair): reject unknown config keys and stop the
second close cycle after a declined commit`; T2 `fix(pair): /pair:task no-pending
message states an action, not a cause`; T3 `fix(pair): scope design blocks per
milestone and unify renderers and Diseño scan`; spec `docs(pair): add
review-followups spec with verification log`; drift `chore(pair): format
pre-existing drift in untouched files`.
- **L5** (native review, 2026-12-06): RDD assess over `f7e1c7c..HEAD` (escalate item 3,
  lenses risk/reliability/readability): **APPROVED**, lineage `review-97a35fff43057189`,
  authority burned. 2 new advisory findings, informational and deferred (see
  "Follow-ups de la nueva review"). Docs checked: no doc promises an empty `Check:`;
  "el `Check:` pendiente" remains true with the `(falta)` placeholder.

## Follow-ups de la nueva review

Approved review lineage `review-97a35fff43057189` left 2 advisory findings, both
informational and non-blocking. Saved as separate later work; do not re-run review
for these.

- **R3-001** (reliability WARNING, src/commands/quality.ts:55-58): the gating helper's
  exception branch (commits off with push frequency `por_hito`, where the second close
  cycle must still run so the milestone push is not lost) has no externally observable
  assertion. The two new close tests in quality-close.test.ts cover only gated-off
  combos; the surviving close test that expects the `por_hito` commit prompt covers
  the first branch (commit frequency `por_hito`). A future edit that wrongly skips the
  second cycle for the commits-off exception would leave the milestone push silently
  dropped while the whole suite stays green.
- **R3-002** (reliability SUGGESTION, src/wbs-add.ts:57-63): the hot-edit path now
  writes the unified renderer's placeholder (`Check: (falta)`) instead of a bare empty
  `Check:` into the milestone file — an externally observable file-content change with
  no asserting test in this candidate: wbs-design-render.test.ts pins the renderer's
  output and the parse-back round-trip, but no test asserts what `withPendingDesignBlock`
  actually lands in the file. Existing suites pass, so no harm is shown; the integration
  is only unasserted here.

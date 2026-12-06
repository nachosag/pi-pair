# Feature: pair-sin-grilletes

**Pair sin grilletes**: se elimina el bloqueo de herramientas (modo navegador) y
la config `implementador`; delegación y gestión de cambios pasan a lenguaje
natural; `/pair:done` absorbe el cierre de hito; defaults nuevos
(`modo_push=auto`, `sesion=por_tarea`); README y `workflow.md` reescritos.

## Specs

Quotes are the user's comments verbatim (they live as blockquotes inside
README.md / workflow.md and must be removed when those files are rewritten).

- **S1** (README, instalación): user added `# por proyecto (recomendado):` +
  `pi install nom:pi-pair-workflow --local` (typo: `nom` → `npm`) and
  `> y el comando de cómo actualizar tanto para el package global como para el package del proyecto local`.
- **S2** (README): `> no veo el sentido de las 3 secciones de abajo (hasta la seccion del workflow)`
  — the migration sections (`Actualizar desde 0.5.0`, `Actualizar desde 0.4.0`) go away.
- **S3** (README, comandos): `> no concuerdo con los comandos de delegate y el change. Me gustaría poder delegar y hacer cambios con lenguaje natural.`
- **S4** (README, comandos): `> no veo la diferencia entre el done y el milestone-close, creo que hacen lo mismo, si es así me quedo solo con done`
  — decision: they differ (leaf vs milestone), but `/pair:done` on the last
  pending leaf now closes the milestone automatically; `/pair:milestone-close`
  is removed.
- **S5** (workflow.md, config): `> el modo_push debería ser auto por defecto.`
  `> la sesion debe ser por_tarea por defecto.`
  `> el modo commit/push auto no es tan auto. Yo me esperaba que sea la IA quien hacía los commits/push pero terminó integrandose dentro del /done cosa que me gustó mucho más.`
  — keep commit/push inside the close commands; only defaults change.
- **S6** (workflow.md, combos): `> el combo/humano tiene que ser el por defecto`
  — decision: delete the combos entirely; defaults equal the old `combo=humano`
  values.
- **S7** (workflow.md, gestión de cambios): `> prefiero que esta seccion no se haga a través de un comando, sino con lenguaje natural.`
- **S8** (workflow.md, intro): `> quiero simular a dos programadores trabajando simultaneamente subre una misma tarea y que colaben continuamente para resolver un problema, escribir código, revisar decisiones y mejorar la calidad de la solucion`
- **S9** (redesign, user's words): `quizas tenemos que rediseñar desde cero estas dos cosas. Quiero poder delegarle al agente con lenguaje natural, ya sea que esté trabajando por hito o por tarea. quizas la config de implementador=ia se tenga que ir ya que no aporta mucho, por defecto implementa el humano y éste le delega a la IA.` +
  `prefiero no cortarle las manos a mi "compañero"` — the user knows the
  navigator-mode blocking is theater while `bash` stays open and prefers no
  blocking at all: control comes from the protocol (design gates, `Check:`,
  cross review, commits on close), not from tool blocking.

## Design (approved by the user)

- **M1**: remove navigator mode: `src/blocking.ts`, `navigator`,
  `delegationArmed`, `leafImplementer`, config key `implementador`, and the
  `combo` sugar. Old `.pair/config.json` files keep loading: removed keys are
  ignored without error, missing keys take the new defaults.
- **M2**: delegation is conversational, both `por_hito` and `por_tarea`:
  "implementá esta hoja" → the AI implements with all its tools, then asks the
  human for review; the human closes with `/pair:done`. `/pair:delegate` is
  removed. `/pair:review` keeps a neutral message: whoever did not implement
  reviews.
- **M3**: changes are conversational. "quiero una nueva feature" → scope
  iteration (PRD + WBS phases); "quiero que esto se haga distinto" / "no me
  gusta el diseño de esta hoja" → rewrite the design block and validate with
  `/pair:design save`; "no me gusta el PRD/WBS, hagámoslo de nuevo" → redo that
  phase. `/pair:change` is removed; its unique machinery (adding a leaf to the
  active milestone) moves into `/pair:wbs`. **Pinned contract**: the leaf-add
  surface is `/pair:wbs add <título>` — it adds the leaf and its design block
  with the `Check:` pending, exactly what `/pair:change menor` did.
- **M4**: `/pair:done` on the last pending leaf closes the milestone: same
  integration-verification message, commit `por_hito`, state cleanup.
  `/pair:milestone-close` is removed.
- **M5**: defaults `modo_push=auto`, `sesion=por_tarea` (rest already matches);
  README + `workflow.md` rewritten per S1–S8; natural language is the primary
  interface, commands stay as machinery.

## Tasks

- **T1** — S3 S4 S5 S6 S9 — src core: remove navigator/implementador/combos
  and the three commands; `/pair:done` auto-closes the milestone;
  `/pair:wbs add <título>`; neutral review; new defaults + backcompat +
  tests. Route: `gentle-ai-worker`. Commit: af2584f
- **T2** — S3 S7 S9 — skills: natural-language delegation and change phrases
  in the router and phase skills; drop every reference to the removed
  commands. Route: `gentle-ai-worker`. Commit: 4ec9a19
- **T3** — S1 S2 S4 S5 S6 S7 S8 — docs: rewrite README.md and workflow.md,
  remove the user's blockquote comments. Route: `gentle-ai-worker`. Commit: fc0c2ad
- **T4** — all — orchestrator spot checks (`pnpm test`, `pnpm typecheck`,
  `pnpm lint`) and close. Route: parent.

## Log

### Follow-ups guardados (post-review, a pedido del usuario: para más adelante)

Approved review lineage review-dff20d7bfcf0edf4 left 8 advisory findings,
all informational and non-blocking. Do not re-run the review for these; they
are separate later work.

- **R2-001** (readability, src/commands/quality.ts:152): the non-close branch
  recomputes the remaining-leaf count inline (`pendingLeaves(milestone).length
  - 1`), duplicating the arithmetic bound to `closesMilestone` two sites must
    keep in sync.
- **R2-002** (readability, src/commands/quality.ts:136): the two back-to-back
  `closeGitNotes` calls (por_tarea, then por_hito) read as "always two
  commits"; add a comment saying config gating decides which fires.
- **R2-003** (readability, src/commands/milestone.ts:163): the no-pending
  branch of `/pair:task` asserts "la última hoja lo cerró con /pair:done", a
  cause the command does not verify; stale session state names the wrong
  cause. Baseline stated an action, not a cause.
- **R3-001** (reliability, WARNING, src/commands/quality.ts:134-141): the auto
  milestone-close runs a second `closeGitNotes` (por_hito) after the leaf's
  (por_tarea) even under default config; its outcome there is unproved. With
  `modo_commit=manual` it re-prompts for a commit right after the user
  declined the leaf commit.
- **R3-002** (reliability, WARNING, src/commands/quality.test.ts:165-189): the
  auto-close path is only tested with `frecuencia_commit=por_hito` +
  `modo_commit=manual`; the default-config double-close path has no
  externally observable assertion.
- **R3-003** (reliability, WARNING, src/config.ts:107-110): `loadConfig`
  silently ignores ALL unknown keys, broader than the requested backcompat;
  a mistyped valid key (e.g. `sesio`) now loads with its default where the
  baseline rejected with "clave desconocida", contradicting the retained
  "no silent guesses" comment. Candidate fix: ignore only the removed keys
  (implementador, combo) and keep rejecting unknown ones.
- **R3-004** (reliability, src/commands/quality.ts:120-128): `closesMilestone`
  is computed from the in-memory doc captured before the leaf was marked done
  in the WBS file; pin that stale-doc assumption with a comment.
- Recommended order if tackled: R3-003 and R3-002 first (substance), then
  R3-001/R2-002 together (same call site), then R2-001/R2-003/R3-004
  (comments and small refactors).

- **L1** (user, verbatim): `hice unos comentarios en el README y el workflow.md ya que son sugerencias`
- **L2** (user decisions on ask): fuse `milestone-close` into `/pair:done`;
  redesign delegation/change from scratch per S9; delete the combos; approve
  M1–M5. Pinned contract: `/pair:wbs add <título>`.
- **L3** (verification): T1 150/150 + typecheck green; T2 spot check `rg` clean;
  T3 spot checks `rg`/`oxfmt` clean; final `pnpm test` 150/150, `pnpm typecheck`
  exit 0, `pnpm lint` exit 0 (via file redirect; the terminal wrapper fails to
  parse oxlint output and reports a spurious exit 1).
- **L4** (native review): RDD ordinary review over the branch slice
  6947746..77a6d8d with escalate item 3 (contract removal), lineage
  review-dff20d7bfcf0edf4, lenses risk/reliability/readability: **approved**,
  authority burned. 8 advisory findings, all informational and non-blocking,
  recorded as optional follow-ups: R2-001..R2-003, R3-001..R3-004.

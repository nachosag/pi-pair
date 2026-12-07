# Feature: pair-human-first

**Pair human-first**: the protocol names _why_ the human writes by default and
turns it into rules for the sparring: a help ladder that never hands the
solution unprompted, delegated sheets explained, the _how_ (tools, open
libraries) recorded in the design, and a conscious choice of approach per
design unit — learn by getting it wrong, or research the best design — with
its trade-offs written down. Docs and skills only; no code.

## Specs

Quotes are the user's words verbatim.

- **S1** (why, principle): `utilizar agentes de IA hace a los programadores más productivos pero su uso viene con un costo en nuestra capacidad critica para resolver problemas.`
- **S2** (why, principle): `quiero que los devs juniors (o un senior inexperto en un área) puedan ser llevados de la manito en cualquier proyecto. Que sigan aprendiendo y avanzando. Yo creo que uno aprende programando y aprende de las lidiar con las frustraciones. Desde que la IA está presente yo no aprendo de la misma forma, mis mejores años de estudiante fueron sin la IA y quiero recuperar eso.`
- **S3** (why, principle): `quiero que los programadores estemos más cerca de cómo funcionan las cosas. Detesto la moda de ahora de que el proyecto entero es una caja negra, no saber nada del funcionamiento de un proyecto, qué librerías se usaron, cómo se hace X cosa, etc.` + `suponete que yo hago un pozo en el patio de mi casa. El pozo es el objetivo, pero el vecino muy probablemente me va a preguntar con qué herramientas lo hice y cómo lo hice. Para mí el valor de los proyectos no está solo en el qué (el objetivo) sino en el cómo (el proceso).`
- **S4** (request): `Quiero que estos 3 puntos se reflejen en mi workflow.`
- **S5** (help ladder, accepted `1. concuerdo`): five levels — question that reframes → conceptual hint → reference (docs, repo file, library source) → signature or pseudocode → code. The sparring enters at the lowest level and climbs only when asked. When the AI reviews human code it reports what to correct **and why**.
- **S6** (hint, not rule): `no quiero que ofrezca la solucion de entrada. Banco lo de ofrecer una pista. Pero esto no debe ser una regla. Si el usuario lo pide a gritos, que se lo dé.` — the AI offers a hint when it sees the human stuck; it hands the solution whenever the human asks for it, no ceremony. Not a gate.
- **S7** (delegation): accepted `banko` — when the AI implements a delegated sheet it explains it in three lines (what it did and how it works) when handing it over for review.
- **S8** (no tour): the newcomer tour is rejected (`no`).
- **S9** (no learning log): `no guardamos el aprendizaje` — nothing about what was learned is persisted anywhere.
- **S10** (tools in the design, accepted `3. banco`): Fase 3 gains a fifth item, **Herramientas**: which libraries or mechanisms are used and why those and not others. Free text in the design block, no new fixed label. Stack decisions at hito level live in the hito header prose. **Ninguna librería es magia**: when the human asks how a library does X, the sparring opens its source and reads it with the human; the default reference is the real code.
- **S11** (the approach dichotomy): `hay distintas formas de armar el estado del tablero pero la mejor forma de hacerlo es representando cada pieza con 64 bits. Tambien se podría utilizar una matriz, aunque no sea la mejor opcion. Pero uno cómo se supone que va a saber que el mejor diseño era ese y no el otro?` — two approaches: `hacer las cosas como sea que salgan. Quizas no es la mejor, pero uno aprende de los errores y está dispuesto a corregirlos en un futuro aunque cueste horas de refactorizacion` (learn) vs `investigar el mejor diseño existente para resolver este problema. Con este enfoque uno pierde el contexto de qué es lo que está mal con los otros diseños y por qué éste es el mejor o uno de los mejores` (quality). `Yo creo que ambos enfoques en simultaneo, chocan; no conviven ni se llevan bien.` `Uno tiene que ser consiente del enfoque que selecciona, por qué y qué gana o pierde en el camino.`
- **S12** (where the approach lives): `pero esto depende del parametro sesion si es por_tarea o por_hito` — the approach has the granularity `sesion` gives the design: with `sesion=por_hito` it is chosen once per hito when designing it and written in the hito header prose (loaded at start in that mode); with `sesion=por_tarea` it is chosen per sheet in Fase 3 and written in that sheet's `### tNN` block.
- **S13** (prose only): `Solo prosa, sin código` — no fixed `Enfoque:` label, no validation in `/pair:design save`, no parser, test or format changes.
- **S14** (rule, Fase 3): by default the human proposes and the AI asks — the AI opens with questions about what the human already knows they want (what they have in mind, what they tried, what matters to them for this unit), and when there is a gap it offers the terrain, not a solution: the known options, what each gains and loses, and which question would tell which one fits. The human chooses; the choice and its reason are written where `sesion` puts them. If the human does not know the domain, the AI teaches the terrain before asking them to choose: trusting the AI without losing the why. If the human asks for the design («diseñalo vos»), the AI designs it and hands it over with the why —why this one and not the others—, like a delegated sheet. «¿forma A o forma B?» belongs to Fase 3: in Fase 4 it is already answered in the block, and if it shows up there, design was missing.

## Design (proposed by the orchestrator; the user reviews it in the report)

- **M1**: `workflow.md` §1 gains three principles in the user's framing (S1–S3): critical capacity, learning by struggling, the _how_ matters as much as the _what_. The existing principle «quién implementa lo decide la conversación» stays; the new ones say _why_.
- **M2**: the two approaches get the user's own short labels **aprender** and **calidad** (shorthand only; the text describes them with S11's words). Fase 3 states that today's rule «resolver todas las decisiones técnicas antes de programar» describes the _calidad_ approach; with _aprender_ the design is the first one that works, and the block says so, including what is known to hurt later. The design block (or hito prose, per S12) records the approach, the reason and the trade-off.
- **M3**: Fase 4 micro-loop summarizes the help ladder (S5–S6) and the three-line explanation on delegation (S7); the detailed rules live in `skills/pair-start/SKILL.md`, not in the hydration, keeping «el arranque no repite las reglas del protocolo».
- **M4**: `skills/pair-design/SKILL.md` asks the approach at the granularity `sesion` sets, writes it with its reason and trade-off, adds Herramientas, and applies «ninguna librería es magia» in its own references.
- **M5**: `README.md` («El workflow») gets the short version so it does not contradict `workflow.md`. No command, option, config key, format or message changes.
- **M6**: Fase 3 names who proposes: the human by default; the AI asks and offers the terrain; delegation `diseñalo vos` includes the why.

## Tasks

- **T1** — S1 S2 S3 S4 S5 S6 S7 S10 S11 S12 S13 — `workflow.md`: §1 principles, Fase 3 (approach, Herramientas, no magic), Fase 4 summary (ladder, hint, why, delegation). Route: `gentle-ai-worker`. Commit: 99fc675
- **T2** — S5 S6 S7 S10 S11 S12 — skills: `pair-design` (approach, Herramientas, open the library) and `pair-start` (ladder, hint without rule, review with why, three lines on delegation). Route: `gentle-ai-worker`. Commit: 3c8aef9
- **T3** — all — `README.md` short version; orchestrator spot check, independent verifier, commits per unit. Route: `gentle-ai-worker` + `gentle-ai-verify`. Commit: c6dc160
- **T4** — S14 — Fase 3 rule in workflow.md, pair-design, README; pair-start review nit; Log L5-L6. Route: gentle-ai-worker. Commit: f791551

## Log

- **L1** — `tenes idea de por qué me molesto en hacer este workflow human-first? por qué quiero que los humanos sean los que tomen la iniciativa y escriban el código y diseñen el proyecto?`
- **L2** — `todo eso es correcto, pero hay algunos puntos más importantes que no están mencionados:` + S1, S2, S3 verbatim + `Quiero que estos 3 puntos se reflejen en mi workflow. Alguna idea?`
- **L3** — decisions on the proposal: `1. concuerdo` / S6 / tour `no` / `banko` / `> no guardamos el aprendizaje` / `3. banco. Pero no me quiero quedar con solo "las herreamientas".` + S11 verbatim.
- **L4** — answers to the two open questions: S12 and S13.
- **L5** — `a mí lo que más me preocupa es la etapa de diseño. La IA tiede a querer generar diseños o planes muy opinados y eso es lo que busco que no suceda. Busco que se pueda generar un plan que el humano pueda darle su toque artístico propio y que la IA se acople a eso, no al reves.` + `pero y si el humano no sabe qué proponer porque desconoce el dominio? Si uno sabe cual es el mejor diseño para un problema, perfecto, pero sino, no queda otra que confiarse de lo que dice la IA`
- **L6** — `banco lo que dijiste, que iría dentro del pair-design?` — decision: S14 approved.

# WBS format C

Reemplaza el envelope de la Fase 2: la hoja deja de ser un bloque con detalle libre y pasa a ser **una línea con su check**. La prosa larga se muda a `## Diseño` (Fase 3). El arranque de sesión contesta "hoy hacés tNN" en una línea, sin explicar mecanismo.

## Specs

- **S1 — La hoja es una línea.** `- [ ] tNN — Título · Check`. El `·` separa título de check; el título no puede contenerlo. Una hoja sin check no es una hoja.
  > "me gusta el enfoque C. Creo que a partir de ahí es mucho más sencillo continuar la conversacion enfocado en esa tarea y el usuario puede preguntar y trabajar tranquilo, eso era lo que hacía cuando trabajaba en el tetris y es lo que estoy buscando acá en pair."
- **S2 — El check es la única validación mecánica.** El harness rechaza una hoja sin check con un error que nombra la hoja y la línea. Los otros criterios de atomicidad (un solo resultado, un solo motivo, cabe en una pasada) dejan de ser filtros separados: son consecuencias de un check corto.
- **S3 — El detalle indentado bajo la hoja ya no se lee.** Si existe, es un warning de migración que apunta a `## Diseño`. Nunca se hidrata.
- **S4 — El encabezado del hito es el único lugar con prosa.** Por qué este hito primero, qué no entra, contexto mínimo: texto libre, opcional, y se carga al arrancar la sesión.
- **S5 — El arranque contesta qué se hace hoy.** `/pair:start` entrega hito + contexto + la hoja en curso con su check, y no pide plan ni explicación del mecanismo.
- **S6 — El alcance es este repo.**
  > "no te preocupes por git-station, no es tu proyecto. Preocupate por lo que hay en este directorio, este es tu proyecto."

## Tasks

- [x] T1 — S1, S3: parsear `título · check`, marcar el detalle legacy como warning. `src/wbs.ts`, `src/wbs.test.ts`. Inline.
- [x] T2 — S2, S4: validación de check obligatorio y `addLeaf` de una línea; `milestoneContext` para el encabezado. `src/wbs.ts`, `src/wbs-validate.ts`, `src/store.ts`, tests. Inline.
- [x] T3 — S5: hidratación y mensajes de protocolo con check; borrar `stepMessage`/`stepDoneMessage` muertos; `wbsPhaseMessage` enseña el formato C. `src/protocol.ts`, `src/protocol.test.ts`. Inline.
- [x] T4 — S5: `/pair:start`, `/pair:task` y `/pair:change menor Título :: check`. `src/commands/milestone.ts`, `src/store.ts`. Inline.
- [x] T5 — S1, S2, S4: spec y docs. `workflow.md`, `skills/pair/SKILL.md`, `README.md`. Inline.

## Log

- **L1** (pedido original, verbatim):
  > creo que tenemos que volver al commit b95dae4 y replantear algunas cosas de la ultima feature que hicimos porque no me gustó cómo lo planteamos, incluso pienso hacer cambios en el paso de la wbs.
  >
  > cómo se hace actualmente la wbs y de qué otras formas podemos plantear la fase?
- **L2**: la idea viene de `~/dev/tetris`, con el humano escribiendo el código y la IA como guía. Arranque de sesión: "qué tengo que hacer hoy?" → "tenés que hacer X" → sesión entera en eso. **No** quiere un tutor.
- **L3**: comparación pedida entre `~/dev/tetris/BACKLOG.md` y `.pair/wbs/hito-01.md` de git-station. Conclusión: el tetris funciona por granularidad (hito = sesión) y porque el artefacto no explica nada; el detalle del `pair_step` (5 campos con mecanismo) es un tutor.
- **L4**: se presentaron cuatro formas (A contrato recortado, B hito como sesión, C híbrido, D registro de decisiones). Se elige **C**.
- **L5**: git-station queda fuera de alcance: el proyecto es `~/dev/pair`.
- **L6** (evidencia): en `b95dae4`, `protocol.ts` ya tenía `stepMessage`/`stepDoneMessage` sin llamador — muertos desde `2406996`. La rama `rethink/step` nace de `b95dae4`.
- **L7** (cierre del work unit): commit `31c4c3c` en `rethink/step`. Verificación: `bun test` 56/56, `bun run lint` limpio, `bunx tsc --noEmit` limpio, `bun run format:check` limpio, más una corrida funcional sobre un `.pair/wbs` temporal: formato C sin issues, arranque que contesta `Hoy: tNN` con `Listo cuando`, y formato viejo con error de check + warning de migración.
  **Slice:** 799 líneas en un solo commit, a propósito. Cambiar el formato toca parser, validación, protocolo y docs a la vez; partirlo dejaría el repo con un formato a medio migrar, que es peor que un diff grande. Entrega pendiente de decisión del humano (push / PR).
- **L8** (entrega y release): merge `851376f` a `main` con estrategia `ours` — el árbol queda idéntico a `43e3f7d` y `main` avanza con fast-forward, sin reescribir historia publicada; push `a735110..851376f`. Assess del rango entregado: medium, `reviewDue: false`.
  **Versión `0.5.0`:** `0.4.0` ya está publicado en npm y es justamente el release de `pair_step` que este cambio descarta, así que no se puede reusar. La sección `## Actualizar desde 0.4.0` del README documenta la migración (mover el detalle a `## Diseño`, agregar el check a cada hoja).

# Pair harness: aplicar workflow.md y reestructurar a .pair/

Aplicar los cambios del spec `workflow.md` (working tree) al harness Pi del
protocolo Pair, y reestructurar el estado persistente en `.pair/` con WBS y
PRD como directorios.

## Specs

- **S1** — «hice cambios en el @workflow.md que me gustaría aplicar»: propagar
  al harness el spec vigente: eliminar `granularidad_planeamiento` (y su lógica
  de planeamiento por tarea/hito); nueva **Fase 3: Diseño Técnico de Hito**
  (_Just-in-Time Design_) con salida **Nota de Diseño del Hito** persistida;
  **Fase 4: Implementación** (renumeración en mensajes y docs).
- **S2** — «la carpeta donde se guardan el PRD y la WBS pasa a llamarse .pair»
  (`pair/` → `.pair/`, incluye `config.json`).
- **S3** — «para evitar que la WBS sea un archivo con cientos de lineas de
  texto, quiero que pase a ser un directorio .pair/wbs/ que contenga 1 archivo
  por hito, y 1 archivo que sirva de índice».
- **S4** — «para evitar que los PRD sean un archivo con cientos de lineas de
  texto, quiero que pase a ser un directorio .pair/prd/ que contenga 1 archivo
  por sección, y 1 archivo que sirva de índice».
- **S5** — Decisión del humano (ask): «Comando /pair:design completo»: nuevo
  comando que hidrata el hito actual, guía el diseño (contratos y datos,
  comportamiento y casos borde, fronteras) y persiste la **Nota de Diseño del
  Hito**; `/pair:start` (Fase 4) carga hito + Nota de Diseño + config, con el
  PRD solo bajo demanda.

## Tasks

| ID  | Specs          | Route                                                                                                                                                                                  | Commit           |
| :-- | :------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------- |
| T1  | S2             | Inline — `src/config.ts`: `PAIR_DIR='.pair'`, eliminar tipo/clave/default de `granularidad_planeamiento`, helpers de rutas para `wbs/`, `prd/`, `design/`                              | cd178a0          |
| T2  | S3             | Inline — capa de almacenamiento WBS por archivos de hito + índice (`src/wbs.ts` rewrite + `src/wbs.test.ts`)                                                                           | cd178a0          |
| T3  | S1,S2,S3,S4,S5 | Inline — `src/protocol.ts`: mensajes sin planeamiento, paths `.pair/`, fases 3/4, mensajes de diseño                                                                                   | cd178a0          |
| T4  | S1,S5          | Inline — `src/state.ts` (sacar `milestonePlanAgreed`), nuevo `src/commands/design.ts` (`/pair:design`), adaptar `milestone.ts`, `quality.ts`, `setup.ts` a la nueva capa WBS y paths   | cd178a0          |
| T5  | S1-S5          | Inline — `skills/pair/SKILL.md`, `README.md`, `scripts/smoke-sdk.ts`                                                                                                                   | cea602b, d77b232 |
| T6  | S1-S5          | Inline — verificación: typecheck ✓, 22 tests ✓, oxlint ✓, oxfmt ✓; smoke-sdk NO DISPONIBLE (falla ambiental pre-existente, idéntica en HEAD~1: requiere llamada al modelo sin API key) | —                |

## Log

- L1 (verbatim): «hice cambios en el @workflow.md que me gustaría aplicar
  adicionalmente, quiero hacer unos pequeños ajustes. 1. la carpeta donde se
  guardan el PRD y la WBS pasa a llamarse .pair 2. para evitar que la WBS sea
  un archivo con cientos de lineas de texto, quiero que pase a ser un
  directorio .pair/wbs/ que contenga 1 archivo por hito, y 1 archivo que sirva
  de índice 3. para evitar que los PRD sean un archivo con cientos de lineas
  de texto, quiero que pase a ser un directorio .pair/prd/ que contenga 1
  archivo por sección, y 1 archivo que sirva de índice»
- L2: Preguntado por soporte harness de la Fase 3, el humano eligió «Comando
  /pair:design completo» (hidrata hito, guía diseño, persiste la Nota de
  Diseño; `/pair:start` la carga en Fase 4).
- L3 (corrección del humano, verbatim): «ojo, quiero que el diseño del hito
  quede en el mismo archivo que el hito». Reescribe S5: la Nota de Diseño del
  Hito se guarda dentro de `.pair/wbs/hito-NN.md` (sección propia del archivo
  del hito), no en `.pair/design/`.
- L4: Verificación: typecheck, 22 unit tests (wbs + store), oxlint y oxfmt en
  verde. Smoke SDK indisponible por ambiente (falla igual en HEAD~1, no es
  regresión): la sesión de smoke intenta una llamada al modelo real. El
  differential de comandos hermanos no es ejecutable por la misma causa; el
  comportamiento del parser quedó fijado por los tests existentes sin cambios.
- L5: Review nativo (linaje review-ff1517acf34cbe23): 3 lentes + refuter
  completados; 8 hallazgos introduced (4 clústeres) confirmados en
  correction_required. El capture del correction-plan rechaza el binding
  vigente reofrecido por STATUS (posible defecto del provider; el humano
  eligió no reportarlo). Corrección aplicada como trabajo ordinario:
  commit fe4e9c5 (selector de /pair:design vinculante + estado, delegate
  off/off-sin-args según implementador, saveDesignNote rechaza '##').
- L6: Segundo linaje completo (review-fb57f411f3918773, 2 lentes) cerró
  **approved** y acknowledge quemado (authority burned). 7 hallazgos advisory
  no bloqueantes pendientes como trabajo futuro: SKILL.md duplica la entrada
  WBS y desalinea la numeración de fases (R2-001/R3-001); hidratación duplica
  la nota de diseño (R2-002); /pair:delegate sin args no aclara modo ia
  (R2-003); validación oculta si todos los hitos están malformados
  (R2-004/R3-002); /pair:done falla con hito sin número en el heading
  (R3-003).

Decisiones técnicas del agente (no requieren nuevo S#): archivos de hito como
`.pair/wbs/hito-NN.md` con la misma envoltura mínima (`## Hito N —` + checklist
`tNN`); índices `.pair/wbs/index.md` y `.pair/prd/index.md` mantenidos por el
harness; secciones PRD como `.pair/prd/NN-seccion.md` (contenido libre, el
harness no parsea PRD); Nota de Diseño como sección propia dentro del archivo
del hito `.pair/wbs/hito-NN.md` (L3); `odd/tasks/pair-harness.md` es histórico
y no se toca.
No hay datos `pair/` previos que migrar (pre-release, el repo no tiene ese
directorio).

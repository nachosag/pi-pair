# Plan guardar: la IA escribe el archivo, `guardar` valida y commitea

## Specs

S1: «Si la IA ya me generó el texto del plan, que lo escriba en el archivo y ya, no?» — La IA escribe los bloques `### tNN` directamente en el archivo del hito (sección `## Plan`) a medida que el humano elige. El texto del plan nunca viaja como argumento de un comando.

S2: «Me esperaba que el agente Escribiera el plan en el fucking archivo a medida que iba pickiando mis elecciones y al dar el plan como validado correr `/plan guardar` y que lo commitee.» — `/pair:plan guardar` (pelado, sin nota) valida la puerta de atomicidad (cada hoja en alcance con `Verificación:` real) y commitea con la WBS.

S3: «Espero que este mismo comportamiento no se repita en el PRD o WBS.» — Verificar que PRD (`/pair:prd guardar`) y WBS (`/pair:wbs guardar`) ya siguen el patrón IA-escribe-archivo → guardar valida y commitea; no introducir el comportamiento de nota pegada ahí.

S4: «Eso de `/comando guardar "y acá escribo"' lo detesto. Me gusta tener la acción de `guardar`» — Quitar la ruta de nota: `/pair:plan guardar <nota>` deja de existir; `guardar` sin argumento es la única forma. El error «La nota lleva texto fuera de los bloques ### tNN» desaparece con la ruta.

## Tasks

T1 (S4, S2): `src/commands/plan.ts` — `guardar` pelado: sin nota, valida hojas en alcance con `Verificación:` real y commitea. Elimina el parsing de nota y el error de texto suelto. Ajustar `getArgumentCompletions`. commit: plan-guardar

T2 (S1): `src/store.ts` / `src/store-design.ts` / `src/store-plan.ts` — retirar `savePlanNote` (ruta de nota); conservar lectura legacy del formato. La validación usa `leafHasVerificacion` (wbs.ts). commit: plan-guardar

T3 (S1, S4): `skills/pair-plan/SKILL.md` — reescribir Cierre y Cambios de plan: la IA escribe los bloques `### tNN` en el archivo durante la conversación; `guardar` valida y commitea; sin `guardar` el cambio no existe para la Fase 4. commit: plan-guardar

T4 (S2, S3): `workflow.md`, `README.md`, mensajes que documenten la nota (`src/commands/quality.ts` línea ~123, `planPhaseMessage` en `protocol.ts`) — actualizar la descripción del flujo a guardar-pelado. commit: plan-guardar

T5 (S2, S4): tests — RED/GREEN para guardar pelado (valida, commitea, rechaza hoja sin `Verificación:`), y que la ruta de nota ya no existe. commit: plan-guardar

## Log

L1: «[Image#1] [Image#3] esto no me gusta del workflow y no puede quedar así. Arranqué la conversacion con /plan de una tarea. elegí las ideas, y todo correctamente. Me esperaba que el agente **Escribiera el plan en el fucking archivo** a medida que iba pickiando mis elecciones y al dar el plan como validado correr `/plan guardar` y que lo commitee. Luego abro una nueva sesion y hago `/arrancar` y ya. Si la IA ya me generó el texto del plan, que lo escriba en el archivo y ya, no? Espero que este mismo comportamiento no se repita en el PRD o WBS. Eso de `/comando guardar "y acá escribo"' lo detesto. Me gusta tener la accion de `guardar`» — con capturas del error «La nota lleva texto fuera de los bloques ### tNN: ## Plan lleva solo bloques, uno por hoja; el texto suelto no se guarda.»

L2: Commits — 01b9907 feat(plan): /pair:plan guardar is bare; the AI writes the plan in the file (T1, T2, T5 y limpiezas dropLegacySections/legacyPlanSections/wording). Docs en commit aparte (T3, T4).

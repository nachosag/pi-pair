# Revisión nativa pendiente de aplicar — harness design-check sync

Lineage `review-f77ad689009bec5b` (aprobada, acuse quemado). Lentes `readability`
y `reliability` sobre el rango de código de los commits `30c15cf`, `6474271`,
`40527dc` y `6947746` (22 archivos, ~2900 líneas). `workflow.md` y las skills no
entraron en el candidato. Todos los hallazgos son no bloqueantes; se guardan
para una unidad de corrección posterior. Decisión del humano (2026-12-06):
«guarda las revisiones para más adelante».

## Bugs de comportamiento (prioritarios)

- **R3-1** — `src/wbs-design.ts:141-150`. `designBlockOf` (y `leafCheck` /
  `leafHasCheck`) resuelven el bloque por id en todos los hitos del archivo, no
  en el hito de la hoja. Con varios hitos que reutilizan ids, `/pair:done`,
  `/pair:start` y `/pair:task` pueden asociar la hoja al bloque de otro hito.
- **R3-2 / R2-02** — `src/commands/design.ts:35`, `src/store-design.ts:104-110`.
  Con `sesion=por_tarea` y una hoja sin id, `leafInPlay` la elige porque
  `currentLeafId` es `null` y `l.id === null` matchea. Hidrata con id `null` y el
  `save` falla con «La hoja null no tiene su bloque con un Check:».
- **R3-3** — `src/commands/milestone.ts:239-246`. `/pair:change menor "Título" ::
  check` (formato viejo) se acepta en silencio: `unquote` solo saca comillas
  balanceadas, el título se vuelve `"Título" :: check` y el check queda doblado
  en la hoja y en el heading del bloque, sin error ni warning de migración.
- **R3-4 / R2-01** — `src/store-design.ts:52-74`. `noteGate` usa `body.at(at)`
  con `at = -1` cuando el bloque no tiene línea `Check:` y colapsa tres fallos
  (sin `Check:`, `Check:` vacío, `Check:` de dos renglones) en «El Check: de la
  hoja tNN no entra en un renglón»; el mensaje correcto de `designNoteUpdate`
  queda inalcanzable para las notas.

## Deuda de estructura

- **R2-03** — `src/protocol-impl.ts:39-48`, `src/commands/design.ts`
  (`blockText`), `src/store-design.ts` (`renderBlock`). Tres renderizadores del
  bloque `### tNN` con semánticas distintas si falta el check (`null`,
  `Check: (falta)`, omitir la línea). El placeholder `(falta)` pasa la puerta de
  atomicidad si la nota lo repite.
- **R2-05** — `src/store.ts:195-202`, `src/wbs-design.ts` (`readDesign`),
  `src/wbs-add.ts` (`designHeadingAt`/`sectionInsertAt`). El escaneo de la
  sección `## Diseño` está triplicado con bordes distintos.
- **R2-04** — `src/commands/quality.test.ts:54-58`. `registerQualityCommands` se
  registra dos veces; la primera es setup muerto.

## Cuando se retome

Una unidad de corrección con test-first para R3-1, R3-2/R2-02, R3-3 y
R3-4/R2-01, y unificando los tres renderizadores (R2-03) y el escaneo de la
sección (R2-05) en el mismo pase. Ojo con el tope de 300 líneas por archivo:
`src/store.test.ts` y `src/commands/milestone.test.ts` están al límite.

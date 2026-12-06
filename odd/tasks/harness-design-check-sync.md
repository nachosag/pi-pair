# Pair harness: sincronizar el código con el check en el diseño

Aplicar al harness (`src/`) la spec vigente de `workflow.md` (commits f934194 y
25d5789): la hoja no lleva check, el `Check:` vive en el bloque `### tNN` de
`## Diseño`, la Fase 3 es obligatoria con granularidad según `sesion`,
`/pair:design save` es la puerta de atomicidad y `/pair:start` hidrata el diseño
por hoja. Hoy el código todavía emite y valida el formato anterior
(`título · check`, Fase 3 opcional, Nota de Diseño completa al arrancar).

## Specs

- **S1** — «me molesta que el check viva en la misma linea que el título»: la hoja es `- [ ] tNN — título`, sin `·` ni check. `/pair:wbs save` valida solo estructura (IDs únicos, título presente, sin detalle indentado viejo con warning de migración).
- **S2** — «el check es algo que tiene que vivir dentro del diseño (…) y por lo tanto, es la fase 3 oficial (…) quiero que sea obligatorio a partir de ahora»: cada hoja tiene un bloque `### tNN — título` bajo `## Diseño` con una línea `Check:`. Sin bloque con `Check:` la hoja no se trabaja ni se cierra.
- **S3** — «la fase de diseño se puede hacer de dos formas: o por el hito o por la tarea. Cómo sabemos con cual hacerla? depende lo que diga la config en el apartado "sesion"»: `sesion=por_hito` diseña el hito entero; `sesion=por_tarea` diseña la hoja en curso.
- **S4** — «quiero un unico comando /plan o /design, no ambos»: el comando es `/pair:design` (+ `/pair:design save`); no existe `/pair:plan`. El plan de tarea pasa a ser «pasos de la hoja», derivados por `/pair:start` del bloque de diseño, no persistidos.
- **S5** — «si el check no entra en un renglón, la hoja no está lista» se valida en `/pair:design save`: si el `Check:` de una hoja no entra en un renglón, se parte la hoja como cambio menor antes de aprobar.
- **S6** — «el comando start creo que ahora tiene que cargar el hito y sus hojas si la sesion es por hito. Si la sesion es por tarea, que cargue la tarea y el diseño»: hidratación por hoja en ambos modos; con `por_hito` nunca se carga la sección `## Diseño` completa. Texto suelto bajo `## Diseño` fuera de un bloque `### tNN` no se carga y emite warning.
- **S7** — «/pair:change menor "Título"» agrega la hoja y crea su bloque de diseño con `Check:` pendiente; no cierra el cambio sin un check de un renglón.

## Tasks

| ID  | Specs       | Route                                                                                                                                                                                                                                                                                                                                             | Commit  |
| :-- | :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------ |
| T1  | S1,S2,S6    | Writer — `src/wbs.ts`, `src/wbs-validate.ts` y sus tests: parsear hoja sin check, extraer bloques `### tNN` + `Check:` de `## Diseño`, warning por texto suelto bajo `## Diseño`, helpers `leafHasCheck` / `designBlockOf(leafId)`                                                                                                                | 30c15cf |
| T2  | S2,S3,S5    | Writer — `src/commands/design.ts`, `src/store.ts` (`saveDesignNote`, `readDesignNote`), tests: `/pair:design` con granularidad `sesion`, `save` como puerta de atomicidad (Check de un renglón por hoja diseñada), `/pair:wbs save` sin validar check                                                                                             | 6474271 |
| T3  | S2,S4,S6,S7 | Writer — `src/commands/milestone.ts` (`/pair:start`, `/pair:task`, `/pair:change`), `src/protocol.ts`, tests: hidratación por hoja, arranque que pide `/pair:design` si falta el bloque, «pasos de la hoja» en `por_tarea`, cambio menor con bloque pendiente, mensajes sin «opcional» ni «plan de tarea»; ayuda y README de los comandos tocados | 40527dc |

## Log

- **L1** — «commitea lo que hicismo hasta ahora y ponete a laburar en el código para que todo esté sincronizado.»
- **L2** — Decisiones previas del humano en la conversación (verbatim en S1–S7): hoja = «qué hay que hacer», check en el diseño, `/pair:design` único, granularidad por `sesion`, `/pair:start` por hoja, sin skill de review.

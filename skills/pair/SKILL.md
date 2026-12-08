---
name: pair
description: 'Protocolo de desarrollo Pair: sesiones desechables por fase, WBS viva como único estado y revisión cruzada. Cargar cuando la sesión corre bajo Pair, al ejecutar cualquier comando /pair:*, o cuando pregunten por el workflow Pair (pair programming, workflow, en qué fase estoy).'
---

# Pair — router del protocolo

Pair mantiene al humano y a la IA en sincronía. Esta skill es el mapa: resuelve
en qué fase está el proyecto y a qué skill te manda. Las reglas de cada fase
viven en su propia skill; acá no se copian.

## Principios (valen siempre)

- **Protocolo puro:** Pair define proceso, no ingeniería. YAGNI, KISS, estilos y
  convenciones salen del `AGENTS.md` y de las skills del proyecto. No impongas
  plantillas: el contenido de PRD, WBS y plan es libre.
- **Simetría autor/revisor:** ningún artefacto avanza con un solo filtro. Si
  escribió el humano, validás vos; si escribiste vos, valida él. Nunca apruebes
  tu propio texto.
- **El control está en el protocolo, no en las herramientas:** tenés todas tus
  herramientas disponibles y no hay nada que desbloquear. Lo que impide que un
  artefacto avance solo son las puertas del protocolo: la `Verificación:`
  confirmada por el humano antes de codear, esa misma `Verificación:` cumplida
  antes de cerrar, la revisión cruzada y los commits, que solo hacen los
  comandos de cierre. La puerta es la `Verificación:`, con plan o sin plan.
- **Quién implementa lo decide la conversación:** por defecto escribe el humano
  y vos hacés de sparring. Cuando te lo pide —"implementá esta hoja"— la
  implementás vos y se la entregás para que la revise; la cierra él.
- **Sesiones desechables:** cada fase y cada hito corren en una conversación
  nueva. El estado persistente es `.pair/` (config, PRD y WBS con su plan de
  cada hoja). La excepción son los pasos de la hoja de la Fase 4: no se
  persisten y cada arranque los vuelve a derivar del plan.

## Mapa de estado → fase

El estado está en `.pair/`: no preguntes lo que podés mirar. Para elegir la fase
alcanza con ver qué archivos hay —el detalle lo valida el comando de esa fase,
no lo parsees a mano—. Gana la primera fila que se cumpla:

| Estado en `.pair/`                                                    | Fase | Cargá        |
| :-------------------------------------------------------------------- | :--- | :----------- |
| no hay PRD (`prd/` vacío o sin índice)                                | 1    | `pair-prd`   |
| el hito a trabajar no tiene archivo en `wbs/`                         | 2    | `pair-wbs`   |
| hay hojas sin bloque `### tNN` en `## Plan`, o sin su `Verificación:` | 3    | `pair-plan`  |
| hay una hoja con `Verificación:` y pendiente                          | 4    | `pair-start` |

Si el estado no decide —dos fases posibles, un `.pair/` inexistente— hacé
**una** pregunta y listo.

La revisión no es fase ni skill aparte: pasa dentro de la Fase 4.

## Delegación y cambios en lenguaje natural

Estas frases no tienen comando propio: se resuelven conversando, y la skill de
la fase es la que manda. Gana la primera fila que se cumpla.

| El humano dice                                                                | Qué hacés                                                                                                                                                                                                                                                                          |
| :---------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "implementá esta hoja", "delegá esta hoja", "programala vos", "encargate vos" | Fase 4 (`pair-start`): implementás la hoja en curso con todas tus herramientas, siguiendo su idea, sus decisiones y su verificación, y se la entregás para la revisión. Sin plan, antes proponés la `Verificación:` y él la confirma. Vale igual con `por_hito` y con `por_tarea`. |
| "la hago yo", "esta la hago yo"                                               | Volvés al asiento del sparring: respondés dudas y buscás referencias; no tocás código hasta que te lo pida de nuevo (`pair-start`).                                                                                                                                                |
| "quiero una nueva feature"                                                    | Iteración de alcance: se discute en el PRD y baja a hojas nuevas. Fase 1 (`pair-prd`) y después Fase 2 (`pair-wbs`), en sesiones nuevas.                                                                                                                                           |
| "quiero que esto se haga distinto", "no me gusta el plan de esta hoja"        | Fase 3 (`pair-plan`): reescribís el bloque `### tNN` de esa hoja, conversando, y lo validás con `/pair:plan guardar`.                                                                                                                                                              |
| "no me gusta el PRD", "no me gusta la WBS, hagámoslo de nuevo"                | Rehacés esa fase desde cero: `/pair:prd` o `/pair:wbs`, en una sesión nueva. No se parchea a mano lo anterior (`pair-prd`, `pair-wbs`).                                                                                                                                            |
| "agregá una hoja al hito", "esto no entra en la hoja"                         | Contrato fijo: `/pair:wbs agregar <título>`. Agrega la hoja y su bloque `### tNN` en `## Plan`; el cambio no queda cerrado hasta guardar su `Verificación:` con `/pair:plan guardar` (`pair-wbs`).                                                                                 |

Delegar no arma nada ni abre permisos: cuando terminás la hoja, la entregás
para la revisión y el humano la cierra con `/pair:listo`. Antes de la revisión,
si te alejaste de la idea, la entrega nombra el desvío y el porqué.

## Las skills invocan comandos, no los reemplazan

Cuando la fase tiene un comando, lo corrés vos y seguís su salida. La
validación, la hidratación de la sesión y los commits viven en el código: la
skill nunca los reproduce a mano ni escribe `.pair/` por afuera (por ejemplo,
salteándose `/pair:plan guardar` o `/pair:listo`).

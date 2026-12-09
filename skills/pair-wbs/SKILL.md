---
name: pair-wbs
description: 'Fase 2 de Pair: desglosar el próximo hito en hojas atómicas. Cargar cuando el usuario diga "quiero hacer la wbs", "quiero hacer la WBS", "desglosar el hito", "quiero desglosar", "qué tareas hay en este hito", "agregá una hoja al hito", "no me gusta la WBS, hagámoslo de nuevo", o pida un work breakdown structure (breakdown, tasks).'
---

# Pair — Fase 2: WBS

## Regla uno

Corré `/pair:wbs` —o `/pair:wbs N` si piden una ventana de N hitos— y seguí su
salida. El comando lee `.pair/`, valida y commitea; no leas `.pair/wbs/` a mano
para reproducir lo que hace.

## Cómo se desglosa

- **_Rolling wave:_** el próximo hito con sus tareas atómicas, no el proyecto
  entero. El horizonte grueso vive en el PRD. Un hito no tiene archivo hasta que
  se lo desglosa: no crees cascarones vacíos.
- **La hoja es una línea:** `- [ ] tNN — título`, nada más. Sin viñetas ni
  detalle colgando debajo.
- **El título dice qué hacer:** imperativo, concreto, un solo resultado
  (`Reject rotation if it collides`, no `Rotación`). Si el título necesita un
  "y", son dos hojas: no hay título que nombre dos resultados.
- **El detalle largo no va en la hoja:** el cómo, los contratos y la
  `Verificación:` viven en el bloque de la hoja (`## Plan`, Fase 3). Lo único con
  prosa en este archivo es el encabezado del hito: por qué este hito primero,
  qué NO entra y el contexto mínimo.

## Validación cruzada

Por defecto escribe el humano y validás vos: ¿una hoja, un resultado? ¿aparece
un "y"? ¿falta la tarea que el PRD pide? Si el humano delega la redacción,
redactás vos y valida él.

## Cierre

`/pair:wbs guardar` valida **solo estructura** —IDs únicos, títulos que digan qué
hacer, ninguna hoja con detalle indentado de formato viejo— y commitea. Las hojas
se escriben en `.pair/wbs/` durante la conversación: el único texto que viaja
como argumento es el título de `agregar`, nunca el contenido del archivo. Si algo
de eso está roto, se niega; no insistas ni lo arregles por afuera. La
`Verificación:` de cada hoja no se valida acá: es de la Fase 3.

La Fase 3 (`pair-plan`) hace el plan del hito antes de implementarlo. El plan es
opcional; la `Verificación:` no.

## Agregar una hoja a un hito ya desglosado

Agregar una hoja a mitad de hito no es una fase: es un cambio de alcance, y tiene
un solo camino. Corré `/pair:wbs agregar <título>` —es el contrato fijo—: agrega la
hoja al hito en curso y le crea su bloque `### tNN` en `## Plan` con la
`Verificación:` pendiente. El cambio **no queda cerrado** hasta que escribas esa
`Verificación:` en su bloque de `## Plan` y corras `/pair:plan guardar`; hasta
entonces la hoja existe pero no se puede trabajar ni cerrar.

Aplica cuando el humano dice "agregá una hoja", cuando una hoja en curso no
entra en un renglón o cuando aparece un segundo resultado verificable: se agrega
la hoja, no se agranda la que está en curso.

## Si la WBS se rehace

"No me gusta la WBS, hagámoslo de nuevo": rehacés la fase con `/pair:wbs` en una
sesión nueva. Lo anterior no se parchea a mano.

Y si lo que apareció es una feature nueva, el alcance se discute primero en la
Fase 1 (`pair-prd`) y recién después baja acá.

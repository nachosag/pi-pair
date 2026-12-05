---
name: pair-wbs
description: Fase 2 de Pair: desglosar el próximo hito en hojas atómicas. Cargar cuando el usuario diga "quiero hacer la wbs", "quiero hacer la WBS", "desglosar el hito", "quiero desglosar", "qué tareas hay en este hito", o pida un work breakdown structure (breakdown, tasks).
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
- **La hoja es una línea:** `- [ ] tNN — título`, nada más. Sin check y sin
  detalle colgando debajo.
- **El título dice qué hacer:** imperativo, concreto, un solo resultado
  (`Reject rotation if it collides`, no `Rotación`). Si el título necesita un
  "y", son dos hojas: no hay título que nombre dos resultados.
- **El detalle largo no va en la hoja:** el cómo, los contratos y el `Check:`
  viven en el bloque de diseño de la hoja (`## Diseño`, Fase 3). Lo único con
  prosa en este archivo es el encabezado del hito: por qué este hito primero,
  qué NO entra y el contexto mínimo.

## Validación cruzada

Por defecto escribe el humano y validás vos: ¿una hoja, un resultado? ¿aparece
un "y"? ¿falta la tarea que el PRD pide? Si el humano delega la redacción,
redactás vos y valida él.

## Cierre

`/pair:wbs save` valida **solo estructura** —IDs únicos, títulos que digan qué
hacer, ninguna hoja con detalle indentado de formato viejo— y commitea. Si algo
de eso está roto, se niega; no insistas ni lo arregles por afuera. El `Check:` de
cada hoja no se valida acá: es de la Fase 3.

La Fase 3 (`pair-design`) diseña el hito antes de implementarlo.

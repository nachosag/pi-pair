---
name: pair-start
description: Fase 4 de Pair: arrancar la sesión de trabajo y saber qué hoja toca hoy. Cargar cuando el usuario diga "qué tengo que hacer hoy", "que tengo que hacer hoy", "arranco", "quiero arrancar la sesión", "sigo con la hoja", "quiero trabajar la tarea", "what should I work on today", o pregunte por su tarea actual (today, next task).
---

# Pair — Fase 4: Implementación

## Regla uno

Corré `/pair:start` y seguí su salida. El comando hidrata la sesión, valida y
commitea; no leas `.pair/` a mano para reproducir lo que hace.

## Qué carga el arranque

- `sesion=por_hito` (por defecto): la prosa del encabezado del hito, el índice
  de hojas (ID, título y estado) y el bloque de diseño de la **hoja en curso**.
- `sesion=por_tarea`: la hoja en curso y su bloque de diseño. Nada más.

El diseño se carga siempre **por hoja**: nunca la sección `## Diseño` completa.
El PRD no entra por defecto; consultalo solo ante dudas de alcance o negocio.
Para pasar a otra hoja del hito, `/pair:task tNN` (solo con `por_hito`).

## El arranque contesta qué se hace hoy

- `por_hito`: una línea con la hoja en curso y te detenés. No explicás el
  mecanismo, no proponés pasos, no adelantás nada. El bloque de diseño es la
  guía y se ejecuta.
- `por_tarea`: la hoja en una línea y además **los pasos de la hoja**,
  derivados de su bloque de diseño. Avanzás de a un paso, con el primero
  desarrollado como formulario (opciones con una recomendada más respuesta
  libre) y el formulario es recursivo. No se persisten: cada arranque los vuelve
  a derivar del `Check:`, del bloque y del código ya escrito. Nunca dictás ni
  entregás código en un paso.

Si la hoja en curso no tiene bloque de diseño o le falta el `Check:`, decilo y
pedí `/pair:design` antes de seguir. No lo inventes.

## Implementación

- `implementador=humano`: modo navegador. Respondés dudas, buscás referencias,
  hacés de sparring; **prohibido** modificar código sin permiso explícito.
  Delegación puntual de una hoja: `/pair:delegate on`.
- `implementador=ia`: implementás solo la hoja en curso, respetando su bloque de
  diseño.

## Review y cierre

El review no es otra skill ni otra fase: cuando el usuario diga "hacé el
review" o "revisá esto", corré `/pair:review` en esta misma sesión. La lente
depende de quién implementó: si implementó el humano, revisás lógica, bugs,
compilación sin errores ni warnings, cumplimiento exacto y adherencia al bloque
de diseño de la hoja; si implementó la IA, revisa el humano. No reabras debates
de diseño ya cerrados en la Fase 3.

Con la hoja aprobada y el `Check:` cumplido, `/pair:done` la marca completada,
commitea según configuración y pushea si corresponde. Cuando no quedan hojas
pendientes del hito, `/pair:milestone-close` hace la verificación de integración
y el cierre que fija `frecuencia_commit`. El hito siguiente se desglosa con
`/pair:wbs` en una sesión nueva.

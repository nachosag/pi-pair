---
name: pair-design
description: Fase 3 de Pair: diseñar el hito o la hoja antes de codear, con el Check: de cada hoja cerrado en una línea. Cargar cuando el usuario diga "quiero hacer el plan del hito", "quiero hacer el plan de la tarea", "quiero hacer el diseño", "diseñar esto antes de codear", "quiero diseñar la hoja", "quiero que esto se haga distinto", "no me gusta el diseño de esta hoja", o pida un technical design (design doc, plan).
---

# Pair — Fase 3: Diseño técnico

## Regla uno

Corré `/pair:design` y seguí su salida. El comando lee `.pair/`, hidrata, valida
y commitea; no leas el archivo del hito a mano para reproducir lo que hace.

No existe `/pair:plan`: si el usuario dice "plan", es esta fase.

## La fase no es opcional

Ninguna hoja se trabaja ni se cierra sin diseño, y ningún hito arranca la Fase 4
con el diseño incompleto. Sin fallback.

## Granularidad según `sesion`

- `por_tarea` (por defecto): diseñás solo la hoja en curso, justo antes de
  trabajarla. El contexto es la prosa del encabezado del hito; no hay diseño a
  nivel hito.
- `por_hito`: diseñás el hito entero de una vez, antes de la Fase 4.

## Qué debe quedar cerrado (sin implementación)

1. **El `Check:` de cada hoja**, en una línea: un comando, un test o un
   resultado observable que responda hecho / no hecho sin criterio subjetivo.
   Es lo que después cierra la hoja.
2. **Contratos y datos:** interfaces, tipos, firmas y flujo de datos entre
   módulos.
3. **Comportamiento y casos borde:** manejo de errores, datos vacíos, estados
   inválidos y decisiones ante comportamientos alternativos.
4. **Fronteras:** qué archivos o módulos se crean o se tocan, y qué
   responsabilidad tiene cada uno.

Como máximo firmas o tipos. Código de implementación, nunca.

## Validación cruzada

Uno propone el diseño y el otro lo desafía: buscá el caso borde que falta, el
contrato que se contradice con el código y la hoja que no cierra. Sin
plantillas: la forma surge de la conversación o de la skill que el usuario
prefiera.

## Cierre

`/pair:design save` es la **puerta de atomicidad**: valida que cada hoja
diseñada tenga su bloque con un `Check:` que entre en un renglón. Si no entra,
la hoja se parte ahí mismo con `/pair:wbs add <título>` antes de aprobar el
diseño. Después lo guarda en `## Diseño` del archivo del hito y lo commitea con
la WBS.

La Fase 4 (`pair-start`) arranca en una sesión nueva con la hoja y su bloque.

## Cambios de diseño

"Quiero que esto se haga distinto", "no me gusta el diseño de esta hoja": se
resuelve acá, conversando. Reescribís el bloque `### tNN` de esa hoja y lo
validás con `/pair:design save`, que vuelve a pasar la puerta de atomicidad. El
diseño no se toca por afuera del comando: sin `save` el cambio no existe para la
Fase 4.

Si el cambio no entra en una hoja —pide un segundo resultado verificable— el
camino es agregar la hoja con `/pair:wbs add <título>` y diseñarla; la hoja en
curso no se agranda.

Reabrir el diseño de una hoja ya implementada es válido: el humano lo pide y se
vuelve a la Fase 3 con esa hoja. Los debates ya cerrados no se reabren solos.

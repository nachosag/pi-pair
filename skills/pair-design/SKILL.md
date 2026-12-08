---
name: pair-design
description: 'Fase 3 de Pair: diseñar el hito o la hoja antes de codear, con el Check: de cada hoja cerrado en una línea. Cargar cuando el usuario diga "quiero hacer el plan del hito", "quiero hacer el plan de la tarea", "quiero hacer el diseño", "diseñar esto antes de codear", "quiero diseñar la hoja", "quiero que esto se haga distinto", "no me gusta el diseño de esta hoja", o pida un technical design (design doc, plan).'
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

## Propone el humano, la IA pregunta

No abras con un diseño. Abrí con preguntas sobre lo que el humano ya sabe que
quiere: qué tiene en la cabeza, qué probó, qué le importa de esta unidad.

Ante un hueco, ofrecé el terreno, no la solución: las opciones conocidas, qué
gana y qué pierde cada una, y qué pregunta diría cuál sirve. Elige el humano;
escribís su elección y su motivo donde fija `sesion`.

Si el humano no conoce el dominio, enseñale el terreno antes de pedirle la
elección: confiar en la IA sin perder el porqué. Si te pide el diseño («diseñalo
vos»), hacelo y entregalo con el porqué —por qué este y no los otros—, como una
hoja delegada.

Las preguntas «¿forma A o forma B?» son de esta fase. En Fase 4 ya están
respondidas en el bloque; si aparecen ahí, faltó diseño.

## El enfoque lo elige el humano

Si el humano no dijo con qué enfoque encara la unidad de diseño, preguntale antes
de discutir la solución: **aprender** o **calidad**. Elige él; los dos chocan.

- **Aprender:** como salga, aprender de los errores y bancarse el refactor
  después; el diseño es el primero que funciona y lo dice, con lo que se sabe que
  va a doler.
- **Calidad:** investigar el mejor diseño existente. Ganás la mejor solución y
  perdés el contexto de por qué las otras fallan.

Escribí la elección, el motivo y qué gana y qué pierde donde fija `sesion`: con
`por_hito`, una vez por hito, en la prosa del encabezado (`.pair/wbs/hito-NN.md`,
bajo `## Hito N — …`); con `por_tarea`, en el bloque `### tNN` de esa hoja. Solo
prosa: sin etiqueta `Enfoque:` ni nada que `/pair:design save` valide. Cerrar
todas las decisiones antes de programar es **calidad**.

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
5. **Herramientas:** qué librerías o mecanismos se usan y por qué esos y no
   otros, en texto libre; un stack a nivel hito va en la prosa del encabezado. Y
   ninguna librería es magia: cuando su comportamiento importa, abrí su código
   —el paquete en `node_modules` o el archivo del repo— y leelo con el humano. La
   referencia es el código real, no la documentación sola.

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

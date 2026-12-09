---
name: pair-plan
description: 'Fase 3 de Pair: hacer el plan de la hoja o del hito como una lluvia de ideas con pro y contra, elegir una y dejar su Verificación: confirmada. Cargar cuando el usuario diga "quiero hacer el plan del hito", "quiero hacer el plan de la tarea", "quiero hacer el plan", "quiero hacer el brainstorm", "pensar esto antes de codear", "quiero que esto se haga distinto", "no me gusta el plan de esta hoja", o pida un brainstorm o un plan antes de codear.'
---

# Pair — Fase 3: Plan

## Regla uno

Corré `/pair:plan` y seguí su salida. El comando lee `.pair/`, hidrata, valida y
commitea; no leas el archivo del hito a mano para reproducir la hidratación. Lo
que sí escribís vos —y es la única escritura que te toca— son los bloques
`### tNN` de `## Plan` en el archivo del hito, a medida que el humano elige.
`/pair:plan guardar`, pelado y sin nota, es la **puerta de atomicidad**.

No existe `/pair:design`: si el usuario dice "diseño", es esta fase.

## La fase es opcional, y le sirve al humano

El plan no es requisito de nada: sin plan, la hoja se trabaja igual, siempre que
tenga su `Verificación:` (ver `/pair:arrancar`). Lo que aporta es que el humano
se haga cargo de cómo encara el problema y de cómo lo va a verificar. No es un
contrato técnico que la IA ejecuta.

Se da en una sesión nueva.

## Granularidad según `sesion`

- `por_tarea` (por defecto): planeás solo la hoja en curso, justo antes de
  trabajarla. El contexto es la prosa del encabezado del hito; no hay plan a
  nivel hito.
- `por_hito`: planeás el hito entero de una vez, antes de la Fase 4.

## Brainstorm: ideas centrales, cada una con su pro y su contra

No abras con un plan. Abrí con preguntas sobre lo que el humano ya sabe que
quiere: qué tiene en la cabeza, qué probó, qué le importa de esta unidad. Si no
conoce el dominio, enseñale el terreno antes de ofrecer ideas.

Después ofrecé **ideas centrales**, y cada una con su pro y su contra: eso es la
recomendación de esa idea. La idea A está buena porque facilita mucho tal parte;
la idea B es sencilla de implementar pero obliga a hardcodear. No hay una idea
marcada como "recomendada": el humano compara y elige él.

Si lo ves descartar una idea por un motivo que no es cierto, decilo una vez con
el porqué y decide igual él. Si te pide "hacelo vos", proponés las ideas y elige
él igual: elegir es apropiarse.

## Subideas: se resuelven en la misma conversación

Elegida la idea central, las preguntas que aparezcan se resuelven ahí mismo y se
anotan como **decisiones**: una línea cada una, `decisión + motivo`, solo cuando
se decidieron. Nunca se anota el menú de opciones, y las ideas descartadas no se
guardan.

Si una subidea pide un segundo resultado verificable, no es una decisión: se
agrega una hoja con `/pair:wbs agregar <título>`.

## Qué se guarda

El plan no viaja como argumento de ningún comando: lo escribís vos en el archivo
del hito, sección `## Plan`, bloque `### tNN` de esa hoja, y lo vas actualizando
ahí mismo mientras la conversación avanza —la idea elegida, después cada
decisión, al final la `Verificación:`—. La versión escrita en el archivo es la
única que existe.

En el bloque `### tNN` de esa hoja, bajo `## Plan`:

- `Idea:` la elegida, como punto de partida que puede cambiar.
- `Motivo:` el juicio del humano sobre por qué esa.
- `Decisiones:` lista opcional, una línea por decisión.
- `Verificación:` la única parte obligatoria.

Contratos, datos y fronteras de archivos ya no son secciones obligatorias: si
importan, son una decisión más. Como máximo firmas o tipos. Código de
implementación, nunca.

## Verificación (reemplaza al Check)

Es lo único obligatorio: un bloque sin `Verificación:` no existe para la Fase 4.
Cuatro tipos:

- `código`: los tests significativos, cada uno una propiedad que importa. No
  decenas de tests triviales.
- `visual`: pasos numerados, qué apretar y qué deberías ver.
- `consola`: un script o una expresión en las devtools y qué imprime.
- `presupuesto`: un umbral medible.

La línea `Verificación:` nombra el tipo y cómo; los tests o los pasos van
indentados debajo. Los pasos visuales pueden graduarse a test más adelante.
Leer el código para ver si "está bien" no es una verificación.

## Confirmación: la verificación no se guarda sin OK

La verificación nunca se guarda sin el OK explícito del humano.

Con el humano implementando, le preguntás cómo quiere verificar y elige él el
tipo: los tests no se imponen. Podés sugerir el que le quede a la hoja —estado
sin render, `consola`; interfaz, `visual`—. La escribís en su bloque del archivo,
se la volvés a leer y recién ahí queda guardada. Si dice "no hago tests", vale
`visual`, `consola` o `presupuesto`.

## Cierre

Los bloques ya están escritos en `## Plan` del archivo del hito: al cierre no
hay texto que pasarle al comando ni bloque que armar.

`/pair:plan guardar` va **pelado**, sin nota, y es la **puerta de atomicidad**:
valida que cada hoja en alcance tenga su `Verificación:` real en su bloque —el
placeholder `(falta)` de una hoja recién agregada no cuenta— y commitea los docs
con la WBS del hito. Si falta alguna, se niega y te dice cuál: la escribís en el
archivo y volvés a correrlo del mismo modo.

La Fase 4 (`pair-start`) arranca en una sesión nueva con la hoja, su idea, su
motivo, sus decisiones y su verificación.

## Cambios de plan

"Quiero que esto se haga distinto", "no me gusta el plan de esta hoja": se
resuelve acá, conversando. Reescribís el bloque `### tNN` de esa hoja en el
archivo del hito y lo validás con `/pair:plan guardar` —pelado, igual que en el
primer plan—, que vuelve a pasar la puerta y commitea. El bloque se escribe en el
archivo, pero sin `guardar` el cambio no existe para la Fase 4: no está validado
ni commiteado.

Si el cambio no entra en una hoja —pide un segundo resultado verificable— el
camino es agregar la hoja con `/pair:wbs agregar <título>` y planearla; la hoja en
curso no se agranda.

Reabrir el plan de una hoja ya implementada es válido si lo pide el humano. Los
debates ya decididos no se reabren solos; el código sí puede desviarse de la
idea y eso lo evalúa la revisión en la Fase 4.

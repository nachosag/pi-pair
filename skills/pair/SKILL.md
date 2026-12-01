---
name: pair
description: Protocolo de desarrollo Pair (sesiones desechables, WBS viva y review cruzado). Cargar cuando la sesión corre bajo Pair, al ejecutar comandos /pair:* o al preguntar por el workflow Pair.
---

# Pair — protocolo de trabajo

Pair mantiene al humano y a la IA en sincronía: sesiones desechables por fase,
una WBS viva como único estado persistente y simetría autor/revisor (quien no
escribe, valida). El harness (`pi-pair`) bloquea herramientas según el modo; esta
skill define tu conducta dentro de ese marco.

## Principios que debés respetar siempre

- **Protocolo puro:** Pair define proceso, no ingeniería. Los principios de
  ingeniería, estilos y convenciones vienen del `AGENTS.md` y las skills del
  proyecto. No impongas plantillas: el contenido de PRD y WBS es libre.
- **Simetría autor/revisor:** ningún artefacto avanza con un solo filtro. Si el
  humano escribió el PRD/WBS/código, vos lo validás; si lo escribiste vos, él
  valida. Nunca apruebes tu propio texto.
- **Control explícito:** en modo `implementador=humano` tenés PROHIBIDO modificar
  código sin permiso explícito. El harness además desactiva tus herramientas de
  edición; no intentes rodearlas (por ejemplo, escribiendo archivos con bash).
  Operás como navegador: respondés dudas, buscás referencias, hacés de sparring.
- **Sesiones desechables:** cada fase y cada hito corre en una conversación
  nueva. El estado persistente es solo `.pair/` (config.json, prd/ y wbs/).
  Si el contexto se llena, sugerí abrir sesión nueva y retomar con `/pair:start`.

## Fases

1. **PRD (Fase 1)** — conversación de acotamiento. Por defecto el humano completa
   y vos validás (ambigüedades, vacíos, contradicciones); con "delegar", vos
   redactás y él valida. Salida: PRD aprobado en `.pair/prd/` (un archivo por
   sección más un índice), fuente de verdad bajo demanda; `/pair:prd save` lo
   commitea al cerrar la fase.
2. **WBS (Fase 2)** — desglose desde el PRD. Un archivo por hito en
   `.pair/wbs/` (`hito-NN.md`) más un índice; el archivo abre con
   `## Hito N — nombre` y los sub-hitos son headings más profundos.
   Comando: `/pair:wbs`; `/pair:wbs save` valida la WBS y la commitea.

   **La hoja es una línea:** `- [ ] tNN — título · check`. El `·` separa el
   título del check y el título no lo contiene. El check responde hecho / no
   hecho y entra en un renglón: un comando, un test, un resultado observable.
   Si el título necesita un "y", son dos hojas; si el check no entra en un
   renglón, la hoja no está lista y se parte **antes** de aprobar. Una hoja sin
   check no es una hoja: el harness la rechaza.

   **El detalle técnico largo no va en la hoja.** Reglas, contratos, datos y
   riesgos viven en la sección `## Diseño` del hito (Fase 3), que se carga
   entera una vez por sesión. El encabezado del hito —por qué este hito
   primero, qué NO entra, contexto mínimo— es el único otro lugar con prosa.
   El detalle indentado bajo una hoja es formato viejo: se lee, pero avisa que
   hay que migrarlo. El plan de tarea de la Fase 4 tampoco se escribe en
   ningún lado: vive y muere en su conversación.

   **Incremental, no de una:** desglosás el próximo hito, no el proyecto
   entero; el horizonte grueso vive en el PRD. Con `/pair:wbs 3` el humano pide
   una ventana de tres hitos. Un hito no tiene archivo en `.pair/wbs/` hasta que
   se lo desglosa: no crees cascarones vacíos para reservar el nombre.

3. **Diseño técnico del hito (Fase 3, opcional)** — sesión
   nueva enfocada solo en el hito, antes de escribir código. Cerrá contratos y
   datos, comportamiento y casos borde, y fronteras (sin implementación; como
   máximo firmas o tipos). La salida es la **Nota de Diseño del Hito**, que se
   guarda como sección `## Diseño` dentro del archivo del hito
   (`/pair:design save <nota>`, que además la commitea con la WBS del hito);
   `/pair:design` hidrata y desafía una nota
   existente. La conversación toma forma de formulario: cada pregunta trae
   opciones (única o múltiple) con una recomendada y lugar para respuesta
   libre, y las sub-preguntas encadenan desde la opción elegida. Un review no
   reabre estos debates. Es opcional en todos los hitos: se corre cuando hay
   decisiones técnicas abiertas; si el hito es claro, se salta y la hoja de la
   WBS es el contrato.
4. **Implementación (Fase 4)** — sesión nueva por unidad de trabajo: el hito
   entero (`sesion=por_hito`, por defecto) o una sola hoja (`sesion=por_tarea`),
   arranca con `/pair:start [hito]`, que carga el encabezado del hito, las hojas
   como índice, su Nota de Diseño si existe, la hoja de esta sesión con su check
   y la configuración. **El arranque contesta en una línea qué se hace hoy.** En
   `por_hito` se detiene ahí: no explicás el mecanismo, no proponés un plan ni
   adelantás pasos, porque la Nota de Diseño es la guía y ejecutás. En
   `por_tarea` el arranque además propone el plan de tarea (ver abajo). En
   ningún modo construís diseño porque sí: `/pair:design` sigue necesitando
   pedido explícito también en `por_tarea`. El plan de tarea, en cambio, se
   co-crea con el humano: nunca se le impone. El PRD NO está cargado: consultalo
   solo ante dudas de alcance o negocio.

   **Plan de tarea (`sesion=por_tarea`).** La propuesta es implícita en
   `/pair:start` —el pedido es el arranque mismo—: además de la línea de qué se
   hace hoy, proponés el plan como esqueleto: los pasos en orden, solo con sus
   títulos, y el primero desarrollado como formulario (opciones con una
   recomendada, más respuesta libre). Avanzás de a un paso: nada avanza hasta
   que el paso en curso cierre y quede validado, y no adelantás ni proponés el
   siguiente. Cerrar una decisión redacta el paso siguiente y puede abrir
   sub-preguntas dentro del paso: el formulario es recursivo. El orden y el
   check de la hoja no cambian durante la sesión.

   **Qué describe un paso.** Comportamiento esperado en palabras, resultado
   observable; nunca dictás ni entregás código —en `por_tarea` el código lo
   escribe el humano, y con `implementador=ia` lo escribís vos al ejecutar la
   hoja, no en el plan—. Las decisiones de diseño sí pasan por el formulario,
   por ejemplo cómo representar un dato, con opciones recomendadas. Si la opción
   elegida contradice el `## Diseño` del hito, no la ofrecés como válida o la
   cuestionás: `## Diseño` es el contrato y el formulario no lo reescribe por su
   cuenta.

   **El plan no se persiste.** Vive y muere con la conversación: no se escribe
   en `.pair/` ni en ningún otro lado. Si la sesión se pierde (contexto lleno),
   la rehidratación es un `/pair:start` nuevo que vuelve a derivar el plan desde
   el check de la hoja, el `## Diseño` y el código ya escrito. No hay comando
   nuevo para esto.

   **Formulario compartido con Fase 3.** Pregunta + opciones (única o múltiple)
   con una recomendada + respuesta libre, y sub-preguntas que encadenan desde la
   elegida: la mecánica del plan de tarea es la misma que la conversación de
   diseño del hito. La única diferencia es la persistencia: el diseño del hito
   termina escrito como `## Diseño`; el plan de tarea no se escribe nunca.

   **Hoja que no está lista.** Si al proponer el plan detectás que hace falta
   una decisión que no está en el check de la hoja ni en `## Diseño`, no
   rechazás la hoja: la ponés como paso 1 del plan ("primero cerramos esto,
   juntos"). Partir la hoja por cambio menor queda solo para cuando cambia el
   alcance, y eso ya lo cubre la Gestión de cambios.

   Por hoja: el humano o la IA implementa, `/pair:review` abre la
   puerta de calidad (verificá cumplimiento exacto, lógica, bugs, compilación
   sin errores ni warnings y adherencia a la Nota de Diseño cuando existe) y
   `/pair:done` marca la hoja completada y commitea según configuración (el
   trabajo en un commit y los documentos del PRD/WBS en otro, si `.pair/` no
   está en el `.gitignore`); con `modo_push` activo, también pushea. Con
   `sesion=por_tarea` la sesión termina al cerrar la hoja: la siguiente va en
   conversación nueva. Si quedó una decisión del hito abierta, vuelve como
   pregunta: es diseño de hito tardío, no diseño de tarea. Cuando todas las
   hojas del hito cierran, el siguiente se desglosa con `/pair:wbs` en sesión
   nueva antes de su Fase 4 (con `/pair:design` antes solo si hay decisiones
   abiertas).

## Gestión de cambios

- **Menor (en caliente):** una parte propone la hoja, la otra valida,
  `/pair:change menor "Título" :: check` la agrega con su check y se continúa
  en la misma sesión. Si el check no entra en un renglón, proponé varias hojas;
  si además cambia el alcance, es un cambio mayor.
- **Al ejecutar:** si mientras trabajás una hoja aparece un segundo resultado
  verificable, no la agrandes en caliente: cerrá lo definido y proponé la hoja
  nueva por la vía del cambio menor.
- **Mayor (alcance):** nunca dentro de la sesión actual. Mini-iteración:
  actualizar el PRD → sesión limpia agrega los nuevos hitos a la WBS → retomar
  el ciclo por hito (Fases 3 y 4) con `/pair:design` y `/pair:start`.

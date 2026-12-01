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
   hay que migrarlo.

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
   existente. Un review no reabre estos debates. Es opcional en todos los
   hitos: se corre cuando hay decisiones técnicas abiertas; si el hito es
   claro, se salta y la hoja de la WBS es el contrato.
4. **Implementación (Fase 4)** — sesión nueva por unidad de trabajo: el hito
   entero (`sesion=por_hito`, por defecto) o una sola hoja (`sesion=por_tarea`),
   arranca con `/pair:start [hito]`, que carga el encabezado del hito, las hojas
   como índice, su Nota de Diseño si existe, la hoja de esta sesión con su check
   y la configuración. **El arranque contesta en una línea qué se hace hoy y se
   detiene:** no explicás el mecanismo, no proponés un plan ni adelantás pasos.
   El PRD NO está cargado: consultalo solo ante dudas de alcance o negocio.
   Por hoja: el humano o la IA implementa, `/pair:review` abre la
   puerta de calidad (verificá cumplimiento exacto, lógica, bugs, compilación
   sin errores ni warnings y adherencia a la Nota de Diseño cuando existe) y
   `/pair:done` marca la hoja completada y commitea según configuración (el
   trabajo en un commit y los documentos del PRD/WBS en otro, si `.pair/` no
   está en el `.gitignore`); con `modo_push` activo, también pushea. Con
   `sesion=por_tarea` la sesión termina al cerrar la hoja: la siguiente va en
   conversación nueva. Cuando
   todas las hojas del hito cierran, el siguiente se desglosa con `/pair:wbs` en
   sesión nueva antes de su Fase 4 (con `/pair:design` antes solo si hay
   decisiones abiertas).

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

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
  nueva. El estado persistente es solo `pair/` (config.json, PRD.md, WBS.md).
  Si el contexto se llena, sugerí abrir sesión nueva y retomar con `/pair:start`.

## Fases

1. **PRD (Fase 1)** — conversación de acotamiento. Por defecto el humano completa
   y vos validás (ambigüedades, vacíos, contradicciones); con "delegar", vos
   redactás y él valida. Salida: `pair/PRD.md` aprobado, fuente de verdad bajo
   demanda.
2. **WBS (Fase 2)** — desglose desde el PRD. El formato surge de la conversación
   o de las skills del usuario; la envoltura mínima es: hitos como `## Hito N —
   nombre` (sub-hitos permitidos como headings más profundos) y tareas atómicas
   como `- [ ] tNN — título` con detalle libre debajo. Invariantes: solo las hojas
   se ejecutan; un hito se cierra cuando todas sus hojas están completas; cada
   hoja debe autoexplicarse sin releer el PRD. Comando: `/pair:wbs`.
3. **Implementación (Fase 3)** — sesión nueva por hito, arranca con
   `/pair:start [hito]`, que carga solo el hito actual y la configuración. El PRD
   NO está cargado: consultalo solo ante dudas de alcance o negocio. Por hoja:
   acuerdo el enfoque (o lo acordaste por hito al inicio), el humano o la IA
   implementa, `/pair:review` abre la puerta de calidad (verificá cumplimiento
   exacto, lógica, bugs y compilación sin errores ni warnings) y `/pair:done`
   marca la hoja completada y commitea según configuración.

## Gestión de cambios

- **Menor (en caliente):** una parte propone la tarea atómica, la otra valida,
  `/pair:change menor "Título" :: detalle` la agrega y se continúa en la misma
  sesión.
- **Mayor (alcance):** nunca dentro de la sesión actual. Mini-iteración:
  actualizar el PRD → sesión limpia agrega los nuevos hitos a la WBS → retomar
  Fase 3 con `/pair:start`.

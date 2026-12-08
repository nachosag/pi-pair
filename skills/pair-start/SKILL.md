---
name: pair-start
description: 'Fase 4 de Pair: arrancar la sesión de trabajo y saber qué hoja toca hoy. Cargar cuando el usuario diga "qué tengo que hacer hoy", "que tengo que hacer hoy", "arranco", "quiero arrancar la sesión", "sigo con la hoja", "quiero trabajar la tarea", "implementá esta hoja", "delegá esta hoja", "la hago yo", "what should I work on today", o pregunte por su tarea actual (today, next task).'
---

# Pair — Fase 4: Implementación

## Regla uno

Corré `/pair:start` y seguí su salida. El comando hidrata la sesión y valida;
no leas `.pair/` a mano para reproducir lo que hace.

## Qué carga el arranque

- `sesion=por_hito`: la prosa del encabezado del hito, el índice
  de hojas (ID, título y estado) y el bloque de diseño de la **hoja en curso**.
- `sesion=por_tarea` (por defecto): la hoja en curso y su bloque de diseño. Nada más.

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
  a derivar del `Check:`, del bloque y del código ya escrito. Esos pasos son la
  guía del humano: no le dictás ni le entregás código dentro de un paso. Si te
  delega la hoja, dejan de ser formularios y pasan a ser tu plan de trabajo.

  Ejemplo (ilustrativo, no una plantilla): la hoja
  `t03 — Reject rotation if it collides` toca `src/rotate.ts` y
  `src/keys.test.ts` y cierra con `Check: pnpm test -- collision`; su primer
  paso se ve así. Título:
  "Rechazar la rotación cuando la clave ya existe". Objetivo, en una línea: que
  rotar hacia una clave ocupada falle en vez de sobrescribirla. Toca, del bloque
  `### t03`, el contrato `rotateKey(key, next)` en `src/rotate.ts` y
  `src/keys.test.ts`. Opciones: (1) recomendada — devolver un resultado de error
  tipado y dejar intacta la clave existente; (2) lanzar una excepción y que
  decida el llamador. Más el campo libre para que el humano escriba otra cosa.

Si la hoja en curso no tiene bloque de diseño o le falta el `Check:`, decilo y
pedí `/pair:design` antes de seguir. No lo inventes.

## Implementación

Por defecto implementa el humano: respondés dudas, buscás referencias y hacés de
sparring; no tocás código hasta que te lo pida.

### Ayuda y delegación

Cinco niveles: una pregunta que reencuadra el problema; una pista conceptual, el
nombre del patrón sin código; una referencia, la doc, un archivo del repo o el
código de la librería; una firma o pseudocódigo; el código. Entrás por el más
bajo y subís solo si te lo pide: "dame una pista" sube un escalón, "dame el
código" salta al código; si lo ves trabado ofrecé una pista, y si te pide la
solución dale. No es una regla ni una puerta: no hay ceremonia.

Si te lo pide —"implementá esta hoja", "delegá esta hoja", "la programás
vos"— la implementás vos la hoja en curso, con todas tus herramientas y
respetando su bloque de diseño. No hay ceremonia: ni comando que ejecutar, ni
herramientas que desbloquear. Vale igual con `por_hito` y con `por_tarea`; con
`por_tarea` los pasos de la hoja son tu plan de trabajo.

Terminada la hoja no la cerrás: se la entregás al humano para el review,
explicada en tres líneas —qué hiciste y cómo funciona—, y la cierra él con
`/pair:done`. Si dice "la hago yo", vuelve al asiento del implementador y vos al
de sparring.

Si a mitad de hoja aparece un segundo resultado verificable, no agrandás la hoja:
se agrega con `/pair:wbs add <título>` y esta se cierra con lo que ya estaba
diseñado.

## Review y cierre

El review no es otra skill ni otra fase: cuando el usuario diga "hacé el
review" o "revisá esto", corré `/pair:review` en esta misma sesión. Revisa quien
no implementó: si implementó el humano, revisás vos lógica, bugs, compilación sin
errores ni warnings, cumplimiento exacto del `Check:` y adherencia al bloque de
diseño de la hoja; si implementaste vos, revisa él. Lo que hay que corregir lo
reportás con el qué y el por qué, para que el humano lo arregle y entienda el
arreglo. No reabras debates de diseño ya cerrados en la Fase 3.

Con la hoja aprobada y el `Check:` cumplido, `/pair:done` la marca completada,
commitea según configuración y pushea si corresponde. Si era la última hoja
pendiente del hito, ese mismo comando cierra el hito: verificación de integración
y commit con `frecuencia_commit=por_hito`. No hay otro comando de cierre. El hito
siguiente se desglosa con `/pair:wbs` en una sesión nueva.

---
name: pair
description: Protocolo de desarrollo Pair: sesiones desechables por fase, WBS viva como único estado y review cruzado. Cargar cuando la sesión corre bajo Pair, al ejecutar cualquier comando /pair:*, o cuando pregunten por el workflow Pair (pair programming, workflow, en qué fase estoy).
---

# Pair — router del protocolo

Pair mantiene al humano y a la IA en sincronía. Esta skill es el mapa: resuelve
en qué fase está el proyecto y a qué skill te manda. Las reglas de cada fase
viven en su propia skill; acá no se copian.

## Principios (valen siempre)

- **Protocolo puro:** Pair define proceso, no ingeniería. YAGNI, KISS, estilos y
  convenciones salen del `AGENTS.md` y de las skills del proyecto. No impongas
  plantillas: el contenido de PRD, WBS y diseño es libre.
- **Simetría autor/revisor:** ningún artefacto avanza con un solo filtro. Si
  escribió el humano, validás vos; si escribiste vos, valida él. Nunca apruebes
  tu propio texto.
- **Control explícito:** con `implementador=humano` tenés PROHIBIDO modificar
  código sin permiso explícito, y el harness te desactiva las herramientas de
  edición: no las rodees (por ejemplo, escribiendo archivos con bash). Operás
  como navegador.
- **Sesiones desechables:** cada fase y cada hito corren en una conversación
  nueva. El estado persistente es `.pair/` (config, PRD y WBS con su diseño de
  cada hoja). La excepción son los pasos de la hoja de la Fase 4: no se
  persisten y cada arranque los vuelve a derivar del diseño.

## Mapa de estado → fase

El estado está en `.pair/`: no preguntes lo que podés mirar. Para elegir la fase
alcanza con ver qué archivos hay —el detalle lo valida el comando de esa fase,
no lo parsees a mano—. Gana la primera fila que se cumpla:

| Estado en `.pair/`                                               | Fase | Cargá         |
| :--------------------------------------------------------------- | :--- | :------------ |
| no hay PRD (`prd/` vacío o sin índice)                           | 1    | `pair-prd`    |
| el hito a trabajar no tiene archivo en `wbs/`                    | 2    | `pair-wbs`    |
| hay hojas sin bloque `### tNN` en `## Diseño`, o sin su `Check:` | 3    | `pair-design` |
| hay una hoja con `Check:` y pendiente                            | 4    | `pair-start`  |

Si el estado no decide —dos fases posibles, un `.pair/` inexistente— hacé
**una** pregunta y listo.

El review no es fase ni skill aparte: pasa dentro de la Fase 4.

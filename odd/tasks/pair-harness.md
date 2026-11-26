# Feature: pi-pair v1 — harness del workflow Pair como paquete de extensión de Pi

Construir `pi-pair`, un paquete de Pi (extensión + skill) que implementa el workflow
Pair especificado por el usuario en `workflow.md`. v1 = flujo completo (Fases 1-3 +
gestión de cambios), con bloqueo real de tools para `implementador=humano`.

Fuente de verdad del protocolo: `workflow.md` (no resumir; citar textual en Specs).

## Specs

- **S1** (protocolo puro): "Pair define únicamente el proceso de trabajo. No impone
  principios de ingeniería (como YAGNI, KISS o estilos de código) ni plantillas
  rígidas; esos aspectos se delegan al ecosistema del usuario (`AGENTS.md`, _skills_
  o convenciones propias)." → PRD/WBS: contenido 100% libre; solo la envoltura
  (jerarquía y estados) es estructurada.
- **S2** (configuración): cuatro parámetros, defaults `implementador=humano`,
  `granularidad_planeamiento=por_tarea`, `frecuencia_commit=por_tarea`,
  `modo_commit=auto`; opciones `humano|ia`, `por_tarea|por_hito`, `auto|manual|off`.
  Persisten en `pair/config.json` del proyecto.
- **S3** (Fase 1 PRD): "Cuando el alcance está maduro, el agente sugiere
  dinámicamente generar un esqueleto de PRD en la conversación (o redactarlo),
  respetando cualquier estructura o _skill_ que el usuario prefiera utilizar."
  Validación cruzada: por defecto "El humano completa el PRD y la IA lo valida
  (buscando ambigüedades, vacíos o contradicciones)"; delegado: la IA redacta y el
  humano valida. Salida: PRD aprobado en `pair/PRD.md`, "fuente de verdad **bajo
  demanda**".
- **S4** (Fase 2 WBS, invariantes): (1) "Jerarquía mínima de 2 niveles: Hitos →
  Tareas atómicas (se permiten niveles intermedios adicionales, como sub-hitos)";
  (2) "Ejecución exclusiva en nodos hoja: Solo las tareas atómicas (nodos hoja) se
  implementan. Un hito o sub-hito se considera cerrado únicamente cuando todas sus
  hojas están completas"; (3) "Autoexplicación y estado: Cada nodo hoja debe
  contener el detalle suficiente para implementarse sin releer el PRD completo, y
  mantener un estado visible (`pendiente` / `completado`)."
- **S5** (hidratación de sesión): "La IA carga únicamente el **hito actual de la
  WBS** y la configuración activa de Pair (junto con el `AGENTS.md` / _skills_ del
  proyecto). El PRD **no** se carga por defecto; solo se consulta bajo demanda ante
  dudas de alcance o negocio." Cada hito en sesión nueva.
- **S6** (modo navegador, duresa): "El humano implementa la tarea. La IA opera en
  modo **navegador** (responde dudas, busca referencias, actúa de _sparring_) y
  tiene **prohibido modificar código** sin permiso explícito." Decisión del usuario:
  **bloqueo real de tools** (no disciplina de prompt), con toggle de delegación
  puntual vía comando (la spec permite "delegar tareas puntuales a la IA").
- **S7** (review cruzado): "Si implementó el humano → revisa la IA: Verifica
  lógica, posibles bugs, compilación sin errores ni _warnings_ y cumplimiento exacto
  de la tarea." / "Si implementó la IA → revisa el humano: Inspecciona el cambio
  acotado y aprueba o solicita ajustes."
- **S8** (cierre): "Aprobado el review, se marca el nodo hoja como completado en
  la WBS. Si `frecuencia_commit == por_tarea`, se ejecuta el commit según el
  `modo_commit`." Cierre de hito: "verificación rápida de integración del conjunto"
  - commit si `por_hito`. `auto`: commitea; `manual`: pide confirmación; `off`: el
    humano gestiona.
- **S9** (WBS viva): menor: "Cualquiera de las dos partes propone la nueva tarea,
  la otra valida, se agrega a la WBS y se continúa en la misma sesión"; mayor:
  mini-iteración (actualizar PRD → sesión limpia agrega hitos a la WBS → se retoma
  Fase 3).
- **S10** (alcance v1, decisiones del usuario): v1 = **flujo completo** (fases 1-3
  - cambios), enforcement = **bloqueo real de tools**.

## Tasks

| ID  | Specs     | Ruta                                                                                                                                                                                                           | Commit     |
| --- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| T1  | S1,S2,S10 | Inline — scaffold del paquete (package.json con manifest `pi`, tsconfig desde templates, .gitignore) + `src/config.ts` (lectura/validación/escritura de `pair/config.json` con defaults)                       | 75dc249    |
| T2  | S4        | Inline — `src/wbs.ts`: parser/serializer markdown de la WBS (hitos = headings `## Hito`, sub-hitos = headings anidados, hojas = checklist con ID `tNN`, contenido libre preservado) + invariantes + `bun test` | 75dc249    |
| T3  | S6,S10    | Inline — `src/blocking.ts`: modo navegador vía `pi.setActiveTools` (quita edit/write/powershell; bash queda, leak documentado) + toggle de delegación                                                          | 162b835    |
| T4  | S2,S3     | Inline — comandos `/pair:config` y `/pair:prd` (conversación de acotamiento + validación cruzada; PRD a `pair/PRD.md`)                                                                                         | 162b835    |
| T5  | S4        | Inline — comando `/pair:wbs` (desglose + validación de invariantes con reporte)                                                                                                                                | 162b835    |
| T6  | S5        | Inline — comando `/pair:start [hito]` (hidrata solo hito actual + config; PRD excluido; aplica modo navegador si `implementador=humano`)                                                                       | 162b835    |
| T7  | S5        | Inline — comando `/pair:task` (planeamiento `por_tarea`/`por_hito`, marca hoja en curso)                                                                                                                       | 162b835    |
| T8  | S7,S8     | Inline — comandos `/pair:review` (dirección según quién implementó) y `/pair:done` (marca hoja completada + commit según frecuencia/modo)                                                                      | 162b835    |
| T9  | S8,S9     | Inline — comandos `/pair:milestone-close` (integración + commit por_hito) y `/pair:change` (menor: agrega hoja vía handler; mayor: guía mini-iteración)                                                        | 162b835    |
| T10 | S1-S10    | Inline — `skills/pair/SKILL.md` (protocolo Pair como instrucciones del modelo) + `README.md`                                                                                                                   | feat(docs) |
| T11 | todas     | Inline — verificación: `bun test` (13/13) + `tsc --noEmit` limpio + oxlint 0 + smoke SDK 7/7 (`scripts/smoke-sdk.ts`)                                                                                          | feat(docs) |

Decisiones de routing: todo inline. Los comandos comparten helpers de protocolo y
voz del mensaje; no hay unidades de comportamiento independientes lo bastante
pesadas para writers paralelos (Writer rule no aplica).

## Log

- **L1** (pedido original): "quiero crear mi propio harness que cumpla un
  workflow. Me conviene usar https://github.com/earendil-works/pi ?" → "te cuento
  mi workflow con mis propias palabras, te parece?" → "acá está @workflow.md"
  (especificación completa en `workflow.md`).
- **L2** (decisiones del usuario): enforcement "Bloqueo real de tools"; alcance v1
  "Flujo completo"; diseño aprobado con `dale` (9 comandos `/pair:*`, estado en
  `pair/` del repo del usuario, WBS con envoltura mínima parseable + contenido
  libre).

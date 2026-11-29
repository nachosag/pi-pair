# Pair — Especificación del Flujo de Trabajo

**Pair** es un protocolo de desarrollo de software asistido por IA diseñado para mantener al humano y al agente trabajando en sincronía, evitando la pérdida de control, la sobreingeniería y las revisiones masivas de código.

---

## 1. Principios Fundamentales

- **Puro protocolo:** Pair define únicamente el proceso de trabajo. No impone principios de ingeniería (como YAGNI, KISS o estilos de código) ni plantillas rígidas; esos aspectos se delegan al ecosistema del usuario (`AGENTS.md`, _skills_ o convenciones propias).
- **Simetría Autor / Revisor:** Ningún artefacto (PRD, WBS, diseño de hito o código) avanza sin doble filtro. Quien no escribe, valida.
- **Control explícito sobre el código:** Por defecto, el humano es el implementador principal. La IA nunca modifica código sin permiso explícito (a menos que se configure como implementadora).
- **Sesiones aisladas y _stateless_:** Cada fase y cada hito se ejecutan en una sesión nueva para evitar la degradación del contexto. La WBS y, cuando existe, la Nota de Diseño del Hito actúan como estado persistente, permitiendo migrar a una sesión nueva en cualquier momento sin perder decisiones ni progreso.

---

## 2. Configuración

Pair se adapta a las preferencias del usuario mediante cuatro parámetros configurables (a nivel global o por proyecto):

| Parámetro               | Opciones                  | Por defecto | Descripción                                                                                                                               |
| :---------------------- | :------------------------ | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| **`implementador`**     | `humano` / `ia`           | `humano`    | Define quién escribe el código durante la Fase 4.                                                                                         |
| **`frecuencia_commit`** | `por_tarea` / `por_hito`  | `por_tarea` | Define en qué momento del ciclo se realiza el commit en el repositorio.                                                                   |
| **`modo_commit`**       | `auto` / `manual` / `off` | `auto`      | `auto`: la IA commitea automáticamente.<br>`manual`: la IA solicita permiso antes de commitear.<br>`off`: el humano gestiona los commits. |
| **`sesion`**            | `por_hito` / `por_tarea`  | `por_hito`  | Define la unidad de trabajo de una sesión de Fase 4: el hito entero en una conversación, o una sola hoja por conversación.                |

---

## 3. Fases del Flujo de Trabajo

### Fase 1: Diseño de Producto y Acotamiento (PRD)

- **Sesión:** Nueva conversación dedicada exclusivamente a esta fase.
- **Dinámica:** Conversación abierta entre humano e IA para definir qué se va a construir, los requerimientos clave y el alcance de la primera versión (el _qué_, sin bajar todavía al diseño técnico detallado).
- **Documentación (sin templates fijos):** Cuando el alcance está maduro, el agente sugiere dinámicamente generar un esqueleto de PRD en la conversación (o redactarlo), respetando cualquier estructura o _skill_ que el usuario prefiera utilizar.
- **Validación cruzada:**
  - _Por defecto:_ El humano completa el PRD y la IA lo valida (buscando ambigüedades, vacíos o contradicciones).
  - _Delegado:_ La IA redacta el PRD y el humano lo valida y ajusta.
- **Salida:** Documento **PRD** aprobado. Queda en el repositorio como fuente de verdad **bajo demanda**.

---

### Fase 2: Desglose de Trabajo (WBS)

- **Sesión:** Nueva conversación a partir del PRD aprobado.
- **Dinámica:** Se descompone el proyecto en una estructura de trabajo (Work Breakdown Structure). Al igual que en la Fase 1, no existen plantillas rígidas: el formato surge de la conversación o de una _skill_ del usuario.
- **Validación cruzada:** Por defecto escribe el humano y valida la IA, con opción de delegar la redacción a la IA para validación humana.
- **Desglose incremental (_rolling wave_):** La WBS no se genera de una. En cada pasada se desglosa el **próximo hito** con sus tareas atómicas; el horizonte grueso del proyecto vive en el PRD, no en la WBS. `/pair:wbs` desglosa un hito y `/pair:wbs 3` pide una ventana de tres. Un hito no tiene archivo en `.pair/wbs/` hasta que se lo desglosa: nada de cascarones vacíos que envejecen y mienten sobre el plan.
- **Invariantes mínimas de la WBS:** Para que las fases siguientes funcionen de forma autónoma y _stateless_, la WBS debe cumplir cuatro reglas:
  1. **Jerarquía mínima de 2 niveles:** Hitos → Tareas atómicas (se permiten niveles intermedios adicionales, como sub-hitos).
  2. **Ejecución exclusiva en nodos hoja:** Solo las tareas atómicas (nodos hoja) se implementan. Un hito o sub-hito se considera cerrado únicamente cuando todas sus hojas están completas.
  3. **Atomicidad de la hoja:** Cada hoja es una unidad de foco: quien la trabaja concentra todo su esfuerzo en esa hoja y nada más. Los criterios que la definen están abajo, y son la puerta de validación de la WBS.
  4. **Autoexplicación y estado:** Cada nodo hoja debe contener el detalle suficiente para trabajarse sin releer el PRD completo, y mantener un estado visible (`pendiente` / `completado`).

- **Criterio de atomicidad (una hoja = una unidad de foco):** Una hoja es atómica cuando cumple los seis puntos; si falla uno, todavía no está lista para ejecutarse.
  1. **Un solo resultado verificable:** la hoja produce un cambio observable único (un comando, una función, un test, un archivo). Si el título necesita un "y" para describirse, son dos hojas.
  2. **Un solo motivo para tocarse:** todo lo que hay que editar pertenece a la misma responsabilidad; si hay que saltar entre módulos sin relación, falta dividir.
  3. **Un check que responde "hecho / no hecho":** existe una verificación concreta (un test, un comando, un diff acotado) que no depende de criterio subjetivo.
  4. **Cabe en una pasada de trabajo:** se puede implementar y revisar de una sentada, sin cambiar de contexto ni arrastrar estado mental de otra hoja.
  5. **Un review y un commit:** entra completo en una sola revisión y, con `frecuencia_commit == por_tarea`, produce exactamente un commit.
  6. **Autocontenida:** el detalle bajo la hoja alcanza para trabajarla sin releer el PRD completo.

- **Puerta de validación:** Al validar la WBS (Fase 2) cada hoja que falle algún criterio se **parte antes de aprobar**, no después. En ejecución la regla se sostiene igual: si al trabajar una hoja aparece un segundo resultado verificable, no se agranda la hoja en caliente — se propone partirla o agregar la nueva hoja como cambio menor, y el trabajo en curso se cierra con lo que ya estaba definido.

---

### Ciclo por Hito (Fases 3 y 4)

A partir de la WBS, el desarrollo avanza en un **loop por hito** que se repite hasta que no quedan nodos hoja pendientes. Cada hito pasa opcionalmente por una sesión breve de diseño técnico (Fase 3) y después por su sesión de implementación (Fase 4). Como la WBS es incremental, cerrar el último hito desglosado no termina el proyecto: se vuelve a la Fase 2 para desglosar el siguiente con `/pair:wbs`.

---

### Fase 3: Diseño Técnico de Hito (_Just-in-Time Design_, opcional)

- **Sesión:** Nueva conversación enfocada únicamente en el hito actual, antes de escribir código de implementación. **La fase es opcional en todos los hitos:** se corre cuando el hito tiene decisiones técnicas abiertas (contratos, casos borde, fronteras); si el hito es claro, se salta y la hoja de la WBS es el contrato.
- **Contexto de arranque:** La IA carga el **hito actual de la WBS** y el código existente que sea relevante. El PRD solo se consulta bajo demanda.
- **Objetivo:** Resolver todas las decisiones técnicas y ambigüedades del hito _antes_ de programar, evitando interrupciones de diseño durante el _code review_.
- **Qué debe quedar cerrado (sin escribir implementación; como máximo firmas o tipos):**
  1. **Contratos y datos:** Interfaces, tipos, firmas de funciones y flujo de datos entre módulos.
  2. **Comportamiento y casos borde:** Manejo de errores, datos vacíos, estados inválidos y decisiones ante comportamientos alternativos.
  3. **Fronteras:** Qué archivos o módulos se crean o modifican y qué responsabilidad tiene cada uno.
- **Documentación y validación cruzada:** Sin templates fijos (surge de la conversación o de una _skill_). Uno propone el diseño del hito y el otro lo desafía y valida.
- **Salida:** Una **Nota de Diseño del Hito** breve y persistida (como archivo o sección asociada al hito), que sirve como contrato técnico para la Fase 4.

---

### Fase 4: Implementación

- **Sesión:** Nueva conversación limpia por hito. Si la ventana de contexto se llena durante un hito extenso, el usuario puede abrir una sesión nueva y continuar exactamente donde cortó sin perder contexto.

#### Protocolo interno de una sesión de implementación

1. **Arranque de sesión:**
   - La IA carga únicamente el **hito actual de la WBS** como índice de hojas (ID, título y estado), la **Nota de Diseño del Hito** (si existe) y la configuración activa de Pair (junto con el `AGENTS.md` / _skills_ del proyecto). El detalle de cada hoja se carga bajo demanda con `/pair:task tNN`.
   - El arranque **no repite las reglas del protocolo**: viven en la _skill_ de Pair, que Pi carga en cada comando `/pair:*`. Duplicarlas en la hidratación convertía el arranque en un muro de texto que el humano tenía que leer dos veces.
   - El PRD **no** se carga por defecto; solo se consulta bajo demanda ante dudas de negocio o alcance.
   - Con `sesion=por_tarea`, la hidratación incluye además **la hoja de esta sesión** (ID, título y su detalle) y la sesión termina al cerrarla: la hoja siguiente va en una conversación nueva. Con `sesion=por_hito`, la conversación recorre todas las hojas del hito.

2. **Ejecución por nodo hoja (micro-loop):**
   - **Modo `humano` (por defecto):** El humano implementa la tarea siguiendo el diseño acordado. La IA opera en modo **navegador** (responde dudas, busca referencias, actúa de _sparring_) y tiene **prohibido modificar código** sin permiso explícito. El humano puede delegar tareas puntuales a la IA si lo desea.
   - **Modo `ia`:** La IA implementa exclusivamente el nodo hoja en curso respetando la Nota de Diseño del Hito.

3. **Review cruzado (puerta de calidad):**
   - **Si implementó el humano → revisa la IA:** Verifica lógica, posibles bugs, compilación sin errores ni _warnings_, cumplimiento exacto de la tarea y **adherencia a la Nota de Diseño del Hito** cuando existe (si no hay nota, el alcance es la hoja de la WBS).
     - _Regla anti-fricción:_ La IA no reabre debates de diseño ya resueltos en la Fase 3. Si detecta una posible mejora de diseño nueva, la menciona como observación menor sin frenar la tarea ni cambiar el contrato en caliente (salvo que exista un bloqueo técnico real).
     - Si encuentra errores reales, reporta qué corregir y vuelven a iterar (sin editar código salvo autorización).
   - **Si implementó la IA → revisa el humano:** Inspecciona el cambio acotado y aprueba o solicita ajustes.

4. **Cierre de tarea:**
   - Aprobado el review, se marca el nodo hoja como completado en la WBS.
   - Si `frecuencia_commit == por_tarea`, se ejecuta el commit según el `modo_commit` configurado.

5. **Cierre de hito:**
   - Al completar todos los nodos hoja del hito, se realiza una verificación rápida de integración del conjunto.
   - Si `frecuencia_commit == por_hito`, se ejecuta el commit según el `modo_commit` configurado.
   - Se cierra la sesión. El hito siguiente se desglosa primero con `/pair:wbs` en una sesión nueva (Fase 2) y después arranca su Fase 4; si tiene decisiones técnicas abiertas, pasa antes por la Fase 3.

---

## 4. Gestión de Cambios (WBS Viva)

La WBS no es un documento estático; evoluciona junto con el proyecto mediante dos vías según el impacto del cambio:

### Cambios menores (en caliente)

- **Cuándo aplica:** Durante la Fase 3 o la Fase 4 surge la necesidad de agregar una tarea atómica no prevista (un test adicional, un _helper_, un ajuste menor) dentro del alcance del hito actual.
- **Procedimiento:** Cualquiera de las dos partes propone la nueva tarea, la otra valida, se agrega a la WBS (y se ajusta la Nota de Diseño del Hito si corresponde) y se continúa en la misma sesión.
- **Límite:** La tarea agregada cumple el mismo criterio de atomicidad que las de la Fase 2. Si el ajuste no cabe en una sola hoja, se proponen varias hojas separadas; si además cambia el alcance, es un cambio mayor.

### Cambios mayores (cambio de alcance)

- **Cuándo aplica:** Se desea incorporar una nueva _feature_, una integración nueva o modificar el alcance definido originalmente.
- **Procedimiento:** No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:
  1. Se actualiza el **PRD** con la ampliación o modificación de alcance.
  2. En una sesión limpia, se agregan los **nuevos hitos** correspondientes a la **WBS**.
  3. Se retoma el ciclo por hito (Fases 3 y 4) siguiendo el protocolo habitual.

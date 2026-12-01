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

Pair se adapta a las preferencias del usuario mediante seis parámetros configurables (a nivel global o por proyecto):

| Parámetro               | Opciones                  | Por defecto | Descripción                                                                                                                               |
| :---------------------- | :------------------------ | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| **`implementador`**     | `humano` / `ia`           | `humano`    | Define quién escribe el código durante la Fase 4.                                                                                         |
| **`frecuencia_commit`** | `por_tarea` / `por_hito`  | `por_tarea` | Define en qué momento del ciclo se realiza el commit en el repositorio.                                                                   |
| **`modo_commit`**       | `auto` / `manual` / `off` | `auto`      | `auto`: la IA commitea automáticamente.<br>`manual`: la IA solicita permiso antes de commitear.<br>`off`: el humano gestiona los commits. |
| **`frecuencia_push`**   | `por_tarea` / `por_hito`  | `por_tarea` | En qué momento se pushea la rama; además, todo cierre que commitea pushea. Independiente de la frecuencia de commit.                      |
| **`modo_push`**         | `auto` / `manual` / `off` | `off`       | `auto`: la IA pushea automáticamente.<br>`manual`: pide permiso antes de pushear.<br>`off`: el humano decide cuándo publicar.             |
| **`sesion`**            | `por_hito` / `por_tarea`  | `por_hito`  | Define la unidad de trabajo de una sesión de Fase 4: el hito entero en una conversación, o una sola hoja por conversación.                |

Los documentos del protocolo (`.pair/`: PRD, WBS y la Nota de Diseño, que vive
en el archivo del hito) van en su **propio commit**, nunca mezclados con el
código: cada cierre produce hasta dos, `pair: …` para el trabajo y
`docs(pair): PRD | WBS — …` para los documentos. Además de los cierres según
`frecuencia_commit`, cada fase se puede guardar en el momento con `/pair:prd
save`, `/pair:wbs save` y `/pair:design save <nota>`: guardar es una acción
explícita, así que no espera a la frecuencia, pero sí respeta `modo_commit`. Si
el proyecto tiene `.pair/` en su `.gitignore`, el commit de docs no se hace y
nada se fuerza: la decisión del proyecto manda. Un commit de trabajo fallido
frena los docs y el push: nadie publica una rama cuyo trabajo no se commiteó.
El remoto sigue la precedencia de git (`branch.<rama>.pushRemote`,
`remote.pushDefault`, `branch.<rama>.remote`, y el único remoto si hay uno
solo); con varios remotos y sin `origin` se niega en vez de adivinar, y una rama
que trackea un ref local (`.`) también: no se publica donde la rama nunca
apuntó. Un cierre de fase (`/pair:prd save`, `/pair:wbs save`,
`/pair:design save`) que commitea también pushea según `modo_push`.

---

## 3. Fases del Flujo de Trabajo

### Fase 1: Diseño de Producto y Acotamiento (PRD)

- **Sesión:** Nueva conversación dedicada exclusivamente a esta fase.
- **Dinámica:** Conversación abierta entre humano e IA para definir qué se va a construir, los requerimientos clave y el alcance de la primera versión (el _qué_, sin bajar todavía al diseño técnico detallado).
- **Documentación (sin templates fijos):** Cuando el alcance está maduro, el agente sugiere dinámicamente generar un esqueleto de PRD en la conversación (o redactarlo), respetando cualquier estructura o _skill_ que el usuario prefiera utilizar.
- **Validación cruzada:**
  - _Por defecto:_ El humano completa el PRD y la IA lo valida (buscando ambigüedades, vacíos o contradicciones).
  - _Delegado:_ La IA redacta el PRD y el humano lo valida y ajusta.
- **Salida:** Documento **PRD** aprobado. Queda en el repositorio como fuente de verdad **bajo demanda**. Con `/pair:prd save` se commitea ahí mismo, al cerrar la fase: no hace falta esperar al primer cierre de hoja.

---

### Fase 2: Desglose de Trabajo (WBS)

- **Sesión:** Nueva conversación a partir del PRD aprobado.
- **Dinámica:** Se descompone el proyecto en una estructura de trabajo (Work Breakdown Structure). Al igual que en la Fase 1, no existen plantillas rígidas: el formato surge de la conversación o de una _skill_ del usuario.
- **Validación cruzada:** Por defecto escribe el humano y valida la IA, con opción de delegar la redacción a la IA para validación humana.
- **Cierre de fase:** `/pair:wbs save` valida y commitea la WBS. Se niega si algún hito tiene invariantes rotas: una WBS inválida no se guarda.
- **Desglose incremental (_rolling wave_):** La WBS no se genera de una. En cada pasada se desglosa el **próximo hito** con sus tareas atómicas; el horizonte grueso del proyecto vive en el PRD, no en la WBS. `/pair:wbs` desglosa un hito y `/pair:wbs 3` pide una ventana de tres. Un hito no tiene archivo en `.pair/wbs/` hasta que se lo desglosa: nada de cascarones vacíos que envejecen y mienten sobre el plan.
- **Envoltura mínima de la WBS:** Un archivo por hito en `.pair/wbs/`
  (`hito-NN.md`) más un índice. El archivo abre con `## Hito N — nombre`; los
  sub-hitos son headings más profundos. Todo lo demás es texto libre que se
  preserva.
  1. **El encabezado del hito es el único lugar con prosa:** por qué este hito
     primero, qué **no** entra y el contexto mínimo que la sesión no puede
     adivinar. Es opcional y se carga entero al arrancar.
  2. **Cada hoja es una línea:** `- [ ] tNN — título · check`. El `·` separa el
     título del check y el título no lo contiene. Si el título necesita un "y",
     son dos hojas.
  3. **El check es lo que se valida:** una línea que responde _hecho / no hecho_
     sin criterio subjetivo (un comando, un test, un resultado observable). Una
     hoja sin check no es una hoja: el harness la rechaza con un error.
  4. **El detalle técnico largo no va en la hoja:** vive en la sección
     `## Diseño` del hito (Fase 3), que se carga entera una vez por sesión. Un
     detalle indentado debajo de la hoja es formato viejo: se lee, pero emite un
     warning de migración.

- **Por qué una línea:** de los criterios de atomicidad —un solo resultado
  verificable, un solo motivo para tocarse, un check concreto, caber en una
  pasada, un review y un commit— todos menos el check son consecuencias. Una
  hoja cuyo check entra en un renglón ya no puede producir dos commits ni saltar
  entre módulos sin relación. Por eso el criterio se escribe, no se enumera: si
  el check no entra en un renglón, la hoja no está lista.

- **Ejecución y cierre:** Solo las hojas se implementan y un hito se cierra
  cuando todas las suyas están completas. Cada hoja mantiene su estado visible
  (`pendiente` / `completado`) y se trabaja sin releer el PRD: alcanza con la
  hoja, su check, el encabezado del hito y la Nota de Diseño.

- **Puerta de validación:** Al validar la WBS (Fase 2) cada hoja cuyo check no
  entre en un renglón se **parte antes de aprobar**, no después. En ejecución la
  regla se sostiene igual: si al trabajar una hoja aparece un segundo resultado
  verificable, no se agranda la hoja en caliente — se propone partirla o agregar
  la nueva hoja como cambio menor, y el trabajo en curso se cierra con lo que ya
  estaba definido.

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
- **Salida:** Una **Nota de Diseño del Hito** breve y persistida (como archivo o sección asociada al hito), que sirve como contrato técnico para la Fase 4. Es también donde vive el detalle técnico largo que la hoja no carga: reglas, contratos, contratos de datos y riesgos. `/pair:design save <nota>` la guarda y la commitea con la WBS del hito.

---

### Fase 4: Implementación

- **Sesión:** Nueva conversación limpia por unidad de trabajo: el hito entero (`sesion=por_hito`, por defecto) o una sola hoja (`sesion=por_tarea`). Si la ventana de contexto se llena durante un hito extenso, el usuario puede abrir una sesión nueva y continuar exactamente donde cortó sin perder contexto.

#### Protocolo interno de una sesión de implementación

1. **Arranque de sesión:**
   - La IA carga únicamente el **hito actual de la WBS**: su encabezado, las hojas como índice de una línea (ID, título, check y estado), la **Nota de Diseño del Hito** (si existe) y la configuración activa de Pair (junto con el `AGENTS.md` / _skills_ del proyecto). El resto se consulta bajo demanda con `/pair:task tNN`.
   - **El arranque contesta qué se hace hoy.** Qué contesta depende de `sesion`:
     - Con `sesion=por_hito`, una línea con la hoja en curso y su check, y se detiene: no explica el mecanismo de la hoja, no propone un plan ni adelanta pasos. La Nota de Diseño del Hito es la guía y la IA ejecuta. El humano trabaja y pregunta; ahí empieza la sesión de verdad.
     - Con `sesion=por_tarea`, anuncia la hoja en curso en una línea y **propone el plan de tarea** como esqueleto (ver abajo). La propuesta de plan es implícita en `/pair:start`: el pedido es el arranque mismo. Después de ese anuncio nada avanza sin que el paso en curso cierre y quede validado.
   - El arranque **no construye diseño porque sí** en ningún modo: `/pair:design` sigue necesitando pedido explícito también en `por_tarea`. Lo único implícito es el plan de tarea, que se co-crea con el humano y nunca se le impone.
   - El arranque **no repite las reglas del protocolo**: viven en la _skill_ de Pair, que Pi carga en cada comando `/pair:*`. Duplicarlas en la hidratación convertía el arranque en un muro de texto que el humano tenía que leer dos veces.
   - El PRD **no** se carga por defecto; solo se consulta bajo demanda ante dudas de negocio o alcance.
   - Con `sesion=por_tarea`, la hidratación incluye además **la hoja de esta sesión** (ID, título y su check) y la sesión termina al cerrarla: la hoja siguiente va en una conversación nueva. Con `sesion=por_hito`, la conversación recorre todas las hojas del hito.

2. **Plan de tarea (`sesion=por_tarea`):**
   - Además de la línea de qué se hace hoy, el arranque propone el plan como **esqueleto**: los pasos en orden, solo con sus títulos, y el primero desarrollado como formulario (pregunta + opciones —única o múltiple— con una recomendada + lugar para respuesta libre).
   - **Se avanza de a un paso:** no se adelanta ni se propone el siguiente hasta que el actual esté cerrado y validado. Cerrar una decisión redacta el paso siguiente y puede abrir sub-preguntas dentro del paso: el formulario es recursivo. El orden de los pasos y el check de la hoja no cambian durante la sesión.
   - **Qué describe un paso:** comportamiento esperado en palabras, resultado observable; nunca dicta ni entrega código. En `por_tarea` el código lo escribe el humano y, con `implementador=ia`, lo escribe la IA al ejecutar la hoja, no en el plan. Las decisiones de diseño sí pasan por el formulario (por ejemplo, cómo representar un dato), con opciones recomendadas.
   - **La Nota de Diseño es el contrato:** si la opción elegida contradice el `## Diseño` del hito, no se la ofrece como válida o se la cuestiona. El formulario no reescribe la Nota de Diseño por su cuenta.
   - **El plan no se persiste:** vive y muere con la conversación, no se escribe en `.pair/` ni en ningún otro lado. Si la sesión se pierde, la rehidratación es un `/pair:start` nuevo que vuelve a derivar el plan desde el check de la hoja, la Nota de Diseño y el código ya escrito. No hay comando nuevo para esto.
   - **Mecánica compartida con la Fase 3:** pregunta + opciones (única o múltiple) con una recomendada + respuesta libre, y sub-preguntas que encadenan desde la elegida. La única diferencia con la conversación de diseño del hito es la persistencia: el diseño del hito termina escrito como Nota de Diseño; el plan de tarea no se escribe nunca.
   - **Hoja que no está lista:** si al proponer el plan falta una decisión que no está en el check de la hoja ni en la Nota de Diseño, no se rechaza la hoja: esa decisión se incluye como paso 1 del plan ("primero cerramos esto, juntos"). Partir la hoja por cambio menor queda solo para cuando cambia el alcance (ver Gestión de Cambios).

3. **Ejecución por nodo hoja (micro-loop):**
   - **Modo `humano` (por defecto):** El humano implementa la tarea siguiendo el diseño acordado. La IA opera en modo **navegador** (responde dudas, busca referencias, actúa de _sparring_) y tiene **prohibido modificar código** sin permiso explícito. Con `sesion=por_tarea` y un plan de tarea activo, la IA además **guía la sesión paso a paso**: de a un paso, sin adelantar el siguiente, con la misma prohibición de tocar código sin permiso explícito. Con `sesion=por_hito` la IA sigue operando solo como navegador. El humano puede delegar tareas puntuales a la IA si lo desea.
   - **Modo `ia`:** La IA implementa exclusivamente el nodo hoja en curso respetando la Nota de Diseño del Hito.

4. **Review cruzado (puerta de calidad):**
   - **Si implementó el humano → revisa la IA:** Verifica lógica, posibles bugs, compilación sin errores ni _warnings_, cumplimiento exacto de la tarea y **adherencia a la Nota de Diseño del Hito** cuando existe (si no hay nota, el alcance es la hoja de la WBS).
     - _Regla anti-fricción:_ La IA no reabre debates de diseño ya resueltos en la Fase 3. Si detecta una posible mejora de diseño nueva, la menciona como observación menor sin frenar la tarea ni cambiar el contrato en caliente (salvo que exista un bloqueo técnico real).
     - Si encuentra errores reales, reporta qué corregir y vuelven a iterar (sin editar código salvo autorización).
   - **Si implementó la IA → revisa el humano:** Inspecciona el cambio acotado y aprueba o solicita ajustes.

5. **Cierre de tarea:**
   - Aprobado el review, se marca el nodo hoja como completado en la WBS.
   - Si `frecuencia_commit == por_tarea`, se ejecutan los commits según el `modo_commit` configurado: primero el del trabajo y después el de los documentos (PRD y WBS).
   - Si `frecuencia_push == por_tarea`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.

6. **Cierre de hito:**
   - Al completar todos los nodos hoja del hito, se realiza una verificación rápida de integración del conjunto.
   - Si `frecuencia_commit == por_hito`, se ejecutan los commits según el `modo_commit` configurado (trabajo y, aparte, documentos).
   - Si `frecuencia_push == por_hito`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.
   - Se cierra la sesión. El hito siguiente se desglosa primero con `/pair:wbs` en una sesión nueva (Fase 2) y después arranca su Fase 4; si tiene decisiones técnicas abiertas, pasa antes por la Fase 3.

---

## 4. Gestión de Cambios (WBS Viva)

La WBS no es un documento estático; evoluciona junto con el proyecto mediante dos vías según el impacto del cambio:

### Cambios menores (en caliente)

- **Cuándo aplica:** Durante la Fase 3 o la Fase 4 surge la necesidad de agregar una tarea atómica no prevista (un test adicional, un _helper_, un ajuste menor) dentro del alcance del hito actual.
- **Procedimiento:** Cualquiera de las dos partes propone la nueva hoja, la otra valida y se agrega a la WBS con su check (`/pair:change menor "Título" :: check`); el detalle técnico va a la Nota de Diseño del Hito si corresponde. Se continúa en la misma sesión.
- **Límite:** La hoja agregada cumple la misma regla que las de la Fase 2: un título y un check que entre en un renglón. Si el ajuste no cabe en una sola hoja, se proponen varias hojas separadas; si además cambia el alcance, es un cambio mayor.

### Cambios mayores (cambio de alcance)

- **Cuándo aplica:** Se desea incorporar una nueva _feature_, una integración nueva o modificar el alcance definido originalmente.
- **Procedimiento:** No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:
  1. Se actualiza el **PRD** con la ampliación o modificación de alcance.
  2. En una sesión limpia, se agregan los **nuevos hitos** correspondientes a la **WBS**.
  3. Se retoma el ciclo por hito (Fases 3 y 4) siguiendo el protocolo habitual.

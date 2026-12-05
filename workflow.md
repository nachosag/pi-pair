# Pair — Especificación del Flujo de Trabajo

**Pair** es un protocolo de desarrollo de software asistido por IA diseñado para mantener al humano y al agente trabajando en sincronía, evitando la pérdida de control, la sobreingeniería y las revisiones masivas de código.

---

## 1. Principios Fundamentales

- **Puro protocolo:** Pair define únicamente el proceso de trabajo. No impone principios de ingeniería (como YAGNI, KISS o estilos de código) ni plantillas rígidas; esos aspectos se delegan al ecosistema del usuario (`AGENTS.md`, _skills_ o convenciones propias).
- **Simetría Autor / Revisor:** Ningún artefacto (PRD, WBS, diseño de hito o código) avanza sin doble filtro. Quien no escribe, valida.
- **Control explícito sobre el código:** Por defecto, el humano es el implementador principal. La IA nunca modifica código sin permiso explícito (a menos que se configure como implementadora).
- **Sesiones aisladas y _stateless_:** Cada fase y cada hito se ejecutan en una sesión nueva para evitar la degradación del contexto. La WBS y la Nota de Diseño del Hito actúan como estado persistente, permitiendo migrar a una sesión nueva en cualquier momento sin perder decisiones ni progreso. La excepción son los pasos de la hoja derivados del diseño en la Fase 4: no se persisten y cada arranque los vuelve a derivar (ver Fase 4).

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
| **`sesion`**            | `por_hito` / `por_tarea`  | `por_hito`  | Define la unidad de sesión de Fase 4 —hito u hoja— y la granularidad del diseño de Fase 3: el hito o la hoja en curso.                    |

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

### Combos recomendados

`/pair:config` acepta dos atajos que fijan cuatro claves juntas:

- **`combo=humano`**: `implementador=humano`, `frecuencia_commit=por_tarea`,
  `frecuencia_push=por_tarea`, `sesion=por_tarea`.
- **`combo=ia`**: `implementador=ia`, `frecuencia_commit=por_hito`,
  `frecuencia_push=por_hito`, `sesion=por_hito`.

El combo se expande en el lugar donde aparece en la línea de comandos y el
orden manda: una clave posterior lo pisa, y un combo posterior pisa las claves
ya seteadas. `modo_commit` y `modo_push` no se tocan. Los combos son
**recomendaciones, no ataduras**: son un punto de partida y cada clave se puede
personalizar después. `combo` es azúcar de línea de comandos, no una clave de
`.pair/config.json`: un `config.json` con `combo` se rechaza como clave
desconocida.

### Entrada por lenguaje natural

El protocolo se entra hablando, no solo con comandos. Cada fase tiene su
_skill_ —`pair-prd`, `pair-wbs`, `pair-design` y `pair-start`— y una skill
router, `pair`, que resuelve la fase mirando el estado de `.pair/` en vez de
preguntar. Las skills invocan el comando de su fase y siguen su salida: leer
`.pair/`, validar, hidratar y commitear siguen viviendo en el código, que es la
única fuente de verdad. El review no gana fase ni skill propia: vive dentro de
la Fase 4.

| Si el humano dice…                                       | Entra en |
| :------------------------------------------------------- | :------- |
| "quiero hacer el PRD", "definir qué construimos"         | Fase 1   |
| "desglosar el hito", "qué tareas hay en este hito"       | Fase 2   |
| "quiero hacer el diseño", "diseñar esto antes de codear" | Fase 3   |
| "qué tengo que hacer hoy", "arranco"                     | Fase 4   |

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
- **Cierre de fase:** `/pair:wbs save` valida y commitea la WBS. Valida **solo estructura**: IDs únicos, títulos que digan qué hay que hacer y ninguna hoja con detalle indentado de formato viejo. Se niega si algo de eso está roto: una WBS inválida no se guarda. El check de cada hoja no se valida acá: vive en el diseño (Fase 3).
- **Desglose incremental (_rolling wave_):** La WBS no se genera de una. En cada pasada se desglosa el **próximo hito** con sus tareas atómicas; el horizonte grueso del proyecto vive en el PRD, no en la WBS. `/pair:wbs` desglosa un hito y `/pair:wbs 3` pide una ventana de tres. Un hito no tiene archivo en `.pair/wbs/` hasta que se lo desglosa: nada de cascarones vacíos que envejecen y mienten sobre el plan.
- **Tres preguntas, tres lugares, ninguno repetido:**
  1. **¿Qué hay que hacer?** → el título de la hoja. Imperativo, concreto, un
     solo resultado (`Reject rotation if it collides`, no `Rotación`). Si el
     título necesita un "y", son dos hojas. `/pair:wbs save` rechaza un título
     que no diga qué hacer.
  2. **¿Cómo sabemos que está hecho?** → una línea `Check:` dentro del bloque de
     diseño de la hoja (Fase 3): objetiva, responde _hecho / no hecho_ sin
     criterio subjetivo (un comando, un test, un resultado observable).
  3. **¿Cómo se hace?** → el resto de ese bloque de diseño: contratos, casos
     borde y fronteras. Texto libre.

- **Envoltura mínima de la WBS:** Un archivo por hito en `.pair/wbs/`
  (`hito-NN.md`) más un índice. Los headings y la etiqueta `Check:` son las
  partes fijas de las que cuelgan los comandos; todo lo demás es texto libre que
  se preserva. La plantilla es esta:

  ```markdown
  ## Hito N — nombre

  <prosa opcional: por qué este hito primero, qué NO entra, contexto mínimo>

  - [ ] tNN — título
  - [ ] tNN — título

  ## Diseño

  ### tNN — título

  Check: <una línea: comando, test o resultado observable>

  <detalle técnico libre: contratos, casos borde, fronteras>
  ```

  1. **El encabezado del hito es el único lugar con prosa:** por qué este hito
     primero, qué **no** entra y el contexto mínimo que la sesión no puede
     adivinar. Es opcional y se carga entero al arrancar.
  2. **Cada hoja es una línea:** `- [ ] tNN — título`, nada más. El título dice
     qué hay que hacer y no lleva check ni detalle.
  3. **El detalle técnico largo no va en la hoja:** vive en la sección
     `## Diseño` del hito (Fase 3), en el bloque `### tNN` de su hoja, que se
     carga entero cuando esa hoja es la actual. Un detalle indentado debajo de
     la hoja es formato viejo: se lee, pero emite un warning de migración.
  4. **`## Diseño` es solo bloques por hoja:** la sección contiene bloques
     `### tNN — título` y nada más. El contexto compartido del hito —por qué
     este hito, qué **no** entra, el contexto mínimo— va en la prosa del
     encabezado, que es el único lugar donde se lee entero al arrancar. Un
     párrafo suelto bajo `## Diseño`, fuera de todo bloque `### tNN`, no lo
     carga `/pair:start` en ningún modo: el harness avisa cuando lo encuentra.

- **Por qué el título manda:** de los criterios de atomicidad —un solo resultado
  verificable, un solo motivo para tocarse, un check concreto, caber en una
  pasada, un review y un commit— todos menos el check son consecuencias. El
  check se escribe una sola vez, en el bloque de diseño de la hoja, y es el
  criterio que cierra el debate: si no entra en un renglón, la hoja no está
  lista. El título, en cambio, dice qué hay que hacer; si no alcanza para
  nombrar un solo resultado, es señal de que eran dos hojas.

- **Ejecución y cierre:** Solo las hojas se implementan y un hito se cierra
  cuando todas las suyas están completas. Cada hoja mantiene su estado visible
  (`pendiente` / `completado`) y se trabaja sin releer el PRD: alcanza con la
  hoja, su bloque de diseño y el encabezado del hito. La puerta de atomicidad
  —el `Check:` que entra en un renglón— se valida al guardar el diseño
  (Fase 3), no acá.

---

### Ciclo por Hito (Fases 3 y 4)

A partir de la WBS, el desarrollo avanza en un **loop por hito** que se repite hasta que no quedan nodos hoja pendientes. Cada hito pasa siempre por una sesión de diseño técnico (Fase 3) —el hito entero o hoja por hoja, según `sesion`— y después por su sesión de implementación (Fase 4). Como la WBS es incremental, cerrar el último hito desglosado no termina el proyecto: se vuelve a la Fase 2 para desglosar el siguiente con `/pair:wbs`.

---

### Fase 3: Diseño Técnico (_Just-in-Time Design_)

- **Sesión:** Nueva conversación enfocada en el hito actual o en la hoja en curso, antes de escribir código de implementación. **La fase no es opcional:** ninguna hoja se trabaja ni se cierra sin diseño, y ningún hito arranca la Fase 4 sin su diseño completo.
- **Granularidad según `sesion`:** el artefacto es siempre el mismo —un bloque `### tNN — título` por hoja bajo `## Diseño` en el archivo del hito—; lo único que cambia es cuándo se escribe.
  - `sesion=por_hito` (por defecto): `/pair:design` diseña el hito entero de una vez, antes de la Fase 4.
  - `sesion=por_tarea`: `/pair:design` diseña solo la hoja en curso, justo antes de trabajarla. El contexto es la prosa del encabezado del hito en la WBS: no hay sesión de diseño a nivel hito.
- **Contexto de arranque:** La IA carga el **hito actual de la WBS** y el código existente que sea relevante. Del diseño entra el bloque `### tNN` de la hoja en la que se trabaja: con `por_hito` se recorre el hito hoja por hoja, con `por_tarea` hay una sola. El PRD solo se consulta bajo demanda.
- **Objetivo:** Resolver todas las decisiones técnicas y ambigüedades del hito _antes_ de programar, evitando interrupciones de diseño durante el _code review_.
- **Qué debe quedar cerrado (sin escribir implementación; como máximo firmas o tipos):**
  1. **El `Check:` de cada hoja:** una línea que responde _hecho / no hecho_ sin criterio subjetivo (un comando, un test, un resultado observable). Es lo que después se valida y lo que cierra la hoja.
  2. **Contratos y datos:** Interfaces, tipos, firmas de funciones y flujo de datos entre módulos.
  3. **Comportamiento y casos borde:** Manejo de errores, datos vacíos, estados inválidos y decisiones ante comportamientos alternativos.
  4. **Fronteras:** Qué archivos o módulos se crean o modifican y qué responsabilidad tiene cada uno.
- **Puerta de atomicidad (`/pair:design save`):** valida que cada hoja que se está diseñando tenga su bloque con un `Check:` que entre en un renglón. Si no entra, la hoja se **parte ahí mismo**, como cambio menor, antes de aprobar el diseño: con `por_hito`, todas las hojas en una pasada; con `por_tarea`, la hoja en curso. En ejecución la regla se sostiene igual: si al trabajar una hoja aparece un segundo resultado verificable, no se agranda la hoja en caliente — se propone partirla o agregar la nueva hoja como cambio menor, y el trabajo en curso se cierra con lo que ya estaba definido.
- **Sin fallback:** una hoja sin bloque de diseño con su `Check:` no se trabaja ni se cierra, y un hito no arranca la Fase 4 con el diseño incompleto: con `por_hito`, todas sus hojas diseñadas; con `por_tarea`, la hoja en curso.
- **Documentación y validación cruzada:** Sin templates fijos (surge de la conversación o de una _skill_). Uno propone el diseño y el otro lo desafía y valida.
- **Salida:** La **Nota de Diseño del Hito**, persistida en la sección `## Diseño` del archivo del hito, que sirve como contrato técnico para la Fase 4. Es también donde vive el detalle técnico largo que la hoja no carga: reglas, contratos de datos y riesgos. `/pair:design save` la guarda y la commitea con la WBS del hito. No hay `/pair:plan`: el diseño es un solo comando y los pasos de la hoja se derivan de él en la Fase 4.

---

### Fase 4: Implementación

- **Sesión:** Nueva conversación limpia por unidad de trabajo: el hito entero (`sesion=por_hito`, por defecto) o una sola hoja (`sesion=por_tarea`). Si la ventana de contexto se llena durante un hito extenso, el usuario puede abrir una sesión nueva y retomar con `/pair:start`: con `por_hito` la continuación es exacta desde el estado de la WBS; con `por_tarea` no hay continuación exacta, porque los pasos de la hoja no se persisten y el arranque los vuelve a derivar de su bloque de diseño (ver el punto 2).

#### Protocolo interno de una sesión de implementación

1. **Arranque de sesión:**
   - La IA hidrata la sesión según `sesion`:

     | `sesion`    | `/pair:start` carga                                                                                                                               | Bajo demanda                                                                  |
     | :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------- |
     | `por_hito`  | prosa del encabezado del hito + índice de hojas (una línea cada una: ID, título y estado) + el bloque `### tNN` de diseño de la **hoja en curso** | el bloque de la hoja siguiente cuando pasa a ser la actual (`/pair:task tNN`) |
     | `por_tarea` | la hoja en curso y su bloque `### tNN` de diseño                                                                                                  | nada más: la sesión es esa hoja                                               |

   - El diseño se carga siempre **por hoja**, en los dos modos. Lo que cambia con `sesion` es el alcance del índice —el hito entero o una sola hoja—, es decir, cuántas hojas recorre la conversación. Con `por_hito` el arranque **no** carga la sección `## Diseño` completa: los bloques de las demás hojas se piden cuando hacen falta.
   - Junto con eso entran la configuración activa de Pair y el `AGENTS.md` / _skills_ del proyecto. El resto se consulta bajo demanda con `/pair:task tNN`.
   - **El arranque contesta qué se hace hoy.** Qué contesta depende de `sesion`:
     - Con `sesion=por_hito`, una línea con la hoja en curso, y se detiene: no explica el mecanismo de la hoja, no propone un plan ni adelanta pasos. El bloque de diseño de esa hoja es la guía y la IA ejecuta. El humano trabaja y pregunta; ahí empieza la sesión de verdad.
     - Con `sesion=por_tarea`, anuncia la hoja en curso en una línea y **propone los pasos de la hoja** (ver el punto 2). La propuesta es implícita en `/pair:start`: el pedido es el arranque mismo.
   - El arranque **no construye diseño porque sí**: si falta el bloque de diseño de la hoja en curso o su `Check:`, no lo inventa — lo dice y pide `/pair:design` antes de seguir.
   - El arranque **no repite las reglas del protocolo**: viven en la _skill_ de Pair, que Pi carga en cada comando `/pair:*`. Duplicarlas en la hidratación convertía el arranque en un muro de texto que el humano tenía que leer dos veces.
   - El PRD **no** se carga por defecto; solo se consulta bajo demanda ante dudas de negocio o alcance.
   - Con `sesion=por_tarea`, la hidratación es exactamente **esa hoja y su bloque de diseño**: no hay índice del hito ni hojas vecinas, y la sesión termina al cerrarla —la hoja siguiente va en una conversación nueva—. Con `sesion=por_hito`, la conversación recorre todas las hojas del hito, una por vez, y el bloque de diseño de cada una entra cuando pasa a ser la actual.

2. **Pasos de la hoja (`sesion=por_tarea`):**
   - Son el esqueleto de pasos con el que se trabaja la hoja, derivados de su bloque de diseño, y se avanza **de a un paso**. Ese diseño es el contrato; el código lo escribe el humano o, con `implementador=ia`, la IA al ejecutar la hoja, pero nunca en los pasos.
   - **Los pasos no se persisten:** viven y mueren con la conversación y no son un artefacto de Pair. Si la sesión se pierde, un `/pair:start` nuevo los vuelve a derivar del `Check:` de la hoja, de su bloque de diseño y del código ya escrito: los pasos anteriores no se recuperan. Se derivan en cada arranque porque **envejecen apenas cambia el primer archivo**; el check y los contratos no.
   - **Las reglas detalladas viven en la skill de Pair (Fase 4)**, que es la fuente autoritativa: formulario del primer paso, formulario recursivo, qué describe un paso y qué hacer si el bloque de diseño no alcanza. Acá solo va el resumen.

3. **Ejecución por nodo hoja (micro-loop):**
   - **Modo `humano` (por defecto):** El humano implementa la tarea siguiendo el diseño acordado. La IA opera en modo **navegador** (responde dudas, busca referencias, actúa de _sparring_) y tiene **prohibido modificar código** sin permiso explícito. Con `sesion=por_tarea` y los pasos de la hoja ya propuestos, la IA además **guía la sesión paso a paso** (ver el punto 2), con la misma prohibición de tocar código sin permiso explícito. Con `sesion=por_hito` la IA sigue operando solo como navegador. El humano puede delegar tareas puntuales a la IA si lo desea.
   - **Modo `ia`:** La IA implementa exclusivamente el nodo hoja en curso respetando la Nota de Diseño del Hito.

4. **Review cruzado (puerta de calidad):**
   - **Si implementó el humano → revisa la IA:** Verifica lógica, posibles bugs, compilación sin errores ni _warnings_, cumplimiento exacto de la tarea y **adherencia al bloque de diseño de la hoja**. El resto del diseño del hito no se precarga: se consulta bajo demanda si la revisión lo necesita.
     - _Regla anti-fricción:_ La IA no reabre debates de diseño ya resueltos en la Fase 3. Si detecta una posible mejora de diseño nueva, la menciona como observación menor sin frenar la tarea ni cambiar el contrato en caliente (salvo que exista un bloqueo técnico real).
     - Si encuentra errores reales, reporta qué corregir y vuelven a iterar (sin editar código salvo autorización).
   - **Si implementó la IA → revisa el humano:** Inspecciona el cambio acotado y aprueba o solicita ajustes.

5. **Cierre de tarea:**
   - Aprobado el review y cumplido el `Check:` de la hoja, se marca el nodo hoja como completado en la WBS.
   - Si `frecuencia_commit == por_tarea`, se ejecutan los commits según el `modo_commit` configurado: primero el del trabajo y después el de los documentos (PRD y WBS).
   - Si `frecuencia_push == por_tarea`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.

6. **Cierre de hito:**
   - Al completar todos los nodos hoja del hito, se realiza una verificación rápida de integración del conjunto.
   - Si `frecuencia_commit == por_hito`, se ejecutan los commits según el `modo_commit` configurado (trabajo y, aparte, documentos).
   - Si `frecuencia_push == por_hito`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.
   - Se cierra la sesión. El hito siguiente se desglosa primero con `/pair:wbs` en una sesión nueva (Fase 2), pasa después por su Fase 3 (diseño, con la granularidad que fija `sesion`) y recién entonces arranca su Fase 4.

---

## 4. Gestión de Cambios (WBS Viva)

La WBS no es un documento estático; evoluciona junto con el proyecto mediante dos vías según el impacto del cambio:

### Cambios menores (en caliente)

- **Cuándo aplica:** Durante la Fase 3 o la Fase 4 surge la necesidad de agregar una tarea atómica no prevista (un test adicional, un _helper_, un ajuste menor) dentro del alcance del hito actual.
- **Procedimiento:** Cualquiera de las dos partes propone la nueva hoja, la otra valida y se agrega con `/pair:change menor "Título"`: el comando agrega la hoja a la WBS y le crea su bloque de diseño con un `Check:` pendiente. Se continúa en la misma sesión.
- **Límite:** El cambio no se cierra sin un `Check:` que entre en un renglón —el comando lo rechaza—. Si el ajuste no cabe en una sola hoja, se proponen varias hojas separadas; si además cambia el alcance, es un cambio mayor.

### Cambios mayores (cambio de alcance)

- **Cuándo aplica:** Se desea incorporar una nueva _feature_, una integración nueva o modificar el alcance definido originalmente.
- **Procedimiento:** No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:
  1. Se actualiza el **PRD** con la ampliación o modificación de alcance.
  2. En una sesión limpia, se agregan los **nuevos hitos** correspondientes a la **WBS**.
  3. Se retoma el ciclo por hito (Fases 3 y 4) siguiendo el protocolo habitual.

# Pair — Especificación del Flujo de Trabajo

**Pair** es un protocolo de desarrollo de software asistido por IA diseñado para simular a dos programadores trabajando simultáneamente sobre una misma tarea, colaborando continuamente para resolver un problema, escribir código, revisar decisiones y mejorar la calidad de la solución. Así evita la pérdida de control, la sobreingeniería y las revisiones masivas de código.

---

## 1. Principios Fundamentales

- **Puro protocolo:** Pair define únicamente el proceso de trabajo. No impone principios de ingeniería (como YAGNI, KISS o estilos de código) ni plantillas rígidas; esos aspectos se delegan al ecosistema del usuario (`AGENTS.md`, _skills_ o convenciones propias).
- **Simetría Autor / Revisor:** Ningún artefacto (PRD, WBS, diseño de hito o código) avanza sin doble filtro. Quien no escribe, valida.
- **El control está en el protocolo, no en las herramientas:** la IA conserva todas sus herramientas; nada se bloquea ni se desbloquea. Lo que impide que un artefacto avance solo son las puertas del protocolo: el diseño con su `Check:` cerrado antes de codear, el `Check:` cumplido antes de cerrar, el review cruzado y los commits, que solo hacen los comandos de cierre.
- **Quién implementa lo decide la conversación:** por defecto escribe el humano y la IA hace de _sparring_. Cuando el humano le delega la hoja —"implementá esta hoja"— la implementa la IA con todas sus herramientas y se la entrega para el review; la cierra el humano.
- **La IA no reemplaza el criterio:** usar agentes de IA hace a los programadores más productivos, pero su uso viene con un costo en nuestra capacidad crítica para resolver problemas. Pair no está para escribir más rápido: está para que esa capacidad no se atrofie.
- **Se aprende programando:** los juniors —o un senior inexperto en un área— se llevan de la mano en cualquier proyecto, y siguen aprendiendo. Uno aprende programando y aprendiendo a lidiar con la frustración. Desde que la IA está presente no se aprende de la misma forma, y los mejores años de estudiante fueron sin ella: el objetivo es recuperar eso.
- **Importa el cómo, no solo el qué:** los programadores tienen que estar cerca de cómo funcionan las cosas. El proyecto no es una caja negra: qué librerías se usaron, cómo se hace tal o cual cosa, por qué así y no de otra forma. Si hago un pozo en el patio de casa, el pozo es el objetivo, pero el vecino va a preguntar con qué herramientas lo hice y cómo lo hice: el valor de un proyecto no está solo en el qué, sino en el cómo, en el proceso.
- **Sesiones aisladas y _stateless_:** Cada fase y cada hito se ejecutan en una sesión nueva para evitar la degradación del contexto. La WBS y la Nota de Diseño del Hito actúan como estado persistente, permitiendo migrar a una sesión nueva en cualquier momento sin perder decisiones ni progreso. La excepción son los pasos de la hoja derivados del diseño en la Fase 4: no se persisten y cada arranque los vuelve a derivar (ver Fase 4).

---

## 2. Configuración

Pair se adapta a las preferencias del usuario mediante cinco parámetros configurables (a nivel global o por proyecto):

| Parámetro               | Opciones                  | Por defecto | Descripción                                                                                                                               |
| :---------------------- | :------------------------ | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| **`frecuencia_commit`** | `por_tarea` / `por_hito`  | `por_tarea` | Define en qué momento del ciclo se realiza el commit en el repositorio.                                                                   |
| **`modo_commit`**       | `auto` / `manual` / `off` | `auto`      | `auto`: la IA commitea automáticamente.<br>`manual`: la IA solicita permiso antes de commitear.<br>`off`: el humano gestiona los commits. |
| **`frecuencia_push`**   | `por_tarea` / `por_hito`  | `por_tarea` | En qué momento se pushea la rama; además, todo cierre que commitea pushea. Independiente de la frecuencia de commit.                      |
| **`modo_push`**         | `auto` / `manual` / `off` | `auto`      | `auto`: la IA pushea automáticamente.<br>`manual`: pide permiso antes de pushear.<br>`off`: el humano decide cuándo publicar.             |
| **`sesion`**            | `por_tarea` / `por_hito`  | `por_tarea` | Define la unidad de sesión de Fase 4 —hoja u hito— y la granularidad del diseño de Fase 3: la hoja en curso o el hito.                    |

No hay claves de "quién implementa" ni atajos de configuración: los commits y
pushes no son un modo aparte, viven dentro de los comandos de cierre, que es
donde el humano los ve y los aprueba. Un `.pair/config.json` viejo sigue
cargando: las claves que esta versión ya no usa se ignoran al leer, y lo que
falte toma el default actual. En la línea de comandos, en cambio, una clave
desconocida se rechaza con la lista de válidas.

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
| "implementá esta hoja", "delegá esta hoja", "la hago yo" | Fase 4   |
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
  - `sesion=por_tarea` (por defecto): `/pair:design` diseña solo la hoja en curso, justo antes de trabajarla. El contexto es la prosa del encabezado del hito en la WBS: no hay sesión de diseño a nivel hito.
  - `sesion=por_hito`: `/pair:design` diseña el hito entero de una vez, antes de la Fase 4.
- **Contexto de arranque:** La IA carga el **hito actual de la WBS** y el código existente que sea relevante. Del diseño entra el bloque `### tNN` de la hoja en la que se trabaja: con `por_hito` se recorre el hito hoja por hoja, con `por_tarea` hay una sola. El PRD solo se consulta bajo demanda.
- **Objetivo:** Resolver todas las decisiones técnicas y ambigüedades del hito _antes_ de programar, evitando interrupciones de diseño durante el _code review_. Esa regla es la del enfoque **calidad**; con **aprender** el diseño es el primero que funciona, y el diseño lo dice (ver el enfoque, más abajo).
- **Enfoque: aprender o calidad.** Hay dos formas de encarar un diseño y **no conviven en la misma unidad de diseño: chocan**. El humano elige una a conciencia y escribe la elección, el motivo y qué gana y qué pierde en la unidad de diseño que fija `sesion` (ver la granularidad, abajo). Solo prosa: no hay etiqueta `Enfoque:` ni campo que validar.
  - **Aprender:** hacer las cosas como sea que salgan. Quizás no es la mejor solución, pero uno aprende de los errores y está dispuesto a corregirlos en el futuro, aunque cueste horas de refactorización. El diseño es el primero que funciona y así queda escrito, junto con lo que ya se sabe que va a doler después.
  - **Calidad:** investigar el mejor diseño existente para resolver el problema. Se gana la mejor solución y se pierde el contexto de qué está mal con los otros diseños y por qué este es el mejor, o uno de los mejores.
  - Ejemplo: el estado del tablero de ajedrez se puede guardar en una matriz, aunque no sea la mejor opción, o representando cada pieza con 64 bits. Con **calidad** se llega a los 64 bits sabiendo por qué la matriz no alcanza; con **aprender** se llega a la matriz y el refactor después enseña lo que la investigación habría contado antes. ¿Cómo iba uno a saber que el mejor diseño era ese y no el otro? Con **aprender** no lo sabe: lo paga.
  - **Granularidad según `sesion`:** con `sesion=por_hito` el enfoque se elige una vez por hito, al diseñarlo, y va en la prosa del encabezado del hito —el único lugar con prosa y lo único que el arranque carga entero en ese modo—. Con `sesion=por_tarea` se elige por hoja en esta fase y va en el bloque `### tNN` de esa hoja. `/pair:design save` no lo valida: es prosa, como el resto del bloque.
- **Qué debe quedar cerrado (sin escribir implementación; como máximo firmas o tipos):**
  1. **El `Check:` de cada hoja:** una línea que responde _hecho / no hecho_ sin criterio subjetivo (un comando, un test, un resultado observable). Es lo que después se valida y lo que cierra la hoja.
  2. **Contratos y datos:** Interfaces, tipos, firmas de funciones y flujo de datos entre módulos.
  3. **Comportamiento y casos borde:** Manejo de errores, datos vacíos, estados inválidos y decisiones ante comportamientos alternativos.
  4. **Fronteras:** Qué archivos o módulos se crean o modifican y qué responsabilidad tiene cada uno.
  5. **Herramientas:** Qué librerías o mecanismos se usan y por qué esos y no otros. Texto libre dentro del bloque de diseño, sin etiqueta fija; una decisión de stack a nivel hito vive en la prosa del encabezado. Y ninguna librería es magia: cuando el humano pregunta cómo hace X una librería, la referencia es el código real —el _sparring_ abre el paquete en `node_modules` o el archivo del repo y lo lee con el humano—, no la documentación sola.
- **Puerta de atomicidad (`/pair:design save`):** valida que cada hoja que se está diseñando tenga su bloque con un `Check:` que entre en un renglón. Si no entra, la hoja se **parte ahí mismo**, antes de aprobar el diseño: con `por_hito`, todas las hojas en una pasada; con `por_tarea`, la hoja en curso. Partirla es agregar la hoja nueva con `/pair:wbs add <título>` y diseñarla. En ejecución la regla se sostiene igual: si al trabajar una hoja aparece un segundo resultado verificable, no se agranda la hoja en caliente — se agrega la hoja nueva y el trabajo en curso se cierra con lo que ya estaba definido.
- **Sin fallback:** una hoja sin bloque de diseño con su `Check:` no se trabaja ni se cierra, y un hito no arranca la Fase 4 con el diseño incompleto: con `por_hito`, todas sus hojas diseñadas; con `por_tarea`, la hoja en curso.
- **Documentación y validación cruzada:** Sin templates fijos (surge de la conversación o de una _skill_).
  - **Por defecto propone el humano y la IA pregunta.** La IA no abre con un diseño: abre con preguntas sobre lo que el humano ya sabe que quiere —qué tiene en la cabeza, qué probó, qué le importa de esta unidad—. Ante un hueco ofrece el terreno, no la solución: las opciones conocidas, qué gana y qué pierde cada una, y qué pregunta diría cuál sirve. Elige el humano, y la elección y su motivo se escriben donde los pone `sesion`. Si no conoce el dominio, la IA le enseña el terreno antes de pedirle que elija —confiar en la IA sin perder el porqué—. Si pide el diseño («diseñalo vos»), la IA lo diseña y se lo entrega con el porqué —por qué ese y no los otros—, como una hoja delegada.
  - **Las preguntas «¿forma A o forma B?» son de esta fase:** en la Fase 4 ya están respondidas en el bloque, y si aparecen ahí, faltó diseño.
  - En esa validación entra el enfoque: si el humano no dijo con cuál encara la unidad de diseño, el _sparring_ lo pregunta antes de discutir la solución —la elección es del humano, y va escrita con su motivo y su costo—.
- **Salida:** La **Nota de Diseño del Hito**, persistida en la sección `## Diseño` del archivo del hito, que sirve como contrato técnico para la Fase 4. Es también donde vive el detalle técnico largo que la hoja no carga: reglas, contratos de datos y riesgos. `/pair:design save` la guarda y la commitea con la WBS del hito. No hay `/pair:plan`: el diseño es un solo comando y los pasos de la hoja se derivan de él en la Fase 4.

---

### Fase 4: Implementación

- **Sesión:** Nueva conversación limpia por unidad de trabajo: una sola hoja (`sesion=por_tarea`, por defecto) o el hito entero (`sesion=por_hito`). Si la ventana de contexto se llena durante un hito extenso, el usuario puede abrir una sesión nueva y retomar con `/pair:start`: con `por_hito` la continuación es exacta desde el estado de la WBS; con `por_tarea` no hay continuación exacta, porque los pasos de la hoja no se persisten y el arranque los vuelve a derivar de su bloque de diseño (ver el punto 2).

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
   - Son el esqueleto de pasos con el que se trabaja la hoja, derivados de su bloque de diseño, y se avanza **de a un paso**. Ese diseño es el contrato; el código lo escribe el humano o, cuando le delega la hoja, la IA, pero nunca en los pasos.
   - **Los pasos no se persisten:** viven y mueren con la conversación y no son un artefacto de Pair. Si la sesión se pierde, un `/pair:start` nuevo los vuelve a derivar del `Check:` de la hoja, de su bloque de diseño y del código ya escrito: los pasos anteriores no se recuperan. Se derivan en cada arranque porque **envejecen apenas cambia el primer archivo**; el check y los contratos no.
   - **Las reglas detalladas viven en la skill de Pair (Fase 4)**, que es la fuente autoritativa: formulario del primer paso, formulario recursivo, qué describe un paso y qué hacer si el bloque de diseño no alcanza. Acá solo va el resumen.

3. **Ejecución por nodo hoja (micro-loop):**
   - **Por defecto implementa el humano:** sigue el diseño acordado y la IA hace de _sparring_ —responde dudas, busca referencias y desafía decisiones— sin tocar código hasta que se lo pidan. Con `sesion=por_tarea` además **guía la sesión paso a paso** (ver el punto 2).
   - **La ayuda sube de a un escalón:** hay cinco niveles —una pregunta que reencuadra el problema, una pista conceptual, una referencia (documentación, un archivo del repo, el código de la librería), una firma o pseudocódigo, y el código—. El _sparring_ entra por el más bajo y sube solo cuando el humano se lo pide. Si lo ve trabado le ofrece una pista, y si pide la solución se la da: no es una regla ni una puerta, no hay ceremonia. Las reglas detalladas viven en la _skill_ de Pair, no en la hidratación.
   - **La delegación es conversación, no configuración:** cuando el humano le pide la hoja —"implementá esta hoja", "delegá esta hoja", "la programás vos"— la IA la implementa con todas sus herramientas, respetando el bloque de diseño de esa hoja y sin salirse del hito. No hay comando que armar ni permiso que abrir, y vale igual con `por_hito` y con `por_tarea`. Terminada la hoja no la cierra: se la entrega al humano para el review, explicada en tres líneas —qué hizo y cómo funciona—. Si dice "la hago yo", vuelve al asiento del sparring.
   - **El alcance lo fija la hoja:** quien implementa no agranda la hoja en caliente. Un segundo resultado verificable se agrega como hoja nueva (`/pair:wbs add <título>`, ver la sección 4) y la hoja en curso se cierra con lo que ya estaba diseñado.

4. **Review cruzado (puerta de calidad):** revisa quien no implementó; el harness no trackea quién escribió cada hoja, así que la regla la sostiene el protocolo.
   - **Si implementó el humano → revisa la IA:** Verifica lógica, posibles bugs, compilación sin errores ni _warnings_, cumplimiento exacto de la tarea y **adherencia al bloque de diseño de la hoja**. El resto del diseño del hito no se precarga: se consulta bajo demanda si la revisión lo necesita.
     - _Regla anti-fricción:_ La IA no reabre debates de diseño ya resueltos en la Fase 3. Si detecta una posible mejora de diseño nueva, la menciona como observación menor sin frenar la tarea ni cambiar el contrato en caliente (salvo que exista un bloqueo técnico real).
     - Si encuentra errores reales, reporta qué corregir y por qué, para que el humano lo arregle y entienda el arreglo, y vuelven a iterar (sin editar código salvo autorización).
   - **Si implementó la IA → revisa el humano:** Inspecciona el cambio acotado y aprueba o solicita ajustes. Que la IA haya implementado la hoja no la exime del review del otro: es la contraparte de la delegación.

5. **Cierre de hoja (`/pair:done`):** hay un solo comando de cierre.
   - Aprobado el review y cumplido el `Check:` de la hoja, se marca el nodo hoja como completado en la WBS. Una hoja sin su bloque de diseño con `Check:` no se cierra: el comando se niega y pide `/pair:design`.
   - Si `frecuencia_commit == por_tarea`, se ejecutan los commits según el `modo_commit` configurado: primero el del trabajo y después el de los documentos (PRD y WBS).
   - Si `frecuencia_push == por_tarea`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.

6. **Cierre de hito, en el mismo comando:** `/pair:done` sobre la última hoja pendiente cierra el hito.
   - Hace la verificación rápida de integración del conjunto y lo informa en la sesión.
   - Si `frecuencia_commit == por_hito`, se ejecutan los commits según el `modo_commit` configurado (trabajo y, aparte, documentos).
   - Si `frecuencia_push == por_hito`, la rama se pushea según el `modo_push` configurado; además, se pushea siempre que este cierre haya commiteado.
   - No hay un segundo comando de cierre de hito: nunca hace falta. Se cierra la sesión. El hito siguiente se desglosa primero con `/pair:wbs` en una sesión nueva (Fase 2), pasa después por su Fase 3 (diseño, con la granularidad que fija `sesion`) y recién entonces arranca su Fase 4.

---

## 4. Gestión de Cambios (WBS Viva)

La WBS no es un documento estático; evoluciona junto con el proyecto. La gestión
de cambios **no tiene comando propio**: se pide hablando y la ejecuta la fase que
corresponde.

- **Agregar una hoja al hito en curso:** "agregá una hoja al hito", "esto no
  entra en la hoja", o un segundo resultado verificable que aparece en la Fase 3
  o en la Fase 4. El contrato es fijo: `/pair:wbs add <título>` agrega la hoja a
  la WBS y le crea su bloque `### tNN` en `## Diseño` con el `Check:` pendiente.
  El cambio **no queda cerrado** hasta guardar un `Check:` de un renglón con
  `/pair:design save`. Si el ajuste no cabe en una sola hoja, se proponen varias
  hojas separadas.
- **Cambiar el diseño de una hoja:** "quiero que esto se haga distinto", "no me
  gusta el diseño de esta hoja". Vuelve a la Fase 3: se reescribe el bloque
  `### tNN` de esa hoja y se valida con `/pair:design save`, que vuelve a pasar
  la puerta de atomicidad. Sin `save` el cambio no existe para la Fase 4;
  reabrir una hoja ya implementada es válido si el humano lo pide.
- **Cambio de alcance (feature nueva):** "quiero una nueva feature", una
  integración nueva o un alcance que se modifica. No se fuerza dentro de la
  sesión de implementación actual: se itera el alcance en la Fase 1
  (`/pair:prd`) y después baja a hojas nuevas en la Fase 2 (`/pair:wbs`), en
  sesiones nuevas. Recién entonces se retoma el ciclo por hito (Fases 3 y 4).
- **Rehacer una fase:** "no me gusta el PRD", "no me gusta la WBS, hagámoslo de
  nuevo". Se rehace esa fase con `/pair:prd` o `/pair:wbs` en una sesión nueva;
  lo anterior no se parchea a mano.

En los cuatro casos decide el humano y valida la otra parte: la simetría
autor/revisor no se saltea porque el cambio venga en caliente.

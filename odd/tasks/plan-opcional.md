# Pair: el plan reemplaza al diseño, es opcional y le sirve al humano

La Fase 3 deja de ser un contrato técnico obligatorio. Pasa a ser `/pair:plan`:
una conversación de ideas con pro y contra, donde el humano elige una y las
subideas se anotan como decisiones. Solo se guarda la idea elegida, su motivo,
sus decisiones y una `Verificación:` confirmada por el humano. El resto del
protocolo se renombra al español: `/pair:arrancar`, `/pair:revisar`, `/pair:listo`.

## Specs

- **S1** — «quizas el diseño tiene que pasar a llamrse 'brainstorm' (o de otra forma, no sé), es decir, una lluvia de ideas de cómo encarar el problema. cada idea con su pro y contra. De esta forma logramos que tanto el humano/IA sigan una idea y no un contrato. Dejamos que tanto la IA como el humano se expresen al escribir el código.»
- **S2** — «en realidad, la IA debería recomendar cada idea. La idea A está buena porque facilita mucho la parte de girar la pieza. La idea B no la entiendo. La idea C es sencilla de implementar pero implica hardcodear código.» — cada idea central lleva su pro y su contra; no hay una idea marcada como «recomendada». El juicio del humano sobre la elegida es el `Motivo:`.
- **S3** — «Lo unico que no me gustó es que se guarden todas las opciones en la seccion de ## Diseño cuando tiene sentido guardar aquella opcion que fue elegida. Incluso, el usuario podría seguir indagando en dicha opcion elegida, eligiendo otras ideas y eso podría seguir anotandose para la siguiente etapa.» — se persiste solo la idea elegida; las subideas se anotan como `decisión + motivo`, una línea cada una, solo cuando fueron decididas. Una subidea que pide un segundo resultado verificable es otra hoja (`/pair:wbs add`), no una decisión.
- **S4** — «creo que toda esa nueva seccion de brainstorming elimina por completo a la fase de diseño. El brainstorming tiene sentido que sea opcional, solo le sirve al humano.» — el plan es opcional; la verificación no.
- **S5** — «/plan --> se carga la tarea o el hito y comienza la etapa de brainstorming, se ofrecen **ideas centrales** y el usuario elige una. [...] Todo esto es opcional, se da en una sesion nueva, o por lo menos tiene sentido que así se haga, y se anotan las decisiones del usuario.» — el comando es `/pair:plan` (+ `/pair:plan guardar`), en sesión nueva.
- **S6** — «/start --> se carga el contexto de la tarea/hito, las decisiones tomadas y comienza la etapa de implementacion, se sigue la idea central elegida y sus subideas.» — `/pair:arrancar` carga idea, motivo, decisiones y verificación de la hoja en curso.
- **S7** — «el plan solo le sirve al usuario, si yo quisiera delegarle una tarea o hito a la IA directamente haría /start y en el siguiente mensaje le diría "encargate vos" para delegarle» — sin plan, la IA propone la `Verificación:` en una línea, el humano la confirma o la corrige, y recién entonces implementa. Sin idea ni motivo.
- **S8** — «Hasta ahora se me ocurren dos tipos de check: 1. el visual: se verifica viendo la interfaz. Para eso habría que declarar paso a paso cómo verificar la tarea. Por ejemplo: primero apretá X y andá hasta W y cliqueá en Z y tendrías que ver Y. 2. el que es puro código: se verifica con tests. Para eso habría que declarar qué tests se van a hacer y qué van a verificar. La idea no es hacer 100 tests boludos, sino invitar a hacer los mas significativos para la tarea.»
- **S9** — «cambiemos check a verificacion. Basta de combinar ingles y español. Dejemoslo en español a todo lo que podamos.» — la etiqueta es `Verificación:`; la sección es `## Plan`; los comandos son `/pair:plan`, `/pair:arrancar`, `/pair:revisar`, `/pair:listo`. `/pair:prd` y `/pair:wbs` conservan la sigla.
- **S10** — «esto de los checks se tiene que "confirmar", no? porque hacer tests o no es muy personal, hay gente que no los hace y hay gente que no los hace sobre el frontend.» — la verificación nunca se guarda sin la confirmación del humano, en los dos caminos; el tipo lo elige el humano.
- **S11** — Decisiones del arquitecto aceptadas en la conversación: cuatro tipos de verificación — `código`, `visual`, `consola`, `presupuesto` — con los tests significativos o los pasos indentados bajo la línea `Verificación:`; la puerta de atomicidad valida que la línea `Verificación:` exista; el review evalúa el desvío respecto de la idea y, si lo acepta el humano, actualiza `Idea:`; con la IA implementando, las tres líneas de entrega nombran el desvío.
- **S12** — «Esto va a ser una release candidate. Lo voy a probar en git-station ya que lo instalé con la referencia a este directorio.» — versión `0.9.0-rc.1`; los `.pair/` existentes (sección `## Diseño`, etiqueta `Check:`) se siguen leyendo y `/pair:plan guardar` los reescribe al formato nuevo.

## Tasks

| ID  | Specs | Route | Commit |
| :-- | :---- | :---- | :----- |
| T1  | S1–S12 | Writer — `workflow.md`, `README.md`: el protocolo con `/pair:plan` opcional, bloque `## Plan` (`Idea:`, `Motivo:`, `Decisiones:`, `Verificación:`), tipos de verificación, delegación sin plan, review del desvío, comandos en español | |
| T2  | S1–S11 | Writer — `skills/pair/SKILL.md`, `skills/pair-design/SKILL.md` → `skills/pair-plan/SKILL.md`, `skills/pair-start/SKILL.md`, `skills/pair-wbs/SKILL.md`, `skills/pair-prd/SKILL.md`: router, brainstorm con ideas centrales con pro/contra, subideas como decisiones, verificación confirmada, `/pair:arrancar`, `/pair:revisar`, `/pair:listo`, español | 0354b94 |
| T3  | S5, S6, S9, S12 | Writer — `src/wbs-design.ts`, `src/wbs-validate.ts`, `src/store-design.ts`, `src/wbs-add.ts`, sus tests: leer `## Plan` / `## Diseño`, `Verificación:` / `Check:`, validar la línea, reescribir al formato nuevo al guardar | |
| T4  | S5–S7, S9 | Writer — `src/commands/design.ts` → `src/commands/plan.ts`, `src/commands/milestone.ts`, `src/commands/quality.ts`, `src/protocol.ts`, `src/protocol-impl.ts`, `src/index.ts`, sus tests: `/pair:plan` (+ `guardar`), `/pair:arrancar` sin plan propone la verificación, `/pair:revisar`, `/pair:listo`, hidratación con idea y decisiones, versión `0.9.0-rc.1` | |

## Log

- **L1** — «como te podrás imaginar, todo este workflow lo hago para incentivar a los desarrolladores a volver a tocar código y hacerse cargo del diseño. [...] trabajando en git-station me pasó que hice el plan de una tarea, lo aprobé, me puse a implementarlo y hubo algo que no me gustó del plan. A partir de allí me desvié del plan, hice mi propia solucion, resolví el problema, la IA hizo el review, lo aprobó, actualizó la seccion de diseño para que coincidiera con lo que escribí y finalmente hice el /done. Esto que me sucedió es lo que quiero lograr.»
- **L2** — «usemos el ejemplo del ajedrez en javascript vanilla» → ejemplo del caballo; «usemos el escenario del tetris» → Hito 1, estado del juego. Los ejemplos son ilustrativos y no se persisten.
- **L3** — «"no me gusta el plan de esta hoja"» sigue siendo cambio de plan en sesión nueva; los debates ya decididos no se reabren solos, pero el código puede desviarse de la idea y el review lo evalúa (S11).
- **L4** — Decisión del arquitecto sobre compatibilidad (S12): lectura dual `## Diseño`/`Check:` y `## Plan`/`Verificación:`; escritura solo en el formato nuevo. Reversa la S4 de `harness-design-check-sync.md` («quiero un unico comando /plan o /design, no ambos»): ahora el comando único es `/pair:plan`.
- **L5** — «task --> tarea»: `/pair:task` pasa a `/pair:tarea` en T4 (corrección del humano a la propuesta del arquitecto de `/pair:hoja`).

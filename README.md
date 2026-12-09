# pi-pair

**Pair** es un protocolo de desarrollo asistido por IA implementado como paquete
de [Pi](https://github.com/earendil-works/pi): simula a dos programadores
trabajando simultáneamente sobre una misma tarea, colaborando continuamente para
resolver un problema, escribir código, revisar decisiones y mejorar la calidad
de la solución. Lo hace con sesiones desechables, una WBS viva como único estado
persistente y revisión cruzada en cada artefacto.

El protocolo completo está especificado en [`workflow.md`](./workflow.md); este
paquete lo hace cumplir: hidratación de las sesiones, las puertas del protocolo
—la `Verificación:` confirmada antes de codear, la verificación cumplida antes
de cerrar, la revisión cruzada y los commits y pushes de los cierres— y la
validación de la WBS.

El agente no trabaja con las manos atadas: tiene todas sus herramientas y el
control viene del protocolo, no de bloquear herramientas. El humano escribe por
defecto por una razón: la IA nos hace más productivos pero su uso cuesta
capacidad crítica para resolver problemas, uno aprende programando y lidiando
con la frustración, y el cómo importa tanto como el qué —nada de proyectos caja
negra—. Quién implementa lo decide la conversación: por defecto escribe el
humano y el agente hace de _sparring_; cuando le delegás la hoja —"implementá
esta hoja"— la implementa y te la entrega para la revisión, y la cerrás vos con
`/pair:listo`.

## Instalación

```bash
# por proyecto (recomendado):
pi install npm:pi-pair-workflow --local
# global
pi install npm:pi-pair-workflow
# o desde el repo:
pi install git:github.com/nachosag/pi-pair
# o, mientras no está publicado, desde una ruta local:
pi install /ruta/a/pi-pair
```

Para actualizar alcanza con `pi update --extensions`, que reconcilia los
paquetes declarados —los globales de `~/.pi/agent/settings.json` y los del
proyecto en `.pi/settings.json`, que se leen con el proyecto confiado—: un
origen npm o git se vuelve a buscar, y uno pinneado a una versión o un tag sigue
pinneado. Un paquete instalado desde una ruta local no se copia: se carga desde
ese checkout, así que actualizá el checkout (`git pull`) y después corré
`pi update --extensions` para reconciliar el resto.

## El workflow

1. **Fase 1 — PRD** (`/pair:prd`): sesión dedicada al acotamiento. Por defecto
   el humano escribe y la IA valida; con `/pair:prd delegar` se invierte.
   `/pair:prd guardar` cierra la fase y commitea el PRD, sin esperar al primer
   cierre de hoja.
2. **Fase 2 — WBS** (`/pair:wbs`, `/pair:wbs 3` para una ventana): desglose
   incremental, un hito por vez. Cada hoja es una línea: `tNN — título`
   imperativo, sin verificación; la `Verificación:` de cada hoja vive en su
   bloque del plan. `/pair:wbs guardar` valida la estructura (IDs únicos, títulos
   que digan qué hacer) y commitea la WBS. `/pair:wbs agregar <título>` suma una
   hoja al hito en curso cuando el alcance crece a mitad de camino.
3. **Fase 3 — Plan** (`/pair:plan`, opcional): en una sesión nueva se carga la
   hoja —o el hito entero, con `por_hito`— y se hace una lluvia de ideas: cada
   idea central con su pro y su contra, sin ninguna marcada como recomendada,
   porque el pro y el contra de cada una _son_ la recomendación. Elige el
   humano; la IA discute una vez si ve un motivo equivocado y, si el humano no
   conoce el dominio, le enseña el terreno antes de ofrecer ideas. Elegida la
   idea, las preguntas de adentro se resuelven en la misma conversación y se
   anotan como decisiones, una línea cada una: `decisión + motivo`, solo cuando
   se decidieron. Una subidea que pide un segundo resultado verificable es otra
   hoja (`/pair:wbs agregar <título>`).
   Se guarda solo lo elegido, en el bloque `### tNN — título` de la sección
   `## Plan` del archivo del hito, que la IA escribe y va actualizando durante
   la conversación: `Idea:` (como punto de partida, puede cambiar), `Motivo:`
   (el juicio del humano sobre por qué esa) y `Decisiones:` (opcional). El plan
   nunca viaja como argumento de un comando. Las ideas descartadas no se
   guardan, y contratos, formas de los datos y fronteras de archivos dejaron de
   ser secciones obligatorias: si importan, son decisiones.
   Lo único obligatorio es la `Verificación:`: dice el tipo —`código` (los tests
   significativos, cada uno con la propiedad que importa), `visual` (los pasos:
   qué apretás y qué tenés que ver), `consola` (un script o una expresión de
   devtools y lo que imprime) o `presupuesto` (un umbral medible)— y los tests o
   los pasos van indentados debajo. Leer el código para ver si «se ve bien» no
   es una verificación.
   Nunca se guarda sin el OK del humano: si implementa el humano, la IA pregunta
   cómo se verifica, el humano elige el tipo —los tests no se imponen por
   defecto— y la IA la escribe y se la lee de vuelta; si implementa la IA
   («encargate vos» después de `/pair:arrancar`), la IA propone la línea, el
   humano la confirma o la corrige, y después se implementa. Sin plan no hay
   `Idea:` ni `Motivo:`: alcanza con la `Verificación:`.
   `/pair:plan guardar` va **pelado** y es la puerta de atomicidad: valida que
   cada hoja en alcance tenga su `Verificación:` real en su bloque `### tNN` —el
   placeholder `(falta)` de una hoja recién agregada no cuenta— y commitea los
   docs con la WBS. Un texto detrás de `guardar` es un error. Si la verificación
   pide un segundo resultado, la hoja se parte con
   `/pair:wbs agregar <título>` y no se commitea nada.
4. **Fase 4 — Implementación** (`/pair:arrancar`, `/pair:tarea`,
   `/pair:revisar`, `/pair:listo`): una sesión nueva por hoja (o por hito, con
   `sesion=por_hito`); la IA carga el hito actual —encabezado e índice de hojas
   con `por_hito`, solo la hoja en curso con `por_tarea`— y el bloque de esa
   hoja: su idea, su motivo, sus decisiones y su verificación, y nada más. Más
   la config. Con `por_tarea` el arranque además propone los **pasos de la
   hoja**, derivados de su plan y nunca persistidos; con `por_hito` contesta la
   hoja de hoy y se detiene. Si la hoja no tiene bloque porque no hubo plan, el
   arranque no lo inventa ni la manda a planificar: propone la línea
   `Verificación:` en un renglón, la confirmás o la corregís, y recién entonces
   se implementa. `/pair:listo` se niega a cerrar una hoja sin `Verificación:` o
   con la verificación sin cumplir.
   Sin herramientas bloqueadas ni permisos que abrir: la IA conserva todas sus
   herramientas y hace de sparring hasta que le pedís la hoja en la
   conversación ("implementá esta hoja", "encargate vos"); ahí la implementa y
   te la entrega para la revisión, que es de quien no implementó. El sparring
   ayuda en cinco niveles —una pregunta que reencuadra, una pista conceptual,
   una referencia, una firma o pseudocódigo, el código— y sube solo cuando se lo
   pedís: si te ve trabado te ofrece una pista, y la solución te la da si la
   pedís, sin ceremonia. La hoja delegada te la entrega explicada en tres
   líneas —qué hizo, cómo funciona y en qué se desvió de la idea— y la revisión
   te dice qué corregir y por qué. Si el que implementó fuiste vos y el código
   se fue de la idea, la revisión no controla adherencia: evalúa el desvío —si
   es mejor, si igual cumple la verificación— y, si lo aceptás, actualiza
   `Idea:` y agrega una línea `Desvío:` con qué cambió y por qué. Lo ya decidido
   no se reabre solo.
   `/pair:listo` es el único cierre:
   marca la hoja, commitea y pushea según config y, si era la última pendiente
   del hito, cierra el hito en el mismo comando con la verificación de
   integración y el commit de `frecuencia_commit=por_hito`.
5. **Gestión de cambios** (lenguaje natural, sin comando propio): "agregá una
   hoja al hito" → `/pair:wbs agregar <título>`, que crea la hoja y su bloque
   `### tNN` en `## Plan` con la `Verificación:` pendiente; el cambio no se
   cierra hasta escribir esa `Verificación:` en su bloque y correr
   `/pair:plan guardar`. "Quiero una funcionalidad nueva" → iteración de
   alcance: PRD y después WBS, en sesiones nuevas. "No me gusta el plan de esta
   hoja" → se reescribe el bloque en el archivo del hito y se valida con
   `/pair:plan guardar`.

## Estado en el repo

```
.pair/
├── config.json   # frecuencias y modos de commit/push, sesion
├── prd/          # un archivo por sección + index.md (fuente de verdad, bajo demanda)
└── wbs/          # un hito-NN.md por hito + index.md; único estado entre sesiones
    └── hito-01.md  # '## Hito 1 — ...', hojas tNN y su sección '## Plan'
```

Un `.pair/` viejo se sigue leyendo: la sección `## Diseño` y la etiqueta
`Check:` valen como `## Plan` y `Verificación:`, y lo que se escribe de nuevo
sale en el formato nuevo.

## Comandos

| Comando                                  | Qué hace                                                                                                           |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `/pair:config [clave=valor ...]`         | Lee o setea la configuración; una clave desconocida se rechaza                                                     |
| `/pair:prd [delegar|guardar]`            | Fase 1: PRD; `guardar` commitea los docs y cierra la fase                                                          |
| `/pair:wbs [N|agregar <título>|guardar]` | Fase 2: desglose en hojas de una línea; `agregar` suma una hoja, `guardar` commitea la WBS                         |
| `/pair:plan [hito|guardar]`              | Fase 3 (opcional): ideas con pro y contra; `guardar` (pelado) valida la `Verificación:` y commitea                 |
| `/pair:arrancar [hito]`                  | Fase 4: hidrata la hoja con su plan (idea, motivo, decisiones y verificación); sin plan propone la `Verificación:` |
| `/pair:tarea [id]`                       | Hoja en curso: anuncia la hoja y carga su bloque del plan                                                          |
| `/pair:revisar [id]`                     | Puerta de calidad: revisa quien no implementó y evalúa el desvío de la idea                                        |
| `/pair:listo [id]`                       | Cierra la hoja (commit y push según config); en la última pendiente cierra el hito; sin `Verificación:` se niega   |

### Entrada por lenguaje natural

El lenguaje natural es la interfaz principal; los comandos son la maquinaria que
hay abajo. Las skills viajan con el paquete: una por fase — `pair-prd`,
`pair-wbs`, `pair-plan` y `pair-start` — más `pair`, el router que resuelve la
fase desde el estado de `.pair/`. Las skills invocan los comandos y nunca los
reemplazan: la validación, la hidratación y los commits siguen en el código.

| Decís                                                              | Entra en                                                                                                         |
| :----------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| "implementá esta hoja", "encargate vos", "la hago yo"              | Fase 4 (`pair-start`): la IA implementa la hoja o vuelve al sparring                                             |
| "quiero una funcionalidad nueva"                                   | Fase 1 (`pair-prd`) y después Fase 2 (`pair-wbs`): itera el alcance y baja a hojas nuevas                        |
| "no me gusta el plan, hagámoslo de nuevo"                          | Fase 3 (`pair-plan`): reescribe el bloque en el archivo y lo valida con `/pair:plan guardar`                     |
| "agregá una hoja al hito"                                          | Fase 2 (`pair-wbs`): `/pair:wbs agregar <título>`; la `Verificación:` queda pendiente hasta `/pair:plan guardar` |
| "no me gusta el PRD", "no me gusta la WBS, hagámoslo de nuevo"     | Rehace esa fase con `/pair:prd` o `/pair:wbs` en una sesión nueva                                                |
| "quiero hacer el PRD", "desglosar el hito", "quiero hacer el plan" | La fase que corresponda, en una sesión nueva                                                                     |
| "qué tengo que hacer hoy", "arranco"                               | Fase 4 (`pair-start`)                                                                                            |

## Configuración

```json
{
  "frecuencia_commit": "por_tarea",
  "modo_commit": "auto",
  "frecuencia_push": "por_tarea",
  "modo_push": "auto",
  "sesion": "por_tarea"
}
```

Esos son los defaults: `/pair:config` sin argumentos los muestra, y
`/pair:config clave=valor ...` fija los que le pasen. Las claves válidas son esas
cinco y nada más. Un `.pair/config.json` viejo sigue cargando: las claves que
esta versión ya no usa se ignoran al leer, y lo que falte toma su default. En la
línea de comandos no hay tolerancia: una clave desconocida o un valor fuera de
la lista se rechazan con la lista de válidos.

Los documentos (`.pair/`) van en su propio commit, nunca mezclados con el
código: `docs(pair): PRD — …`, `docs(pair): WBS — …`. Podés commitearlos cuando
cierres cada fase con `/pair:prd guardar`, `/pair:wbs guardar` y `/pair:plan guardar`, o
esperar al cierre de hoja/hito según `frecuencia_commit`. El push corre con su
propia frecuencia y además después de cualquier cierre que haya commiteado (un
commit que nadie publica es un error de apareo). El remoto se resuelve como lo
hace git: `branch.<rama>.pushRemote`, después `remote.pushDefault`, después
`branch.<rama>.remote`, y si hay un solo remoto, ese; con varios remotos y
ninguno `origin`, no adivina: se niega y te dice cómo elegir. El upstream de la
rama solo se setea si no existía: no te cambia el remoto de fetch. Con `.pair/`
en el `.gitignore` del proyecto, el commit de docs no se hace y no se fuerza
nada. Si el commit del trabajo falla o lo rechazás en modo manual, los docs y el
push no se intentan.

## Límites conocidos (v1)

- `getArgumentCompletions` de `/pair:arrancar` lee la WBS con `process.cwd()`
  (el cwd del comando es el autoritativo).

## Desarrollo

```bash
pnpm install
pnpm test          # unit tests del parser
bun scripts/smoke-sdk.ts   # smoke end-to-end vía SDK (hace llamadas al modelo configurado)
pnpm typecheck && pnpm lint
```

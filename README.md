# pi-pair

**Pair** es un protocolo de desarrollo asistido por IA implementado como paquete
de [Pi](https://github.com/earendil-works/pi): simula a dos programadores
trabajando simultáneamente sobre una misma tarea, colaborando continuamente para
resolver un problema, escribir código, revisar decisiones y mejorar la calidad
de la solución. Lo hace con sesiones desechables, una WBS viva como único estado
persistente y review cruzado en cada artefacto.

El protocolo completo está especificado en [`workflow.md`](./workflow.md); este
paquete lo hace cumplir: hidratación de las sesiones, las puertas del protocolo
—el diseño con su `Check:` cerrado antes de codear, el `Check:` cumplido antes
de cerrar, el review cruzado y los commits y pushes de los cierres— y la
validación de la WBS.

El agente no trabaja con las manos atadas: tiene todas sus herramientas y el
control viene del protocolo, no de bloquear herramientas. El humano escribe por
defecto por una razón: la IA nos hace más productivos pero su uso cuesta
capacidad crítica para resolver problemas, uno aprende programando y lidiando
con la frustración, y el cómo importa tanto como el qué —nada de proyectos caja
negra—. Quién implementa lo decide la conversación: por defecto escribe el
humano y el agente hace de _sparring_; cuando le delegás la hoja —"implementá
esta hoja"— la implementa y te la entrega para el review, y la cerrás vos con
`/pair:done`.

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
   `/pair:prd save` cierra la fase y commitea el PRD, sin esperar al primer
   cierre de hoja.
2. **Fase 2 — WBS** (`/pair:wbs`, `/pair:wbs 3` para una ventana): desglose
   incremental, un hito por vez. Cada hoja es una línea: `tNN — título`
   imperativo, sin check; el `Check:` de cada hoja vive en su bloque de
   diseño. `/pair:wbs save` valida la estructura (IDs únicos, títulos que
   digan qué hacer) y commitea la WBS. `/pair:wbs add <título>` suma una hoja
   al hito en curso cuando el alcance crece a mitad de camino.
3. **Fase 3 — Diseño técnico** (`/pair:design`, obligatoria): resuelve el
   `Check:` de cada hoja, los contratos, los casos borde y las fronteras antes
   de programar. La granularidad la fija `sesion`: la hoja en curso
   (`por_tarea`, por defecto) o el hito entero (`por_hito`); `/pair:design`
   hidrata las hojas que todavía no tienen su bloque con `Check:`.
   Por defecto propone el humano y la IA pregunta: en vez de un diseño ofrece el
   terreno —las opciones conocidas y qué gana y pierde cada una—, enseña el
   terreno cuando el humano no conoce el dominio y diseña solo si se lo pide
   («diseñalo vos»), entregándolo con el porqué.
   Ese "antes de programar" es el enfoque **calidad**; el diseño pregunta cuál
   se usa —**calidad** o **aprender** (armarlo como salga, aprender de los
   errores y refactorizar después)—, lo elige el humano y queda escrito donde
   lo pone `sesion`: la prosa del encabezado con `por_hito`, el bloque de la
   hoja con `por_tarea`. El bloque nombra también las **Herramientas** (qué
   librerías y por qué) y ninguna librería es magia: su código se abre y se lee.
   `/pair:design save <nota>` es la puerta de atomicidad: **mergea los bloques
   `### tNN — título` de la nota por id** en la sección `## Diseño` del archivo
   del hito (los bloques de las otras hojas no se tocan) y valida que cada hoja
   diseñada tenga un `Check:` en un renglón antes de escribir; si no entra, la
   hoja se parte con `/pair:wbs add <título>` y no se guarda nada. Después la
   commitea con la WBS.
4. **Fase 4 — Implementación** (`/pair:start`, `/pair:task`, `/pair:review`,
   `/pair:done`): una sesión nueva por hoja (o por hito, con
   `sesion=por_hito`); la IA carga el hito actual —encabezado e índice de hojas
   con `por_hito`, solo la hoja en curso con `por_tarea`— y el bloque de diseño
   de esa hoja: el diseño se carga siempre por hoja, nunca la sección
   `## Diseño` completa. Más la config. Con `por_tarea` el arranque además
   propone los **pasos de la hoja**, derivados de su bloque de diseño y nunca
   persistidos; con `por_hito` contesta la hoja de hoy y se detiene. Si a la
   hoja en curso le falta el bloque o su `Check:`, el arranque no lo inventa:
   pide `/pair:design` y para. `/pair:done` se niega a cerrar una hoja sin
   bloque con `Check:`.
   Sin herramientas bloqueadas ni permisos que abrir: la IA conserva todas sus
   herramientas y hace de sparring hasta que le pedís la hoja en la
   conversación ("implementá esta hoja"); ahí la implementa y te la entrega para
   el review, que es de quien no implementó. El sparring ayuda en cinco niveles
   —una pregunta que reencuadra, una pista conceptual, una referencia, una
   firma o pseudocódigo, el código— y sube solo cuando se lo pedís: si te ve
   trabado te ofrece una pista, y la solución te la da si la pedís, sin
   ceremonia. La hoja delegada te la entrega explicada en tres líneas —qué hizo
   y cómo funciona— y el review te dice qué corregir y por qué.
   `/pair:done` es el único cierre:
   marca la hoja, commitea y pushea según config y, si era la última pendiente
   del hito, cierra el hito en el mismo comando con la verificación de
   integración y el commit de `frecuencia_commit=por_hito`.
5. **Gestión de cambios** (lenguaje natural, sin comando propio): "agregá una
   hoja al hito" → `/pair:wbs add <título>`, que crea la hoja y su bloque
   `### tNN` en `## Diseño` con el `Check:` pendiente; el cambio no se cierra
   hasta guardar ese `Check:` de un renglón con `/pair:design save`. "Quiero una
   nueva feature" → iteración de alcance: PRD y después WBS, en sesiones nuevas.
   "No me gusta el diseño de esta hoja" → se reescribe el bloque y se valida con
   `/pair:design save`.

## Estado en el repo

```
.pair/
├── config.json   # frecuencias y modos de commit/push, sesion
├── prd/          # un archivo por sección + index.md (fuente de verdad, bajo demanda)
└── wbs/          # un hito-NN.md por hito + index.md; único estado entre sesiones
    └── hito-01.md  # '## Hito 1 — ...', hojas tNN y su sección '## Diseño'
```

## Comandos

| Comando                             | Qué hace                                                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/pair:config [clave=valor ...]`    | Lee o setea la configuración; una clave desconocida se rechaza                                                       |
| `/pair:prd [delegar\|save]`         | Fase 1: PRD; `save` commitea los docs y cierra la fase                                                               |
| `/pair:wbs [N\|add <título>\|save]` | Fase 2: desglose en hojas de una línea; `add` suma una hoja, `save` commitea la WBS                                  |
| `/pair:design [hito\|save <nota>]`  | Fase 3: diseño por `sesion`; `save` mergea los bloques `### tNN` y es la puerta del `Check:`                         |
| `/pair:start [hito]`                | Fase 4: hidrata el hito y el bloque de diseño de la hoja en curso (PRD excluido); pide `/pair:design` si falta       |
| `/pair:task [id]`                   | Hoja en curso: anuncia la hoja y carga su bloque de diseño                                                           |
| `/pair:review [id]`                 | Puerta de calidad: revisa quien no implementó la hoja                                                                |
| `/pair:done [id]`                   | Cierra la hoja (commit y push según config); en la última pendiente cierra el hito; sin bloque con `Check:` se niega |

### Entrada por lenguaje natural

El lenguaje natural es la interfaz principal; los comandos son la maquinaria que
hay abajo. Las skills viajan con el paquete: una por fase — `pair-prd`,
`pair-wbs`, `pair-design` y `pair-start` — más `pair`, el router que resuelve la
fase desde el estado de `.pair/`. Las skills invocan los comandos y nunca los
reemplazan: la validación, la hidratación y los commits siguen en el código.

| Decís                                                                | Entra en                                                                                           |
| :------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| "implementá esta hoja", "delegá esta hoja", "la hago yo"             | Fase 4 (`pair-start`): la IA implementa la hoja o vuelve al sparring                               |
| "quiero una nueva feature"                                           | Fase 1 (`pair-prd`) y después Fase 2 (`pair-wbs`): itera el alcance y baja a hojas nuevas          |
| "no me gusta el diseño, hagámoslo de nuevo"                          | Fase 3 (`pair-design`): reescribe el bloque de la hoja y lo valida con `/pair:design save`         |
| "agregá una hoja al hito"                                            | Fase 2 (`pair-wbs`): `/pair:wbs add <título>`, con el `Check:` pendiente hasta `/pair:design save` |
| "no me gusta el PRD", "no me gusta la WBS, hagámoslo de nuevo"       | Rehace esa fase con `/pair:prd` o `/pair:wbs` en una sesión nueva                                  |
| "quiero hacer el PRD", "desglosar el hito", "quiero hacer el diseño" | La fase que corresponda, en una sesión nueva                                                       |
| "qué tengo que hacer hoy", "arranco"                                 | Fase 4 (`pair-start`)                                                                              |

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
cierres cada fase con `/pair:prd save`, `/pair:wbs save` y `/pair:design save`, o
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

- `getArgumentCompletions` de `/pair:start` lee la WBS con `process.cwd()`
  (el cwd del comando es el autoritativo).

## Desarrollo

```bash
pnpm install
pnpm test          # unit tests del parser
bun scripts/smoke-sdk.ts   # smoke end-to-end vía SDK (hace llamadas al modelo configurado)
pnpm typecheck && pnpm lint
```

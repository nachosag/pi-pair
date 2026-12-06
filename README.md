# pi-pair

**Pair** es un protocolo de desarrollo asistido por IA implementado como paquete
de [Pi](https://github.com/earendil-works/pi): mantiene al humano y al agente
trabajando en sincronía, con sesiones desechables, una WBS viva como único
estado persistente y review cruzado en cada artefacto.

El protocolo completo está especificado en [`workflow.md`](./workflow.md); este
paquete lo hace cumplir: bloqueo real de herramientas, hidratación de sesiones y
commits y pushes según configuración.

## Instalación

```bash
pi install npm:pi-pair-workflow
# o desde el repo:
pi install git:github.com/nachosag/pi-pair
# o, mientras no está publicado, desde una ruta local:
pi install /ruta/a/pi-pair
```

## Actualizar desde 0.5.0

0.6.0 agrega push y parte en dos los commits de cierre:

- **Claves nuevas de config**: `frecuencia_push` (`por_tarea` / `por_hito`,
  default `por_tarea`) y `modo_push` (`auto` / `manual` / `off`, default `off`).
  Un `config.json` viejo sigue cargando: las claves que faltan toman su default.
- **Dos commits en vez de uno**: el trabajo (`pair: …`, sin `.pair/`) y los
  documentos (`docs(pair): PRD | WBS — …`). Si preferís un solo commit, no hay
  switch: el `.pair/` ya no viaja en el commit de código.
- **`save` por fase**: `/pair:prd save`, `/pair:wbs save` y `/pair:design save`
  commitean la fase en el momento, sin esperar al primer cierre de hoja.

## Actualizar desde 0.4.0

Desde 0.4.0 la WBS cambia de formato. Dos cosas se van:

- **`pair_step` ya no existe.** La hoja es una línea con su título, así que no
  hay un paso intermedio por debajo. Si un paso necesitaba su propio review y
  commit, era una hoja.
- **Una hoja sin diseño no se trabaja.** El check ya no va en la hoja: va en su
  bloque de diseño, y `/pair:design save` no aprueba un diseño sin un `Check:`
  que entre en un renglón. El detalle indentado debajo de una hoja ya no se
  carga en la sesión.

La WBS ahora se escribe así:

```markdown
## Hito 4 — Binario único

- [ ] t04 — Empaquetar el ejecutable

## Diseño

### t04 — Empaquetar el ejecutable

Check: el ejecutable copiado a /tmp renderiza el mismo panel y sale limpio
```

Para migrar un `.pair/wbs/` existente:

1. Corré `/pair:start`. Los errores nombran el archivo, la hoja y la línea.
2. Mové el detalle técnico de cada hoja a su bloque de diseño en la sección
   `## Diseño` del hito (`/pair:design save <nota>`), que es donde ahora vive lo
   largo: reglas, contratos, datos y riesgos. Un título que necesite un "y" son
   dos hojas.
3. Escribí el `Check:` de cada hoja: una línea verificable que responda hecho /
   no hecho. Si no entra en un renglón, eran dos hojas.

El detalle indentado se tolera al parsear y emite un warning de migración, pero
su contenido no llega a la sesión.

## El workflow

1. **Fase 1 — PRD** (`/pair:prd`): sesión dedicada al acotamiento. Por defecto
   el humano escribe y la IA valida; con `/pair:prd delegar` se invierte.
   `/pair:prd save` cierra la fase y commitea el PRD, sin esperar al primer
   cierre de hoja.
2. **Fase 2 — WBS** (`/pair:wbs`, `/pair:wbs 3` para una ventana): desglose
   incremental, un hito por vez. Cada hoja es una línea: `tNN — título`
   imperativo, sin check; el `Check:` de cada hoja vive en su bloque de
   diseño. `/pair:wbs save` valida la estructura (IDs únicos, títulos que
   digan qué hacer) y commitea la WBS.
3. **Fase 3 — Diseño técnico** (`/pair:design`, obligatoria): resuelve el
   `Check:` de cada hoja, los contratos, los casos borde y las fronteras antes
   de programar. La granularidad la fija `sesion`: el hito entero
   (`por_hito`) o la hoja en curso (`por_tarea`); `/pair:design` hidrata las
   hojas que todavía no tienen su bloque con `Check:`.
   `/pair:design save <nota>` es la puerta de atomicidad: **mergea los bloques
   `### tNN — título` de la nota por id** en la sección `## Diseño` del archivo
   del hito (los bloques de las otras hojas no se tocan) y valida que cada hoja
   diseñada tenga un `Check:` en un renglón antes de escribir; si no entra, la
   hoja se parte como cambio menor y no se guarda nada. Después la commitea con
   la WBS.
4. **Fase 4 — Implementación** (`/pair:start`, `/pair:task`, `/pair:review`,
   `/pair:done`): una sesión nueva por hito (o por hoja, con
   `sesion=por_tarea`); la IA carga el hito actual —encabezado e índice de hojas
   con `por_hito`, solo la hoja en curso con `por_tarea`— y el bloque de diseño
   de esa hoja: el diseño se carga siempre por hoja, nunca la sección
   `## Diseño` completa. Más la config. Con `por_tarea` el arranque además
   propone los **pasos de la hoja**, derivados de su bloque de diseño y nunca
   persistidos; con `por_hito` contesta la hoja de hoy y se detiene. Si a la
   hoja en curso le falta el bloque o su `Check:`, el arranque no lo inventa:
   pide `/pair:design` y para. `/pair:done` se niega a cerrar una hoja sin
   bloque con `Check:`.
   Con `implementador=humano`, el harness desactiva
   las herramientas de edición (modo navegador con bloqueo real, no promesas
   del prompt).
5. **Gestión de cambios** (`/pair:change menor|mayor`): `menor` agrega la hoja
   a la WBS y le crea su bloque `### tNN` en `## Diseño` con el `Check:`
   pendiente; el cambio no se cierra hasta guardar un `Check:` de un renglón con
   `/pair:design save`. `mayor` dispara la mini-iteración de alcance.

## Estado en el repo

```
.pair/
├── config.json   # implementador, frecuencias y modos de commit/push, sesion
├── prd/          # un archivo por sección + index.md (fuente de verdad, bajo demanda)
└── wbs/          # un hito-NN.md por hito + index.md; único estado entre sesiones
    └── hito-01.md  # '## Hito 1 — ...', hojas tNN y su sección '## Diseño'
```

## Comandos

| Comando                          | Qué hace                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `/pair:config [clave=valor ...]` | Lee o setea la configuración                                                                                   |
| `/pair:prd [delegar\|save]`      | Fase 1: PRD; `save` commitea los docs y cierra la fase                                                         |
| `/pair:wbs [N\|save]`            | Fase 2: desglose en hojas de una línea; `save` commitea la WBS                                                 |
| `/pair:design [save <nota>]`     | Fase 3: diseño por `sesion`; `save` mergea los bloques `### tNN` y es la puerta del `Check:`                   |
| `/pair:start [hito]`             | Fase 4: hidrata el hito y el bloque de diseño de la hoja en curso (PRD excluido); pide `/pair:design` si falta |
| `/pair:task [id]`                | Hoja en curso: anuncia la hoja y carga su bloque de diseño                                                     |
| `/pair:review [id]`              | Puerta de calidad; la lente depende de quién implementó                                                        |
| `/pair:done [id]`                | Marca la hoja completada y commitea según config; sin bloque con `Check:` se niega                             |
| `/pair:milestone-close`          | Verificación de integración y commit por_hito                                                                  |
| `/pair:delegate on\|off`         | Delegación puntual de una hoja a la IA                                                                         |
| `/pair:change menor\|mayor`      | `menor` agrega la hoja y su bloque con `Check:` pendiente; `mayor` cambia alcance                              |

### Entrada por lenguaje natural

El workflow también se entra hablando. Las skills viajan con el paquete: una por
fase — `pair-prd`, `pair-wbs`, `pair-design` y `pair-start` — más `pair`, el
router que resuelve la fase desde el estado de `.pair/`. Las skills invocan los
comandos y nunca los reemplazan: la validación, la hidratación y los commits
siguen en el código. Alcanza con decir "quiero hacer el prd", "desglosar el
hito", "quiero hacer el diseño" o "qué tengo que hacer hoy".

## Configuración

```json
{
  "implementador": "humano",
  "frecuencia_commit": "por_tarea",
  "modo_commit": "auto",
  "frecuencia_push": "por_tarea",
  "modo_push": "off",
  "sesion": "por_hito"
}
```

Los documentos (`.pair/`) van en su propio commit, nunca mezclados con el
código: `docs(pair): PRD — …`, `docs(pair): WBS — …`. Podés commitearlos cuando
cierres cada fase con `/pair:prd save`, `/pair:wbs save` y `/pair:design save`, o
esperar al cierre de hoja/hito según `frecuencia_commit`. El push corre con su
propia frecuencia y además después de cualquier cierre que haya commiteado (un
commit que nadie publica es un error de apareo), y arranca apagado: publicar una
rama es una decisión, no bookkeeping. El remoto se resuelve como lo hace git:
`branch.<rama>.pushRemote`, después `remote.pushDefault`, después
`branch.<rama>.remote`, y si hay un solo remoto, ese; con varios remotos y
ninguno `origin`, no adivina: se niega y te dice cómo elegir. El upstream de la
rama solo se setea si no existía: no te cambia el remoto de fetch. Con `.pair/`
en el `.gitignore` del proyecto, el commit de docs no se hace y no se fuerza
nada. Si el commit del trabajo falla o lo rechazás en modo manual, los docs y el
push no se intentan.

### Combos en `/pair:config`

`/pair:config` acepta dos atajos que fijan cuatro claves de una:

| Combo          | Qué fija                                                                                               |
| :------------- | :----------------------------------------------------------------------------------------------------- |
| `combo=humano` | `implementador=humano`, `frecuencia_commit=por_tarea`, `frecuencia_push=por_tarea`, `sesion=por_tarea` |
| `combo=ia`     | `implementador=ia`, `frecuencia_commit=por_hito`, `frecuencia_push=por_hito`, `sesion=por_hito`        |

El combo se expande en el lugar donde aparece y el orden manda: `/pair:config
combo=ia sesion=por_tarea` termina con `sesion=por_tarea`, y `/pair:config
sesion=por_tarea combo=ia` termina con `sesion=por_hito`. `modo_commit` y
`modo_push` no se tocan. Los combos son recomendaciones, no ataduras: después
de aplicarlos podés pisar cualquier clave a mano, y `combo` es solo azúcar de
línea de comandos (no es una clave de `.pair/config.json`).

## Límites conocidos (v1)

- En modo navegador, ambos shells (`bash` y `powershell`) siguen activos: la IA
  necesita compilar, correr tests e investigar el stack, y por ende puede
  escribir archivos a través de ellos. El bloqueo duro cubre `edit`, `write`,
  `codemode` y toda la familia de subagentes. Upgrade planeado: exec en sandbox
  con comandos whitelisteados, o sesión en contenedor descartable.
- `getArgumentCompletions` de `/pair:start` lee la WBS con `process.cwd()`
  (el cwd del comando es el autoritativo).

## Desarrollo

```bash
pnpm install
pnpm test          # unit tests del parser
bun scripts/smoke-sdk.ts   # smoke end-to-end vía SDK (hace llamadas al modelo configurado)
pnpm typecheck && pnpm lint
```

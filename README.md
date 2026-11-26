# pi-pair

**Pair** es un protocolo de desarrollo asistido por IA implementado como paquete
de [Pi](https://github.com/earendil-works/pi): mantiene al humano y al agente
trabajando en sincronía, con sesiones desechables, una WBS viva como único
estado persistente y review cruzado en cada artefacto.

El protocolo completo está especificado en [`workflow.md`](./workflow.md); este
paquete lo hace cumplir: bloqueo real de herramientas, hidratación de sesiones y
commits según configuración.

## Instalación

```bash
pi install npm:pi-pair-workflow
# o desde el repo:
pi install git:github.com/nachosag/pi-pair
# o, mientras no está publicado, desde una ruta local:
pi install /ruta/a/pi-pair
```

## El workflow

1. **Fase 1 — PRD** (`/pair:prd`): sesión dedicada al acotamiento. Por defecto
   el humano escribe y la IA valida; con `/pair:prd delegar` se invierte.
2. **Fase 2 — WBS** (`/pair:wbs`): desglose en hitos y tareas atómicas con
   validación de invariantes (jerarquía, hojas ejecutables, autoexplicación).
3. **Fase 3 — Implementación** (`/pair:start`, `/pair:task`, `/pair:review`,
   `/pair:done`): una sesión nueva por hito; la IA carga solo el hito actual.
   Con `implementador=humano`, el harness desactiva las herramientas de edición
   (modo navegador con bloqueo real, no promesas del prompt).
4. **Gestión de cambios** (`/pair:change menor|mayor`): tareas en caliente o
   mini-iteración de alcance.

## Estado en el repo

```
pair/
├── config.json   # implementador, granularidad_planeamiento, frecuencia_commit, modo_commit
├── PRD.md        # fuente de verdad, se consulta bajo demanda
└── WBS.md        # hitos y hojas con estado; único estado entre sesiones
```

## Comandos

| Comando                          | Qué hace                                                    |
| -------------------------------- | ----------------------------------------------------------- |
| `/pair:config [clave=valor ...]` | Lee o setea la configuración                                |
| `/pair:prd [delegar]`            | Fase 1: acotamiento y validación cruzada del PRD            |
| `/pair:wbs`                      | Fase 2: desglose y validación de invariantes                |
| `/pair:start [hito]`             | Fase 3: hidrata la sesión con el hito actual (PRD excluido) |
| `/pair:task [id]`                | Planeamiento y hoja en curso según granularidad             |
| `/pair:review [id]`              | Puerta de calidad; la lente depende de quién implementó     |
| `/pair:done [id]`                | Marca la hoja completada y commitea según config            |
| `/pair:milestone-close`          | Verificación de integración y commit por_hito               |
| `/pair:delegate on\|off`         | Delegación puntual de una hoja a la IA                      |
| `/pair:change menor\|mayor`      | Cambios en caliente o de alcance                            |

## Configuración

```json
{
  "implementador": "humano",
  "granularidad_planeamiento": "por_tarea",
  "frecuencia_commit": "por_tarea",
  "modo_commit": "auto"
}
```

## Límites conocidos (v1)

- En modo navegador, `bash` sigue activo (la IA necesita compilar y correr
  tests) y por ende puede escribir archivos a través de él. El bloqueo duro
  cubre `edit`, `write` y `powershell`. Upgrade planeado: exec acotado a
  build/test.
- `getArgumentCompletions` de `/pair:start` lee la WBS con `process.cwd()`
  (el cwd del comando es el autoritativo).

## Desarrollo

```bash
pnpm install
pnpm test          # unit tests del parser
bun scripts/smoke-sdk.ts   # smoke end-to-end vía SDK (hace llamadas al modelo configurado)
pnpm typecheck && pnpm lint
```

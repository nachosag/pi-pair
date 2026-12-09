---
name: pair-prd
description: 'Fase 1 de Pair: definir qué construimos y acotar el alcance de la primera versión. Cargar cuando el usuario diga "quiero hacer el prd", "quiero hacer el PRD", "definir qué construimos", "acotar el alcance", "quiero arrancar un proyecto", "quiero una nueva feature", "no me gusta el PRD, hagámoslo de nuevo", o pida un product requirements document (scope, requirements).'
---

# Pair — Fase 1: PRD

## Regla uno

Corré `/pair:prd` y seguí su salida. El comando lee `.pair/`, arma la fase y
commitea: esa mecánica vive en el código y es la única fuente de verdad. Nunca
leas `.pair/prd/` a mano para reproducir lo que el comando ya hace.

## Qué se discute acá

El **qué**: qué se construye, los requerimientos clave y el alcance de la
primera versión. Nada del plan detallado —eso es la Fase 3—; si la conversación
se va al cómo, anotalo y volvé al alcance.

## Cómo conducir la conversación

- Abrí por el problema y el resultado esperado, no por la lista de features.
- Sin plantillas: el esqueleto del PRD surge de la conversación o de la skill
  que el usuario prefiera. Copiá su estructura, no le impongas la tuya.
- Cuando el alcance madura, proponé el esqueleto de secciones en la
  conversación y seguí desde ahí.

## Validación cruzada

- **Por defecto:** el humano escribe y vos validás buscando ambigüedades,
  vacíos y contradicciones. Preguntá por el caso borde que falta y por lo que
  queda afuera.
- **Delegado** (`/pair:prd delegar`): redactás vos y el humano valida y ajusta.
  Igual no te aprobás solo.

## Cierre

El PRD son los archivos de `.pair/prd/`, que se escriben durante la
conversación: el texto no viaja como argumento del comando. Con el PRD aprobado,
`/pair:prd guardar` lo commitea en el momento y cierra la fase. Queda como
fuente de verdad **bajo demanda**: las fases siguientes no lo cargan por defecto.

La Fase 2 (`pair-wbs`) arranca en una sesión nueva, desde el PRD aprobado.

## Features nuevas y PRD rehechos

- **"Quiero una nueva feature":** iteras alcance acá —qué entra, qué no, cómo se
  verifica— y después baja a hojas en la Fase 2. Una feature no se agrega
  directo a la WBS: primero se acuerda el alcance.
- **"No me gusta el PRD, hagámoslo de nuevo":** rehacés la fase desde cero con
  `/pair:prd` en una sesión nueva. No parcheás a mano un PRD que el humano ya
  dio por malo.

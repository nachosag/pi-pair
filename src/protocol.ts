import type { Sesion } from './config.ts'

/**
 * Protocol messages for the phases that do not run a leaf (Fase 1 to Fase 3)
 * plus the review lenses. They speak Spanish because the Pair spec
 * (workflow.md) is Spanish and these texts quote its rules verbatim; they are
 * model-facing protocol, not code.
 *
 * The Fase 4 messages (hydration, leaf announce and closes) live in
 * ./protocol-impl.ts and are re-exported here, so callers and tests keep a
 * single `./protocol.ts` import.
 */

export function designPhaseMessage(opts: {
  milestoneTitle: string
  sesion: Sesion
  /** Leaves of the milestone still missing their `Check:` (por_hito). */
  missing: { id: string | null; title: string }[]
  /** The leaf in curso and its existing block, if any (por_tarea). */
  leaf: { id: string; title: string; block: string | null } | null
  slice: string
}): string {
  const lines = [
    '[Pair — Fase 3: Diseño Técnico (obligatoria)]',
    `Hito: "${opts.milestoneTitle}". Sesión enfocada en este hito, antes de escribir código de implementación; como máximo firmas o tipos.`,
    '',
    opts.sesion === 'por_hito'
      ? 'Granularidad (sesion=por_hito): diseñás el hito entero de una vez. Ninguna hoja se trabaja ni se cierra sin su bloque de diseño.'
      : 'Granularidad (sesion=por_tarea): diseñás solo la hoja en curso, justo antes de trabajarla.',
    '',
    'Un bloque por hoja, dentro de ## Diseño:\n### tNN — título\nCheck: <una línea que responde hecho / no hecho>\ndetalle: contratos, casos borde y fronteras',
  ]
  if (opts.sesion === 'por_tarea' && opts.leaf) {
    const block =
      opts.leaf.block === null
        ? 'La hoja todavía no tiene bloque de diseño: proponelo en esta sesión.'
        : `Bloque actual:\n\n${opts.leaf.block}`
    lines.push(
      '',
      `Hoja en curso: ${opts.leaf.id} — ${opts.leaf.title}`,
      '',
      block,
    )
  } else {
    const head =
      opts.missing.length > 0
        ? `Hojas sin Check: (${opts.missing.length}):`
        : 'Todas las hojas del hito ya tienen su Check:.'
    const list = opts.missing.map(
      (leaf) => `- ${leaf.id ?? 's/ID'} — ${leaf.title}`,
    )
    lines.push('', head, ...list)
  }
  const label =
    opts.sesion === 'por_tarea'
      ? 'Contexto del hito:'
      : 'Hito actual de la WBS:'
  if (opts.slice.trim() !== '') lines.push('', label, '', opts.slice.trim())
  lines.push(
    '',
    'Cerrá el diseño con /pair:design save <nota> (bloques ### tNN — título). Es la puerta de atomicidad: valida un Check: de un renglón por hoja diseñada; si un check no entra en un renglón, la hoja se parte como cambio menor (/pair:change menor).',
  )
  return lines.join('\n')
}

export function designSavedMessage(
  milestoneTitle: string,
  fileName: string,
  gitNote?: string,
): string {
  const lines = [
    '[Pair — Nota de Diseño guardada]',
    `La Nota de Diseño del Hito "${milestoneTitle}" quedó persistida como sección '## Diseño' en ${fileName}.`,
    '',
    'Es el contrato técnico de la Fase 4: abrí la sesión de implementación con /pair:start; cada arranque carga el bloque de la hoja en curso. El review lo verifica.',
  ]
  if (gitNote) lines.push('', `Git: ${gitNote}`)
  return lines.join('\n')
}

export function reviewHumanImplementedMessage(
  leafId: string,
  leafTitle: string,
): string {
  return [
    `[Pair — review cruzado]`,
    `El humano implementó la hoja ${leafId} — ${leafTitle}. La revisión es tuya.`,
    '',
    'Verificá, en este orden:',
    '1. Cumplimiento exacto de la tarea según la WBS.',
    '2. Lógica y posibles bugs.',
    '3. Compilación sin errores ni warnings (ejecutá los checks del proyecto).',
    '4. Adherencia al bloque de diseño de la hoja; el resto del diseño del hito no se precarga: consultalo bajo demanda si la revisión lo necesita.',
    '',
    'Regla anti-fricción: no reabrís debates de diseño ya resueltos en la Fase 3. Una posible mejora de diseño nueva se menciona como observación menor, sin frenar la tarea ni cambiar el contrato en caliente (salvo bloqueo técnico real).',
    '',
    'Si encontrás errores reales, reportá qué corregir y vuelvan a iterar. Está prohibido editar código vos: el ajuste lo hace el humano (salvo delegación explícita con /pair:delegate on). Si pasa, decilo claramente para que el humano cierre con /pair:done.',
  ].join('\n')
}

export function reviewAiImplementedNotice(leafId: string): string {
  return `La IA implementó la hoja ${leafId}, así que la revisión es tuya: inspeccioná el cambio acotado (git diff) y pedí ajustes en la conversación, o cerrá con /pair:done ${leafId}.`
}

export function prdPhaseMessage(hasPrd: boolean, iaDrafts: boolean): string {
  const lines = [
    '[Pair — Fase 1: Diseño de Producto y Acotamiento (PRD)]',
    'Sesión dedicada exclusivamente a definir qué se va a construir, los requerimientos clave y el alcance de la primera versión (el qué, sin bajar todavía al diseño técnico detallado).',
  ]
  if (hasPrd) {
    lines.push(
      '',
      'Ya existe un PRD en .pair/prd/ (el índice lista las secciones): leelo y validálo buscando ambigüedades, vacíos o contradicciones. La validación cruzada es la puerta: nadie aprueba su propio texto.',
    )
  } else if (iaDrafts) {
    lines.push(
      '',
      'Modo delegado: vos redactás el PRD y el humano lo valida y ajusta. Respetá la estructura o skill que el humano prefiera; Pair no impone plantilla. Cuando esté aprobado, guardalo en .pair/prd/: un archivo por sección más un índice.',
    )
  } else {
    lines.push(
      '',
      'Por defecto el humano completa el PRD y vos lo validás (ambigüedades, vacíos, contradicciones). Cuando el alcance esté maduro, sugerí dinámicamente generar un esqueleto de PRD en la conversación, respetando la estructura o skill que el humano prefiera. El PRD aprobado vive en .pair/prd/ como fuente de verdad bajo demanda: un archivo por sección más un índice.',
    )
  }
  return lines.join('\n')
}

export function wbsPhaseMessage(hasPrd: boolean, window = 1): string {
  const horizon =
    window === 1
      ? 'En esta pasada: solo el próximo hito.'
      : `En esta pasada el humano pidió una ventana de ${window} hitos: desglosá el próximo y los ${window - 1} que le siguen, en ese orden.`
  const lines = [
    '[Pair — Fase 2: Desglose de Trabajo (WBS)]',
    'Descomponé el proyecto en una Work Breakdown Structure a partir del PRD. El formato surge de la conversación o de una skill del usuario; Pair solo exige la envoltura mínima. La WBS vive en .pair/wbs/: un archivo por hito (hito-NN.md) más un índice.',
    '',
    `- Desglose incremental (rolling wave): no generás todos los hitos de una. Desglosás el hito que se va a trabajar ahora. ${horizon} El horizonte grueso vive en el PRD, no en la WBS.`,
    '- Un hito entra en .pair/wbs/ recién cuando tiene hojas atómicas: no crees archivos de hito vacíos para reservar el nombre.',
    "- Cada archivo de hito abre con '## Hito N — nombre' (los sub-hitos son headings más profundos).",
    "- Cada hoja es UNA línea: '- [ ] tNN — título', imperativa y sin check: la hoja dice qué hacer y nada más.",
    "- El Check: de cada hoja vive en su bloque de diseño bajo '## Diseño' (Fase 3, /pair:design): una línea que responde hecho / no hecho.",
    "- Una hoja sin bloque de diseño con su Check: no se trabaja ni se cierra: el harness la rechaza. Un resultado verificable, un motivo para tocarse y un diff acotado salen solos; si el título necesita un 'y', son dos hojas.",
    '- El detalle técnico largo no va en la hoja: vive en el bloque de diseño de esa hoja (Fase 3, /pair:design), que se carga por hoja al arrancar la Fase 4.',
    '- El encabezado del hito es el único lugar con prosa: por qué este hito primero, qué NO entra, contexto mínimo. No es obligatorio y se carga al arrancar.',
    '- Antes de aprobar el diseño (Fase 3), partí toda hoja cuyo Check: no entre en un renglón: se parte ahí, no durante la ejecución.',
    '- Solo las hojas se implementan; un hito se cierra cuando todas sus hojas están completas.',
    '- Cada hoja se trabaja sin releer el PRD: alcanza con la hoja, su bloque de diseño y el encabezado del hito.',
  ]
  if (hasPrd) {
    lines.push(
      '',
      'El PRD está en .pair/prd/ (cargalo para desglosar). Validación cruzada: por defecto el humano escribe y vos validás; podés redactar vos si el humano lo delega.',
    )
  }
  return lines.join('\n')
}

// The Fase 4 messages live in ./protocol-impl.ts to keep both modules under the
// line cap; re-exported so every caller and test keeps one import.
export {
  changeMajorMessage,
  changeMinorMessage,
  hydrationMessage,
  iaImplementLeafMessage,
  leafAnnounceMessage,
  milestoneCloseMessage,
} from './protocol-impl.ts'

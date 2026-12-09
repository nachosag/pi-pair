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

/**
 * Fase 3: el plan. Es opcional y le sirve al humano —ideas centrales con pro y
 * contra, una elegida con su motivo y sus decisiones—; lo único obligatorio es
 * la `Verificación:` de cada hoja, que también se propone acá cuando no hubo
 * plan (S4, S5, S7).
 */
export function planPhaseMessage(opts: {
  milestoneTitle: string
  sesion: Sesion
  /** Leaves of the milestone still missing their `Verificación:` (por_hito). */
  missing: { id: string | null; title: string }[]
  /** The leaf in curso and its existing block, if any (por_tarea). */
  leaf: { id: string; title: string; block: string | null } | null
  slice: string
}): string {
  const lines = [
    '[Pair — Fase 3: Plan (opcional)]',
    `Hito: "${opts.milestoneTitle}". Sesión enfocada en este hito, antes de escribir código de implementación; como máximo firmas o tipos.`,
    '',
    'El plan es opcional y le sirve al humano: sin plan la hoja se trabaja igual, con tal de tener su Verificación: confirmada. Lo que aporta es que el humano se haga cargo de cómo encara el problema y de cómo lo va a verificar.',
    'Abrí con una lluvia de ideas: ideas centrales, cada una con su pro y su contra. Elige el humano, y se guarda solo la elegida con su motivo y sus decisiones. La Verificación: no se guarda sin su OK.',
    '',
    opts.sesion === 'por_hito'
      ? 'Granularidad (sesion=por_hito): planificás el hito entero de una vez. Ninguna hoja se trabaja ni se cierra sin su Verificación:.'
      : 'Granularidad (sesion=por_tarea): planificás solo la hoja en curso, justo antes de trabajarla.',
    '',
    'Un bloque por hoja, dentro de ## Plan:\n### tNN — título\nIdea: <la idea elegida, un punto de partida que puede cambiar>\nMotivo: <por qué la eligió el humano>\nDecisiones:\n- <decisión y su motivo, una línea cada una>\nVerificación: <el tipo y cómo se verifica, en un renglón>\n  <los tests significativos o los pasos, indentados>',
  ]
  if (opts.sesion === 'por_tarea' && opts.leaf) {
    const block =
      opts.leaf.block === null
        ? 'La hoja todavía no tiene bloque de plan: proponelo en esta sesión.'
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
        ? `Hojas sin Verificación: (${opts.missing.length}):`
        : 'Todas las hojas del hito ya tienen su Verificación:.'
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
    'Cerrá el plan con /pair:plan guardar pelado: los bloques ### tNN los escribís vos en el archivo del hito (## Plan) a medida que el humano elige. guardar es la puerta de atomicidad: valida que cada hoja en alcance tenga su Verificación: real —el placeholder (falta) no cuenta— y commitea; si la verificación pide un segundo resultado verificable, la hoja se parte antes de aprobar el plan (hoja nueva: /pair:wbs agregar <título>).',
  )
  return lines.join('\n')
}

export function planSavedMessage(
  milestoneTitle: string,
  fileName: string,
  gitNote?: string,
): string {
  const lines = [
    '[Pair — Plan guardado]',
    `El plan del Hito "${milestoneTitle}" quedó persistido como sección '## Plan' en ${fileName}.`,
    '',
    'Es la guía de la Fase 4: abrí la sesión de implementación con /pair:arrancar; cada arranque carga el bloque de la hoja en curso. Si el código se desvía de la idea, la revisión lo evalúa.',
  ]
  if (gitNote) lines.push('', `Git: ${gitNote}`)
  return lines.join('\n')
}

/**
 * The cross review, message-neutral: the harness does not track who implemented
 * each leaf, so the rule is the protocol's — whoever did not implement
 * reviews.
 */
export function reviewCrossMessage(leafId: string, leafTitle: string): string {
  return [
    `[Pair — revisión cruzada]`,
    `Hoja ${leafId} — ${leafTitle}. Revisa quien no implementó: si la implementaste vos, pedí la revisión; si la implementó la otra parte, revisá vos.`,
    '',
    'Verificá, en este orden:',
    '1. Cumplimiento exacto de la tarea según la WBS.',
    '2. Lógica y posibles bugs.',
    '3. Compilación sin errores ni warnings (ejecutá las verificaciones del proyecto).',
    '4. La Verificación: de la hoja cumplida tal como está escrita.',
    'El plan de las demás hojas del hito no se precarga: consultalo bajo demanda si la revisión lo necesita.',
    '',
    'Si implementó el humano, no le chequees la adherencia a la `Idea:`: evaluá el desvío —¿es mejor que la idea? ¿sigue cumpliendo la Verificación:?—. Si lo aceptás, actualizá la `Idea:` del bloque y agregá una línea `Desvío:` con qué cambió y por qué, y guardalo con /pair:plan guardar.',
    'Si implementaste vos, las tres líneas de entrega nombran cualquier desvío respecto de la idea, con el porqué.',
    '',
    'Regla anti-fricción: no reabrís debates de plan ya resueltos en la Fase 3. Una posible mejora nueva se menciona como observación menor, sin frenar la hoja ni cambiar el plan en caliente (salvo bloqueo técnico real).',
    '',
    'Si encontrás errores reales, reportá qué corregir y vuelvan a iterar: el ajuste lo hace quien implementó, no quien revisa. Si la revisión pasa, la hoja se cierra con /pair:listo.',
  ].join('\n')
}

export function prdPhaseMessage(hasPrd: boolean, iaDrafts: boolean): string {
  const lines = [
    '[Pair — Fase 1: Definición de Producto y Acotamiento (PRD)]',
    'Sesión dedicada exclusivamente a definir qué se va a construir, los requerimientos clave y el alcance de la primera versión (el qué, sin bajar todavía al detalle técnico).',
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
    "- Cada hoja es UNA línea: '- [ ] tNN — título', imperativa y sin verificación: la hoja dice qué hacer y nada más.",
    "- La Verificación: de cada hoja vive en su bloque de plan bajo '## Plan' (Fase 3, /pair:plan): una línea con el tipo y cómo se verifica, y los tests o los pasos indentados debajo.",
    "- Una hoja sin su Verificación: no se trabaja ni se cierra: el harness la rechaza. Un resultado verificable, un motivo para tocarse y un diff acotado salen solos; si el título necesita un 'y', son dos hojas.",
    '- El detalle técnico largo no va en la hoja: vive en el bloque de plan de esa hoja (Fase 3, /pair:plan), que se carga por hoja al arrancar la Fase 4.',
    '- El encabezado del hito es el único lugar con prosa: por qué este hito primero, qué NO entra, contexto mínimo. No es obligatorio y se carga al arrancar.',
    '- Antes de guardar el plan (Fase 3), partí toda hoja cuya Verificación: no entre en un renglón: se parte ahí, no durante la ejecución.',
    '- Solo las hojas se implementan; un hito se cierra cuando todas sus hojas están completas.',
    '- Cada hoja se trabaja sin releer el PRD: alcanza con la hoja, su bloque de plan y el encabezado del hito.',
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
  hydrationMessage,
  leafAddedMessage,
  leafAnnounceMessage,
  milestoneCloseMessage,
} from './protocol-impl.ts'

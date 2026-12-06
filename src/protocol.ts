import type { PairConfig, Sesion } from './config.ts'

/**
 * Runtime protocol messages. They speak Spanish because the Pair spec
 * (workflow.md) is Spanish and these texts quote its rules verbatim; they are
 * model-facing protocol, not code.
 */

function configLine(config: PairConfig): string {
  return [
    `implementador=${config.implementador}`,
    `commit=${config.frecuencia_commit}/${config.modo_commit}`,
    `push=${config.frecuencia_push}/${config.modo_push}`,
    `sesion=${config.sesion}`,
  ].join(', ')
}

/**
 * Session hydration for /pair:start. It carries volatile state only: which
 * milestone, its prose context, the leaves as a one-line index with their
 * checks, the active config, the design note and (with sesion=por_tarea) the
 * leaf of this session. The protocol rules live in skills/pair/SKILL.md, which
 * Pi loads on every /pair:* command: repeating them here doubled the prompt and
 * turned the kickoff into a wall of text.
 *
 * The closing instruction is the point of the format: the session answers which
 * leaf is today's and stops. Explaining the mechanism up front is the tutor the
 * protocol exists to avoid.
 */
export function hydrationMessage(opts: {
  config: PairConfig
  milestoneTitle: string
  context?: string
  leaves: {
    id: string | null
    title: string
    check: string | null
    done: boolean
  }[]
  designNote: string | null
  sessionLeaf?: { id: string; title: string; check: string | null } | null
}): string {
  const pending = opts.leaves.filter((l) => !l.done).length
  const blocks = [
    '[Pair — arranque de hito]',
    `Hito actual: "${opts.milestoneTitle}" (${pending} de ${opts.leaves.length} hojas pendientes).`,
    '',
    `Configuración activa: ${configLine(opts.config)}.`,
    '',
    opts.designNote
      ? `Nota de Diseño del Hito:\n\n${opts.designNote}`
      : 'Sin Nota de Diseño del Hito: el contrato es la hoja de la WBS y su check.',
  ]
  if (opts.context !== undefined && opts.context.trim() !== '') {
    blocks.push('', 'Contexto del hito:', '', opts.context.trim())
  }
  if (opts.sessionLeaf) {
    blocks.push('', `Hoy: ${opts.sessionLeaf.id} — ${opts.sessionLeaf.title}`)
    if (opts.sessionLeaf.check) {
      blocks.push(`Listo cuando: ${opts.sessionLeaf.check}`)
    }
    blocks.push(
      '',
      'Arranque: decí en una línea qué se hace hoy y esperá. El humano trabaja y pregunta; no expliques el mecanismo, no propongas un plan ni adelantes los pasos siguientes.',
    )
  } else {
    blocks.push(
      '',
      'Arranque: decí en una línea por dónde arranca el hito y esperá. El humano trabaja y pregunta; no expliques el mecanismo ni propongas un plan.',
    )
  }
  blocks.push(
    '',
    'Hojas del hito (una con /pair:task tNN):',
    '',
    ...opts.leaves.map(
      (l) =>
        `- [${l.done ? 'x' : ' '}] ${l.id ?? 's/ID'} — ${l.title}${l.check ? ` · ${l.check}` : ''}`,
    ),
  )
  return blocks.join('\n')
}

export function leafAnnounceMessage(
  leafId: string,
  leafTitle: string,
  check: string | null,
): string {
  const lines = ['[Pair — hoja en curso]', `${leafId} — ${leafTitle}`]
  if (check) lines.push(`Listo cuando: ${check}`)
  lines.push(
    '',
    'El humano implementa y vos navegás: contestá lo que pregunta y no adelantes pasos. Si hay Nota de Diseño del Hito, manda la nota; si no, la hoja y su check. Puerta de calidad: /pair:review.',
  )
  return lines.join('\n')
}

export function iaImplementLeafMessage(
  leafId: string,
  leafTitle: string,
  check: string | null,
): string {
  const lines = [
    '[Pair — implementación IA]',
    `Hoja en curso: ${leafId} — ${leafTitle}`,
  ]
  if (check) lines.push(`Listo cuando: ${check}`)
  lines.push(
    '',
    'Modo implementador IA: implementás exclusivamente esta hoja. Cambio acotado, sin extras: si hay Nota de Diseño del Hito es el contrato, si no la hoja y su check. Cuando terminés, avisá para que el humano la revise (la revisión es de él: /pair:review).',
  )
  return lines.join('\n')
}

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
    'Es el contrato técnico de la Fase 4: abrí la sesión de implementación con /pair:start; la nota se carga con el hito y el review la verifica.',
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
    '4. Adherencia a la Nota de Diseño del Hito, si existe; si no hay nota, que el cambio no se escape del alcance de la hoja.',
    '',
    'Regla anti-fricción: no reabrís debates de diseño ya resueltos en la Fase 3. Una posible mejora de diseño nueva se menciona como observación menor, sin frenar la tarea ni cambiar el contrato en caliente (salvo bloqueo técnico real).',
    '',
    'Si encontrás errores reales, reportá qué corregir y vuelvan a iterar. Está prohibido editar código vos: el ajuste lo hace el humano (salvo delegación explícita con /pair:delegate on). Si pasa, decilo claramente para que el humano cierre con /pair:done.',
  ].join('\n')
}

export function reviewAiImplementedNotice(leafId: string): string {
  return `La IA implementó la hoja ${leafId}, así que la revisión es tuya: inspeccioná el cambio acotado (git diff) y pedí ajustes en la conversación, o cerrá con /pair:done ${leafId}.`
}

export function milestoneCloseMessage(
  milestoneTitle: string,
  leafCount: number,
): string {
  return [
    '[Pair — cierre de hito]',
    `"${milestoneTitle}" tiene sus ${leafCount} hojas completas.`,
    '',
    'Verificación rápida de integración del conjunto: ejecutá los checks del proyecto (build, tests) y repasá que las hojas del hito funcionen juntas. Reportá el resultado.',
    'Si algo falla, proponé la corrección — sin editar código si el implementador es el humano.',
    'La WBS es incremental: el próximo hito todavía no está desglosado. Abrí una sesión nueva y desglosalo con /pair:wbs (Fase 2); después arrancá con /pair:start. La Fase 3 (/pair:design) es opcional: pasá por ahí solo si el hito tiene decisiones técnicas abiertas.',
  ].join('\n')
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
    "- Cada hoja es UNA línea: '- [ ] tNN — título · check'. El check responde hecho / no hecho y entra en un renglón.",
    "- Una hoja sin check no es una hoja: el harness la rechaza. Un resultado verificable, un motivo para tocarse y un diff acotado salen solos de un check corto; si el título necesita un 'y', son dos hojas.",
    "- El detalle técnico largo no va en la hoja: vive en la sección '## Diseño' del hito (Fase 3, /pair:design), que se carga entera una vez por sesión.",
    '- El encabezado del hito es el único lugar con prosa: por qué este hito primero, qué NO entra, contexto mínimo. Es opcional y se carga al arrancar.',
    '- Antes de aprobar la WBS, partí toda hoja cuyo check no entre en un renglón: se parte en Fase 2, no durante la ejecución.',
    '- Solo las hojas se implementan; un hito se cierra cuando todas sus hojas están completas.',
    '- Cada hoja se trabaja sin releer el PRD: alcanza con la hoja, su check, el encabezado del hito y la Nota de Diseño.',
  ]
  if (hasPrd) {
    lines.push(
      '',
      'El PRD está en .pair/prd/ (cargalo para desglosar). Validación cruzada: por defecto el humano escribe y vos validás; podés redactar vos si el humano lo delega.',
    )
  }
  return lines.join('\n')
}

export function changeMinorMessage(
  title: string,
  check: string,
  id: string,
  milestoneTitle: string,
): string {
  return [
    '[Pair — cambio menor, en caliente]',
    `Nueva hoja ${id} — ${title} · ${check} agregada al hito "${milestoneTitle}" con estado pendiente.`,
    '',
    'Procedimiento de cambio menor completado: una parte propuso, la otra validó, se agregó a la WBS y se continúa en la misma sesión. Seguimos con la ejecución.',
  ].join('\n')
}

export function changeMajorMessage(): string {
  return [
    '[Pair — cambio mayor: cambio de alcance]',
    'No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:',
    '1. Actualizá el PRD (.pair/prd/) con la ampliación o modificación de alcance.',
    '2. En una sesión limpia, agregá los nuevos hitos correspondientes a la WBS (.pair/wbs/).',
    '3. Retomá el ciclo por hito (Fases 3 y 4): /pair:design y /pair:start en sesiones nuevas.',
    '',
    'Si el cambio puede esperar, anotalo y cerrá primero el trabajo en curso.',
  ].join('\n')
}

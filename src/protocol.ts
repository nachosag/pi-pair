import type { PairConfig } from './config.ts'

/**
 * Runtime protocol messages. They speak Spanish because the Pair spec
 * (workflow.md) is Spanish and these texts quote its rules verbatim; they are
 * model-facing protocol, not code.
 */

function configLine(config: PairConfig): string {
  return [
    `implementador=${config.implementador}`,
    `commit=${config.frecuencia_commit}/${config.modo_commit}`,
    `sesion=${config.sesion}`,
  ].join(', ')
}

export function hydrationMessage(opts: {
  config: PairConfig
  milestoneTitle: string
  slice: string
  pendingCount: number
  navigatorActive: boolean
  designNote: string | null
  sessionLeaf?: { id: string; title: string; detail: string } | null
}): string {
  const rules: string[] = []
  if (opts.navigatorActive) {
    rules.push(
      '- Modo navegador ACTIVO: tenés prohibido modificar código (el harness desactivó las tools de edición). Operás como navegador: respondés dudas, buscás referencias, hacés de sparring. Si el humano delega una tarea puntual, lo hace con /pair:delegate on.',
    )
  } else {
    rules.push(
      '- Modo implementador IA: implementás exclusivamente el nodo hoja en curso. Si hay Nota de Diseño del Hito, es el contrato; si no, el contrato es la hoja de la WBS.',
    )
  }
  rules.push(
    opts.config.sesion === 'por_tarea'
      ? '- Configuración sesion=por_tarea: esta sesión trabaja UNA sola hoja. Cuando la cierres con /pair:done, terminá la sesión: la hoja siguiente va en una conversación nueva con /pair:start.'
      : '- Configuración sesion=por_hito: esta sesión trabaja el hito completo, hoja por hoja, sin salir de la conversación.',
    '- Ejecutás exclusivamente nodos hoja de la WBS, una hoja a la vez. Un hito se considera cerrado únicamente cuando todas sus hojas están completas.',
    '- Si la hoja en curso no cierra como una unidad porque aparece un segundo resultado verificable, no la agrandes: cerrá lo ya definido y proponé la hoja nueva con /pair:change menor.',
    '- El PRD NO está cargado en esta sesión. Solo lo consultás (.pair/prd/) bajo demanda, ante dudas de alcance o negocio.',
    '- No reabrís debates de diseño ya resueltos en la Nota de Diseño del Hito o en la sesión donde se acordaron; una mejora nueva es observación menor, no un cambio de contrato en caliente (salvo bloqueo técnico real).',
    '- Cuando el humano termina de implementar una hoja, la puerta de calidad se abre con /pair:review y se cierra con /pair:done.',
  )
  const blocks = [
    `[Pair — arranque de hito]`,
    `Hito actual: "${opts.milestoneTitle}" (${opts.pendingCount} hojas pendientes).`,
    `Configuración activa: ${configLine(opts.config)}.`,
    '',
    'Reglas de esta sesión:',
    ...rules,
  ]
  if (opts.designNote) {
    blocks.push('', 'Nota de Diseño del Hito:', '', opts.designNote)
  } else {
    blocks.push(
      '',
      'Fase 3 (diseño) es opcional y este hito no tiene Nota de Diseño: el contrato es la hoja de la WBS más el código existente. Si aparece una decisión técnica abierta de peso, proponé /pair:design antes de seguir.',
    )
  }
  if (opts.sessionLeaf) {
    blocks.push(
      '',
      'Hoja de esta sesión:',
      '',
      `${opts.sessionLeaf.id} — ${opts.sessionLeaf.title}`,
    )
    if (opts.sessionLeaf.detail.trim() !== '') {
      blocks.push('', opts.sessionLeaf.detail)
    }
  }
  blocks.push('', 'Hito actual de la WBS:', '', opts.slice)
  return blocks.join('\n')
}

export function leafAnnounceMessage(
  leafId: string,
  leafTitle: string,
  detail: string,
): string {
  return [
    '[Pair — hoja en curso]',
    `${leafId} — ${leafTitle}`,
    detail,
    '',
    'El humano implementa y vos navegás. Si hay Nota de Diseño del Hito, manda la nota; si no, manda la hoja de la WBS. Puerta de calidad: /pair:review.',
  ].join('\n')
}

export function iaImplementLeafMessage(
  leafId: string,
  leafTitle: string,
  detail: string,
): string {
  return [
    '[Pair — implementación IA]',
    `Hoja en curso: ${leafId} — ${leafTitle}`,
    detail,
    '',
    'Modo implementador IA: implementás exclusivamente esta hoja. Cambio acotado, sin extras: si hay Nota de Diseño del Hito es el contrato, si no la hoja de la WBS. Cuando terminés, avisá para que el humano la revise (la revisión es de él: /pair:review).',
  ].join('\n')
}

export function designPhaseMessage(opts: {
  milestoneTitle: string
  slice: string
  designNote: string | null
}): string {
  const lines = [
    '[Pair — Fase 3: Diseño Técnico de Hito (opcional)]',
    `Hito: "${opts.milestoneTitle}". Sesión enfocada únicamente en este hito, antes de escribir código de implementación.`,
    '',
    'Objetivo: resolver todas las decisiones técnicas y ambigüedades del hito antes de programar. Sin escribir implementación; como máximo firmas o tipos. Qué debe quedar cerrado:',
    '1. Contratos y datos: interfaces, tipos, firmas de funciones y flujo de datos entre módulos.',
    '2. Comportamiento y casos borde: manejo de errores, datos vacíos, estados inválidos y decisiones ante comportamientos alternativos.',
    '3. Fronteras: qué archivos o módulos se crean o modifican y qué responsabilidad tiene cada uno.',
    '',
    'Validación cruzada: uno propone el diseño y el otro lo desafía y valida. Nadie aprueba su propio texto.',
  ]
  if (opts.designNote) {
    lines.push(
      '',
      'Ya existe una Nota de Diseño para este hito (la de abajo): leela y desafiala buscando vacíos o contradicciones. Actualizala solo con acuerdo explícito.',
      '',
      'Nota de Diseño actual:',
      '',
      opts.designNote,
    )
  } else {
    lines.push(
      '',
      'Cuando el diseño quede cerrado y validado, guardalo con /pair:design save <nota>: queda como sección ## Diseño dentro del archivo del hito y sirve como contrato técnico para la Fase 4.',
    )
  }
  lines.push('', 'Hito actual de la WBS:', '', opts.slice)
  return lines.join('\n')
}

export function designSavedMessage(
  milestoneTitle: string,
  fileName: string,
): string {
  return [
    '[Pair — Nota de Diseño guardada]',
    `La Nota de Diseño del Hito "${milestoneTitle}" quedó persistida como sección '## Diseño' en ${fileName}.`,
    '',
    'Es el contrato técnico de la Fase 4: abrí la sesión de implementación con /pair:start; la nota se carga con el hito y el review la verifica.',
  ].join('\n')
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
    "- Tareas atómicas (nodos hoja) como checklist con ID: '- [ ] t01 — título' seguido de detalle libre.",
    "- Atomicidad: la hoja es una unidad de foco — un solo resultado verificable, un solo motivo para tocarse, un check concreto que responda 'hecho / no hecho', un diff acotado. Si el título necesita un 'y', son dos hojas.",
    '- Antes de aprobar la WBS, partí toda hoja que no cumpla el criterio de atomicidad: se parte en Fase 2, no durante la ejecución.',
    '- Solo las hojas se implementan; un hito se cierra cuando todas sus hojas están completas.',
    '- Cada hoja debe autoexplicarse: detalle suficiente para trabajarse sin releer el PRD completo.',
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
  detail: string,
  id: string,
  milestoneTitle: string,
): string {
  return [
    '[Pair — cambio menor, en caliente]',
    `Nueva hoja ${id} — ${title} agregada al hito "${milestoneTitle}" con estado pendiente.`,
    detail ? `Detalle registrado: ${detail}` : 'Sin detalle registrado.',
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

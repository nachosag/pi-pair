import type { PairConfig } from "./config.ts";

/**
 * Runtime protocol messages. They speak Spanish because the Pair spec
 * (workflow.md) is Spanish and these texts quote its rules verbatim; they are
 * model-facing protocol, not code.
 */

function configLine(config: PairConfig): string {
  return [
    `implementador=${config.implementador}`,
    `planeamiento=${config.granularidad_planeamiento}`,
    `commit=${config.frecuencia_commit}/${config.modo_commit}`,
  ].join(", ");
}

export function hydrationMessage(opts: {
  config: PairConfig;
  milestoneTitle: string;
  slice: string;
  pendingCount: number;
  navigatorActive: boolean;
}): string {
  const rules: string[] = [];
  if (opts.navigatorActive) {
    rules.push(
      "- Modo navegador ACTIVO: tenés prohibido modificar código (el harness desactivó las tools de edición). Operás como navegador: respondés dudas, buscás referencias, hacés de sparring. Si el humano delega una tarea puntual, lo hace con /pair:delegate on.",
    );
  } else {
    rules.push(
      "- Modo implementador IA: implementás exclusivamente el nodo hoja en curso, siguiendo el enfoque acordado con el humano.",
    );
  }
  rules.push(
    "- Ejecutás exclusivamente nodos hoja de la WBS. Un hito se considera cerrado únicamente cuando todas sus hojas están completas.",
    "- El PRD NO está cargado en esta sesión. Solo lo consultás (pair/PRD.md) bajo demanda, ante dudas de alcance o negocio.",
    "- Cuando el humano termina de implementar una hoja, la puerta de calidad se abre con /pair:review y se cierra con /pair:done.",
  );
  return [
    `[Pair — arranque de hito]`,
    `Hito actual: "${opts.milestoneTitle}" (${opts.pendingCount} hojas pendientes).`,
    `Configuración activa: ${configLine(opts.config)}.`,
    "",
    "Reglas de esta sesión:",
    ...rules,
    "",
    "Hito actual de la WBS:",
    "",
    opts.slice,
  ].join("\n");
}

export function planningByTaskMessage(leafId: string, leafTitle: string, sliceLine: string): string {
  return [
    `[Pair — planeamiento por tarea]`,
    `Siguiente hoja: ${leafId} — ${leafTitle}`,
    "",
    "Acordá brevemente el enfoque técnico de esta hoja con el humano antes de que empiece a implementar. Enfoque, no implementación.",
    "",
    `Detalle de la hoja: ${sliceLine}`,
  ].join("\n");
}

export function planningByMilestoneMessage(milestoneTitle: string, pendingCount: number): string {
  return [
    `[Pair — planeamiento por hito]`,
    `Hito: "${milestoneTitle}" (${pendingCount} hojas pendientes).`,
    "",
    "Acordá con el humano el enfoque general y el orden de ejecución de todo el hito ahora, al comienzo de la sesión. Después de este acuerdo, cada hoja arranca directo.",
  ].join("\n");
}

export function reviewHumanImplementedMessage(leafId: string, leafTitle: string): string {
  return [
    `[Pair — review cruzado]`,
    `El humano implementó la hoja ${leafId} — ${leafTitle}. La revisión es tuya.`,
    "",
    "Verificá, en este orden:",
    "1. Cumplimiento exacto de la tarea según la WBS.",
    "2. Lógica y posibles bugs.",
    "3. Compilación sin errores ni warnings (ejecutá los checks del proyecto).",
    "",
    "Si detectás problemas, reportá qué corregir y vuelvan a iterar. Está prohibido editar código vos: el ajuste lo hace el humano (salvo delegación explícita con /pair:delegate on). Si pasa, decilo claramente para que el humano cierre con /pair:done.",
  ].join("\n");
}

export function reviewAiImplementedNotice(leafId: string): string {
  return `La IA implementó la hoja ${leafId}, así que la revisión es tuya: inspeccioná el cambio acotado (git diff) y pedí ajustes en la conversación, o cerrá con /pair:done ${leafId}.`;
}

export function leafAnnounceMessage(leafId: string, leafTitle: string, detail: string): string {
  return [
    "[Pair — hoja en curso]",
    `${leafId} — ${leafTitle}`,
    detail,
    "",
    "El enfoque del hito ya está acordado (planeamiento por_hito): el humano implementa y vos navegás. Puerta de calidad: /pair:review.",
  ].join("\n");
}

export function iaImplementLeafMessage(leafId: string, leafTitle: string, detail: string): string {
  return [
    "[Pair — implementación IA]",
    `Hoja en curso: ${leafId} — ${leafTitle}`,
    detail,
    "",
    "Modo implementador IA: implementá exclusivamente esta hoja siguiendo el enfoque acordado. Cambio acotado, sin extras. Cuando terminés, avisá para que el humano la revise (la revisión es de él: /pair:review).",
  ].join("\n");
}

export function milestoneCloseMessage(milestoneTitle: string, leafCount: number): string {
  return [
    "[Pair — cierre de hito]",
    `"${milestoneTitle}" tiene sus ${leafCount} hojas completas.`,
    "",
    "Verificación rápida de integración del conjunto: ejecutá los checks del proyecto (build, tests) y repasá que las hojas del hito funcionen juntas. Reportá el resultado.",
    "Si algo falla, proponé la corrección — sin editar código si el implementador es el humano.",
  ].join("\n");
}

export function prdPhaseMessage(hasPrd: boolean, iaDrafts: boolean): string {
  const lines = [
    "[Pair — Fase 1: Diseño y Acotamiento (PRD)]",
    "Sesión dedicada exclusivamente a definir qué se va a construir, los requerimientos clave y el alcance de la primera versión.",
  ];
  if (hasPrd) {
    lines.push(
      "",
      "Ya existe pair/PRD.md: leelo y validálo buscando ambigüedades, vacíos o contradicciones. La validación cruzada es la puerta: nadie aprueba su propio texto.",
    );
  } else if (iaDrafts) {
    lines.push(
      "",
      "Modo delegado: vos redactás el PRD y el humano lo valida y ajusta. Respetá la estructura o skill que el humano prefiera; Pair no impone plantilla. Cuando esté aprobado, guardalo en pair/PRD.md.",
    );
  } else {
    lines.push(
      "",
      "Por defecto el humano completa el PRD y vos lo validás (ambigüedades, vacíos, contradicciones). Cuando el alcance esté maduro, sugerí dinámicamente generar un esqueleto de PRD en la conversación, respetando la estructura o skill que el humano prefiera. El PRD aprobado vive en pair/PRD.md como fuente de verdad bajo demanda.",
    );
  }
  return lines.join("\n");
}

export function wbsPhaseMessage(hasPrd: boolean): string {
  const lines = [
    "[Pair — Fase 2: Desglose de Trabajo (WBS)]",
    "Descomponé el proyecto en una Work Breakdown Structure a partir del PRD. El formato surge de la conversación o de una skill del usuario; Pair solo exige la envoltura mínima:",
    "",
    "- Hitos como secciones '## Hito N — nombre' (se permiten sub-hitos como headings más profundos).",
    "- Tareas atómicas (nodos hoja) como checklist con ID: '- [ ] t01 — título' seguido de detalle libre.",
    "- Solo las hojas se implementan; un hito se cierra cuando todas sus hojas están completas.",
    "- Cada hoja debe autoexplicarse: detalle suficiente para implementarse sin releer el PRD completo.",
  ];
  if (!hasPrd) {
    lines.push(
      "",
      "No encuentro pair/PRD.md: armá la WBS igual si el humano lo pide, pero avisá que la Fase 1 quedó pendiente.",
    );
  } else {
    lines.push(
      "",
      "El PRD está en pair/PRD.md (cargalo para desglosar). Validación cruzada: por defecto el humano escribe y vos validás; podés redactar vos si el humano lo delega.",
    );
  }
  return lines.join("\n");
}

export function changeMinorMessage(title: string, detail: string, id: string, milestoneTitle: string): string {
  return [
    "[Pair — cambio menor, en caliente]",
    `Nueva hoja ${id} — ${title} agregada al hito "${milestoneTitle}" con estado pendiente.`,
    detail ? `Detalle registrado: ${detail}` : "Sin detalle registrado.",
    "",
    "Procedimiento de cambio menor completado: una parte propuso, la otra validó, se agregó a la WBS y se continúa en la misma sesión. Seguimos con la ejecución.",
  ].join("\n");
}

export function changeMajorMessage(): string {
  return [
    "[Pair — cambio mayor: cambio de alcance]",
    "No se fuerza dentro de la sesión de implementación actual. Se dispara una mini-iteración:",
    "1. Actualizá el PRD (pair/PRD.md) con la ampliación o modificación de alcance.",
    "2. En una sesión limpia, agregá los nuevos hitos correspondientes a la WBS.",
    "3. Retomá la Fase 3 con /pair:start en esa sesión nueva.",
    "",
    "Si el cambio puede esperar, anotalo y cerrá primero el trabajo en curso.",
  ].join("\n");
}

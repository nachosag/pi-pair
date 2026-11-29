import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from '@earendil-works/pi-coding-agent'

import { Type } from 'typebox'

import type { PairSessionState } from '../state.ts'

import { stepDoneMessage, stepMessage } from '../protocol.ts'
import { fileChecker, renderStepCard, validateStep } from '../step.ts'
import {
  type MilestoneFile,
  findActiveMilestoneFile,
  findLeafByIdInFile,
  readDesignNote,
} from '../store.ts'
import { type WbsLeaf, leafDetail } from '../wbs.ts'
import { requireConfig } from './setup.ts'

type ActiveLeaf = { mf: MilestoneFile; leaf: WbsLeaf } | { error: string }

/**
 * Both the command and the tool need the same precondition: a milestone opened
 * by /pair:start and a leaf chosen by /pair:task. Resolving it here keeps the
 * refusal deterministic — no model call, no tokens.
 */
function activeLeaf(cwd: string, state: PairSessionState): ActiveLeaf {
  const mf = findActiveMilestoneFile(cwd, state.milestone)
  if (!mf)
    return { error: 'No hay hito activo: abrí la sesión con /pair:start.' }
  const leaf = state.currentLeafId
    ? findLeafByIdInFile(mf, state.currentLeafId)
    : null
  if (!leaf) return { error: 'No hay hoja en curso: elegila con /pair:task.' }
  return { mf, leaf }
}

function leafLabel(leaf: WbsLeaf, title: string): string {
  return leaf.id ? `${leaf.id} — ${title}` : title
}

export function registerStepCommands(
  pi: ExtensionAPI,
  state: PairSessionState,
): void {
  pi.registerTool({
    name: 'pair_step',
    label: 'Entregar un paso',
    description:
      'Entrega UN paso de trabajo de la hoja Pair en curso: qué hace el humano, cómo funciona, dónde lo hace, hasta cuándo y qué herramientas podrían ayudar. Es la respuesta completa: no agrega resumen, plan ni pasos siguientes.',
    parameters: Type.Object({
      x: Type.String({
        description: 'Qué hace el humano, en una oración, una sola línea.',
      }),
      como: Type.String({
        description:
          'El mecanismo en espacio del problema: qué entra, qué decisión importa, qué sale y qué error parece razonable y está mal. Prosa sin sintaxis de código, máximo 4 líneas.',
      }),
      z: Type.Array(Type.String(), {
        description:
          'Rutas de archivo relativas al proyecto, que existan de verdad. Máximo 4.',
      }),
      w: Type.String({
        description:
          'La condición verificable de terminado, en una línea: un comando o un resultado observable.',
      }),
      tools: Type.Optional(
        Type.Array(Type.String(), {
          description:
            'Herramientas candidatas que podrían ayudar: funciones, helpers del repo o comandos. Opcional.',
        }),
      ),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const found = activeLeaf(ctx.cwd, state)
      if ('error' in found) {
        return {
          content: [{ type: 'text' as const, text: found.error }],
          details: {},
          isError: true,
        }
      }
      const check = validateStep(params, fileChecker(ctx.cwd))
      if (!check.ok) {
        return {
          content: [
            {
              type: 'text' as const,
              text: `El paso no se puede entregar:\n${check.errors
                .map((error) => `- ${error}`)
                .join('\n')}\nCorregí y volvé a llamar pair_step.`,
            },
          ],
          details: {},
          isError: true,
        }
      }
      return {
        content: [
          {
            type: 'text' as const,
            text: renderStepCard(
              leafLabel(found.leaf, found.leaf.title),
              check.step,
            ),
          },
        ],
        details: { step: check.step },
        terminate: true,
      }
    },
  })

  pi.registerCommand('pair:step', {
    description:
      'Pair Fase 4: próximo paso de atención (o "done" para cerrar el anterior)',
    getArgumentCompletions: (prefix: string) => {
      const options = ['done']
      const hits = options.filter((option) => option.startsWith(prefix))
      return hits.length > 0
        ? hits.map((value) => ({ value, label: value }))
        : null
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const cfg = requireConfig(ctx)
      if (!cfg) return
      const found = activeLeaf(ctx.cwd, state)
      if ('error' in found) {
        ctx.ui.notify(found.error, 'error')
        return
      }
      const label = leafLabel(found.leaf, found.leaf.title)
      if (args.trim() === 'done') {
        pi.sendUserMessage(stepDoneMessage(label, found.leaf.title))
        return
      }
      pi.sendUserMessage(
        stepMessage({
          label,
          detail: leafDetail(found.mf.text, found.leaf.lineIndex),
          designNote: readDesignNote(found.mf),
        }),
      )
    },
  })
}

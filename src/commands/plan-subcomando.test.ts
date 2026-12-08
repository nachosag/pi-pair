import { describe, expect, test } from 'bun:test'

import { harness } from './plan-harness.ts'

/** The retired verbs and the siblings' verbs: on /pair:plan, none is a hito. */
const OLD_VERBS = ['save', 'add', 'agregar', 'delegar']

describe('/pair:plan: un verbo viejo no es un hito', () => {
  for (const verb of OLD_VERBS) {
    test(`"${verb}" avisa que el verbo es guardar y no toca la WBS`, async () => {
      const h = harness({ sesion: 'por_hito' })
      try {
        const before = h.wbs()
        await h.run(`${verb} ### t02 — CI\n\nVerificación: el workflow corre`)
        expect(h.wbs()).toBe(before)
        expect(h.sent).toEqual([])
        expect(h.notes.at(-1)?.type).toBe('error')
        expect(h.notes.at(-1)?.message).toContain(`"${verb}"`)
        expect(h.notes.at(-1)?.message).toContain('guardar')
        expect(h.notes.at(-1)?.message).not.toContain('No encontré el hito')
      } finally {
        h.dispose()
      }
    })
  }
})

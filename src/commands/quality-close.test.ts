import { describe, expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { WBS, harness } from './quality-harness.ts'

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

/**
 * A real repo inside the harness root: the commits and their order are the
 * observable.
 */
function initRepo(root: string): void {
  git(root, ['init', '-q'])
  git(root, ['config', 'user.email', 'pair@test.local'])
  git(root, ['config', 'user.name', 'Pair Test'])
  git(root, ['config', 'commit.gpgsign', 'false'])
  fs.writeFileSync(path.join(root, 'app.ts'), 'export const a = 1\n', 'utf8')
  git(root, ['add', '-A'])
  git(root, ['commit', '-qm', 'init'])
}

function subjects(root: string): string[] {
  return git(root, ['log', '--format=%s']).split('\n')
}

function filesOf(root: string, rev: string): string[] {
  return git(root, ['show', '--name-only', '--format=', rev])
    .split('\n')
    .toSorted()
}

describe('/pair:listo: el config default cierra la hoja y el hito de una vez', () => {
  test('commitea el trabajo y después los docs, en un solo /pair:listo', async () => {
    // Default config: frecuencia_commit=por_tarea + modo_commit=auto. El push
    // queda off para que la prueba no salga de la máquina.
    const h = harness(WBS, { modo_commit: 'auto', modo_push: 'off' })
    try {
      initRepo(h.root)
      fs.appendFileSync(path.join(h.root, 'app.ts'), 'export const b = 2\n')
      await h.run('pair:listo', 't01')
      expect(h.wbs()).toContain('- [x] t01 — A')
      expect(h.sent[0]).toContain('[Pair — cierre de hito]')
      // Dos commits de un solo cierre: primero el trabajo, después los docs.
      expect(subjects(h.root)).toEqual([
        'docs(pair): WBS — hito 1, t01 completada',
        'pair: t01 — A',
        'init',
      ])
      expect(filesOf(h.root, 'HEAD~1')).toEqual(['app.ts'])
      expect(filesOf(h.root, 'HEAD')).toEqual([
        '.pair/wbs/hito-01.md',
        '.pair/wbs/index.md',
      ])
      expect(h.notes.at(-1)?.type).toBe('info')
      expect(h.notes.at(-1)?.message).toContain('Hito "Base" cerrado')
      expect(h.state.milestone).toBeNull()
      expect(h.state.currentLeafId).toBeNull()
    } finally {
      h.dispose()
    }
  })
})

describe('/pair:listo: un commit rechazado no se vuelve a pedir', () => {
  test('con modo_commit=manual, rechazar el commit de la hoja no re-pregunta ni pushea', async () => {
    // Commit por_tarea (default) + push por_hito: el cierre del hito tiene su
    // propio ciclo, pero después de un commit rechazado no debe correrlo.
    const h = harness(WBS, {
      modo_commit: 'manual',
      frecuencia_push: 'por_hito',
      modo_push: 'manual',
    })
    try {
      // El remoto vive dentro del root (y en .gitignore) para que dispose lo
      // borre con todo lo demás.
      fs.writeFileSync(path.join(h.root, '.gitignore'), '.remote/\n', 'utf8')
      initRepo(h.root)
      git(h.root, ['init', '-q', '--bare', '.remote/origin.git'])
      git(h.root, ['remote', 'add', 'origin', '.remote/origin.git'])
      fs.appendFileSync(path.join(h.root, 'app.ts'), 'export const b = 2\n')
      await h.run('pair:listo', 't01')
      expect(h.wbs()).toContain('- [x] t01 — A')
      expect(h.sent[0]).toContain('[Pair — cierre de hito]')
      // Un solo pedido: el commit de la hoja. Nada de push después del rechazo.
      expect(h.confirms).toHaveLength(1)
      expect(h.confirms[0]).toContain('¿Commiteo "pair: t01 — A"?')
      expect(h.notes.at(-1)?.message).not.toContain('Push')
      expect(h.notes.at(-1)?.message).toContain('Hito "Base" cerrado')
      expect(h.state.milestone).toBeNull()
    } finally {
      h.dispose()
    }
  })
})

import { describe, expect, test } from 'bun:test'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  type PairStep,
  fileChecker,
  renderStepCard,
  validateStep,
} from './step.ts'

const exists = (paths: string[]) => (p: string) => paths.includes(p)

const good: PairStep = {
  x: 'Loguear al usuario contra la tabla users, sin tocar la UI',
  como: 'El login recibe email y password en texto plano. Buscás el usuario por email, recalculás el mismo hash que usa el alta y comparás los dos. La trampa: hashear distinto que el alta.',
  z: ['src/store/users.ts'],
  w: 'bun test src/store.test.ts en verde con el caso login ok',
  tools: ['fs.readFile()', 'hashPassword() de src/lib/crypto.ts'],
}

describe('validación del paso', () => {
  test('acepta un paso completo y recorta espacios', () => {
    const result = validateStep({ ...good, x: `  ${good.x}  ` }, exists(good.z))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.step.x).toBe(good.x)
  })

  test('rechaza archivos que no existen en el proyecto', () => {
    const result = validateStep(
      { ...good, z: ['src/store/users.ts', 'src/lib/fantasma.ts'] },
      exists(good.z),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toContain('fantasma.ts')
  })

  test('rechaza un paso sin archivos', () => {
    const result = validateStep({ ...good, z: [] }, exists([]))
    expect(result.ok).toBe(false)
  })

  test('rechaza el mecanismo escrito como código', () => {
    for (const como of [
      'llamás readFile(path) y listo',
      'const user = await db.get(email)',
      'if (!user) return null',
      'usá `hash` y comparás',
    ]) {
      const result = validateStep({ ...good, como }, exists(good.z))
      expect(result.ok).toBe(false)
    }
  })

  test('acepta prosa con artículos y dos puntos', () => {
    const result = validateStep(
      {
        ...good,
        como: 'Recibís email y password: buscás el usuario, comparás los hashes.',
      },
      exists(good.z),
    )
    expect(result.ok).toBe(true)
  })

  test('acepta un paréntesis aclaratorio en la prosa', () => {
    const result = validateStep(
      {
        ...good,
        como: 'El usuario hace click (sin sesión activa) y el sistema responde con 401.',
      },
      exists(good.z),
    )
    expect(result.ok).toBe(true)
  })

  test('rechaza la tarea en más de una línea o demasiado larga', () => {
    const multiline = validateStep(
      { ...good, x: 'línea uno\nlínea dos' },
      exists(good.z),
    )
    expect(multiline.ok).toBe(false)
    const tooLong = validateStep(
      { ...good, x: 'a'.repeat(200) },
      exists(good.z),
    )
    expect(tooLong.ok).toBe(false)
  })

  test('rechaza un mecanismo de más de cuatro líneas', () => {
    const result = validateStep(
      { ...good, como: 'uno\ndos\ntres\ncuatro\ncinco' },
      exists(good.z),
    )
    expect(result.ok).toBe(false)
  })

  test('el paso sin herramientas es válido', () => {
    const result = validateStep(
      { x: good.x, como: good.como, z: good.z, w: good.w },
      exists(good.z),
    )
    expect(result.ok).toBe(true)
  })

  test('rechaza la condición de terminado vacía', () => {
    const result = validateStep({ ...good, w: '   ' }, exists(good.z))
    expect(result.ok).toBe(false)
  })
})

describe('tarjeta del paso', () => {
  test('nombra cada campo con texto, nunca con la letra del schema', () => {
    const card = renderStepCard('t02 — Login', good)
    expect(card).toContain('Tarea')
    expect(card).toContain('Cómo funciona')
    expect(card).toContain('Archivos')
    expect(card).toContain('Listo cuando')
    expect(card).toContain('Herramientas')
    expect(card).not.toMatch(/^\s*(X|Z|W|T)\s{2,}/mu)
  })

  test('encabeza con la hoja en curso', () => {
    expect(renderStepCard('t02 — Login', good)).toContain('t02 — Login')
  })

  test('alinea el mecanismo debajo de su etiqueta', () => {
    const card = renderStepCard('t02 — Login', good)
    const lines = card.split('\n')
    const label = lines.find((l) => l.startsWith('Cómo funciona'))
    expect(label).toBeDefined()
    expect(label).toContain('El login recibe email')
  })

  test('omite la fila de herramientas cuando no hay', () => {
    const card = renderStepCard('t02 — Login', {
      x: good.x,
      como: good.como,
      z: good.z,
      w: good.w,
    })
    expect(card).not.toContain('Herramientas')
  })
})

describe('rutas del paso: contención en el proyecto', () => {
  test('rechaza rutas absolutas', () => {
    const result = validateStep({ ...good, z: ['/etc/passwd'] }, () => true)
    expect(result.ok).toBe(false)
  })

  test('rechaza rutas que se escapan del proyecto', () => {
    for (const path of ['../otro/src/a.ts', 'src/../../a.ts']) {
      const result = validateStep({ ...good, z: [path] }, () => true)
      expect(result.ok).toBe(false)
    }
  })

  test('el checker solo acepta archivos, no directorios', () => {
    const root = mkdtempSync(join(tmpdir(), 'pair-step-'))
    try {
      writeFileSync(join(root, 'a.ts'), '')
      mkdirSync(join(root, 'src'))
      const check = fileChecker(root)
      expect(check('a.ts')).toBe(true)
      expect(check('src')).toBe(false)
      expect(check('no-existe.ts')).toBe(false)
      expect(check('../a.ts')).toBe(false)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('el checker rechaza un symlink que sale del proyecto', () => {
    const root = mkdtempSync(join(tmpdir(), 'pair-step-link-'))
    try {
      symlinkSync('/etc/passwd', join(root, 'escapa'))
      expect(fileChecker(root)('escapa')).toBe(false)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('rechaza una herramienta desmesuradamente larga', () => {
    const result = validateStep(
      { ...good, tools: ['a'.repeat(500)] },
      exists(good.z),
    )
    expect(result.ok).toBe(false)
  })
})

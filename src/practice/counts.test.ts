// P4-T20: every chord and scale shape is said one way, keys counted up from the root as hint 2's
// ruler marks them. Each line's numbers are held to the ruler's, worked out here from the keys
// (the answer, the scale's notes), not from the helper that writes the lines.
import { describe, expect, it } from 'vitest'
import { CHORDS, drillOf, SCALES, type Drill } from './drills.ts'
import { hintsFor } from './grading.ts'
import { libraryEntry, ROOTS } from './library.ts'

/** The numbers a line says before "keys up" ("3, 7 and 10 keys up" → [3, 7, 10]). */
function said(line: string): number[] {
  const m = /((?:\d+, )*\d+(?: and \d+)?) keys? up/.exec(line)
  expect(m, line).not.toBeNull()
  return m![1]!.split(/, | and /).map(Number)
}

/** Hint 2's ruler, and the keys of `notes` it counts (each one's place above its anchor). */
function ruler(d: Drill, notes: readonly number[]) {
  const h = hintsFor(d).find((h) => h.level === 2)!
  expect(h.ruler, d.item).toBeDefined()
  const { from } = h.ruler!
  return { say: h.say, counts: [...new Set(notes.map((n) => n - from).filter((c) => c > 0))] }
}

const VARIANTS = ['root', 'any', 'inv1', 'inv2', 'inv3', 'guide', 'rootless', 'contrast']
/** Every chord item the drills know, on every root. */
const items = ROOTS.flatMap((root) =>
  Object.keys(CHORDS).flatMap((q) =>
    VARIANTS.flatMap((v) => {
      try {
        drillOf(`chord:${root}:${q}:${v}`)
        return [{ root, q, v }]
      } catch {
        return [] // not a variant this quality has
      }
    }),
  ),
)

describe('one way to count keys (P4-T20)', () => {
  it.each(items)('chord:$root:$q:$v: hint 2 says the ruler’s counts', ({ root, q, v }) => {
    const d = drillOf(`chord:${root}:${q}:${v}`)
    if (d.kind !== 'chord') throw new Error('unreachable')
    const { say, counts } = ruler(d, d.answer)
    if (v === 'contrast') {
      // the major's counts first (4 and 7), then its middle note one key down: the minor's 3 and 7
      expect(said(say)).toEqual([4, 7])
      expect(counts).toEqual([3, 7])
    } else expect(said(say)).toEqual(counts)
    expect(say).not.toMatch(/half[- ]step/i)
  })

  it.each(Object.keys(CHORDS))(
    '%s: the formula, the intro and Learn say the hint’s counts',
    (q) => {
      for (const root of ROOTS) {
        // root position, as Learn shows it: `root` for a triad, `any` for a 7th or 9th
        const v = items.some((i) => i.root === root && i.q === q && i.v === 'root') ? 'root' : 'any'
        const d = drillOf(`chord:${root}:${q}:${v}`)
        if (d.kind !== 'chord') throw new Error('unreachable')
        const { counts } = ruler(d, d.answer)
        const build = drillOf(`chord:${root}:${q}:${v}`, { build: true }).detail!
        const intro = drillOf(`chord:${root}:${q}:${v}`, { intro: true }).detail!
        const learn = libraryEntry(
          { root, type: 'chord', quality: q, inversion: 0 },
          { tonic: root, mode: 'major' },
        )
        for (const line of [build, intro, learn.explain]) {
          expect(said(line), line).toEqual(counts)
          expect(line).not.toMatch(/half[- ]step/i)
        }
        // Learn's keys are the ones it counts
        expect(learn.tones.slice(1).map((t) => t.note - learn.tones[0]!.note)).toEqual(counts)
      }
    },
  )

  it.each(Object.keys(SCALES))('%s scale: hint 2 and Learn say the ruler’s counts', (q) => {
    for (const root of ROOTS) {
      const d = drillOf(`scale:${root}:${q}:updown1`)
      if (d.kind !== 'scale') throw new Error('unreachable')
      const { say, counts } = ruler(d, d.target)
      const learn = libraryEntry(
        { root, type: 'scale', quality: q, inversion: 0 },
        { tonic: root, mode: 'major' },
      ).explain
      for (const line of [say, learn]) {
        expect(said(line), line).toEqual(counts)
        expect(line).not.toMatch(/half[- ]step/i)
      }
    }
  })

  it.each(ROOTS)('Find %s: hint 2 counts it on the ruler', (root) => {
    const d = drillOf(`geo:${root}`)
    if (d.kind !== 'note') throw new Error('unreachable')
    const h = hintsFor(d).find((h) => h.level === 2)!
    // the ruler runs one octave from its anchor: the note's place on it
    expect(said(h.say)).toEqual([(((d.answer[0]! - h.ruler!.from) % 12) + 12) % 12])
  })

  it.each(['I', 'ii', 'V', 'vi', 'vii°'])('the %s chord in a key: its counts on the ruler', (n) => {
    for (const root of ROOTS) {
      const d = drillOf(`rn:${root}:major:${n}`)
      if (d.kind !== 'chordInKey') throw new Error('unreachable')
      const { say, counts } = ruler(d, d.answer)
      expect(said(say)).toEqual(counts)
    }
  })
})

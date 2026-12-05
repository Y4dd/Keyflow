import { describe, expect, it } from 'vitest'
import { CHORDS, drillOf, type Drill } from './drills.ts'
import { keyOf, libraryEntry, ROOTS } from './library.ts'
import { introLine, missLine, WHITE_KEYS } from './why.ts'

type ChordDrill = Drill & { kind: 'chord' | 'build' | 'chordInKey' }
const chord = (item: string) => drillOf(item) as ChordDrill
/** A triad of `quality` (half-steps above the root) on a MIDI root. */
const TRIADS: Record<string, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
}

describe('introLine', () => {
  it.each(Object.entries(CHORDS))('%s: the half-steps Learn’s keys show', (id, q) => {
    const line = introLine(q.word, q.tonal)
    // Learn's tones for C, root position (or any): their gaps are the line's steps
    const tones = libraryEntry(
      { root: 'C', type: 'chord', quality: id, inversion: 0 },
      { tonic: 'C', mode: 'major' },
    ).tones.map((t) => t.note)
    const gaps = tones.slice(1).map((n, i) => n - tones[i]!)
    const said = gaps.length === 2 ? `${gaps[0]} then ${gaps[1]}` : gaps.join(', ')
    expect(line.replace(/ and (\d+) half/, ', $1 half')).toContain(`${said} half-steps`)
    expect(line).toMatch(/It sounds [^.]+\./)
    expect(line.length).toBeLessThanOrEqual(150)
  })

  it('maps the white keys as C major’s own triads', () => {
    const chips = keyOf('C', 'major').chords.map((c) => c.symbol)
    const roots = (sym: RegExp) => chips.filter((c) => sym.test(c)).map((c) => c[0])
    const list = (xs: string[]) => `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`
    expect(WHITE_KEYS.M).toBe(`${list(roots(/^[A-G]$/))} are major`)
    expect(WHITE_KEYS.m).toBe(`${list(roots(/^[A-G]m$/))} are minor`)
    expect(WHITE_KEYS.dim).toBe(`only ${roots(/°$/)[0]} is diminished`)
    expect(introLine('Minor', 'm')).toBe(
      'Minor: 3 then 4 half-steps up from the root. It sounds darker and softer than major. On the white keys alone, D, E and A are minor.',
    )
  })
})

describe('missLine', () => {
  it('the user’s confusion: D minor for D major', () => {
    expect(missLine(chord('chord:D:maj:root'), [62, 65, 69])).toBe(
      'You played D F A: 3 then 4, D minor (white keys alone: D, E and A are minor). For D major, raise F to F♯.',
    )
  })

  // every root, every triad asked against every triad played on the same root
  const cases = ROOTS.flatMap((root, i) =>
    (['maj', 'min'] as const).flatMap((asked) =>
      Object.entries(TRIADS).map(([played, steps]) => ({ root, i, asked, played, steps })),
    ),
  )
  it.each(cases)(
    '$root $asked, playing $played: one fix in the keys’ spelling',
    ({ root, i, asked, played, steps }) => {
      const d = chord(`chord:${root}:${asked}:root`)
      const notes = steps.map((s) => 60 + i + s)
      const right = notes.every((n) => d.tones.includes(n % 12))
      if (right) return // the asked chord itself
      const say = missLine(d, notes)
      // one suggestion, never a report card
      expect(say.match(/For /g)).toHaveLength(1)
      expect(say).toMatch(/\. For .+, (raise|lower) \S+ to \S+\.$/)
      // the note it moves to is spelled as Learn's keys spell the asked chord
      const learn = libraryEntry(
        { root, type: 'chord', quality: asked, inversion: 0 },
        { tonic: root, mode: 'major' },
      ).tones.map((t) => t.name)
      const to = /to (\S+)\.$/.exec(say)![1]!
      expect(learn).toContain(to)
      // a move by a half-step keeps the letter (E♭ to E, never D♯ to E), unless that letter
      // would need C♭, F♭, E♯ or B♯: then the white key's own name (raise E to F)
      const from = /(?:raise|lower) (\S+) to/.exec(say)![1]!
      expect(from[0] === to[0] || from.length === 1).toBe(true)
      expect(say).not.toMatch(/♯♯|♭♭|𝄪|𝄫/)
      expect(say).toContain(played)
      expect(say.length).toBeLessThanOrEqual(120)
    },
  )

  it('the 9ths, drilled only rootless, still get their first line', () => {
    expect(drillOf('chord:D:m9:rootless', { intro: true }).detail).toMatch(
      /^Minor 9th: 3, 4, 3 and 4 half-steps up from the root. It sounds smooth and lush. The 3rd, 5th, 7th and 9th. The root is optional.$/,
    )
  })

  it('a wrong root: start there, one step only', () => {
    expect(missLine(chord('chord:D:maj:root'), [64, 68, 71])).toBe(
      'You played E G♯ B: 4 then 3, E major. For D major, start from D.',
    )
  })

  it('an extra note: leave it out', () => {
    expect(missLine(chord('chord:C:maj:root'), [60, 64, 67, 70])).toBe(
      'You played C E G B♭: 4, 3 and 3, C7. For C major, leave out B♭.',
    )
  })

  it('an inversion names what was played, without the half-steps', () => {
    expect(missLine(chord('chord:E:min:any'), [52, 55, 60])).toBe(
      'You played E G C: C major over E. For E minor, lower C to B.',
    )
  })

  it('nothing it can name: the notes and one fix', () => {
    expect(missLine(chord('chord:D:maj:root'), [62, 66, 70])).toMatch(
      /^You played D F♯ A♯: .*For D major, lower A♯ to A\.$/,
    )
  })

  it('a chord in a key gets no fix, which would answer the riddle', () => {
    expect(missLine(chord('rn:G:major:vi'), [55, 59, 62])).toBe(
      'You played G B D: 4 then 3, G major (white keys alone: C, F and G are major).',
    )
  })

  it('two guide tones: no half-steps from a power chord', () => {
    expect(missLine(chord('chord:C:maj7:guide'), [63, 70])).toBe(
      'You played E♭ B♭: E♭5. For Cmaj7 guide tones, raise E♭ to E.',
    )
  })
})

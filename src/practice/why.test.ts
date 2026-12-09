import { describe, expect, it } from 'vitest'
import { CHORDS, drillOf, type Drill } from './drills.ts'
import { keyOf, libraryEntry, ROOTS } from './library.ts'
import { introLine, missOf, ruleOf, WHITE_KEYS } from './why.ts'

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
  // its numbers are held to the ruler's and Learn's in counts.test.ts (P4-T20)
  it.each(Object.entries(CHORDS))('%s: the keys up from the root, then the sound', (_, q) => {
    const line = introLine(q.word, q.tonal)
    expect(line).toMatch(
      /^[^:]+: [\d, and]+ keys up from the root, counting black keys\.\nIt sounds [^.]+\./,
    )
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
      'Minor: 3 and 7 keys up from the root, counting black keys.\nIt sounds darker and softer than major. On the white keys alone, D, E and A are minor.',
    )
  })
})

const MAJOR_MINOR =
  'Major and minor share the root and top note. Only the middle note (the 3rd) moves: 4 keys up from the root for major, 3 for minor.'

describe('ruleOf', () => {
  it('major and minor: the sentence worded the same every time', () => {
    expect(ruleOf('M', 'm')).toBe(MAJOR_MINOR)
    expect(ruleOf('m', 'M')).toBe(MAJOR_MINOR)
    expect(ruleOf('M', '7')).toBeNull() // no rule for two not one key apart
  })

  it.each(Object.entries(CHORDS))('%s has a sentence, in the same form', (_, q) => {
    const other = Object.values(CHORDS).find((o) => ruleOf(q.tonal, o.tonal))!
    expect(ruleOf(q.tonal, other.tonal)).toMatch(
      /^[A-Z0-9][^.]+ and [^.]+ share the root[^.]*\. Only [^:]+ moves: \d+ keys up from the root for [^,]+, \d+ for [^.]+\.$/,
    )
  })

  it('counts the keys from tonal’s intervals', () => {
    expect(ruleOf('dim', 'm')).toBe(
      'Minor and diminished share the root and middle note. Only the top note (the 5th) moves: 7 keys up from the root for minor, 6 for diminished.',
    )
    expect(ruleOf('maj7', '7')).toContain(
      '11 keys up from the root for major 7th, 10 for dominant 7th.',
    )
  })
})

describe('missOf', () => {
  it('the user’s confusion: D minor for D major, one action on the keys', () => {
    expect(missOf(chord('chord:D:maj:root'), [62, 65, 69])).toEqual({
      act: 'Middle note one key up: F → F♯.',
      played: 'You played D minor.',
      keys: [{ note: 66, label: 'F♯', degree: '3' }],
      why: `D minor… D major. ${MAJOR_MINOR}`,
    })
  })

  // every root, every triad asked against every triad played on the same root
  const cases = ROOTS.flatMap((root, i) =>
    (['maj', 'min'] as const).flatMap((asked) =>
      Object.entries(TRIADS).map(([played, steps]) => ({ root, i, asked, played, steps })),
    ),
  )
  it.each(cases)(
    '$root $asked, playing $played: one action in the keys’ spelling, its key marked',
    ({ root, i, asked, played, steps }) => {
      const d = chord(`chord:${root}:${asked}:root`)
      const notes = steps.map((s) => 60 + i + s)
      if (notes.every((n) => d.tones.includes(n % 12))) return // the asked chord itself
      const miss = missOf(d, notes)
      const act = miss.act!
      const m = /^Middle note one key (up|down): (\S+) → (\S+)\.$|^Play (\S+), not (\S+)\.$/.exec(
        act,
      )
      expect(m).not.toBeNull()
      const [from, to] = m![2] ? [m![2], m![3]!] : [m![5]!, m![4]!]
      // the note it moves to is spelled as Learn's keys spell the asked chord, and marked
      const learn = libraryEntry(
        { root, type: 'chord', quality: asked, inversion: 0 },
        { tonic: root, mode: 'major' },
      ).tones.map((t) => t.name)
      expect(learn).toContain(to)
      expect(miss.keys).toHaveLength(1)
      expect(miss.keys[0]!.label).toBe(to)
      // the moved note is the one held a key away: the middle one gets the middle-note words
      const moved = notes.find((n) => Math.abs(n - miss.keys[0]!.note) === 1)!
      expect(moved).toBeDefined()
      expect(m![1] !== undefined).toBe(moved === notes[1])
      // a move by a half-step keeps the letter (E♭ to E, never D♯ to E), unless that letter
      // would need C♭, F♭, E♯ or B♯: then the white key's own name (E to F)
      expect(from[0] === to[0] || from.length === 1).toBe(true)
      expect(act).not.toMatch(/♯♯|♭♭|𝄪|𝄫/)
      expect(miss.played).toContain(played)
      expect(act.length).toBeLessThanOrEqual(40)
      // the rule of the two, worded as always, when they are one key apart (not major and
      // diminished, or minor and augmented)
      const tonal = { major: 'M', minor: 'm', diminished: 'dim', augmented: 'aug' }[played]!
      const rule = ruleOf(d.quality, tonal)
      const heard = miss.played.slice('You played '.length, -1)
      expect(miss.why).toBe(rule && `${heard}… ${d.chordName}. ${rule}`)
    },
  )

  it('the 9ths, drilled only rootless, still get their first line', () => {
    expect(drillOf('chord:D:m9:rootless', { intro: true }).detail).toMatch(
      /^Minor 9th: 3, 7, 10 and 14 keys up from the root, counting black keys.\nIt sounds smooth and lush. The 3rd, 5th, 7th and 9th. The root is optional.$/,
    )
  })

  it('a wrong root: start there, marked below the notes held', () => {
    expect(missOf(chord('chord:D:maj:root'), [64, 68, 71])).toMatchObject({
      act: 'Start from D.',
      played: 'You played E major.',
      keys: [{ note: 62, label: 'D' }],
    })
  })

  it('a triad over a bass (F/G): its root added above the bass, the bass on the keyboard', () => {
    expect(missOf(chord('chord:F:maj:over2'), [43, 57, 60])).toMatchObject({
      act: 'Add F.',
      keys: [{ note: 53, label: 'F' }],
    })
    // G an octave under F2 is off the keyboard: marked over F2 instead
    expect(missOf(chord('chord:F:maj:over2'), [41, 45, 48, 55])).toMatchObject({
      act: 'Put G at the bottom.',
      keys: [{ note: 43, label: 'G' }],
    })
  })

  it('an extra note: leave it out, nothing to mark', () => {
    expect(missOf(chord('chord:C:maj:root'), [60, 64, 67, 70])).toMatchObject({
      act: 'Leave out B♭.',
      played: 'You played C7.',
      keys: [],
      why: null, // C7 and C major aren't one key apart: no rule
    })
  })

  it('a missing note: add it above the root held', () => {
    expect(missOf(chord('chord:C:m7:any'), [48, 51, 55])).toMatchObject({
      act: 'Add B♭.',
      keys: [{ note: 58, label: 'B♭' }],
    })
  })

  it('a top note a key off: play the right one, not the middle-note words', () => {
    expect(missOf(chord('chord:E:min:any'), [52, 55, 60])).toMatchObject({
      act: 'Play B, not C.',
      played: 'You played C major over E.',
      keys: [{ note: 59, label: 'B' }],
      why: null, // another root: no rule
    })
  })

  it('the rule of the pair played and asked, when there is one', () => {
    expect(missOf(chord('chord:D:maj:root'), [62, 66, 70])).toMatchObject({
      act: 'Play A, not A♯.',
      played: 'You played D augmented.',
      why: 'D augmented… D major. Major and augmented share the root and middle note. Only the top note (the 5th) moves: 7 keys up from the root for major, 8 for augmented.',
    })
  })

  it('nothing it can name: the notes, and no why after', () => {
    expect(missOf(chord('chord:D:maj:root'), [62, 63, 69])).toMatchObject({
      act: 'Play F♯, not D♯.',
      played: 'You played D D♯ A.',
      why: null,
    })
  })

  it('the right notes in another order: the bass to put at the bottom', () => {
    expect(missOf(chord('chord:F:m7:inv1'), [53, 56, 60, 63])).toEqual({
      act: 'Put A♭ at the bottom.',
      played: 'You played the right notes.',
      keys: [{ note: 44, label: 'A♭', degree: '3' }],
      why: null,
    })
  })

  it('a chord in a key gets no action, which would answer the riddle', () => {
    expect(missOf(chord('rn:G:major:vi'), [55, 59, 62])).toMatchObject({
      act: null,
      played: 'You played G major.',
      keys: [],
    })
  })

  it('a 7th for a 7th one key away: their rule', () => {
    expect(missOf(chord('chord:C:7:any'), [48, 52, 55, 59]).why).toBe(
      'Cmaj7… C7. Major 7th and dominant 7th share the root, 3rd and 5th. Only the 7th moves: 11 keys up from the root for major 7th, 10 for dominant 7th.',
    )
  })

  it('names a wrong note as the chord heard spells it, so the two lines agree', () => {
    expect(missOf(chord('chord:D:sus4:root'), [62, 66, 69])).toMatchObject({
      act: 'Middle note one key up: F♯ → G.',
      played: 'You played D major.',
    })
  })

  it('no rule on an inversion drill, whose middle and top notes are others', () => {
    expect(missOf(chord('chord:D:maj:inv1'), [62, 65, 69]).why).toBeNull()
  })

  it('two guide tones: one key', () => {
    expect(missOf(chord('chord:C:maj7:guide'), [63, 70])).toMatchObject({
      act: 'Play E, not E♭.',
      keys: [{ note: 64, label: 'E' }],
    })
  })
})

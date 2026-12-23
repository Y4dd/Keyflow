import { Chord, Note, Scale } from 'tonal'
import { describe, expect, it } from 'vitest'
import { CURRICULUM } from './curriculum.ts'
import type { Key } from '../music/harmony.ts'
import { PROGRESSIONS } from '../music/progressions.ts'
import { CHORDS, drillOf, SCALES } from './drills.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, NEO_SOUL_DRIFT, SOUL_GROOVE } from '../grooves/library.ts'
import { barsOf, chartOf } from '../grooves/chart.ts'
import {
  grooveRow,
  keyOf,
  secondaryOf,
  LIBRARY,
  hearEach,
  libraryEntry,
  progressionHear,
  heldVoicing,
  marksOf,
  progressionLabels,
  soundingIn,
  progressionsWith,
  slashLine,
  ROOTS,
  THIRTEENTH,
  voicingOf,
  shapesOf,
  voicingsOf,
  type LibraryKey,
  type Pick,
} from './library.ts'

/** In the root's major key unless a key is given. */
const entry = (p: Pick, k: LibraryKey = { tonic: p.root, mode: 'major' }) => libraryEntry(p, k)
const chroma = (n: string) => Note.chroma(n)!
const curriculum = new Set(CURRICULUM.flatMap((u) => u.items))
const every: Pick[] = LIBRARY.flatMap((g) =>
  g.qualities.flatMap((quality) =>
    ROOTS.map((root) => ({ root, type: g.type, quality, inversion: 0 })),
  ),
)

describe('LIBRARY', () => {
  it('is the curriculum’s triads, 7ths and scales', () => {
    expect(LIBRARY.map((g) => g.qualities)).toEqual([
      ['min', 'maj', 'dim', 'sus2', 'sus4'],
      ['m7', '7', 'maj7'],
      ['major', 'minor', 'minPent', 'blues', 'dorian', 'majPent', 'mixolydian'],
    ])
  })

  it('shows each root position as the curriculum’s own item', () => {
    for (const p of every) expect(curriculum.has(entry(p).item), p.quality).toBe(true)
  })
})

describe('libraryEntry, chords', () => {
  it('marks the notes tonal gives, bass first for each inversion', () => {
    for (const root of ['C', 'Eb', 'F#', 'A', 'Bb'])
      for (const quality of ['maj', 'min', 'dim', 'sus4', 'm7', '7', 'maj7']) {
        const tonal = Chord.getChord(CHORDS[quality as keyof typeof CHORDS].tonal, root).notes
        for (let inversion = 0; inversion < tonal.length; inversion++) {
          const e = entry({ root, type: 'chord', quality, inversion })
          const notes = e.tones.map((t) => t.note)
          expect(notes.map((n) => n % 12).sort()).toEqual(tonal.map(chroma).sort())
          expect(notes[0]! % 12).toBe(chroma(tonal[inversion]!))
          expect(notes).toEqual([...notes].sort((a, b) => a - b))
          expect(e.inversions).toBe(tonal.length)
        }
      }
  })

  it('labels degrees and names, and titles the inversion', () => {
    const e = entry({ root: 'Eb', type: 'chord', quality: 'min', inversion: 1 })
    expect(e.title).toBe('E♭ minor, 1st inversion')
    expect(e.tones.map((t) => `${t.name} ${t.degree}`)).toEqual(['G♭ ♭3', 'B♭ 5', 'E♭ R'])
    expect(e.item).toBe('chord:Eb:min:inv1')
    // in a key where it's neither diatonic nor a secondary dominant (I7 in G is the V7 of IV)
    const d = entry(
      { root: 'G', type: 'chord', quality: '7', inversion: 0 },
      { tonic: 'C', mode: 'minor' },
    )
    expect(d.title).toBe('G7')
    expect(d.tones.map((t) => t.degree)).toEqual(['R', '3', '5', '♭7'])
    expect(e.tones.map((t) => t.tag)).toEqual(['3', '5', 'R']) // each tag's colour (P4-T7)
  })

  it('opens the drill of the item shown', () => {
    const e = entry({ root: 'D', type: 'chord', quality: 'm7', inversion: 2 })
    const d = drillOf(e.item)
    expect(d.kind === 'chord' && d.answer).toEqual(e.tones.map((t) => t.note))
  })

  it('hears the chord as a block, then broken', () => {
    const e = entry({ root: 'C', type: 'chord', quality: 'maj', inversion: 0 })
    const ons = e.hear.filter((x) => x.kind === 'noteOn')
    const notes = e.tones.map((t) => t.note)
    expect(ons.map((x) => x.kind === 'noteOn' && x.note)).toEqual([...notes, ...notes])
    expect(ons.slice(0, 3).every((x) => (x.at ?? 0) === 0)).toBe(true)
    expect(e.hear.filter((x) => x.kind === 'noteOff')).toHaveLength(6) // nothing left held
  })

  it('hears a V7 entry go on to the chord it leads to, after its own block and broken (P8-T3)', () => {
    const c: LibraryKey = { tonic: 'C', mode: 'major' }
    for (const inversion of [0, 2]) {
      const e = entry({ root: 'A', type: 'chord', quality: '7', inversion }, c)
      const notes = e.tones.map((t) => t.note)
      const ons = e.hear.filter((x) => x.kind === 'noteOn')
      const played = (xs: typeof ons) => xs.map((x) => x.kind === 'noteOn' && x.note)
      expect(played(ons.slice(0, 8))).toEqual([...notes, ...notes])
      // Dm7 in root position, its D a 5th under the A played
      const a = notes.find((n) => n % 12 === 9)!
      expect(played(ons.slice(8))).toEqual([a - 7, a - 4, a, a + 3])
      // struck together after the broken chord ends, and released
      const last = Math.max(...e.hear.slice(0, 16).map((x) => x.at ?? 0))
      expect(new Set(ons.slice(8).map((x) => x.at)).size).toBe(1)
      expect(ons[8]!.at).toBeGreaterThan(last)
      expect(e.hear.filter((x) => x.kind === 'noteOff')).toHaveLength(12)
    }
    // a chord that isn't one of the key's V7s plays as before
    const g7 = entry({ root: 'G', type: 'chord', quality: '7', inversion: 0 }, c)
    expect(g7.hear.filter((x) => x.kind === 'noteOn')).toHaveLength(8)
  })

  it('resolves every V7 of both modes to its own chord, a 5th under its root, in any inversion', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const tonic of ['C', 'Eb', 'F#'])
        for (const s of secondaryOf(tonic, mode))
          for (const inversion of [0, 1, 2, 3]) {
            const e = entry({ ...s.pick, inversion }, { tonic, mode })
            const ons = e.hear
              .filter((x) => x.kind === 'noteOn')
              .map((x) => x.kind === 'noteOn' && x.note)
            const to = ons.slice(8) as number[]
            const v = e.tones.find((t) => t.note % 12 === chroma(s.pick.root))!.note
            expect(to[0]).toBe(v - 7)
            expect(to.map((n) => n % 12)).toEqual(
              Chord.get(
                Note.pitchClass(s.to.pick.root) +
                  CHORDS[s.to.pick.quality as keyof typeof CHORDS].tonal,
              ).notes.map(chroma),
            )
          }
  })
})

describe('libraryEntry, scales', () => {
  it('marks one octave of tonal’s scale, root to root', () => {
    for (const root of ROOTS)
      for (const quality of LIBRARY[2]!.qualities) {
        const tonal = Scale.get(`${root} ${SCALES[quality as keyof typeof SCALES].tonal}`).notes
        const e = entry({ root, type: 'scale', quality, inversion: 0 })
        const notes = e.tones.map((t) => t.note)
        expect(notes.slice(0, -1).map((n) => n % 12)).toEqual(tonal.map(chroma))
        expect(notes.at(-1)).toBe(notes[0]! + 12)
      }
  })

  it('labels degrees, gives the steps, and hears it up and down', () => {
    const e = entry({ root: 'A', type: 'scale', quality: 'blues', inversion: 0 })
    expect(e.title).toBe('A blues')
    expect(e.tones.map((t) => `${t.name} ${t.degree}`)).toEqual([
      'A R',
      'C ♭3',
      'D 4',
      'E♭ ♭5',
      'E 5',
      'G ♭7',
      'A R',
    ])
    expect(e.tones.map((t) => t.tag)).toEqual(['R', '3', 'ext', '5', '5', '7', 'R'])
    const ons = e.hear.flatMap((x) => (x.kind === 'noteOn' ? [x.note] : []))
    const up = e.tones.map((t) => t.note)
    expect(ons).toEqual([...up, ...up.slice(0, -1).reverse()])
  })
})

describe('the explanation (P4-T11)', () => {
  const chords = Object.keys(CHORDS)
  const chord = (root: string, quality: string, inversion = 0) =>
    entry({ root, type: 'chord', quality, inversion }).explain
  const scale = (quality: string) => entry({ root: 'C', type: 'scale', quality, inversion: 0 })

  it('builds a chord from its root’s major scale, then names its bass', () => {
    expect(chord('C', 'maj')).toBe(
      'Major: 4 and 7 keys up from the root, the 1st, 3rd and 5th of C major. Root position: the root, C, is lowest. On the white keys alone, C, F and G are major.',
    )
    // P4-T18: the white-key map, for the triads the white keys make
    expect(chord('E', 'min')).toContain('On the white keys alone, D, E and A are minor.')
    expect(chord('B', 'dim')).toContain('On the white keys alone, only B is diminished.')
    expect(chord('C', 'aug')).not.toContain('white keys')
    expect(chord('F', 'm7', 2)).toBe(
      'Minor 7th: 3, 7 and 10 keys up from the root, the 1st, 3rd, 5th and 7th of F major, with the 3rd and 7th one key down (A♭ and E♭, not A and E). 2nd inversion: the 5th, C, is lowest.',
    )
    expect(chord('D', 'sus4', 1)).toBe(
      'Sus4: 5 and 7 keys up from the root, the 1st, 4th and 5th of D major, the 4th in place of the 3rd. 1st inversion: the 4th, G, is lowest.',
    )
    expect(chord('Bb', '9')).toMatch(
      /^Dominant 9th: 4, 7, 10 and 14 keys up from the root, the 1st, 3rd, 5th, 7th and 9th of B♭ major, with the 7th one key down \(A♭, not A\)\./,
    )
    expect(chord('C', 'aug')).toMatch(/with the 5th one key up \(G♯, not G\)\./)
  })

  it('names the bass the keys show and their own spellings, short enough to fit', () => {
    for (const root of ROOTS)
      for (const quality of chords) {
        const n = entry({ root, type: 'chord', quality, inversion: 0 }).inversions
        // LearnPanel shows four inversion chips at most, so a 9th's 4th isn't reachable
        for (let inversion = 0; inversion < Math.min(n, 4); inversion++) {
          const e = entry({ root, type: 'chord', quality, inversion })
          const shown = new Set(e.tones.map((t) => t.name))
          expect(e.explain, `${root}${quality}/${inversion}`).toContain(
            `, ${e.tones[0]!.name}, is lowest.`,
          )
          // every changed note named is one the keys show
          const changed = /\(([^()]+), not /.exec(e.explain)?.[1]?.split(/, | and /) ?? []
          for (const name of changed) expect(shown.has(name), `${name} in ${e.explain}`).toBe(true)
          // three lines of Learn's column at 1280×720 (measured); a longer one breaks the fit
          expect(e.explain.length, e.explain).toBeLessThanOrEqual(225)
        }
      }
  })

  it('spells no double sharp or flat, for every chord a key’s chips show', () => {
    for (const tonic of ROOTS)
      for (const mode of ['major', 'minor'] as const)
        for (const sevenths of [false, true])
          for (const c of keyOf(tonic, mode, sevenths).chords)
            for (let inversion = 0; inversion < (sevenths ? 4 : 3); inversion++) {
              const e = entry({ ...c.pick, inversion }, { tonic, mode }).explain
              expect(e, e).not.toMatch(/♯♯|♭♭/)
              expect(e.length, e).toBeLessThanOrEqual(225)
            }
    // G♯'s major 7th is F𝄪, said as the key it is
    expect(chord('G#', 'm7b5')).toContain('(B, D and F♯, not B♯, D♯ and G)')
  })

  // every root and scale: pitches are right, a 7-note scale is spelled by degree (each letter once,
  // D♭ minor's 6th is B♭♭), and Learn's names are the drills' names
  const pretty = (n: string) => n[0] + n.slice(1).replaceAll('b', '♭').replaceAll('#', '♯')
  const heptatonic = ['major', 'minor', 'dorian', 'mixolydian']
  const scales = ROOTS.flatMap((root) =>
    Object.keys(SCALES).map((quality) => [root, quality] as const),
  )
  it.each(scales)('spells %s %s by degree, pitches unchanged, Learn agreeing', (root, quality) => {
    const s = SCALES[quality as keyof typeof SCALES]
    const d = drillOf(`scale:${root}:${quality}:updown1`)
    if (d.kind !== 'scale') throw new Error('unreachable')
    const notes = Scale.get(`${root} ${s.tonal}`).notes
    // a name is always its own pitch class
    d.names.forEach((n, p) =>
      expect(chroma(n.replaceAll('♭', 'b').replaceAll('♯', '#')), n).toBe(p),
    )
    const e = entry({ root, type: 'scale', quality, inversion: 0 }, { tonic: root, mode: 'major' })
    if (heptatonic.includes(quality)) {
      expect(notes.map((n) => d.names[chroma(n)]!)).toEqual(notes.map(pretty))
      expect(new Set(notes.map((n) => d.names[chroma(n)]![0])).size).toBe(7)
      expect(e.tones.slice(0, 7).map((t) => t.name)).toEqual(notes.map(pretty))
      // the "(X, not Y)" clause says the scale's own names
      for (const [, said] of e.explain.matchAll(/\(([^()]*), not [^()]*\)/g)) {
        for (const name of said!.split(/, | and /)) expect(notes.map(pretty), name).toContain(name)
      }
    }
  })

  it('says a D♭ minor scale’s 6th is B♭♭, not A', () => {
    const e = entry({ root: 'Db', type: 'scale', quality: 'minor', inversion: 0 }).explain
    expect(e).toContain('(F♭, B♭♭ and C♭, not F, B♭ and C)')
    expect(drillOf('scale:Db:minor:updown1').names[9]).toBe('B♭♭')
  })

  it('counts a scale’s keys up from the root, then compares it with the major scale', () => {
    expect(scale('major').explain).toBe(
      '2, 4, 5, 7, 9, 11 and 12 keys up from the root. The other scales and the chords here are measured against it.',
    )
    expect(scale('minor').explain).toBe(
      '2, 3, 5, 7, 8, 10 and 12 keys up from the root. Against C major: the 3rd, 6th and 7th one key down (E♭, A♭ and B♭, not E, A and B).',
    )
    expect(scale('blues').explain).toBe(
      '3, 5, 6, 7, 10 and 12 keys up from the root. Against C major: the 3rd and 7th one key down (E♭ and B♭, not E and B); the ♭5, G♭, added beside the 5th; no 2nd or 6th.',
    )
    for (const root of ROOTS)
      for (const quality of LIBRARY[2]!.qualities) {
        const e = entry({ root, type: 'scale', quality, inversion: 0 })
        expect(e.explain.length, e.explain).toBeLessThanOrEqual(225)
      }
  })
})

describe('the key’s diatonic chords', () => {
  it('spells the major key’s triads and picks them by the curriculum’s roots', () => {
    const { key } = entry({ root: 'Db', type: 'chord', quality: 'maj', inversion: 0 })
    expect(key.name).toBe('D♭ major')
    expect(key.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual([
      'I D♭',
      'ii E♭m',
      'iii Fm',
      'IV G♭',
      'V A♭',
      'vi B♭m',
      'vii° C°',
    ])
    expect(key.chords[3]!.pick).toEqual({ root: 'Gb', type: 'chord', quality: 'maj', inversion: 0 })
    // shown as G♭, drilled as the curriculum's F♯ item
    const gb = entry(key.chords[3]!.pick, { tonic: 'Db', mode: 'major' })
    expect(gb.title).toBe('G♭, the IV chord in D♭ major')
    expect(gb.item).toBe('chord:F#:maj:root')
    // C♭ as E♭ minor spells it, drilled as the curriculum's B item
    const ebMinor: LibraryKey = { tonic: 'Eb', mode: 'minor' }
    const cb = entry({ root: 'Cb', type: 'chord', quality: 'maj', inversion: 0 }, ebMinor)
    expect([cb.title, cb.item, cb.key.name]).toEqual([
      'C♭, the ♭VI chord in E♭ minor',
      'chord:B:maj:root',
      'E♭ minor',
    ])
  })

  it('keeps the key while one of its chords is shown', () => {
    const cMinor: LibraryKey = { tonic: 'C', mode: 'minor' }
    const home = entry({ root: 'C', type: 'chord', quality: 'min', inversion: 0 }, cMinor)
    const iv = entry(home.key.chords[3]!.pick, cMinor)
    expect(iv.title).toBe('Fm, the iv chord in C minor')
    expect(iv.tones.map((t) => t.name)).toEqual(['F', 'A♭', 'C'])
    expect(iv.key).toEqual({ ...home.key, shown: 3 })
    expect(home.key.shown).toBe(0)
    expect(home.key.chords.map((c) => c.numeral)).toEqual([
      'i',
      'ii°',
      '♭III',
      'iv',
      'v',
      '♭VI',
      '♭VII',
    ])
    const inv = entry({ ...iv.key.chords[6]!.pick, inversion: 1 }, cMinor)
    expect(inv.title).toBe('B♭, 1st inversion, the ♭VII chord in C minor')
    expect(inv.item).toBe('chord:Bb:maj:inv1')
    // not one of the key's chords: named on its own, nothing shown in the row
    const off = entry({ root: 'D', type: 'chord', quality: 'min', inversion: 0 }, cMinor)
    expect([off.title, off.key.shown]).toEqual(['D minor', -1])
    const maj7 = entry({ root: 'F', type: 'chord', quality: 'maj7', inversion: 0 }, cMinor)
    expect([maj7.title, maj7.key.shown]).toEqual(['Fmaj7', -1])
  })

  it('shows the diatonic 7ths while a 7th is shown (P3-T9)', () => {
    const cMinor: LibraryKey = { tonic: 'C', mode: 'minor' }
    const iv7 = entry({ root: 'F', type: 'chord', quality: 'm7', inversion: 0 }, cMinor)
    expect([iv7.title, iv7.key.shown]).toEqual(['Fm7, the iv7 chord in C minor', 3])
    expect(iv7.key.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual([
      'i7 Cm7',
      'iiø7 Dm7♭5',
      '♭IIImaj7 E♭maj7',
      'iv7 Fm7',
      'v7 Gm7',
      '♭VImaj7 A♭maj7',
      '♭VII7 B♭7',
    ])
    const cMajor: LibraryKey = { tonic: 'C', mode: 'major' }
    const v7 = entry({ root: 'G', type: 'chord', quality: '7', inversion: 0 }, cMajor)
    expect(v7.title).toBe('G7, the V7 chord in C major')
    expect(v7.key.chords.map((c) => c.symbol)).toEqual([
      'Cmaj7',
      'Dm7',
      'Em7',
      'Fmaj7',
      'G7',
      'Am7',
      'Bm7♭5',
    ])
    // half-diminished isn't one of the library's own qualities, but it shows and drills
    const half = entry(v7.key.chords[6]!.pick, cMajor)
    expect([half.title, half.item]).toEqual([
      'Bm7♭5, the viiø7 chord in C major',
      'chord:B:m7b5:any',
    ])
    expect(half.tones.map((t) => t.degree)).toEqual(['R', '♭3', '♭5', '♭7'])
  })

  it('spells a minor key’s triads, and a scale shows none of them as its own', () => {
    const { key } = entry(
      { root: 'D', type: 'scale', quality: 'dorian', inversion: 0 },
      { tonic: 'D', mode: 'minor' },
    )
    expect(key.name).toBe('D minor')
    expect(key.shown).toBe(-1)
    expect(key.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual([
      'i Dm',
      'ii° E°',
      '♭III F',
      'iv Gm',
      'v Am',
      '♭VI B♭',
      '♭VII C',
    ])
  })
})

describe('every key', () => {
  it('shows each of its seven chords as the curriculum’s item, the key kept', () => {
    for (const tonic of ROOTS)
      for (const mode of ['major', 'minor'] as const) {
        const k: LibraryKey = { tonic, mode }
        const { key } = entry({ root: tonic, type: 'chord', quality: 'maj', inversion: 0 }, k)
        key.chords.forEach((c, i) => {
          const e = entry(c.pick, k)
          expect(e.key.shown, `${tonic} ${mode} ${c.numeral}`).toBe(i)
          expect(curriculum.has(e.item), e.item).toBe(true)
          expect(e.title).toBe(`${c.symbol}, the ${c.numeral} chord in ${key.name}`)
        })
      }
  })
})

describe('the key’s spelling', () => {
  it('spells the tonic as Jam does: D♭ in minor is C♯ minor', () => {
    const { key } = entry(
      { root: 'Db', type: 'chord', quality: 'min', inversion: 0 },
      { tonic: 'Db', mode: 'minor' },
    )
    expect(key.name).toBe('C♯ minor')
    expect(key.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual([
      'i C♯m',
      'ii° D♯°',
      '♭III E',
      'iv F♯m',
      'v G♯m',
      '♭VI A',
      '♭VII B',
    ])
    expect(key.shown).toBe(0)
  })
})

describe('the groove’s own chords (P3-T9)', () => {
  it('leaves off a chart’s chords the library doesn’t hold, so each one shown opens (P7-T10)', () => {
    const key = { tonic: 0, mode: 'major' } as const
    const { chart } = chartOf(
      barsOf('| Dm7 | G13 | C6 | Eb7 | G7#9 | Cadd9 | C/E | F#dim7 | A7 |'),
      key,
    )
    const row = grooveRow(
      key,
      chart!.progression.map((p) => p.rn),
      'major pentatonic',
    )
    expect(row.chords.map((c) => c.symbol)).toEqual(['Dm7', 'E♭7', 'A7'])
    for (const c of row.chords)
      expect(() => libraryEntry(c.pick, { tonic: 'C', mode: 'major' })).not.toThrow()
  })

  const rns = (g: { progression: { rn: string }[] }) => g.progression.map((p) => p.rn)
  const grooveChords = (key: Key, numerals: string[]) =>
    grooveRow(key, numerals, 'minor pentatonic')

  it('lists each chord once, by numeral in the groove’s key, as a pick at its root', () => {
    const d = grooveChords({ tonic: 2, mode: 'minor' }, rns(ELECTRO_FUNK_VAMP))
    expect(d.name).toBe('D minor')
    expect(d.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual(['i7 Dm7', 'IV7 G7'])
    expect(d.chords[1]!.pick).toEqual({ root: 'G', type: 'chord', quality: '7', inversion: 0 })
    // transposed: only the tonic moves
    const e = grooveChords({ tonic: 4, mode: 'minor' }, rns(ELECTRO_FUNK_VAMP))
    expect(e.chords.map((c) => c.symbol)).toEqual(['Em7', 'A7'])
    const soul = grooveChords({ tonic: 3, mode: 'major' }, rns(SOUL_GROOVE))
    expect(soul.chords.map((c) => c.symbol)).toEqual(['E♭maj7', 'Cm7', 'Fm7', 'B♭7'])
    const f = grooveChords({ tonic: 5, mode: 'minor' }, rns(NEO_SOUL_DRIFT))
    expect(f.chords.map((c) => `${c.numeral} ${c.symbol}`)).toEqual([
      'i9 Fm9',
      'iv9 B♭m9',
      '♭VImaj7 D♭maj7',
      '♭VII9 E♭9',
    ])
    // a ninth shows its five notes and drills
    const fm9 = libraryEntry(f.chords[0]!.pick, { tonic: 'F', mode: 'minor' })
    expect(fm9.title).toBe('Fm9')
    expect(fm9.tones.map((t) => `${t.name} ${t.degree}`)).toEqual([
      'F R',
      'A♭ ♭3',
      'C 5',
      'E♭ ♭7',
      'G 9',
    ])
    expect(fm9.item).toBe('chord:F:m9:any')
    expect(drillOf(fm9.item).kind).toBe('chord')
  })

  it('names every groove’s chords in every key, each one showable', () => {
    for (const g of GROOVES)
      for (let tonic = 0; tonic < 12; tonic++) {
        const k: LibraryKey = { tonic: ROOTS[tonic]!, mode: g.key.mode }
        const row = grooveRow({ tonic, mode: g.key.mode }, rns(g), g.soloScale)
        expect(row.chords.length, g.id).toBeGreaterThan(0)
        for (const c of row.chords)
          expect(libraryEntry(c.pick, k).tones.length, `${g.id} ${c.symbol}`).toBeGreaterThan(2)
        // and its solo scale (P13-T12), on the key's own tonic, titled as its chip says
        const scale = libraryEntry(row.scale.pick, k)
        expect(scale.title).toBe(row.scale.name)
        expect(scale.tones[0]!.note % 12).toBe(tonic)
      }
    const vamp = grooveRow({ tonic: 2, mode: 'minor' }, rns(ELECTRO_FUNK_VAMP), 'minor pentatonic')
    expect(vamp.scale.name).toBe('D minor pentatonic')
    expect(libraryEntry(vamp.scale.pick, { tonic: 'D', mode: 'minor' }).item).toBe(
      'scale:D:minPent:asc1',
    )
  })

  it('shows a groove’s chord on its own, not as the V7 of a chord the groove hasn’t', () => {
    const d: LibraryKey = { tonic: 'D', mode: 'minor' }
    const g7: Pick = { root: 'G', type: 'chord', quality: '7', inversion: 0 }
    const alone = libraryEntry(g7, d, false)
    expect(alone.title).toBe('G7, the IV7 chord in D minor')
    expect(alone.explain).toMatch(/^Dominant 7th: /)
    expect(alone.hear.length).toBeLessThan(libraryEntry(g7, d).hear.length)
    expect(libraryEntry(g7, d).explain).toMatch(/^It leads to C7 /)
  })
})

describe('secondary dominants (P8-T3)', () => {
  it('lists each key’s, as written, with the chord each is the V7 of', () => {
    const row = (tonic: string, mode: 'major' | 'minor') =>
      secondaryOf(tonic, mode).map((s) => `${s.numeral} ${s.symbol} → ${s.to.symbol}`)
    expect(row('C', 'major')).toEqual([
      'VI7 A7 → Dm7',
      'VII7 B7 → Em7',
      'I7 C7 → Fmaj7',
      'II7 D7 → G7',
      'III7 E7 → Am7',
    ])
    expect(row('Eb', 'major')).toEqual([
      'VI7 C7 → Fm7',
      'VII7 D7 → Gm7',
      'I7 E♭7 → A♭maj7',
      'II7 F7 → B♭7',
      'III7 G7 → Cm7',
    ])
    expect(row('C', 'minor')).toEqual([
      'I7 C7 → Fm7',
      'II7 D7 → Gm7',
      '♭III7 E♭7 → A♭maj7',
      'IV7 F7 → B♭7',
    ])
    // each one's root is a 5th above the chord it leads to
    for (const mode of ['major', 'minor'] as const)
      for (const root of ROOTS)
        for (const s of secondaryOf(root, mode))
          expect((chroma(s.pick.root) - chroma(s.to.pick.root) + 12) % 12).toBe(7)
  })

  it('names a shown one by its chip’s numeral, and says where it leads before how it’s built', () => {
    const c: LibraryKey = { tonic: 'C', mode: 'major' }
    const a7 = entry(secondaryOf('C', 'major')[0]!.pick, c)
    expect([a7.key.shown, a7.key.second]).toEqual([-1, 0])
    expect(a7.title).toBe('A7, the VI7 chord in C major')
    expect(a7.explain).toMatch(/^It leads to Dm7 as G7 leads home to C\. Dominant 7th: /)
    const inv = entry({ ...a7.key.secondary[0]!.pick, inversion: 1 }, c)
    expect(inv.title).toBe('A7, 1st inversion, the VI7 chord in C major')
    // one numeral per chord on the screen (checklist 1): the title names the chip's, no other
    for (const mode of ['major', 'minor'] as const)
      for (const tonic of ROOTS)
        for (const s of secondaryOf(tonic, mode)) {
          const { title } = entry(s.pick, { tonic, mode })
          expect(title).toContain(`, the ${s.numeral} chord in `)
          expect(title).not.toMatch(/V7 of/)
        }
    const cm = entry(secondaryOf('C', 'minor')[3]!.pick, { tonic: 'C', mode: 'minor' })
    expect(cm.explain).toMatch(/^It leads to B♭7 as G7 leads home to Cm\. /)
    // a diatonic chord isn't one, and a scale has none
    const g7 = entry({ root: 'G', type: 'chord', quality: '7', inversion: 0 }, c)
    expect([g7.key.shown, g7.key.second]).toEqual([4, -1])
    // the V7s stay under the key's 7ths too (P13-T12), and a shown V7 keeps the triads
    expect(g7.key.secondary).toEqual(a7.key.secondary)
    expect(a7.key.chords.map((x) => x.numeral)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'])
    expect(
      entry({ root: 'C', type: 'scale', quality: 'major', inversion: 0 }, c).key.secondary,
    ).toEqual([])
  })
})

describe('progressions with a chord (P8-T6)', () => {
  const ids = (root: string, quality: string, tonic: string, mode: 'major' | 'minor') =>
    progressionsWith({ root, type: 'chord', quality, inversion: 0 }, { tonic, mode }).map(
      (p) => p.id,
    )

  it('lists a triad in any chord on its root that holds it, in the key’s mode only', () => {
    expect(ids('G', 'maj', 'C', 'major')).toEqual([
      'ii-V-I',
      'turnaround',
      'soul-VI7',
      'passing-dim',
      'soul-chain',
    ])
    // ii is Dm7 in every progression that has it; F/G's chord is F, so it isn't a V
    expect(ids('D', 'min', 'C', 'major')).toEqual([
      'ii-V-I',
      'turnaround',
      'neo-descent',
      'soul-VI7',
      'passing-dim',
      'soul-chain',
      'slash-V',
    ])
    expect(ids('D', 'min', 'D', 'minor')).toEqual(['dorian-vamp', 'minor-iv'])
    expect(ids('C', 'maj', 'C', 'major')).toHaveLength(9) // the longest list; P10-T5's shaped runs aren't listed
    expect(ids('B', 'dim', 'C', 'major')).toEqual([])
    const scale: Pick = { root: 'C', type: 'scale', quality: 'major', inversion: 0 }
    expect(progressionsWith(scale, { tonic: 'C', mode: 'major' })).toEqual([])
  })

  it('names a slash numeral in the list once, by the key’s notes (checklist 10)', () => {
    const line = (root: string, quality: string, tonic: string, mode: 'major' | 'minor') =>
      slashLine(progressionsWith({ root, type: 'chord', quality, inversion: 0 }, { tonic, mode }), {
        tonic,
        mode,
      })
    expect(line('D', 'min', 'C', 'major')).toBe(
      'A slash puts a note in the bass, as a number counted from the key: in C major, IV/5 is F over G, the key’s 5th note.',
    )
    expect(line('Bb', 'maj', 'C', 'major')).toMatch(
      /in C major, ♭VII\/1 is B♭ over C, the key’s 1st note\.$/,
    )
    expect(line('Eb', 'maj', 'Eb', 'major')).toMatch(/in E♭ major, IV\/5 is A♭ over B♭, /)
    // no slash in the list, no line
    expect(line('G', 'maj', 'C', 'major')).toBeNull()
  })

  it('lists a 7th only where that 7th is, in the key as spelled', () => {
    expect(ids('C', '7', 'C', 'major')).toEqual(['rising-dim']) // I7, not Imaj7
    expect(ids('A', '7', 'C', 'major')).toEqual(['soul-VI7', 'soul-chain'])
    expect(ids('D#', '7', 'F#', 'major')).toEqual(['soul-VI7', 'soul-chain'])
    expect(ids('Eb', '7', 'Gb', 'major')).toEqual(['soul-VI7', 'soul-chain'])
    // a groove's chord outside the key: G7 is the Dorian vamp's IV7 in D minor
    expect(ids('G', '7', 'D', 'minor')).toEqual(['dorian-vamp'])
  })

  it('plays each chord voice-led over its bass, a slash chord’s own bass', () => {
    const slash = PROGRESSIONS.find((p) => p.id === 'slash-V')!
    const noteOns = (low: number) =>
      progressionHear(slash, 'C', low).flatMap((e) =>
        e.kind === 'noteOn' ? [{ at: e.at ?? 0, note: e.note }] : [],
      )
    const events = progressionHear(slash, 'C', 53)
    const ons = noteOns(53)
    const at = [...new Set(ons.map((e) => e.at))]
    expect(at).toHaveLength(3)
    const onAt = (t: number) => ons.filter((e) => e.at === t).map((e) => e.note)
    // Dm7 over D, F over G (F/G), Cmaj7 over C
    expect(at.map((t) => onAt(t)[0]! % 12)).toEqual([2, 7, 0])
    expect(
      onAt(at[1]!)
        .slice(1)
        .map((n) => n % 12)
        .sort((a, b) => a - b),
    ).toEqual([0, 5, 9])
    for (const t of at) {
      const [bass, ...voicing] = onAt(t)
      expect(bass).toBeGreaterThanOrEqual(41)
      expect(bass).toBeLessThan(53)
      expect(Math.min(...voicing)).toBeGreaterThanOrEqual(53)
    }
    expect(events.filter((e) => e.kind === 'noteOff')).toHaveLength(ons.length) // all let go
    // with a split, the voicing starts at it and the bass stays under it
    const split = noteOns(48)
    for (const t of at) {
      const [bass, ...voicing] = split.filter((e) => e.at === t).map((e) => e.note)
      expect(bass).toBeLessThan(48)
      expect(Math.min(...voicing)).toBeGreaterThanOrEqual(48)
    }
  })
})

describe('voicings to compare (P8-T7)', () => {
  const offered = (
    root: string,
    quality: string,
    tonic: string,
    mode: 'major' | 'minor',
    inversion = 0,
  ) => voicingsOf({ root, type: 'chord', quality, inversion }, { tonic, mode })

  it('offers the chord’s 7th, rootless 9th, slash chord and guide tones', () => {
    // the task's own example: Dm7, rootless Dm9 and F/G, the first three, pinned to start
    expect(offered('D', 'm7', 'C', 'major')).toEqual([
      'chord:D:m7:any',
      'chord:D:m9:rootless',
      'chord:F:maj:over2',
      'chord:D:m7:guide',
    ])
    // a triad adds its 7th in the key: V is G7, I is Cmaj7; a major chord's slash is over its root
    expect(offered('G', 'maj', 'C', 'major')).toEqual([
      'chord:G:7:any',
      'chord:G:9:rootless',
      'chord:F:maj:over2',
      'chord:G:7:guide',
    ])
    // an inversion shown offers the same: they're Learn's own chips
    expect(offered('C', 'maj', 'C', 'major', 1).slice(0, 3)).toEqual([
      'chord:C:maj7:any',
      'chord:C:maj9:rootless',
      'chord:Bb:maj:over2',
    ])
    // a 9th as a groove shows it keeps its 7th's family; out of the key a major triad takes the 7
    expect(offered('D', 'm9', 'D', 'minor').slice(0, 2)).toEqual([
      'chord:D:m7:any',
      'chord:D:m9:rootless',
    ])
    expect(offered('E', 'maj', 'C', 'major')[0]).toBe('chord:E:7:any')
    // spelled as the chord is: G♯m7's slash in F♯ is B/C♯, D♭'s C♭/D♭
    expect(offered('G#', 'min', 'F#', 'major')).toEqual([
      'chord:G#:m7:any',
      'chord:G#:m9:rootless',
      'chord:B:maj:over2',
      'chord:G#:m7:guide',
    ])
    expect(offered('Db', 'maj', 'Db', 'major')[2]).toBe('chord:Cb:maj:over2')
    expect(voicingOf('chord:Cb:maj:over2', null).label).toBe('C♭/D♭')
    expect(offered('B', 'dim', 'C', 'major')).toEqual([])
    expect(
      voicingsOf(
        { root: 'C', type: 'scale', quality: 'major', inversion: 0 },
        { tonic: 'C', mode: 'major' },
      ),
    ).toEqual([])
  })

  it('names each and gives its notes, lifted over a split but a slash bass under it', () => {
    expect(voicingOf('chord:D:min:root', null)).toMatchObject({
      label: 'D minor',
      notes: [62, 65, 69],
    })
    expect(voicingOf('chord:D:m9:rootless', null)).toMatchObject({
      label: 'Dm9, rootless',
      detail: 'The 3rd, 5th, 7th and 9th. The root is optional.',
      notes: [53, 57, 60, 64],
    })
    expect(voicingOf('chord:D:m9:rootless', 55).notes).toEqual([65, 69, 72, 76])
    expect(voicingOf('chord:F:maj:over2', 55).notes).toEqual([43, 65, 69, 72])
    expect(voicingOf('chord:F:maj:over2', null).notes).toEqual([43, 53, 57, 60])
  })

  it('knows what is held as its drill would pass it, in any octave', () => {
    const [m7, rootless, slash, guide] = voicingsOf(
      { root: 'D', type: 'chord', quality: 'm7', inversion: 0 },
      { tonic: 'C', mode: 'major' },
    ).map((i) => voicingOf(i, null))
    const all = [m7!, rootless!, slash!, guide!]
    const label = (held: number[]) => heldVoicing(held, all)?.label
    expect(label([65, 69, 72, 76])).toBe('Dm9, rootless')
    expect(label([50, 65, 69, 72, 76])).toBe('Dm9, rootless') // its root is optional, as it says
    expect(label([60, 62, 65, 69])).toBe('Dm7') // any inversion
    expect(label([43, 53, 57, 60])).toBe('F/G')
    expect(label([53, 55, 57, 60])).toBeUndefined() // F/G needs G lowest
    expect(label([50, 53, 60])).toBe('Dm7 guide tones') // with the optional root
    expect(label([53, 57, 60])).toBeUndefined() // F, no pin
    expect(label([])).toBeUndefined()
  })

  it('hears each in turn, every note let go before the next', () => {
    const events = hearEach([
      [62, 65, 69, 72],
      [43, 53, 57, 60],
    ])
    const on = events.filter((e) => e.kind === 'noteOn')
    const off = events.filter((e) => e.kind === 'noteOff')
    expect(on.map((e) => e.kind === 'noteOn' && e.note)).toEqual([62, 65, 69, 72, 43, 53, 57, 60])
    expect(Math.max(...off.slice(0, 4).map((e) => e.at ?? 0))).toBeLessThan(on[4]!.at ?? 0)
  })
})

describe('the keys mark what sounds (P8-T9)', () => {
  const marks = (held: number[], labels: Parameters<typeof marksOf>[1]) =>
    [...marksOf(held, labels)].map(([n, m]) => `${n}:${m.label.replace('\n', ' ')}:${m.degree}`)

  it('marks a held voicing’s notes by its own degrees', () => {
    const dm9 = voicingOf('chord:D:m9:rootless', null)
    // F A C E an octave down, as played: the 9th marked, no root
    expect(marks([53, 57, 60, 64], dm9.labels)).toEqual([
      '53:F ♭3:3',
      '57:A 5:5',
      '60:C ♭7:7',
      '64:E 9:9',
    ])
    // F/G: the bass is the triad's 9th, as its drill reads it
    expect(marks([43, 53, 57, 60], voicingOf('chord:F:maj:over2', null).labels)).toEqual([
      '43:G 9:9',
      '53:F R:R',
      '57:A 3:3',
      '60:C 5:5',
    ])
    // in the drill's spelling: G♯m7's guide tones in F♯
    expect(marks([71, 78], voicingOf('chord:G#:m7:guide', null).labels)).toEqual([
      '71:B ♭3:3',
      '78:F♯ ♭7:7',
    ])
  })

  it('finds the progression’s chord that sounds, its bass named too', () => {
    const g = PROGRESSIONS.find((p) => p.id === 'slash-V')! // ii–IV/5–I
    const chords = progressionLabels(g, 'C', 'major')
    expect(chords).toHaveLength(3)
    const fg = soundingIn([43, 53, 57, 60], chords)!
    expect(marks([43, 53, 57, 60], fg)).toEqual(['43:G 9:9', '53:F R:R', '57:A 3:3', '60:C 5:5'])
    expect(marks([50, 53, 57, 60], soundingIn([50, 53, 57, 60], chords)!)[0]).toBe('50:D R:R')
    expect(soundingIn([], chords)).toBeUndefined()
    expect(soundingIn([61], chords)).toBeUndefined() // C♯ is in none
    // spelled in the key: B♭ in F, not A♯
    const f = progressionLabels(
      PROGRESSIONS.find((p) => p.id === 'soul-VI7')!,
      'F',
      'major',
    )
    expect([...f[2]!.values()].map((l) => l.name)).toEqual(['G', 'B♭', 'D', 'F'])
    // a root off the key spelled by its numeral, its tones from it: B♭ in C, F♯°7 in F
    const names = (id: string, tonic: string) =>
      progressionLabels(
        PROGRESSIONS.find((p) => p.id === id)!,
        tonic,
        'major',
      ).map((l) => [...l.values()].map((x) => `${x.name} ${x.degree}`).join(', '))
    expect(names('slash-vamp', 'C')[1]).toBe('B♭ R, D 3, F 5, C 9')
    expect(names('passing-dim', 'F')[1]).toBe('F♯ R, A ♭3, C ♭5, E♭ ♭♭7')
    expect(names('rising-dim', 'Bb')[3]).toBe('E R, G ♭3, B♭ ♭5, D♭ ♭♭7')
  })
})

describe('a slash voicing says why it’s offered (P8-T10)', () => {
  // as LearnVoicings reads it: the slash item, with voicingsOf's first (the chord's 7th)
  const why = (root: string, quality: string, tonic: string, mode: 'major' | 'minor' = 'major') => {
    const items = voicingsOf({ root, type: 'chord', quality, inversion: 0 }, { tonic, mode })
    return voicingOf(
      items.find((i) => i.endsWith(':over2'))!,
      null,
      items[0],
    ).detail
  }

  it('under a minor chord, its top three on the root it leads to', () => {
    expect(why('D', 'min', 'C')).toBe('F A C over G: Dm7’s top three on the G it leads to.')
    expect(why('D', 'm7', 'C')).toBe('F A C over G: Dm7’s top three on the G it leads to.')
    expect(why('D', 'm9', 'C')).toBe('F A C over G: Dm7’s top three on the G it leads to.')
    // spelled as offered: G♯m7's in F♯ is B/C♯
    expect(why('G#', 'm7', 'F#')).toBe('B D♯ F♯ over C♯: G♯m7’s top three on the C♯ it leads to.')
  })

  it('under a major chord, its 7th with no 3rd, in the key or out of it', () => {
    expect(why('C', 'maj', 'C')).toBe('B♭ D F over C: C7 with no E, to stay on C.')
    expect(why('C', 'maj9', 'C')).toBe('B♭ D F over C: C7 with no E, to stay on C.')
    expect(why('G', '7', 'C')).toBe('F A C over G: G7 with no B, to stay on G.')
    expect(why('D', 'maj', 'C')).toBe('C E G over D: D7 with no F♯, to stay on D.')
    expect(why('F#', 'maj', 'F#')).toBe('E G♯ B over F♯: F♯7 with no A♯, to stay on F♯.')
  })

  it('keeps the drill’s words with no chord to explain, and for every other voicing', () => {
    expect(voicingOf('chord:F:maj:over2', null).detail).toBe(
      'F major in your right hand, over G in your left.',
    )
    expect(voicingOf('chord:D:m9:rootless', null, 'chord:D:m7:any').detail).toBe(
      voicingOf('chord:D:m9:rootless', null).detail,
    )
  })
})

// P10-T5: the jazz shapes in Learn
describe('jazz shapes in Learn', () => {
  it('offers a 7th’s shell and rootless A and B as a set, a ø7’s too, none for a dim', () => {
    const k = { tonic: 'C', mode: 'major' } as const
    const of = (root: string, quality: string) =>
      shapesOf({ root, type: 'chord', quality, inversion: 0 }, k)
    expect(of('D', 'm7')).toEqual(['chord:D:m7:shell', 'chord:D:m9:rootA', 'chord:D:m9:rootB'])
    // a triad's 7th in the key: V is G7, a 9 rootless
    expect(of('G', 'maj')).toEqual(['chord:G:7:shell', 'chord:G:9:rootA', 'chord:G:9:rootB'])
    expect(of('B', 'm7b5')).toEqual([
      'chord:B:m7b5:shell',
      'chord:B:m7b5:rootA',
      'chord:B:m7b5:rootB',
    ])
    expect(of('B', 'dim')).toEqual([])
    // each held shape is named as itself: they never pass for one another
    const offered = of('D', 'm7').map((i) => voicingOf(i, null))
    expect(heldVoicing([50, 53, 60], offered)?.label).toBe('Dm7 shell')
    expect(heldVoicing([53, 57, 60, 64], offered)?.label).toBe('Dm9, rootless A')
    expect(heldVoicing([60, 64, 65, 69], offered)?.label).toBe('Dm9, rootless B')
    expect(heldVoicing([57, 60, 64, 65], offered)).toBeUndefined() // from the 5th: neither
  })

  it('marks each shape’s degrees: the shell’s 3rd and 7th, rootless A’s 9th', () => {
    const marks = (item: string) =>
      [...marksOf(voicingOf(item, null).notes, voicingOf(item, null).labels).values()].map(
        (m) => m.label.split('\n')[1],
      )
    expect(marks('chord:D:m7:shell')).toEqual(['R', '♭3', '♭7'])
    expect(marks('chord:G:9:rootA')).toEqual(['3', '5', '♭7', '9'])
    expect(marks('chord:G:9:rootB')).toEqual(['♭7', '9', '3', '5'])
    // a dominant's 13th in its 5th's place is still the shape, and marked 13 (B E F A, F A B E)
    const g9 = shapesOf(
      { root: 'G', type: 'chord', quality: 'maj', inversion: 0 },
      { tonic: 'C', mode: 'major' },
    ).map((i) => voicingOf(i, null))
    for (const [held, name] of [
      [[59, 64, 65, 69], 'G9, rootless A'],
      [[53, 57, 59, 64], 'G9, rootless B'],
    ] as const) {
      const v = heldVoicing(held, g9)!
      expect(v.label).toBe(name)
      expect([...marksOf(held, v.labels).values()].map((m) => m.label.split('\n')[1])).toContain(
        '13',
      )
    }
    // not on a minor 9th: Dm9 has no 13th in its shape (F B C E)
    expect(heldVoicing([53, 59, 60, 64], [voicingOf('chord:D:m9:rootA', null)])).toBeUndefined()
    // a ø7's rootless shape marks the ♮9 it doesn't name: F A♭ C E over D
    expect(marks('chord:D:m7b5:rootA')).toEqual(['♭3', '♭5', '♭7', '9'])
  })

  it('names a dominant’s 13th in its rootless words, and its names when held (P10-T8)', () => {
    for (const item of [
      'chord:G:9:rootA',
      'chord:G:9:rootB',
      'chord:G:7b9:rootA',
      'chord:G:7b9:rootB',
    ])
      expect(voicingOf(item, null).detail).toBe(`${drillOf(item).detail} ${THIRTEENTH}`)
    expect(voicingOf('chord:G:9:rootA', null).altNames).toEqual(['B', 'E', 'F', 'A'])
    expect(voicingOf('chord:G:9:rootB', null).altNames).toEqual(['F', 'A', 'B', 'E'])
    expect(voicingOf('chord:G:7b9:rootA', null).altNames).toEqual(['B', 'E', 'F', 'A♭'])
    expect(voicingOf('chord:Db:9:rootA', null).altNames).toEqual(['F', 'B♭', 'C♭', 'E♭'])
    // not a minor 9th's, and the drill keeps the 5th, so its words do too
    expect(voicingOf('chord:D:m9:rootA', null).detail).not.toContain('13th')
    expect(drillOf('chord:G:9:rootA').detail).not.toContain('13th')
  })

  it('offers a 7♭9 its own shapes: G7’s shell, then rootless with the ♭9, and no G9 voicings', () => {
    const g7b9 = { root: 'G', type: 'chord', quality: '7b9', inversion: 0 } as const
    const k = { tonic: 'C', mode: 'minor' } as const
    expect(shapesOf(g7b9, k)).toEqual(['chord:G:7:shell', 'chord:G:7b9:rootA', 'chord:G:7b9:rootB'])
    expect(voicingsOf(g7b9, k)).toEqual([])
  })
})

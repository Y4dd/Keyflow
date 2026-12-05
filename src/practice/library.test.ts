import { Chord, Note, Scale } from 'tonal'
import { describe, expect, it } from 'vitest'
import { CURRICULUM } from './curriculum.ts'
import { CHORDS, drillOf, SCALES } from './drills.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, NEO_SOUL_DRIFT, SOUL_GROOVE } from '../grooves/library.ts'
import {
  grooveChords,
  keyOf,
  LIBRARY,
  libraryEntry,
  ROOTS,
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
    const d = entry({ root: 'G', type: 'chord', quality: '7', inversion: 0 })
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
      'Major: the 1st, 3rd and 5th of C major, every other note. Root position: the root, C, is lowest. On the white keys alone, C, F and G are major.',
    )
    // P4-T18: the white-key map, for the triads the white keys make
    expect(chord('E', 'min')).toContain('On the white keys alone, D, E and A are minor.')
    expect(chord('B', 'dim')).toContain('On the white keys alone, only B is diminished.')
    expect(chord('C', 'aug')).not.toContain('white keys')
    expect(chord('F', 'm7', 2)).toBe(
      'Minor 7th: the 1st, 3rd, 5th and 7th of F major, every other note, with the 3rd and 7th a half-step down (A♭ and E♭, not A and E). 2nd inversion: the 5th, C, is lowest.',
    )
    expect(chord('D', 'sus4', 1)).toBe(
      'Sus4: the 1st, 4th and 5th of D major, the 4th in place of the 3rd. 1st inversion: the 4th, G, is lowest.',
    )
    expect(chord('Bb', '9')).toMatch(
      /^Dominant 9th: the 1st, 3rd, 5th, 7th and 9th of B♭ major, every other note \(the 9th: the 2nd an octave up\), with the 7th a half-step down \(A♭, not A\)\./,
    )
    expect(chord('C', 'aug')).toMatch(/with the 5th a half-step up \(G♯, not G\)\./)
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

  it('gives a scale’s whole and half steps against the major scale', () => {
    expect(scale('major').explain).toBe(
      'Steps up: W W H W W W H (W a whole step, two half-steps; H a half step). The other scales and the chords here are measured against it.',
    )
    expect(scale('minor').explain).toBe(
      'Steps up: W H W W H W W (W a whole step, two half-steps; H a half step). Against C major: the 3rd, 6th and 7th a half-step down (E♭, A♭ and B♭, not E, A and B).',
    )
    expect(scale('majPent').explain).toMatch(
      /\(W a whole step, two half-steps; 1½ three half-steps\)\. Against C major: no 4th or 7th\.$/,
    )
    expect(scale('blues').explain).toBe(
      'Steps up: 1½ W H H 1½ W (W a whole step, two half-steps; H a half step; 1½ three half-steps). Against C major: the 3rd and 7th a half-step down (E♭ and B♭, not E and B); the ♭5, G♭, added beside the 5th; no 2nd or 6th.',
    )
    expect(scale('blues').tones.map((t) => t.step ?? '')).toEqual([
      '',
      '1½',
      'W',
      'H',
      'H',
      '1½',
      'W',
    ])
    // every scale's steps are its notes' gaps, climbing one octave
    const half: Record<string, number> = { H: 1, W: 2, '1½': 3 }
    for (const root of ROOTS)
      for (const quality of LIBRARY[2]!.qualities) {
        const e = entry({ root, type: 'scale', quality, inversion: 0 })
        const steps = /^Steps up: (.+?) \(/.exec(e.explain)![1]!.split(' ')
        expect(steps).toEqual(e.tones.slice(1).map((t) => t.step))
        expect(steps.reduce((sum, s) => sum + half[s]!, 0)).toBe(12)
        expect(e.explain.length, e.explain).toBeLessThanOrEqual(225)
        expect(e.tones.slice(1).map((t) => half[t.step!])).toEqual(
          e.tones.slice(1).map((t, i) => t.note - e.tones[i]!.note),
        )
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
  const rns = (g: { progression: { rn: string }[] }) => g.progression.map((p) => p.rn)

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
        for (const c of grooveChords({ tonic, mode: g.key.mode }, rns(g)).chords)
          expect(libraryEntry(c.pick, k).tones.length, `${g.id} ${c.symbol}`).toBeGreaterThan(2)
      }
  })
})

import { describe, expect, it } from 'vitest'
import { Interval, Note, Scale } from 'tonal'
import { chordOf, chordScale, degreeSemitones, heardTones, pc, scalePcs } from './harmony.ts'

describe('pc', () => {
  it('wraps negative and large values into 0..11', () => {
    expect(pc(-1)).toBe(11)
    expect(pc(-13)).toBe(11)
    expect(pc(26)).toBe(2)
  })
})

describe('chordOf', () => {
  it('reads the jazz qualities (P10-T1), named as charts write them, in two keys', () => {
    const jazz: [string, string, number[], number[]][] = [
      // numeral, quality, tones in C, tones in E♭
      ['I6/9', '6/9', [0, 4, 7, 9, 2], [3, 7, 10, 0, 5]],
      ['ii6', 'm6', [2, 5, 9, 11], [5, 8, 0, 2]],
      ['IVmaj7#11', 'maj7#11', [5, 9, 0, 4, 11], [8, 0, 3, 7, 2]],
      ['ii11', 'm11', [2, 5, 9, 0, 4, 7], [5, 8, 0, 3, 7, 10]],
      ['V7b9', '7b9', [7, 11, 2, 5, 8], [10, 2, 5, 8, 11]],
      ['V7alt', '7alt', [7, 11, 3, 5, 10], [10, 2, 6, 8, 1]],
    ]
    for (const [rn, quality, inC, inEb] of jazz) {
      expect(chordOf(rn, 0), rn).toMatchObject({ quality, tones: inC })
      expect(chordOf(rn, 3), rn).toMatchObject({ quality, tones: inEb })
    }
    expect(chordOf('I69', 0).quality).toBe('6/9') // tonal's other spellings read the same
  })

  it('reads case as the triad: i7 is minor seventh, IV7 is dominant seventh', () => {
    expect(chordOf('i7', 0)).toEqual({ root: 0, quality: 'm7', tones: [0, 3, 7, 10] })
    expect(chordOf('IV7', 0)).toEqual({ root: 5, quality: '7', tones: [5, 9, 0, 3] })
  })

  it('spells the major-key progressions the grooves use', () => {
    expect(chordOf('Imaj7', 7)).toEqual({ root: 7, quality: 'maj7', tones: [7, 11, 2, 6] })
    expect(chordOf('vi7', 0).quality).toBe('m7')
    expect(chordOf('V7', 0).root).toBe(7)
    expect(chordOf('iii7', 0).root).toBe(4)
  })

  it('counts degrees from the major scale in any key, so a minor key writes bIII and bVII', () => {
    expect(chordOf('bIIImaj7', 9).root).toBe(0) // C in A minor
    expect(chordOf('bVII', 9)).toEqual({ root: 7, quality: 'M', tones: [7, 11, 2] })
    expect(chordOf('#iv°', 0)).toEqual({ root: 6, quality: 'dim', tones: [6, 9, 0] })
  })

  it('understands half-diminished and diminished sevenths', () => {
    expect(chordOf('viiø7', 0)).toEqual({ root: 11, quality: 'm7b5', tones: [11, 2, 5, 9] })
    expect(chordOf('vii°7', 0).quality).toBe('dim7')
  })

  it('gives one quality id however the chord is written', () => {
    expect(chordOf('IM7', 0).quality).toBe('maj7')
    expect(chordOf('Ima7', 0).quality).toBe('maj7')
    expect(chordOf('V7#9', 0).quality).toBe('7#9')
  })

  it('wraps the root past B', () => {
    expect(chordOf('V7', 10).root).toBe(5) // F7 in Bb
  })

  it('throws on a numeral it cannot read rather than returning no tones', () => {
    expect(() => chordOf('VIII', 0)).toThrow(/VIII/)
    expect(() => chordOf('Iblah', 0)).toThrow(/Iblah/)
    expect(() => chordOf('', 0)).toThrow()
  })
})

describe('scalePcs', () => {
  it('roots the scale on the tonic', () => {
    expect(scalePcs('minor pentatonic', 9)).toEqual([9, 0, 2, 4, 7])
    expect(scalePcs('minor blues', 0)).toEqual([0, 3, 5, 6, 7, 10])
    expect(scalePcs('dorian', 2)).toEqual([2, 4, 5, 7, 9, 11, 0])
  })
})

describe('chordScale (P10-T6)', () => {
  const at = (rn: string, tonic: number, mode: 'major' | 'minor') =>
    chordScale(chordOf(rn, tonic), { tonic, mode }).toSorted((a, b) => a - b)
  // any tonal scale on a tonic, sorted
  const on = (name: string, tonic: number) =>
    Scale.get(`${['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][tonic]} ${name}`)
      .notes.map((n) => Note.chroma(n))
      .toSorted((a, b) => a - b)

  it('is the key’s own scale under a chord inside it: ii, V and I in major, iiø7 and i7 in minor', () => {
    for (const rn of ['ii7', 'V7', 'Imaj7', 'vi7', 'iii7'])
      expect(at(rn, 10, 'major')).toEqual(on('major', 10))
    expect(at('iiø7', 0, 'minor')).toEqual(on('minor', 0)) // D locrian
    expect(at('i7', 0, 'minor')).toEqual(on('minor', 0))
  })

  it('is the quality’s scale under a chord off the key: lydian, phrygian dominant, altered', () => {
    expect(at('Imaj7#11', 5, 'major')).toEqual(on('lydian', 5)) // Fmaj7♯11's B♮
    expect(at('V7b9', 0, 'minor')).toEqual([0, 2, 3, 5, 7, 8, 11]) // C harmonic minor's notes
    expect(at('V7alt', 0, 'major')).toEqual(on('altered', 7))
    expect(at('III7', 0, 'major')).toEqual(on('mixolydian', 4)) // E7 in C, a secondary dominant
  })

  it('takes phrygian dominant over a minor key’s plain V7', () => {
    expect(at('V7', 0, 'minor')).toEqual([0, 2, 3, 5, 7, 8, 11])
    expect(at('V', 0, 'minor')).toEqual([0, 2, 3, 5, 7, 8, 11]) // a plain G triad too
  })

  it('follows a sus or augmented chord off the key', () => {
    expect(at('I7sus4', 0, 'major')).toEqual([0, 2, 5, 7, 9, 10]) // mixolydian without the 3rd
    expect(at('bVI+', 0, 'major')).toEqual([0, 1, 4, 5, 7, 8, 10]) // A♭+: its E♮, not E♭
  })
})

describe('degreeSemitones (P10-T1 qualities)', () => {
  it('gives each jazz quality its scale: lydian, phrygian dominant, altered', () => {
    expect(degreeSemitones('maj7#11', 4)).toBe(6) // lydian's ♯4
    expect(degreeSemitones('7b9', 2)).toBe(1) // phrygian dominant's ♭2
    expect(degreeSemitones('7b9', 3)).toBe(4) // its 3rd is the chord's
    expect(degreeSemitones('7alt', 6)).toBe(8) // altered's ♭13
    expect(degreeSemitones('6/9', 6)).toBe(9)
  })
})

describe('degreeSemitones', () => {
  it('counts degrees in the chord’s own scale, so one bass pattern follows the changes', () => {
    // Degree 3 is the chord's third: a minor third over m7, a major third over 7.
    expect(degreeSemitones('m7', 3)).toBe(3)
    expect(degreeSemitones('7', 3)).toBe(4)
    expect(degreeSemitones('7', 7)).toBe(10)
    expect(degreeSemitones('maj7', 7)).toBe(11)
    expect(degreeSemitones('m7b5', 5)).toBe(6)
    expect(degreeSemitones('m7', 1)).toBe(0)
  })

  it('goes up an octave past degree 7', () => {
    expect(degreeSemitones('m7', 8)).toBe(12)
    expect(degreeSemitones('m7', 9)).toBe(14)
    expect(degreeSemitones('m7', 15)).toBe(24)
  })

  it('gives the qualities a chart takes the scale a player would', () => {
    for (const [scale, ...qualities] of [
      ['major', 'M', '6', '6/9', 'maj7', 'maj9', 'Madd9', 'maj13'],
      ['mixolydian', '7', '9', '13', '7#9'],
      ['dorian', 'm', 'm6', 'm7', 'm9', 'm11', 'm13', 'madd9'],
      ['lydian', 'maj7#11', 'maj9#11'],
      ['melodic minor', 'mMaj7', 'mM9'],
      ['lydian dominant', '7#11', '13#11'],
      ['phrygian dominant', '7b9'],
      ['locrian', 'm7b5', 'dim'],
    ] as const)
      for (const q of qualities)
        expect(
          [1, 2, 3, 4, 5, 6, 7].map((d) => degreeSemitones(q, d)),
          q,
        ).toEqual(Scale.get(`C ${scale}`).intervals.map((i) => Interval.semitones(i)))
  })

  it('keeps degrees 3 and 5 on the chord: a sus chord’s 4th or 2nd, a raised or lowered 5th', () => {
    const three = { sus4: 5, '7sus4': 5, '9sus4': 5, sus2: 2, '5': 7, '11': 5, aug: 4, mMaj7: 3 }
    for (const [q, s] of Object.entries(three)) expect(degreeSemitones(q, 3), q).toBe(s)
    const five = { sus4: 7, aug: 8, '7#5': 8, '7b5': 6, m9b5: 6, '7#11': 7, '7no5': 7 }
    for (const [q, s] of Object.entries(five)) expect(degreeSemitones(q, 5), q).toBe(s)
  })

  it('throws for a degree below 1 or a chord quality that isn’t one', () => {
    expect(() => degreeSemitones('m7', 0)).toThrow(/0/)
    expect(() => degreeSemitones('m7', 1.5)).toThrow()
    expect(() => degreeSemitones('nope', 3)).toThrow(/nope/)
  })
})

describe('chordOf over a bass (P8-T1)', () => {
  it('reads a key degree after the slash as the bass, in any key', () => {
    expect(chordOf('IV/5', 0)).toEqual({ root: 5, quality: 'M', tones: [5, 9, 0], bass: 7 }) // F/G
    expect(chordOf('bVII/1', 0)).toMatchObject({ root: 10, bass: 0 }) // Bb/C
    expect(chordOf('IV/5', 10)).toMatchObject({ root: 3, bass: 5 }) // Eb/F in Bb
    expect(chordOf('I/3', 0)).toMatchObject({ root: 0, tones: [0, 4, 7], bass: 4 }) // C/E
    expect(chordOf('iv7/b7', 0)).toMatchObject({ root: 5, quality: 'm7', bass: 10 }) // Fm7/Bb
  })
  it('drops a bass on the root, and throws on a bad chord before it', () => {
    expect(chordOf('I/1', 0)).toEqual(chordOf('I', 0))
    expect(() => chordOf('X/5', 0)).toThrow()
  })
  it("leaves tonal's applied chords and 6/9 as they were", () => {
    expect(chordOf('V7/ii', 0)).toEqual({ root: 9, quality: '7', tones: [9, 1, 4, 7] }) // A7
    expect(chordOf('I6/9', 0)).toMatchObject({ root: 0, quality: '6/9' }) // named as charts write it (P10-T1)
    expect(chordOf('I6/9', 0).bass).toBeUndefined()
  })
})

describe('heardTones', () => {
  it("adds a foreign bass after the chord's tones, and nothing for an inversion", () => {
    expect(heardTones({ chordTones: [5, 9, 0], chordBass: 7 })).toEqual([5, 9, 0, 7])
    expect(heardTones({ chordTones: [0, 4, 7], chordBass: 4 })).toEqual([0, 4, 7])
    expect(heardTones({ chordTones: [0, 4, 7] })).toEqual([0, 4, 7])
  })
})

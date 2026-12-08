import { Note } from 'tonal'
import { describe, expect, it } from 'vitest'
import { chordSymbol, keyName, noteNames, numeralText, spellNote } from './spelling.ts'

const minor = (tonic: number) => ({ tonic, mode: 'minor' as const })
const major = (tonic: number) => ({ tonic, mode: 'major' as const })

describe('keyName', () => {
  it('names each key as its key signature spells it', () => {
    expect(keyName(major(1))).toBe('D♭')
    expect(keyName(minor(1))).toBe('C♯')
    expect(keyName(minor(8))).toBe('G♯')
    expect(keyName(major(6))).toBe('F♯')
  })
})

describe('noteNames', () => {
  it('spells notes by the chosen scale first: E minor blues has B♭, not A♯', () => {
    const names = noteNames(minor(4), 'minor blues')
    expect([4, 7, 9, 10, 11, 2].map((p) => names[p])).toEqual(['E', 'G', 'A', 'B♭', 'B', 'D'])
    // Outside the scale, by the key: E minor has F♯.
    expect(names[6]).toBe('F♯')
  })

  it("spells a chord tone outside the scale by the key: the vamp's IV7 third is B", () => {
    expect(noteNames(minor(2), 'minor pentatonic')[11]).toBe('B')
    expect(noteNames(minor(2), 'minor pentatonic')[10]).toBe('B♭')
  })

  it('uses flats in flat keys and sharps in sharp keys outside the key', () => {
    expect(noteNames(major(3), 'major pentatonic')[1]).toBe('D♭')
    expect(noteNames(major(9), 'major pentatonic')[3]).toBe('D♯')
  })

  it('never shows a double accidental (E♭ minor blues has A, not B𝄫)', () => {
    expect(noteNames(minor(3), 'minor blues')[9]).toBe('A')
  })

  it('names all 12 pitch classes once each, in every key, mode and scale', () => {
    const scales = [
      'minor pentatonic',
      'minor blues',
      'dorian',
      'major pentatonic',
      'major',
      'mixolydian',
    ] as const
    for (const mode of ['major', 'minor'] as const)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const scale of scales) {
          const names = noteNames({ tonic, mode }, scale)
          expect(names).toHaveLength(12)
          expect(names.every((n) => /^[A-G][♭♯]?$/.test(n))).toBe(true)
          const ascii = names.map((n) => n.replace('♭', 'b').replace('♯', '#'))
          expect(ascii.map((n) => Note.chroma(n))).toEqual([...Array(12).keys()])
        }
  })
})

describe('chordSymbol', () => {
  const names = noteNames(minor(5), 'minor pentatonic') // F minor: A♭, D♭, E♭
  const h = (chordRoot: number, chordQuality: string) => ({
    keyTonic: 5,
    keyMode: 'minor' as const,
    rn: '',
    chordRoot,
    chordQuality,
    chordTones: [],
    soloScale: [],
  })
  it('names the root by the key and writes the quality with real flats', () => {
    expect(chordSymbol(h(5, 'm9'), names)).toBe('Fm9')
    expect(chordSymbol(h(1, 'maj7'), names)).toBe('D♭maj7')
    expect(chordSymbol(h(7, 'm7b5'), names)).toBe('Gm7♭5')
    expect(chordSymbol(h(3, 'M'), names)).toBe('E♭')
  })
  it('writes the jazz qualities as charts do (P10-T1), in two keys', () => {
    const c = noteNames(major(0), 'major')
    const eb = noteNames(major(3), 'major')
    const q = ['6/9', 'm6', 'maj7#11', 'm11', '7b9', '7alt']
    expect(q.map((x, i) => chordSymbol(h([0, 2, 5, 2, 7, 7][i]!, x), c))).toEqual([
      'C6/9',
      'Dm6',
      'Fmaj7♯11',
      'Dm11',
      'G7♭9',
      'G7alt',
    ])
    expect(q.map((x, i) => chordSymbol(h([3, 5, 8, 5, 10, 10][i]!, x), eb))).toEqual([
      'E♭6/9',
      'Fm6',
      'A♭maj7♯11',
      'Fm11',
      'B♭7♭9',
      'B♭7alt',
    ])
  })
  it('spells a raised numeral’s root as a sharp, even in a flat key (P8-T3)', () => {
    const f = noteNames(major(5), 'major pentatonic')
    expect(chordSymbol({ ...h(11, 'dim7'), rn: '#iv°7' }, f)).toBe('Bdim7')
    expect(chordSymbol({ ...h(6, 'dim7'), rn: '#i°7' }, f)).toBe('F♯dim7')
    expect(chordSymbol({ ...h(6, 'dim7'), rn: 'bii°7' }, f)).toBe('G♭dim7')
    expect(chordSymbol({ ...h(1, 'M'), chordBass: 3 }, names)).toBe('D♭/E♭') // a slash chord (P8-T1)
  })
})

describe('numeralText', () => {
  it('writes every flat and sharp as its sign, a quality’s too (P10-T1)', () => {
    expect(['bVII9', '#ivø7', 'ii7', 'V7b9', 'IVmaj7#11', 'I6/9'].map(numeralText)).toEqual([
      '♭VII9',
      '♯ivø7',
      'ii7',
      'V7♭9',
      'IVmaj7♯11',
      'I6/9',
    ])
    expect(['bVII/1', 'I/b7', 'iv7/b7'].map(numeralText)).toEqual(['♭VII/1', 'I/♭7', 'iv7/♭7']) // P8-T1
  })
})

describe('spellNote', () => {
  it.each([
    [59, minor(3), 'minor pentatonic', 'C♭4'], // E♭ minor spells B as C♭, an octave letter up
    [60, minor(3), 'minor pentatonic', 'C4'],
    [61, minor(2), 'minor pentatonic', 'D♭4'], // D minor is a flat key
    [62, minor(2), 'minor pentatonic', 'D4'],
    [36, minor(4), 'minor blues', 'C2'],
    [96, minor(4), 'minor blues', 'C7'],
  ] as const)('%i in %o (%s) reads %s', (midi, key, scale, name) => {
    expect(spellNote(midi, noteNames(key, scale))).toBe(name)
  })

  it('names B♯ in the octave below its C', () => {
    const names = Array.from({ length: 12 }, () => '?')
    names[0] = 'B♯'
    expect(spellNote(60, names)).toBe('B♯3')
  })
})

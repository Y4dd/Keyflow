import { ChordType, Scale } from 'tonal'
import { describe, expect, it } from 'vitest'
import { CHORDS, SCALES } from '../practice/drills.ts'
import { degreeNamesOf, degreeOfNumber, degreesOf } from './degrees.ts'

const chord = (q: string, root = 0) => degreesOf(root, ChordType.get(q).intervals)

describe('degreeOfNumber', () => {
  it('folds a number onto R, 3, 5, 7, 9 and the rest', () => {
    expect([1, 8, 3, 5, 7, 2, 9, 4, 11, 6, 13, 17].map(degreeOfNumber)).toEqual([
      'R',
      'R',
      '3',
      '5',
      '7',
      '9',
      '9',
      'ext',
      'ext',
      'ext',
      'ext',
      '3',
    ])
  })
})

describe('degreesOf', () => {
  it('gives a chord its degrees by interval, not by semitones', () => {
    // G7♯9: the ♯9 is three semitones up, like a minor 3rd, and still a 9
    expect([...chord('7#9', 7)]).toEqual([
      [7, 'R'],
      [11, '3'],
      [2, '5'],
      [5, '7'],
      [10, '9'],
    ])
    expect(chord('sus4').get(5)).toBe('ext') // the 4th
    expect(chord('sus2').get(2)).toBe('9') // the 2nd
    expect(chord('6').get(9)).toBe('ext') // the 6th, not a 7th
    expect(chord('dim7').get(9)).toBe('7') // the °7, the same key as a 6th
    expect(chord('aug').get(8)).toBe('5')
    expect(chord('13').get(9)).toBe('ext')
  })

  it('covers every chord and scale the drills and grooves use', () => {
    const qualities = [
      ...Object.values(CHORDS).map((q) => q.tonal),
      ...['6', '13', '7#9', 'm6', 'm9', 'm11'],
    ]
    for (const q of qualities) {
      const d = chord(q)
      expect(d.get(0), q).toBe('R')
      expect(d.size, q).toBe(ChordType.get(q).intervals.length)
    }
    for (const s of Object.values(SCALES)) {
      const d = degreesOf(0, Scale.get(s.tonal).intervals)
      expect(d.get(0), s.tonal).toBe('R')
    }
    // the blues scale's ♭5 is a 5, its 4 an extension
    const blues = degreesOf(9, Scale.get('minor blues').intervals)
    expect([blues.get(3), blues.get(2)]).toEqual(['5', 'ext'])
  })
})

describe('degreeNamesOf (P12-T10)', () => {
  const names = (q: string, root = 0) => [...degreeNamesOf(root, ChordType.get(q).intervals)]
  it('writes a played chord tone as the words do, flats and all', () => {
    expect(names('m7', 2)).toEqual([
      [2, '1'],
      [5, '♭3'],
      [9, '5'],
      [0, '♭7'],
    ])
    expect(names('7#9', 7).map(([, n]) => n)).toEqual(['1', '3', '5', '♭7', '♯9'])
    expect(names('dim7').map(([, n]) => n)).toEqual(['1', '♭3', '♭5', '♭♭7'])
    expect(names('maj9').map(([, n]) => n)).toEqual(['1', '3', '5', '7', '9'])
    expect(names('sus2').map(([, n]) => n)).toEqual(['1', '9', '5'])
    expect(names('7b9').map(([, n]) => n)).toEqual(['1', '3', '5', '♭7', '♭9'])
    // a rootless run's ø7 with the ♮9 the piano adds (P10-T5)
    const half = [...ChordType.get('m7b5').intervals, '9M']
    expect([...degreeNamesOf(0, half).values()]).toEqual(['1', '♭3', '♭5', '♭7', '9'])
  })
  it('names no 11th or 13th, which share a tag', () => {
    expect(names('sus4').map(([, n]) => n)).toEqual(['1', '5'])
    expect(names('13').map(([, n]) => n)).toEqual(['1', '3', '5', '♭7', '9'])
  })
})

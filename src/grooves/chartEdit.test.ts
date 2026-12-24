import { describe, expect, it } from 'vitest'
import { QUALITIES } from '../analysis/chords.ts'
import { chordOf, KEY_SEVENTHS, SECONDARY_DOMINANTS, type Key } from '../music/harmony.ts'
import { noteNames } from '../music/spelling.ts'
import { chartOf, pentatonicOf } from './chart.ts'
import {
  addBar,
  barHear,
  barText,
  fillBars,
  JAZZ_CHORDS,
  similarBars,
  symbolOf,
  tokenOf,
  writeBar,
  writtenBars,
} from './chartEdit.ts'

describe('writtenBars', () => {
  it('reads each bar as its chords from the beat they start', () => {
    expect(writtenBars('| Fm7 | Bb7 Eb |  | Ab % % Db |')).toEqual([
      [{ beat: 0, chord: 'Fm7' }],
      [
        { beat: 0, chord: 'Bb7' },
        { beat: 2, chord: 'Eb' },
      ],
      null,
      [
        { beat: 0, chord: 'Ab' },
        { beat: 3, chord: 'Db' },
      ],
    ])
  })

  it('reads % across a bar line as the chord before', () => {
    expect(writtenBars('| C | % | % F |')).toEqual([
      [{ beat: 0, chord: 'C' }],
      [{ beat: 0, chord: 'C' }],
      [
        { beat: 0, chord: 'C' },
        { beat: 2, chord: 'F' },
      ],
    ])
  })

  it('has no bars for no text', () => expect(writtenBars('  ')).toEqual([]))
})

describe('barText', () => {
  const seg = (...pairs: [number, string][]) => pairs.map(([beat, chord]) => ({ beat, chord }))
  it('writes one chord alone', () => expect(barText(seg([0, 'Fm7']))).toBe('Fm7'))
  it('writes a change on beat 3 as two halves', () =>
    expect(barText(seg([0, 'Fm7'], [2, 'Bb7']))).toBe('Fm7 Bb7'))
  it('writes a change on beat 2 as four beats', () =>
    expect(barText(seg([0, 'Fm7'], [1, 'Bb7']))).toBe('Fm7 Bb7 % %'))
  it('writes a change on beat 4 as four beats', () =>
    expect(barText(seg([0, 'Fm7'], [3, 'Bb7']))).toBe('Fm7 % % Bb7'))
  it('writes three chords as four beats', () =>
    expect(barText(seg([0, 'C'], [1, 'F'], [3, 'G']))).toBe('C F % G'))

  it('reads back as the same segments', () => {
    for (const beat of [1, 2, 3]) {
      const segs = seg([0, 'Fm7'], [beat, 'Bb7'])
      expect(writtenBars(`| ${barText(segs)} |`)[0]).toEqual(segs)
    }
  })
})

describe('writeBar', () => {
  it('replaces a bar and keeps the rest', () =>
    expect(writeBar('| Fm7 | Bb7 |', 1, 'Eb')).toBe('| Fm7 | Eb |'))

  it('adds empty bars up to one past the end', () => {
    const text = writeBar('| Fm7 |', 3, 'Eb')
    expect(text).toBe('| Fm7 |  |  | Eb |')
    expect(writtenBars(text)).toEqual([
      [{ beat: 0, chord: 'Fm7' }],
      null,
      null,
      [{ beat: 0, chord: 'Eb' }],
    ])
  })

  it('writes the first bar of an empty chart', () => expect(writeBar('', 0, 'C')).toBe('| C |'))

  it('reads a chart over several lines as one', () =>
    expect(writeBar('| C | F |\n| G | C |', 2, 'Am')).toBe('| C | F | Am | C |'))
})

describe('fillBars', () => {
  it('writes each guess where nothing is written, and keeps the bars that are (P14-T9)', () => {
    const guesses = ['Fm7', 'Bb7', null, 'Cm7 F7']
    expect(fillBars('', guesses)).toBe('| Fm7 | Bb7 |  | Cm7 F7 |')
    expect(fillBars('| C |  | % |', guesses)).toBe('| C | Bb7 | % | Cm7 F7 |')
    // longer than the song, or nothing left to guess: as it was, spacing and all
    expect(fillBars('|C|F|G|C|Am|', guesses)).toBe('|C|F|G|C|Am|')
    expect(fillBars('|C|', [])).toBe('|C|')
  })
})

describe('similarBars', () => {
  it('finds the unwritten bars of the same repeat, not the bar itself', () => {
    const repeatOf = [0, 1, 0, 1, 0, 5]
    const written = writtenBars('| C |  |  | F |')
    expect(similarBars(repeatOf, written, 0)).toEqual([2, 4])
    expect(similarBars(repeatOf, written, 1)).toEqual([])
    expect(similarBars(repeatOf, written, 5)).toEqual([])
  })
})

describe('symbolOf', () => {
  const keys: Key[] = Array.from({ length: 24 }, (_, i) => ({
    tonic: i % 12,
    mode: i < 12 ? 'major' : 'minor',
  }))

  it('writes every suggestion as a symbol the chart reads back as the same chord, in every key', () => {
    const misses: string[] = []
    for (const key of keys) {
      const names = noteNames(key, pentatonicOf(key.mode))
      for (let root = 0; root < 12; root++)
        for (const quality of Object.keys(QUALITIES)) {
          const symbol = symbolOf(root, quality, names)
          const rn = chartOf([symbol], key).chart?.progression[0]?.rn
          const c = rn === undefined ? null : chordOf(rn, key.tonic)
          if (c?.root !== root || c.quality !== quality)
            misses.push(`${symbol} in ${key.tonic} ${key.mode}`)
        }
    }
    expect(misses).toEqual([])
  })

  it('writes a plain major triad as its root and uses ASCII accidentals', () => {
    const names = noteNames({ tonic: 3, mode: 'major' }, 'major pentatonic')
    expect(symbolOf(10, 'M', names)).toBe('Bb')
    expect(symbolOf(5, 'm7b5', names)).toBe('Fm7b5')
  })
})

describe('barHear', () => {
  it('plays each chord from its beat over its bass, released before the next', () => {
    const events = barHear([chordOf('I', 0), chordOf('IV/5', 0)], [0, 2], 500, 53)
    const on = events.filter((e) => e.kind === 'noteOn')
    expect(on.filter((e) => e.at === 0).map((e) => e.note % 12)).toEqual([
      0,
      ...[0, 4, 7].map(() => expect.any(Number)),
    ])
    const second = on.filter((e) => e.at === 1000)
    expect(second[0]!.note).toBe(43) // G under the F triad
    expect(new Set(second.slice(1).map((e) => e.note % 12))).toEqual(new Set([5, 9, 0]))
    expect(Math.max(...events.filter((e) => e.kind === 'noteOff').map((e) => e.at!))).toBeLessThan(
      2000,
    )
  })
})

describe('chord buttons (P7-T10)', () => {
  it('write each key chord, secondary dominant and jazz chord so the chart reads it back, in all 24 keys', () => {
    for (const mode of ['major', 'minor'] as const)
      for (let tonic = 0; tonic < 12; tonic++) {
        const key: Key = { tonic, mode }
        const names = noteNames(key, pentatonicOf(mode))
        const rns = [
          ...KEY_SEVENTHS[mode],
          ...SECONDARY_DOMINANTS[mode].map(([v]) => v),
          ...JAZZ_CHORDS[mode],
        ]
        for (const rn of rns) {
          const token = tokenOf(rn, key, names)
          const { chart } = chartOf([token], key)
          const want = chordOf(rn, tonic)
          const got = chordOf(chart!.progression[0]!.rn, tonic)
          expect([token, got.root, got.quality], `${rn} in ${tonic} ${mode}`).toEqual([
            token,
            want.root,
            want.quality,
          ])
        }
      }
  })

  it('adds a bar after the last', () => {
    expect(addBar('', 'Dm7')).toBe('| Dm7 |')
    expect(addBar('| Dm7 | G7 |', 'Cmaj7')).toBe('| Dm7 | G7 | Cmaj7 |')
    expect(addBar('Dm7 G7 |', 'A7')).toBe('| Dm7 G7 | A7 |')
  })
})

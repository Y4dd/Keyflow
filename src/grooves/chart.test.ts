import { describe, expect, it } from 'vitest'
import { harmonyAt, nextChangeAt, PPQ } from './groove.ts'
import { GROOVES } from './library.ts'
import { BAR_TICKS, barEvents } from './schedule.ts'
import { chordOf, type Key } from '../music/harmony.ts'
import { barsOf, CHART_ID, chartGroove, chartOf, numeralOf } from './chart.ts'

const C: Key = { tonic: 0, mode: 'major' }
const A_MINOR: Key = { tonic: 9, mode: 'minor' }
const BAR = 4 * PPQ

describe('numeralOf', () => {
  it('names a chord as the grooves write it, in the key', () => {
    expect(numeralOf(5, 'm7', C)).toBe('iv7')
    expect(numeralOf(10, '7', C)).toBe('bVII7')
    expect(numeralOf(0, 'maj7', C)).toBe('Imaj7')
    expect(numeralOf(7, 'M', C)).toBe('V')
    expect(numeralOf(11, 'm7b5', C)).toBe('viiø7')
    expect(numeralOf(11, 'dim', C)).toBe('vii°')
    // a diminished chord between degrees passes up from the lower one (P8-T3)
    expect(numeralOf(6, 'dim7', C)).toBe('#iv°7')
    expect(numeralOf(1, 'dim7', C)).toBe('#i°7')
    expect(numeralOf(3, 'dim', C)).toBe('#ii°')
    expect(numeralOf(9, '7', C)).toBe('VI7') // V7 of ii
    // in a minor key its own ♭3, ♭6 and ♭7 stay flat: E♭°7 in C minor is on the key's ♭3
    const cMinor = { tonic: 0, mode: 'minor' as const }
    expect(numeralOf(3, 'dim7', cMinor)).toBe('biii°7')
    expect(numeralOf(8, 'dim7', cMinor)).toBe('bvi°7')
    expect(numeralOf(10, 'dim', cMinor)).toBe('bvii°')
    expect(numeralOf(6, 'dim7', cMinor)).toBe('#iv°7')
    expect(numeralOf(0, 'aug', C)).toBe('I+')
    expect(numeralOf(0, 'mMaj7', C)).toBe('iMaj7')
    expect(numeralOf(7, '7sus4', C)).toBe('V7sus4')
    // a minor key counts from the major scale, as the grooves do: C in A minor is ♭III
    expect(numeralOf(0, 'M', A_MINOR)).toBe('bIII')
  })

  it('always gives back the chord it was given', () => {
    for (const quality of [
      'M',
      'm',
      '7',
      'm7',
      'maj7',
      'm7b5',
      'dim',
      'dim7',
      'aug',
      '9',
      'm9',
      'maj9',
      '6',
      'm6',
      '7sus4',
      'sus4',
      'sus2',
      '7#9',
      '13',
      'mMaj7',
      'Madd9',
    ])
      for (let root = 0; root < 12; root++) {
        const rn = numeralOf(root, quality, C)
        expect(rn, `${root} ${quality}`).not.toBeNull()
        expect(chordOf(rn!, 0)).toMatchObject({ root, quality })
      }
  })
})

describe('barsOf', () => {
  it('splits at bar lines, the outer ones optional, a line break only a space', () => {
    expect(barsOf('| Fm7 | Bb7 |')).toEqual([' Fm7 ', ' Bb7 '])
    expect(barsOf('Fm7 | Bb7\n| Eb |')).toEqual(['Fm7 ', ' Bb7\n', ' Eb '])
    expect(barsOf('Fm7 || Bb7')).toEqual(['Fm7 ', '', ' Bb7'])
    // two lines, each between bar lines, are four bars, not five
    expect(barsOf('| C | F |\n| G | C |')).toEqual([' C ', ' F ', ' G ', ' C '])
    expect(barsOf('  ')).toEqual([])
    expect(barsOf('|')).toEqual([])
  })
})

describe('chartOf', () => {
  it('reads the jazz qualities as symbols and as numerals (P10-T1)', () => {
    const typed = ['C6/9', 'Dm6', 'Fmaj7#11', 'Dm11', 'G7b9', 'G7alt', 'E♭6/9', 'V7♭9', 'I6/9']
    const { chart, problems } = chartOf(typed, C)
    expect(problems).toEqual(typed.map(() => null))
    expect(chart!.progression.map((s) => s.rn)).toEqual([
      'I6/9',
      'ii6',
      'IVmaj7#11',
      'ii11',
      'V7b9',
      'V7alt',
      'bIII6/9',
      'V7b9',
      'I6/9',
    ])
    expect(chartOf(['G7alt/B'], C).chart!.progression[0]!.rn).toBe('V7alt/7') // over a bass
  })

  it('turns typed symbols into the grooves’ timeline, a bar each', () => {
    const { chart, problems } = chartOf(['Fm7', 'Bb7', 'Ebmaj7', 'Cm7'], {
      tonic: 3,
      mode: 'major',
    })
    expect(problems).toEqual([null, null, null, null])
    expect(chart!.bars).toBe(4)
    expect(chart!.progression).toEqual([
      { rn: 'ii7', beats: 4 },
      { rn: 'V7', beats: 4 },
      { rn: 'Imaj7', beats: 4 },
      { rn: 'vi7', beats: 4 },
    ])
    const h = harmonyAt(chart!, BAR + 10)
    expect(h).toMatchObject({ keyTonic: 3, rn: 'V7', chordRoot: 10, chordQuality: '7' })
    expect(h.chordTones).toEqual([10, 2, 5, 8])
    expect(nextChangeAt(chart!, BAR + 10)).toBe(2 * BAR)
  })

  it('reads Roman numerals in the key, with ♭, ♯, ° and ø as typed', () => {
    const { chart } = chartOf(['i7', '♭VII', '♭VI', 'iiø7 V7'], A_MINOR)
    expect(chart!.progression.map((s) => chordOf(s.rn, 9).root)).toEqual([9, 7, 5, 11, 4])
    // half-diminished either way round: "viiø" and "Bø7" as well as "viiø7" and "Bø"
    expect(chartOf(['viiø', 'Bø7', 'Bø'], C).chart!.progression).toEqual([
      { rn: 'viiø7', beats: 12 },
    ])
  })

  it('reads secondary dominants and passing diminished chords, as symbols or numerals (P8-T3)', () => {
    const { chart, problems } = chartOf(['C A7', 'Dm7 G7', 'I V7/ii', 'C C♯dim7', 'I ♯i°7'], C)
    expect(problems).toEqual([null, null, null, null, null])
    expect(chart!.progression.map((s) => s.rn)).toEqual([
      'I',
      'VI7',
      'ii7',
      'V7',
      'I',
      'V7/ii', // as typed: the applied numeral, A7 as well
      'I',
      '#i°7',
      'I',
      '#i°7',
    ])
    expect(chordOf('V7/ii', 0)).toEqual(chordOf('VI7', 0))
  })

  it('keeps a slash chord’s bass, as a note or a numeral’s key degree (P8-T1)', () => {
    const { chart, problems } = chartOf(['C/E F/G', 'B♭/C', 'I/3 IV/5', 'Fm7/Bb', 'C/C I/1 C'], C)
    expect(problems).toEqual([null, null, null, null, null])
    expect(chart!.progression).toEqual([
      { rn: 'I/3', beats: 2 },
      { rn: 'IV/5', beats: 2 },
      { rn: 'bVII/1', beats: 4 },
      { rn: 'I/3', beats: 2 },
      { rn: 'IV/5', beats: 2 },
      { rn: 'iv7/b7', beats: 4 },
      { rn: 'I', beats: 4 }, // a bass on the root is the chord alone, so the three join
    ])
    expect(harmonyAt(chart!, 2 * PPQ)).toMatchObject({
      chordRoot: 5,
      chordTones: [5, 9, 0],
      chordBass: 7,
    })
    expect(harmonyAt(chart!, 0)).toMatchObject({ chordRoot: 0, chordBass: 4 })
    expect(harmonyAt(chart!, 4 * BAR).chordBass).toBeUndefined()
  })

  it('refuses a slash chord with a bad bass or two basses', () => {
    expect(chartOf(['C/H'], C).problems).toEqual(['Not a chord or numeral: C/H.'])
    expect(chartOf(['C/E/G'], C).problems).toEqual(['Not a chord or numeral: C/E/G.'])
    expect(chartOf(['X/3'], C).problems).toEqual(['Not a chord or numeral: X/3.'])
    expect(chartOf(['I/3/5'], C).problems).toEqual(['Not a chord or numeral: I/3/5.'])
    expect(chartOf(['viiø/4'], C).chart!.progression).toEqual([{ rn: 'viiø7/4', beats: 4 }])
  })

  it('splits a bar evenly between its chords, and an empty bar or % holds the chord', () => {
    const { chart, problems } = chartOf(['C Am', '', 'F G7 C %', '%'], C)
    expect(problems).toEqual([null, null, null, null])
    expect(chart!.progression).toEqual([
      { rn: 'I', beats: 2 },
      { rn: 'vi', beats: 6 }, // Am, then the empty bar
      { rn: 'IV', beats: 1 },
      { rn: 'V7', beats: 1 },
      { rn: 'I', beats: 6 }, // C, %, and the bar of %
    ])
    expect(chart!.bars).toBe(4)
  })

  it('says what is wrong in each bar, and gives no timeline until all read', () => {
    const { chart, problems } = chartOf(['', 'Hm7', 'C D E F G', 'Fm7'], C)
    expect(chart).toBeNull()
    expect(problems).toEqual([
      'Start with a chord: an empty first bar has none to hold.',
      'Not a chord or numeral: Hm7.',
      'At most 4 chords a bar.',
      null,
    ])
  })

  it('lets a song’s chart open with empty bars, the key’s home chord until its first (P14-T8)', () => {
    const G_MINOR: Key = { tonic: 7, mode: 'minor' }
    const { chart, problems } = chartOf(barsOf('| | | Cm7 | | D7 |'), G_MINOR, true)
    expect(problems).toEqual([null, null, null, null, null])
    expect(chart!.progression).toEqual([
      { rn: '', beats: 8 },
      { rn: 'iv7', beats: 8 },
      { rn: 'V7', beats: 4 },
    ])
    const pentatonic = [7, 10, 0, 2, 5]
    const opening = harmonyAt(chart!, 7.9 * PPQ)
    expect(opening).toMatchObject({ rn: '', chordTones: [7, 10, 2] })
    expect([...opening.soloScale].sort()).toEqual([...pentatonic].sort())
    expect(harmonyAt(chart!, 8 * PPQ)).toMatchObject({ rn: 'iv7', chordRoot: 0 })
    // only a key: the same for the whole song
    const alone = chartOf([''], G_MINOR, true).chart!
    for (const beat of [0, 3, 401]) expect(harmonyAt(alone, beat * PPQ)).toEqual(opening)
    expect(harmonyAt(chartOf([''], C, true).chart!, 0).chordTones).toEqual([0, 4, 7])
  })

  it('reads a song’s chart that starts with a chord as it always did', () => {
    for (const text of ['| Fm7 | Bb7 |', '| C Am | % | F G7 C % |', '| I | Hm7 |', '| C/E | |'])
      expect(chartOf(barsOf(text), C, true)).toEqual(chartOf(barsOf(text), C))
  })

  it('has no timeline for an empty chart', () => {
    expect(chartOf([], C).chart).toBeNull()
  })
})

describe('chartGroove (P7-T10)', () => {
  const soul = GROOVES.find((g) => g.id === 'soul-groove')!
  const { chart } = chartOf(barsOf('| Dm7 | G7 | Cmaj7 A7 |'), { tonic: 0, mode: 'major' })

  it('plays the chart in its style over the backing groove’s drums and bass', () => {
    const g = chartGroove(chart!, soul, { style: 'pad', backing: true, bpm: 88 })
    expect([g.id, g.tempo, g.bars, g.swing, g.drums]).toEqual([
      CHART_ID,
      88,
      3,
      soul.swing,
      soul.drums,
    ])
    const ons = (bar: number, part: string) =>
      barEvents(g, bar).filter((e) => e.kind === 'on' && e.part === part)
    // a pad: one held voicing a chord, D's chord in bar 1, then C's and A's halves in bar 3
    expect(new Set(ons(0, 'chords').map((e) => e.tick))).toEqual(new Set([0]))
    expect(new Set(ons(2, 'chords').map((e) => e.tick))).toEqual(
      new Set([2 * BAR_TICKS, 2 * BAR_TICKS + 2 * PPQ]),
    )
    expect(ons(0, 'bass').length).toBeGreaterThan(0)
    expect(barEvents(g, 0).some((e) => e.kind === 'drum')).toBe(true)
    // the bass follows the chart: its first note in bar 2 is on G
    const g7 = ons(1, 'bass')[0]!
    expect(g7.kind === 'on' && g7.note % 12).toBe(7)
  })

  it('plays only the chords with the backing off', () => {
    const g = chartGroove(chart!, soul, { style: 'arp-up-16', backing: false, bpm: 88 })
    const events = barEvents(g, 0)
    expect(events.some((e) => e.kind === 'drum' || (e.kind === 'on' && e.part === 'bass'))).toBe(
      false,
    )
    expect(events.filter((e) => e.kind === 'on' && e.part === 'chords')).toHaveLength(16)
  })

  it('offers the key’s pentatonic first, then its mode’s scales', () => {
    const minor = chartOf(['Cm7'], { tonic: 0, mode: 'minor' }).chart!
    const g = chartGroove(minor, soul, { style: 'stabs', backing: true, bpm: 90 })
    expect([g.soloScale, ...g.altScales]).toEqual(['minor pentatonic', 'minor blues', 'dorian'])
  })

  it('follows each chord’s scale (P10-T6) over a jazz backing or in the jazz style, not over soul', () => {
    const swing = GROOVES.find((g) => g.id === 'medium-swing')!
    const a7 = 2 * BAR + 2 * PPQ // A7 in C: A mixolydian's C♯
    const at = (g: ReturnType<typeof chartGroove>) => harmonyAt(g, a7).soloScale.includes(1)
    expect(at(chartGroove(chart!, swing, { style: 'stabs', backing: true, bpm: 90 }))).toBe(true)
    expect(at(chartGroove(chart!, soul, { style: 'jazz', backing: false, bpm: 90 }))).toBe(true)
    expect(at(chartGroove(chart!, soul, { style: 'stabs', backing: true, bpm: 90 }))).toBe(false)
  })
})

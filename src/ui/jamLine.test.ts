import { describe, expect, it } from 'vitest'
import { jamLine, type LineState } from './jamLine.ts'

const base: LineState = {
  route: 'jam',
  groove: 'Soul groove',
  root: 'F♯',
  mode: 'minor',
  scale: 'minor pentatonic',
  soloRun: false,
  running: true,
  playing: true,
  recording: false,
  replaying: false,
  bars: 8,
}

describe('jamLine', () => {
  it('names Hear one while it’s an exercise’s step, and as it plays', () => {
    const s = { ...base, exercise: 'Space', example: 'first' } as const
    expect(jamLine({ ...s, playing: false })).toBe('Hear one, then start Space.')
    expect(jamLine({ ...s, example: 'playing' })).toBe('Listen: an example of Space.')
    expect(jamLine(s)).toBe('Soul groove: solo in F♯ minor pentatonic.') // a warm-up
  })

  it('names the key once while playing: in the scale, the run, or after the groove', () => {
    expect(jamLine(base)).toBe('Soul groove: solo in F♯ minor pentatonic.')
    expect(jamLine({ ...base, route: 'comp' })).toBe('Soul groove in F♯ minor: comp the chords.')
    expect(jamLine({ ...base, route: 'comp', run: 'Minor i–iv' })).toBe(
      'Scored run: comp Minor i–iv in F♯ minor.',
    )
    // a waiting step of Comp's ladder isn't scored (P11-T3)
    expect(jamLine({ ...base, route: 'comp', run: 'Minor i–iv', step: 'Shells' })).toBe(
      'Shells: comp Minor i–iv in F♯ minor.',
    )
    // Hear it (P12-T4) plays the run for you first
    expect(jamLine({ ...base, route: 'comp', run: 'Minor i–iv', step: 'Shells', hear: true })).toBe(
      'Listen, then comp Minor i–iv in F♯ minor.',
    )
  })

  it('names what keeps Play from starting in place of Play (P7-T11)', () => {
    const blocked = { ...base, playing: false, blocked: 'Fix bar 2 to play.' }
    expect(jamLine(blocked)).toBe('Fix bar 2 to play.')
    expect(jamLine({ ...blocked, exercise: 'Target the 3rd' })).toBe('Fix bar 2 to play.')
    expect(jamLine({ ...blocked, running: false })).toMatch(/^Start audio/)
  })

  it('gives one step at a time: sound, then Play', () => {
    expect(jamLine({ ...base, running: false, playing: false })).toBe(
      'Start audio to solo in F♯ minor pentatonic.',
    )
    expect(jamLine({ ...base, playing: false, scale: 'dorian' })).toBe(
      'Press Play, then solo in F♯ Dorian.',
    )
    // an exercise's own start (P13-T7), until a warm-up plays
    const exercise = { ...base, exercise: 'Space' }
    expect(jamLine({ ...exercise, playing: false })).toBe('Start Space: 8 bars, checked.')
    expect(jamLine(exercise)).toBe('Soul groove: solo in F♯ minor pentatonic.')
    // the Licks panel's step, which is Enter's there (P13-T10)
    const lick = { ...base, lick: 'Play along at 76 BPM' }
    expect(jamLine({ ...lick, playing: false })).toBe(
      'Play along at 76 BPM: a lick in F♯ minor pentatonic.',
    )
    expect(jamLine({ ...lick, playing: false, held: true })).toBe('Solo in F♯ minor pentatonic.')
    expect(jamLine(lick)).toBe('Soul groove: solo in F♯ minor pentatonic.')
    // a Today block's Again and Next have the step after a run: the line names it, asking nothing
    const held = { ...base, playing: false, held: true }
    expect(jamLine({ ...held, exercise: 'Space' })).toBe('Space: 8 bars, checked.')
    expect(jamLine(held)).toBe('Solo in F♯ minor pentatonic.')
    expect(jamLine({ ...held, route: 'comp', run: 'Minor i–iv' })).toBe(
      'Comp Minor i–iv in F♯ minor.',
    )
  })

  it('says the key and each chord’s scale on a groove that follows its chords (P10-T6)', () => {
    expect(jamLine({ ...base, groove: 'Minor walk', scale: 'each chord' })).toBe(
      'Minor walk: solo in F♯ minor, each chord’s scale.',
    )
  })
})

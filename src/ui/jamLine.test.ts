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
  })

  it('says the key and each chord’s scale on a groove that follows its chords (P10-T6)', () => {
    expect(jamLine({ ...base, groove: 'Minor walk', scale: 'each chord' })).toBe(
      'Minor walk: solo in F♯ minor, each chord’s scale.',
    )
  })
})

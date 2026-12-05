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
  })

  it('gives one step at a time: sound, then Play', () => {
    expect(jamLine({ ...base, running: false, playing: false })).toBe(
      'Start audio, then solo in F♯ minor pentatonic.',
    )
    expect(jamLine({ ...base, playing: false, scale: 'dorian' })).toBe(
      'Press Play, then solo in F♯ Dorian.',
    )
  })
})

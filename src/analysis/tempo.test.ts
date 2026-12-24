import { describe, expect, it } from 'vitest'
import {
  beatAt,
  beatTimes,
  estimateTempo,
  findBeat,
  NEAR,
  onsetEnvelope,
  tapPlace,
  tapTempo,
} from './tempo.ts'

const RATE = 44100

/**
 * A click track: a 20 ms decaying 1 kHz burst on every beat from `first` seconds, the downbeats
 * louder, over a quiet hum and a little noise so silence never reads as an onset.
 */
function clicks(bpm: number, first: number, seconds = 30, noise = 0.01): Float32Array {
  const out = new Float32Array(seconds * RATE)
  let seed = 1
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 16807) % 2147483647
    out[i] = 0.05 * Math.sin((2 * Math.PI * 110 * i) / RATE) + noise * (seed / 2147483647 - 0.5)
  }
  for (let b = 0; first + (b * 60) / bpm < seconds; b++) {
    const start = Math.round((first + (b * 60) / bpm) * RATE)
    const loud = b % 4 === 0 ? 0.9 : 0.5
    for (let i = 0; i < 0.02 * RATE && start + i < out.length; i++)
      out[start + i]! +=
        loud * Math.exp(-i / (0.004 * RATE)) * Math.sin((2 * Math.PI * 1000 * i) / RATE)
  }
  return out
}

/** A drum groove: a low kick on 1 and 3, a noisy snare on 2 and 4, soft hats on every eighth. */
function groove(bpm: number, seconds = 30): Float32Array {
  const out = new Float32Array(seconds * RATE)
  let seed = 7
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const hit = (t: number, len: number, level: number, wave: (i: number) => number) => {
    const start = Math.round(t * RATE)
    for (let i = 0; i < len * RATE && start + i < out.length; i++)
      out[start + i]! += level * Math.exp(-i / (len * RATE * 0.25)) * wave(i)
  }
  for (let e = 0; (e * 30) / bpm < seconds; e++) {
    const t = (e * 30) / bpm
    hit(t, 0.03, 0.15, noise)
    if (e % 4 === 0) hit(t, 0.15, 0.8, (i) => Math.sin((2 * Math.PI * 60 * i) / RATE))
    if (e % 4 === 2) hit(t, 0.1, 0.5, noise)
  }
  return out
}

/** The estimate's beat nearest `t`, so its phase can be compared with the clicks'. */
const phaseError = (g: { bpm: number; offset: number }, first: number) => {
  const period = 60 / g.bpm
  const d = (((g.offset - first) % period) + period) % period
  return Math.min(d, period - d)
}

describe('estimateTempo', () => {
  it('finds a click track’s tempo and where its beats fall', () => {
    for (const [bpm, first] of [
      [120, 0.5],
      [96, 0.13],
      [100.5, 1.02],
      [84, 0.3],
      [132, 0.71],
      [72, 0.25],
    ] as const) {
      const g = estimateTempo(onsetEnvelope([clicks(bpm, first)], RATE), RATE)
      expect(Math.abs(g.bpm - bpm), `${bpm} BPM read as ${g.bpm}`).toBeLessThan(0.3)
      expect(phaseError(g, first), `${bpm} BPM`).toBeLessThan(0.015)
    }
  })

  it('keeps a three-minute song’s last beat on its click', () => {
    const g = estimateTempo(onsetEnvelope([clicks(97.3, 0.2, 180)], RATE), RATE)
    const last = Math.floor(((180 - 0.2) * 97.3) / 60)
    const at = 0.2 + (last * 60) / 97.3
    const predicted = g.offset + Math.round(((at - g.offset) * g.bpm) / 60) * (60 / g.bpm)
    expect(Math.abs(predicted - at)).toBeLessThan(0.015)
  })

  it('hears a drum groove’s beat, not its eighth-note hats', () => {
    for (const bpm of [62, 72, 84, 96, 108, 126, 132, 140]) {
      const g = estimateTempo(onsetEnvelope([groove(bpm)], RATE), RATE)
      expect(Math.abs(g.bpm - bpm), `${bpm} BPM read as ${g.bpm}`).toBeLessThan(0.3)
      expect(phaseError(g, 0)).toBeLessThan(0.015)
    }
  })

  it('reads stereo, with the clicks in one channel', () => {
    const left = clicks(110, 0.4)
    const right = new Float32Array(left.length)
    const g = estimateTempo(onsetEnvelope([left, right], RATE), RATE)
    expect(g.bpm).toBeCloseTo(110, 0)
  })

  it('puts the offset on the first beat, at or after the start', () => {
    const g = estimateTempo(onsetEnvelope([clicks(90, 2.2)], RATE), RATE)
    expect(g.offset).toBeGreaterThanOrEqual(0)
    expect(g.offset).toBeLessThan(60 / g.bpm)
  })

  it('gives a tempo, not a crash, for silence and for a clip too short to have one', () => {
    for (const audio of [new Float32Array(10 * RATE), new Float32Array(1000)]) {
      const g = estimateTempo(onsetEnvelope([audio], RATE), RATE)
      expect(g.bpm).toBeGreaterThanOrEqual(60)
      expect(g.bpm).toBeLessThanOrEqual(180)
      expect(Number.isFinite(g.offset)).toBe(true)
    }
  })
})

// P14-T9: the beat found again at a tempo the user gives, on songs whose first tempo is wrong
describe('findBeat', () => {
  type Hit = [step: number, level: number, wave: 'low' | 'noise' | 'mid']
  /** A dotted-eighth riff over a backbeat: every third 16th, so 96 BPM reads as 128. */
  const RIFF: Hit[] = [
    ...[0, 3, 6].map((s): Hit => [s, 0.8, 'low']),
    [10, 0.6, 'low'],
    ...[4, 12].map((s): Hit => [s, 0.4, 'noise']),
    ...[0, 3, 6, 9, 12].map((s): Hit => [s, 0.4, 'mid']),
  ]
  /** Chords stabbed between the beats, louder than the drums on them. */
  const OFFBEATS: Hit[] = [
    ...[0, 8].map((s): Hit => [s, 0.5, 'low']),
    ...[4, 12].map((s): Hit => [s, 0.35, 'noise']),
    ...[2, 6, 10, 14].map((s): Hit => [s, 0.5, 'mid']),
    ...[2, 6, 10, 14].map((s): Hit => [s, 0.2, 'noise']),
  ]
  const RATE = 22050
  const SECONDS = 90
  /** A song of a one-bar pattern (16ths) from 0.37 s, its tempo wandering by `drift`; and its beats. */
  function song(pattern: Hit[], bpm: number, drift = 0) {
    const beats: number[] = []
    for (let t = 0.37; t < SECONDS;) {
      beats.push(t)
      t += 60 / (bpm * (1 + drift * Math.sin((2 * Math.PI * t) / 40)))
    }
    const out = new Float32Array(SECONDS * RATE)
    let seed = 7
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
    beats.forEach((beat, b) => {
      const length = (beats[b + 1] ?? beat + 60 / bpm) - beat
      for (const [step, level, wave] of pattern) {
        if (Math.floor(step / 4) !== b % 4) continue
        const start = Math.round((beat + ((step % 4) / 4) * length) * RATE)
        for (let i = 0; i < 0.12 * RATE && start + i < out.length; i++)
          out[start + i]! +=
            level *
            Math.exp(-i / (0.03 * RATE)) *
            (wave === 'noise'
              ? noise()
              : Math.sin((2 * Math.PI * (wave === 'low' ? 60 : 330) * i) / RATE))
      }
    })
    return { env: onsetEnvelope([out], RATE), beats }
  }
  /** The furthest any beat is from the grid's nearest, s. */
  const worst = (g: { bpm: number; offset: number }, beats: number[]) =>
    Math.max(...beats.map((t) => Math.abs(beatAt(g, t) - Math.round(beatAt(g, t))) * (60 / g.bpm)))

  it('puts every beat right at the tempo typed or tapped, from a wrong first tempo', () => {
    for (const [bpm, drift, within] of [
      [96, 0, 0.015],
      [104, 0.003, 0.05], // a player's drift: a beat slides 20 ms either way
    ] as const) {
      const { env, beats } = song(RIFF, bpm, drift)
      const guess = estimateTempo(env, RATE)
      expect(Math.abs(guess.bpm - bpm), `${bpm} BPM first read as ${guess.bpm}`).toBeGreaterThan(20)
      const typed = findBeat(env, RATE, bpm)
      expect(typed.bpm).toBe(bpm) // kept as typed
      expect(worst(typed, beats), `${bpm} typed`).toBeLessThan(within)
      // tapped a percent or two out, for a beat heard in the middle of the song, 40 ms late
      const tap = { at: beats[70]! + 0.04, beat: 60 / bpm }
      for (const off of [0.985, 1.01, 1.02]) {
        const tapped = findBeat(env, RATE, bpm * off, NEAR, tap)
        expect(worst(tapped, beats), `${bpm} tapped at ${off}`).toBeLessThan(within)
      }
    }
  })

  it('finds the beat the taps were on where the off-beats are louder', () => {
    const { env, beats } = song(OFFBEATS, 96)
    expect(worst(findBeat(env, RATE, 96, NEAR), beats)).toBeGreaterThan(0.25)
    for (const late of [-0.05, 0, 0.12])
      expect(
        worst(findBeat(env, RATE, 96.5, NEAR, { at: beats[40]! + late, beat: 60 / 96 }), beats),
      ).toBeLessThan(0.015)
  })

  it('leaves the song to pick between the taps’ beats at half their tempo', () => {
    // eighths tapped on a 96 BPM song, the last of them between two beats
    const { env, beats } = song(RIFF, 96)
    const eighth = 30 / 96
    for (const at of [beats[40]!, beats[40]! + eighth])
      expect(worst(findBeat(env, RATE, 96, 0, { at, beat: eighth }), beats)).toBeLessThan(0.015)
  })

  it('keeps the tempo given where nothing sounds', () => {
    expect(findBeat(new Float32Array(1000), RATE, 100, NEAR, { at: 2, beat: 0.6 })).toEqual({
      bpm: 100,
      offset: 0,
    })
  })
})

describe('tapPlace', () => {
  it('is where the taps together put the last one, so one slip hardly moves it', () => {
    expect(tapPlace([0, 500, 1000, 1500], 120)).toBeCloseTo(0, 9)
    expect(tapPlace([0, 500, 1000, 1580], 120)).toBeCloseTo(-60, 9) // the last one 80 ms late
  })
})

describe('tapTempo', () => {
  it('is the median gap of the taps, so one late tap doesn’t move it', () => {
    expect(tapTempo([0, 500, 1000, 1500, 2000])).toBe(120)
    expect(tapTempo([0, 600, 1200, 1900, 2400, 3000])).toBe(100)
  })

  it('needs four taps', () => {
    expect(tapTempo([0, 500, 1000])).toBeNull()
  })
})

describe('the grid', () => {
  const grid = { bpm: 120, offset: 0.25 }

  it('counts beats from the offset, the downbeat being beat 0', () => {
    expect(beatAt(grid, 0.25)).toBe(0)
    expect(beatAt(grid, 1.25)).toBe(2)
    expect(beatAt(grid, 0)).toBe(-0.5)
  })

  it('lists every beat in the song, the ones before the downbeat too', () => {
    const beats = beatTimes({ bpm: 120, offset: 1.1 }, 3)
    expect(beats.map((t) => Math.round(t * 100) / 100)).toEqual([0.1, 0.6, 1.1, 1.6, 2.1, 2.6])
    expect(beats.map((t) => beatAt({ bpm: 120, offset: 1.1 }, t))).toEqual(
      [-2, -1, 0, 1, 2, 3].map((x) => expect.closeTo(x, 9)),
    )
  })
})

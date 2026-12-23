import { describe, expect, it } from 'vitest'
import { Midi } from '@tonejs/midi'
import { createSimPlayer, type SimClock } from '../input/sim/player.ts'
import type { InputEvent } from '../input/types.ts'
import {
  byKind,
  createTakeRecorder,
  msAt,
  parseTake,
  SONG_TAKE,
  TAKE_FORMAT,
  takeNotes,
  takeToMidi,
  tickAt,
  timelineOf,
  type SongRef,
  type Take,
} from './take.ts'
import { noteMarks } from './stats.ts'
import { beatAt } from './tempo.ts'
import { harmonyAt, PPQ } from '../grooves/groove.ts'

const ORIGIN = 123_456.789 // a performance-time origin with a fraction, as real ones have

const on = (note: number, time: number, velocity = 0.5): InputEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  time,
  source: 'midi',
})
const off = (note: number, time: number): InputEvent => ({
  kind: 'noteOff',
  note,
  time,
  source: 'midi',
})

function take(events: Take['events'], extra: Partial<Take> = {}): Take {
  return {
    format: TAKE_FORMAT,
    createdAt: 1,
    grooveId: 'vamp',
    tonic: 2,
    bpm: 120,
    scale: 'minor pentatonic',
    countIn: true,
    lengthMs: 4000,
    events,
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
    ...extra,
  }
}

describe('createTakeRecorder', () => {
  it('gives the take so far without ending it, a key still down left unreleased', () => {
    const r = createTakeRecorder(ORIGIN)
    r.add(on(60, ORIGIN + 500))
    r.add(on(64, ORIGIN + 400)) // arrived late: the snapshot is in time order
    expect(r.snapshot(ORIGIN + 600)).toEqual({
      events: [
        { kind: 'noteOn', note: 64, velocity: 0.5, at: 400 },
        { kind: 'noteOn', note: 60, velocity: 0.5, at: 500 },
      ],
      lengthMs: 600,
    })
    r.add(off(60, ORIGIN + 700))
    expect(r.finish(ORIGIN + 800).events).toHaveLength(4)
  })

  it('times events from the origin, on a 0.001 ms grid', () => {
    const r = createTakeRecorder(ORIGIN)
    r.add(on(60, ORIGIN + 500.12345))
    r.add(off(60, ORIGIN + 750))
    expect(r.finish(ORIGIN + 1000)).toEqual({
      events: [
        { kind: 'noteOn', note: 60, velocity: 0.5, at: 500.123 },
        { kind: 'noteOff', note: 60, at: 750 },
      ],
      lengthMs: 1000,
    })
  })

  it('clamps early presses to 0 and drops note-offs of notes it never saw start', () => {
    const r = createTakeRecorder(ORIGIN)
    r.add(off(48, ORIGIN + 10)) // held from before Record
    r.add(on(60, ORIGIN - 30)) // pressed in the look-ahead before the transport started
    r.add(off(60, ORIGIN + 20))
    expect(r.finish(ORIGIN + 100).events).toEqual([
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 0 },
      { kind: 'noteOff', note: 60, at: 20 },
    ])
  })

  it('records a key pressed twice before its release as one press and one release', () => {
    const r = createTakeRecorder(ORIGIN)
    r.add(on(60, ORIGIN + 1)) // the same key on two MIDI channels
    r.add(on(60, ORIGIN + 2))
    r.add(off(60, ORIGIN + 3))
    r.add(off(60, ORIGIN + 4))
    r.add(on(62, ORIGIN + 5))
    r.add(on(62, ORIGIN + 6))
    r.add(off(62, ORIGIN + 7)) // one press still down: closed once at the end
    expect(r.finish(ORIGIN + 9).events).toEqual([
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 1 },
      { kind: 'noteOff', note: 60, at: 4 },
      { kind: 'noteOn', note: 62, velocity: 0.5, at: 5 },
      { kind: 'noteOff', note: 62, at: 9 },
    ])
  })

  it('closes held notes, the pedal and a bend at the end', () => {
    const r = createTakeRecorder(ORIGIN)
    r.add(on(60, ORIGIN + 1))
    r.add({ kind: 'pedal', down: true, time: ORIGIN + 2, source: 'midi' })
    r.add({ kind: 'bend', semitones: 1.5, time: ORIGIN + 3, source: 'computer' })
    const { events } = r.finish(ORIGIN + 9)
    expect(events.slice(3)).toEqual([
      { kind: 'noteOff', note: 60, at: 9 },
      { kind: 'pedal', down: false, at: 9 },
      { kind: 'bend', semitones: 0, at: 9 },
    ])
  })

  it('ignores events after finish', () => {
    const r = createTakeRecorder(ORIGIN)
    r.finish(ORIGIN + 1)
    r.add(on(60, ORIGIN + 2))
    expect(r.finish(ORIGIN + 3).events).toEqual([])
  })
})

describe('record → replay round trip through the simulated source', () => {
  // A clock with fractional, drifting readings, like performance.now().
  function fakeClock() {
    let now = 98_765.4321
    const timers: { at: number; fn: () => void }[] = []
    const clock: SimClock = {
      now: () => now,
      setTimer(fn, ms) {
        const t = { at: now + ms, fn }
        timers.push(t)
        return t
      },
      clearTimer(h) {
        timers.splice(timers.indexOf(h as (typeof timers)[number]), 1)
      },
    }
    const run = () => {
      while (timers.length) {
        timers.sort((a, b) => a.at - b.at)
        const t = timers.shift()!
        now = Math.max(now, t.at) + 0.37 // a timer fires a bit late
        t.fn()
      }
    }
    return { clock, run }
  }

  it('gives identical events', async () => {
    const first = createTakeRecorder(ORIGIN)
    const input: InputEvent[] = [
      on(62, ORIGIN + 0.5, 0.8),
      { kind: 'pedal', down: true, time: ORIGIN + 100.25, source: 'midi' },
      on(65, ORIGIN + 333.3333, 0.41),
      { kind: 'bend', semitones: 2, time: ORIGIN + 400.1, source: 'computer' },
      off(62, ORIGIN + 500.0001),
      { kind: 'bend', semitones: 0, time: ORIGIN + 610, source: 'computer' },
      { kind: 'pedal', down: false, time: ORIGIN + 700, source: 'midi' },
      off(65, ORIGIN + 812.5),
    ]
    for (const e of input) first.add(e)
    const recorded = first.finish(ORIGIN + 1000)

    // Replay starts at its own origin, in the future like a transport start; record it again.
    const { clock, run } = fakeClock()
    const origin2 = clock.now() + 104.123
    const second = createTakeRecorder(origin2)
    const player = createSimPlayer(clock, second.add)
    const done = player.play(recorded.events, origin2)
    run()
    await done
    expect(second.finish(origin2 + recorded.lengthMs)).toEqual(recorded)
  })
})

describe('parseTake', () => {
  it('keeps a valid take', () => {
    const t = take([{ kind: 'noteOn', note: 60, velocity: 0.5, at: 0 }])
    expect(parseTake(t)).toEqual(t)
    const { offsetLeadMs: _, ...first } = t // recorded before the field existed
    expect(parseTake(first)).toEqual(t)
    // over each chord's scale (P10-T6): kept, and only as true
    expect(parseTake({ ...t, chordScales: true })).toEqual({ ...t, chordScales: true })
    expect(parseTake({ ...t, chordScales: 'yes' })).toEqual(t)
  })

  it('rejects a take it cannot read and drops events it cannot', () => {
    expect(parseTake(null)).toBeNull()
    expect(parseTake({ ...take([]), format: 2 })).toBeNull()
    expect(parseTake({ ...take([]), bpm: 'fast' })).toBeNull()
    expect(parseTake({ ...take([]), scale: 'lydian' })).toBeNull()
    const events = [
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 0 },
      { kind: 'noteOn', note: 200, velocity: 0.5, at: 1 },
      { kind: 'noteOn', note: 61, velocity: 0, at: 1 },
      { kind: 'noteOff', note: 60, at: -1 },
      { kind: 'pedal', down: 'yes', at: 2 },
      { kind: 'bend', semitones: 1, at: 3 },
      { kind: 'cc', at: 4 },
    ]
    expect(parseTake({ ...take([]), events })?.events).toEqual([
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 0 },
      { kind: 'bend', semitones: 1, at: 3 },
    ])
  })
})

describe('the exercise a take ran (P13-T11)', () => {
  it('is kept, and a take that doesn’t say or can’t be read still loads', () => {
    for (const exercise of ['space', 'one since removed', null])
      expect(parseTake({ ...take([]), exercise })).toEqual({ ...take([]), exercise })
    expect(parseTake({ ...take([]), exercise: 3 })).toEqual(take([]))
    expect('exercise' in parseTake(take([]))!).toBe(false)
  })

  it('lists free takes first, then those that don’t say, each kind as given', () => {
    const takes = [
      { id: 6, exercise: 'space' },
      { id: 5, exercise: null },
      { id: 4, exercise: 'third' },
      { id: 3, exercise: null },
      { id: 2 },
      { id: 1 },
    ]
    expect(byKind(takes).map((t) => t.id)).toEqual([5, 3, 2, 1, 6, 4])
  })
})

describe('takeNotes', () => {
  it('pairs presses and releases, closing a re-press and what is left at the end', () => {
    const t = take([
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 0 },
      { kind: 'noteOn', note: 64, velocity: 0.9, at: 100 },
      { kind: 'noteOff', note: 60, at: 200 },
      { kind: 'noteOn', note: 64, velocity: 0.3, at: 300 },
      { kind: 'noteOn', note: 67, velocity: 1, at: 3500 },
    ])
    expect(takeNotes(t)).toEqual([
      { note: 60, velocity: 0.5, start: 0, end: 200 },
      { note: 64, velocity: 0.9, start: 100, end: 300 },
      { note: 64, velocity: 0.3, start: 300, end: 4000 },
      { note: 67, velocity: 1, start: 3500, end: 4000 },
    ])
  })
})

describe('tickAt', () => {
  it('is groove ticks: transport ticks less the count-in bar', () => {
    // 120 BPM: a beat is 500 ms, 192 ticks; the count-in bar is 2000 ms.
    expect(tickAt(take([]), 2000)).toBe(0)
    expect(tickAt(take([]), 2500)).toBe(192)
    expect(tickAt(take([], { countIn: false }), 2500)).toBe(960)
    expect(tickAt(take([]), 0)).toBe(-768)
  })
})

describe('takeToMidi', () => {
  it('writes the notes at the take tempo, on the transport timeline', () => {
    const t = take([
      { kind: 'noteOn', note: 60, velocity: 0.5, at: 1000 }, // a pickup in the count-in
      { kind: 'noteOff', note: 60, at: 1500 },
      { kind: 'noteOn', note: 67, velocity: 1, at: 2000 },
    ])
    const midi = new Midi(takeToMidi(t))
    expect(midi.header.tempos[0]?.bpm).toBeCloseTo(120)
    const notes = midi.tracks[0]!.notes
    expect(notes.map((n) => [n.midi, n.ticks, n.durationTicks])).toEqual([
      [60, midi.header.ppq * 2, midi.header.ppq],
      [67, midi.header.ppq * 4, midi.header.ppq * 4],
    ])
    expect(notes[0]!.velocity).toBeCloseTo(0.5, 1)
  })
})

describe('a song take (P5-T6)', () => {
  // a 100 BPM grid with its first downbeat at 0.5 s, played at 75% from 12.3 s (mid-bar)
  const grid = { bpm: 100, offset: 0.5 }
  const rate = 0.75
  const ref: SongRef = {
    name: 'mine.mp3',
    duration: 200,
    at: 12.3,
    rate,
    startTick: beatAt(grid, 12.3) * PPQ,
    chart: 'Dm7 | G7',
    mode: 'minor',
  }
  const song = take([{ kind: 'noteOn', note: 62, velocity: 0.5, at: 0 }], {
    grooveId: SONG_TAKE,
    bpm: grid.bpm * rate,
    countIn: false,
    song: ref,
  })

  it('lands on the song’s chart ticks, at any speed and from any start', () => {
    for (const ms of [0, 1000, 2345.6, 60_000]) {
      const songTime = ref.at + (ms / 1000) * rate
      expect(tickAt(song, ms)).toBeCloseTo(beatAt(grid, songTime) * PPQ, 6)
      expect(msAt(song, tickAt(song, ms))).toBeCloseTo(ms, 6)
    }
    expect(msAt(take([]), tickAt(take([]), 2500))).toBeCloseTo(2500, 6) // a groove take too
  })

  it('reads its chart again from the text, in its key', () => {
    const chart = timelineOf(song)!
    expect(chart.key).toEqual({ tonic: 2, mode: 'minor' })
    expect(harmonyAt(chart, 0).chordRoot).toBe(2) // Dm7
    expect(harmonyAt(chart, 4 * PPQ).chordRoot).toBe(7) // G7, bar 2
  })

  it('marks a note on the song’s beat 1 against the chart’s chord there', () => {
    const at = msAt(song, 20 * PPQ) // beat 21 of the song: bar 6's downbeat, the chart's G7
    const beat = 1000 * (60 / 75) // ms a beat, as heard at 75%
    const played = take(
      [
        { kind: 'noteOn', note: 67, velocity: 0.5, at },
        { kind: 'noteOn', note: 66, velocity: 0.5, at: at + beat / 2 }, // off the beat
        { kind: 'noteOn', note: 62, velocity: 0.5, at: at + 4 * beat }, // bar 7: Dm7
      ],
      { grooveId: SONG_TAKE, bpm: 75, countIn: false, song: ref, lengthMs: at + 5 * beat },
    )
    const marks = noteMarks(played, timelineOf(played))
    expect(marks.map((m) => [m.strong, m.chordTone])).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ])
  })

  it('keeps its song through storage and refuses a song it can’t read', () => {
    expect(parseTake(song)).toEqual(song)
    expect(parseTake({ ...song, song: { ...ref, rate: 0 } })).toBeNull()
    expect(parseTake({ ...song, song: { ...ref, mode: 'dorian' } })).toBeNull()
    expect(parseTake({ ...song, song: 'mine.mp3' })).toBeNull()
    expect(parseTake(take([]))).not.toHaveProperty('song')
  })

  it('has no chords without a chart, or over a groove the app no longer has', () => {
    expect(timelineOf({ ...song, song: { ...ref, chart: '' } })).toBeNull()
    expect(timelineOf({ ...song, song: { ...ref, chart: 'Xq9' } })).toBeNull()
    expect(timelineOf(take([], { grooveId: 'gone' }))).toBeNull()
  })
})

describe('a take over Jam’s chart (P7-T10)', () => {
  const charted = take([], {
    grooveId: 'chart',
    tonic: 5,
    chart: { text: '| ii7 | V7 |', mode: 'major' },
  })

  it('reads its chords from its chart in its key, bar by bar', () => {
    const chart = timelineOf(charted)!
    expect(harmonyAt(chart, 0).chordRoot).toBe(7) // ii7 in F: G
    expect(harmonyAt(chart, 4 * PPQ).chordRoot).toBe(0) // V7: C
    expect(timelineOf({ ...charted, chart: { text: 'Xq9', mode: 'major' } })).toBeNull()
  })

  it('keeps its chart through storage and refuses one it can’t read', () => {
    expect(parseTake(charted)).toEqual(charted)
    expect(parseTake({ ...charted, chart: { text: 3, mode: 'major' } })).toBeNull()
    expect(parseTake({ ...charted, chart: { text: '', mode: 'lydian' } })).toBeNull()
    expect(parseTake(take([]))).not.toHaveProperty('chart')
  })
})

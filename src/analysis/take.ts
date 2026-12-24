// A take: what you played over a groove, saved to the Dexie `takes` table (src/storage/db.ts).
// Pure: no DOM, no Tone, no React.
//
// Events are timed in ms (`at`) from the transport's start as heard (the count-in's first click
// when there is one), mapped with the same clock pairing as calibration (contextToPerfMs). A
// take keeps one groove, key and tempo (the Groove card locks them while recording), so a
// transport position is `tickAt(take, at)`. Replay feeds the events back through the simulated
// source (SimPlayer.play(events, start)): a take's events are SimEvents with `at` always set.
//
// shortcut: assumes the audio and performance clocks don't drift apart over a take (unmeasured);
// re-pair the clocks per bar if long takes drift from the groove on replay.
//
// A take over a song (P5-T6) is the same shape on the song's clock: `bpm` is the song's tempo
// as heard (the beat grid's times the playback rate), and `song` says where in which file it
// started, so `tickAt` lands on the song's chart (src/grooves/chart.ts). A seek or a speed change
// ends the take (src/state/takes.ts); a loop goes round in it (P14-T8), and the time the player
// loses at each wrap is taken out as it records (`wrap`), so a round is always the loop's length.

import { Midi } from '@tonejs/midi'
import { PPQ } from '../grooves/groove.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { barsOf, chartOf, loopedChart, type Chart } from '../grooves/chart.ts'
import { transpose } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { SCALE_IDS, type KeyMode, type ScaleId } from '../music/harmony.ts'
import type { InputEvent } from '../input/types.ts'
import { LOOP_MIN, type Loop } from './loop.ts'

/** Bumped when the stored shape changes, with a migration (CLAUDE.md: never break user data). */
export const TAKE_FORMAT = 1

/** An input event without its source, timed from the take's start. */
export type TakeEvent =
  | { kind: 'noteOn'; note: number; velocity: number; at: number }
  | { kind: 'noteOff'; note: number; at: number }
  | { kind: 'pedal'; down: boolean; at: number }
  | { kind: 'bend'; semitones: number; at: number }

export interface Take {
  format: typeof TAKE_FORMAT
  /** Epoch ms. */
  createdAt: number
  grooveId: string
  /** Key tonic, pitch class. */
  tonic: number
  bpm: number
  scale: ScaleId
  /** Played over each chord's scale (P10-T6), so `scale` is only the groove's own. */
  chordScales?: true
  countIn: boolean
  /** ms from the start to where recording stopped. */
  lengthMs: number
  /** Sorted by `at`; every note and the pedal end up released, and a bend back at 0. */
  events: TakeEvent[]
  /**
   * The calibration offset in use when recorded (ms, positive = you land late) with the clock
   * lead it was measured under, and the clock mapping's getOutputTimestamp lead when this take
   * was recorded (src/audio/latency.ts; null = the fallback pair), so grading (P1-T8 and later)
   * can line notes up with the beat the way calibration measured it.
   */
  offsetMs: number | null
  offsetLeadMs: number | null
  leadMs: number | null
  /** Played over a song (P5-T6), not a groove: then `grooveId` is SONG_TAKE. */
  song?: SongRef
  /**
   * Played over Jam's own chart (P7-T10): then `grooveId` is CHART_ID. The chart as typed and its
   * key's mode; the tonic is the take's.
   */
  chart?: { text: string; mode: KeyMode }
  /**
   * The soloing exercise it ran, by id (P13-T11), or null for a free take. Absent on a take saved
   * before this, which could be either.
   */
  exercise?: string | null
}

/** How the list groups takes, in its order: 'earlier' ones don't say which they were (P13-T11). */
export const TAKE_KINDS = ['free', 'earlier', 'exercise'] as const
export const kindOf = ({ exercise }: Pick<Take, 'exercise'>): (typeof TAKE_KINDS)[number] =>
  exercise === undefined ? 'earlier' : exercise === null ? 'free' : 'exercise'

/** Free takes first, so runs of an exercise never push one out of sight; else as given. */
export const byKind = <T extends Pick<Take, 'exercise'>>(takes: readonly T[]): T[] =>
  TAKE_KINDS.flatMap((k) => takes.filter((t) => kindOf(t) === k))

/** A song take's `grooveId`: no groove has it. */
export const SONG_TAKE = 'song'

/** Where a song take was played: kept so it can replay and be read against the chart later. */
export interface SongRef {
  /** The file's name and length (s): replay needs that song loaded. Never the audio itself. */
  name: string
  duration: number
  /** Song time at the take's start, s. */
  at: number
  /** The playback rate it was played at. */
  rate: number
  /** The chart's tick at the take's start (0 at the grid's first downbeat; negative before it). */
  startTick: number
  /** The chord chart as typed ('' for none) and the key's mode; the tonic is the take's. */
  chart: string
  mode: KeyMode
  /** The loop it went round (P14-T8), song s; absent if it never did. */
  loop?: Loop
}

/** On the 0.001 ms grid, so a replay re-recorded gives back the same numbers. */
const grid = (ms: number) => Math.round(ms * 1000) / 1000

/**
 * Collects input events into take events from `origin` (performance ms of the transport start).
 * A press before the origin (in the look-ahead after Record) counts from 0; a release of a key
 * held from before recording is dropped. A key pressed twice before its release (the same key
 * on two MIDI channels, or from MIDI and the computer keys) counts presses like the zone router:
 * one note-on at the first press, one note-off at the last release, so a replay can't strand it.
 * `finish` releases whatever is still down.
 * `pedalBend`: how far the pedal bends as it goes down, or null while it does something else. Its
 * bend is stored as one (P14-T4), so it's read as a bend, and replays as one in any pedal mode.
 * shortcut: bends from different sources (bend key, wheel) are stored as one value each and
 * replay as one source, so two at once replay as the later; store the source if that matters.
 */
export function createTakeRecorder(origin: number, pedalBend: () => number | null = () => null) {
  const events: TakeEvent[] = []
  const held = new Map<number, number>() // note → presses not yet released
  let pedal = false
  let pedalBends = false // the pedal went down as a bend, so its release ends one
  let bend = 0
  let done = false
  let first = 0 // no event lands before this, ms: the take's start, or its round's
  const at = (time: number) => Math.max(first, grid(time - origin))

  return {
    add(e: InputEvent) {
      if (done) return
      switch (e.kind) {
        case 'noteOn': {
          const presses = held.get(e.note) ?? 0
          held.set(e.note, presses + 1)
          if (presses === 0)
            events.push({ kind: 'noteOn', note: e.note, velocity: e.velocity, at: at(e.time) })
          break
        }
        case 'noteOff': {
          const presses = held.get(e.note)
          if (presses === undefined) break
          if (presses > 1) held.set(e.note, presses - 1)
          else {
            held.delete(e.note)
            events.push({ kind: 'noteOff', note: e.note, at: at(e.time) })
          }
          break
        }
        case 'pedal': {
          const to = e.down ? pedalBend() : pedalBends ? 0 : null
          pedalBends = e.down && to !== null
          if (to === null) {
            pedal = e.down
            events.push({ kind: 'pedal', down: e.down, at: at(e.time) })
          } else {
            bend = to
            events.push({ kind: 'bend', semitones: to, at: at(e.time) })
          }
          break
        }
        case 'bend':
          bend = e.semitones
          events.push({ kind: 'bend', semitones: e.semitones, at: at(e.time) })
          break
      }
    },
    /**
     * A song's loop has started again (P14-T8): `start` ms into the take, by a count from `next`
     * (performance ms). It was heard a little late, as the player seeks, so what was played since
     * moves back onto the new count, and what was played in the gap onto the round's start.
     */
    wrap(next: number, start: number) {
      const late = next - origin
      for (const e of events) e.at = grid(e.at < start + late ? Math.min(e.at, start) : e.at - late)
      origin = next
      first = grid(start)
    },
    /** The take so far, up to `now` (performance ms), with keys still down left unreleased. */
    snapshot(now: number): { events: TakeEvent[]; lengthMs: number } {
      const sorted = [...events].sort((a, b) => a.at - b.at)
      return { events: sorted, lengthMs: Math.max(at(now), sorted.at(-1)?.at ?? 0) }
    },
    /** Ends the take at `end` (performance ms). */
    finish(end: number): { events: TakeEvent[]; lengthMs: number } {
      if (!done) {
        done = true
        const last = Math.max(at(end), events.at(-1)?.at ?? 0)
        for (const note of held.keys()) events.push({ kind: 'noteOff', note, at: last })
        if (pedal) events.push({ kind: 'pedal', down: false, at: last })
        if (bend !== 0) events.push({ kind: 'bend', semitones: 0, at: last })
        held.clear()
        events.sort((a, b) => a.at - b.at) // stable: same-time events keep their order
      }
      return { events, lengthMs: Math.max(at(end), events.at(-1)?.at ?? 0) }
    },
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNote = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 127

function parseEvent(raw: unknown): TakeEvent | null {
  if (typeof raw !== 'object' || raw === null) return null
  const e = raw as Record<string, unknown>
  if (!isNum(e.at) || e.at < 0) return null
  const at = e.at
  switch (e.kind) {
    case 'noteOn':
      return isNote(e.note) && isNum(e.velocity) && e.velocity > 0 && e.velocity <= 1
        ? { kind: 'noteOn', note: e.note as number, velocity: e.velocity, at }
        : null
    case 'noteOff':
      return isNote(e.note) ? { kind: 'noteOff', note: e.note as number, at } : null
    case 'pedal':
      return typeof e.down === 'boolean' ? { kind: 'pedal', down: e.down, at } : null
    case 'bend':
      return isNum(e.semitones) ? { kind: 'bend', semitones: e.semitones, at } : null
    default:
      return null
  }
}

/**
 * A stored take, checked (IndexedDB may hold an older or damaged one): null if its header can't
 * be read; events that can't be read are dropped one at a time.
 */
export function parseTake(raw: unknown): Take | null {
  if (typeof raw !== 'object' || raw === null) return null
  const t = raw as Record<string, unknown>
  const nullableNum = (v: unknown) => v === null || isNum(v)
  if (
    t.format !== TAKE_FORMAT ||
    !isNum(t.createdAt) ||
    typeof t.grooveId !== 'string' ||
    !Number.isInteger(t.tonic) ||
    (t.tonic as number) < 0 ||
    (t.tonic as number) > 11 ||
    !isNum(t.bpm) ||
    t.bpm <= 0 ||
    !SCALE_IDS.includes(t.scale as ScaleId) ||
    typeof t.countIn !== 'boolean' ||
    !isNum(t.lengthMs) ||
    t.lengthMs < 0 ||
    !Array.isArray(t.events) ||
    !nullableNum(t.offsetMs) ||
    !nullableNum(t.offsetLeadMs ?? null) ||
    !nullableNum(t.leadMs)
  )
    return null
  const song = parseSong(t.song)
  if (song === null) return null
  const chart = t.chart === undefined ? undefined : parseChart(t.chart)
  if (chart === null) return null
  return {
    format: TAKE_FORMAT,
    createdAt: t.createdAt,
    grooveId: t.grooveId,
    tonic: t.tonic as number,
    bpm: t.bpm,
    scale: t.scale as ScaleId,
    ...(t.chordScales === true && { chordScales: true }),
    countIn: t.countIn,
    lengthMs: t.lengthMs,
    events: t.events.map(parseEvent).filter((e) => e !== null),
    offsetMs: t.offsetMs as number | null,
    // Takes recorded in the first P1-T7 build (2026-11-26) don't have it.
    offsetLeadMs: (t.offsetLeadMs ?? null) as number | null,
    leadMs: t.leadMs as number | null,
    ...(song && { song }),
    ...(chart && { chart }),
    // any id: a take outlives its exercise. Unreadable, it's a take that doesn't say
    ...((t.exercise === null || typeof t.exercise === 'string') && { exercise: t.exercise }),
  }
}

/** A take's chart (P7-T10), checked: null if it can't be read. */
function parseChart(raw: unknown): Take['chart'] | null {
  if (typeof raw !== 'object' || raw === null) return null
  const c = raw as Record<string, unknown>
  return typeof c.text === 'string' && (c.mode === 'major' || c.mode === 'minor')
    ? { text: c.text, mode: c.mode }
    : null
}

const isLoop = (raw: unknown): raw is Loop => {
  const l = raw as Record<string, unknown> | null
  return isNum(l?.start) && isNum(l.end) && l.start >= 0 && l.end - l.start >= LOOP_MIN
}

/** A take's song, checked: undefined for a groove take, null if it's there but can't be read. */
function parseSong(raw: unknown): SongRef | undefined | null {
  if (raw === undefined) return undefined
  if (typeof raw !== 'object' || raw === null) return null
  const s = raw as Record<string, unknown>
  return typeof s.name === 'string' &&
    isNum(s.duration) &&
    isNum(s.at) &&
    s.at >= 0 &&
    isNum(s.rate) &&
    s.rate > 0 &&
    isNum(s.startTick) &&
    typeof s.chart === 'string' &&
    (s.mode === 'major' || s.mode === 'minor') &&
    (s.loop === undefined || isLoop(s.loop))
    ? {
        name: s.name,
        duration: s.duration,
        at: s.at,
        rate: s.rate,
        startTick: s.startTick,
        chart: s.chart,
        mode: s.mode,
        ...(s.loop !== undefined && { loop: { start: s.loop.start, end: s.loop.end } }),
      }
    : null
}

/** A key press as a bar: pressed at `start`, released at `end` (ms from the take's start). */
export interface TakeNote {
  note: number
  velocity: number
  start: number
  end: number
}

/**
 * The keys pressed, in press order. A key pressed again before its release ends there; one never
 * released ends with the take. The pedal isn't applied: these are presses, not sounding notes.
 */
export function takeNotes(take: Take): TakeNote[] {
  const notes: TakeNote[] = []
  const open = new Map<number, TakeNote>()
  for (const e of take.events) {
    if (e.kind !== 'noteOn' && e.kind !== 'noteOff') continue
    const was = open.get(e.note)
    if (was) {
      was.end = e.at
      open.delete(e.note)
    }
    if (e.kind === 'noteOn') {
      const n = { note: e.note, velocity: e.velocity, start: e.at, end: take.lengthMs }
      notes.push(n)
      open.set(e.note, n)
    }
  }
  return notes
}

/** Transport ticks at `ms` into a take (the count-in bar included). */
const transportTicks = (take: Take, ms: number) => (ms / 60_000) * take.bpm * PPQ

/** Ticks before the take's own start: a count-in's bar, or a song take's place in its chart. */
const shift = (take: Take) => (take.song?.startTick ?? 0) - (take.countIn ? BAR_TICKS : 0)

/** Of a round: a tick this close under its start is in it (event times are on a 0.001 ms grid). */
const ROUNDING = 1e-5
const roundOf = (tick: number, start: number, length: number) =>
  Math.max(0, Math.floor((tick - start) / length + ROUNDING))

/**
 * A looped take's rounds (P14-T8), in ticks: where the loop starts in the chart, how long it is,
 * and the whole bars a round counts as, so every round's bar lines are the song's own even over a
 * loop that isn't whole bars. Null for a take that didn't go round.
 */
function rounds(take: Take): { start: number; length: number; bars: number } | null {
  const { song } = take
  if (!song?.loop) return null
  const ticks = (s: number) => transportTicks(take, (s / song.rate) * 1000)
  const length = ticks(song.loop.end - song.loop.start)
  return {
    start: song.startTick + ticks(song.loop.start - song.at),
    length,
    bars: Math.ceil(length / BAR_TICKS - ROUNDING) * BAR_TICKS,
  }
}
/**
 * Groove ticks at `ms` into a take: negative in the count-in, as harmonyAt takes them. They run on
 * from round to round over a loop, as `timelineOf`'s chart does.
 */
export function tickAt(take: Take, ms: number): number {
  const tick = transportTicks(take, ms) + shift(take)
  const r = rounds(take)
  return r ? tick + roundOf(tick, r.start, r.length) * (r.bars - r.length) : tick
}

/** The ms into a take at groove tick `tick`: tickAt's inverse (a tick no round reaches is its end). */
export function msAt(take: Take, tick: number): number {
  const r = rounds(take)
  if (r) {
    const n = roundOf(tick, r.start, r.bars)
    tick = Math.min(tick - n * r.bars, r.start + r.length) + n * r.length
  }
  return ((tick - shift(take)) / PPQ / take.bpm) * 60_000
}

/**
 * The chords a take was played over, in its key: its groove's, or its song's chart read again;
 * null when the app can't (a groove since removed, no chart, a chart that no longer reads).
 */
export function timelineOf(take: Take): Chart | null {
  const { song } = take
  if (song) {
    if (!song.chart) return null
    const { chart } = chartOf(barsOf(song.chart), { tonic: take.tonic, mode: song.mode }, true)
    const r = rounds(take)
    return chart && r ? loopedChart(chart, r.start, r.bars) : chart
  }
  if (take.chart)
    return chartOf(barsOf(take.chart.text), { tonic: take.tonic, mode: take.chart.mode }).chart
  const g = GROOVES.find((x) => x.id === take.grooveId)
  return g ? transpose(g, take.tonic - g.key.tonic) : null
}

/**
 * The take as a Standard MIDI File: one track of the keys pressed, at the take's tempo. Time 0
 * is the take's start, so with a count-in the file's first bar is the count-in and a pickup
 * played in it keeps its place. Keys as pressed (zone octave shifts aren't applied, and only
 * move whole octaves).
 * shortcut: notes only, no pedal or bends (the pedal may have been a bend, which the take
 * doesn't record); add CC64 and pitch bend once the take stores the pedal mode.
 */
export function takeToMidi(take: Take): Uint8Array<ArrayBuffer> {
  const midi = new Midi()
  midi.header.setTempo(take.bpm)
  const track = midi.addTrack()
  track.name = 'Keyflow take'
  const ticks = (ms: number) => Math.round((transportTicks(take, ms) * midi.header.ppq) / PPQ)
  for (const n of takeNotes(take)) {
    const start = ticks(n.start)
    track.addNote({
      midi: n.note,
      ticks: start,
      durationTicks: Math.max(1, ticks(n.end) - start),
      velocity: n.velocity,
    })
  }
  return new Uint8Array(midi.toArray()) // ArrayBuffer-backed, as Blob takes it
}

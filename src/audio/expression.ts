// Pedal modes and bends, pure: what the pedal and the bend sources ask the instruments to do.
// No Tone, no DOM. The engine (src/audio/tone/engine.ts) applies the targets.
//
// One pedal, so its function is a mode (decisions log, 2026-11-23): Sustain holds notes, Bend
// bends up by the bend amount, Glide-hold forces glide on. Bends from every source add up and
// never pass the bend amount either way. At "to next scale tone" (P1-T5) bends count in scale
// steps, not semitones: 1 is the next solo-scale tone up, -1 the one below, and the instrument
// turns that into semitones for each note it sounds (src/music/bend.ts).

import type { InputSource } from '../input/types.ts'

export type PedalMode = 'sustain' | 'bend' | 'glideHold'

export interface ExpressionSettings {
  pedalMode: PedalMode
  /**
   * How far the pedal and the bend key bend up, and the furthest any bend goes either way:
   * semitones, or one step of the solo scale.
   */
  bendSemitones: 1 | 2 | 'scale'
  /** How long a full bend takes, ms; smaller moves take proportionally less. */
  bendTimeMs: number
}

export const DEFAULT_EXPRESSION: ExpressionSettings = {
  pedalMode: 'sustain',
  bendSemitones: 'scale',
  bendTimeMs: 100,
}

export const MAX_BEND_TIME_MS = 400

/** The full bend in the units bends count in: semitones, or 1 scale step. */
export const bendRange = (s: ExpressionSettings): number =>
  s.bendSemitones === 'scale' ? 1 : s.bendSemitones

export interface ExpressionTargets {
  sustain: boolean
  glideHold: boolean
  /** From center: semitones, or scale steps at "to next scale tone". */
  bend: number
}

export interface Expression {
  pedal(down: boolean): ExpressionTargets
  /** A source's bend, semitones from center; it replaces that source's last one. */
  bend(source: InputSource, semitones: number): ExpressionTargets
  /** A mode change with the pedal down leaves the old mode as if the pedal lifted. */
  setSettings(settings: ExpressionSettings): ExpressionTargets
  targets(): ExpressionTargets
  settings(): ExpressionSettings
}

export function createExpression(initial: ExpressionSettings): Expression {
  let settings = initial
  let pedalDown = false
  const bends: Record<InputSource, number> = { midi: 0, computer: 0, onscreen: 0, sim: 0 }

  function targets(): ExpressionTargets {
    const mode = settings.pedalMode
    const range = bendRange(settings)
    const down = (m: PedalMode) => pedalDown && mode === m
    const sum = bends.midi + bends.computer + bends.onscreen + bends.sim
    const bend = Math.min(range, Math.max(-range, sum + (down('bend') ? range : 0)))
    return { sustain: down('sustain'), glideHold: down('glideHold'), bend }
  }

  return {
    pedal(down) {
      pedalDown = down
      return targets()
    },
    bend(source, semitones) {
      bends[source] = semitones
      return targets()
    },
    setSettings(next) {
      settings = next
      return targets()
    },
    targets,
    settings: () => settings,
  }
}

/**
 * A lead's bend feel (P7-T7): how the pedal and bend keys move the pitch, a scoop into accented
 * notes and a vibrato on held ones. Only presets with `bendFeel` take it.
 */
export interface BendFeel {
  id: BendFeelId
  name: string
  /** The bend time's factor for a move away from centre, and for one back towards it. */
  out: number
  back: number
  /** even: one speed all the way; snap: fast at first, settling into the target. */
  curve: 'even' | 'snap'
  /** From `fromVelocity` up, a note starts below and slides up: `cents` deep at full velocity. */
  scoop: { fromVelocity: number; cents: number; ms: number } | null
  /** A vibrato on held notes, fading in `delay` s after each new note. */
  vibrato: { hz: number; cents: number; delay: number } | null
}

// shortcut: the P7-T7 taste round's candidates, picked in the pedal drawer; once the user picks,
// the pick's numbers stay, the others and the picker go.
export const BEND_FEELS = [
  {
    id: 'smooth',
    name: 'Smooth',
    out: 1,
    back: 1.5,
    curve: 'even',
    scoop: null,
    vibrato: { hz: 5.5, cents: 18, delay: 0.25 },
  },
  {
    id: 'vocal',
    name: 'Vocal',
    out: 1.5,
    back: 1,
    curve: 'snap',
    scoop: { fromVelocity: 0.88, cents: 100, ms: 90 },
    vibrato: { hz: 5, cents: 28, delay: 0.2 },
  },
  {
    id: 'snappy',
    name: 'Snappy',
    out: 0.5,
    back: 0.5,
    curve: 'snap',
    scoop: { fromVelocity: 0.84, cents: 50, ms: 40 },
    vibrato: { hz: 6.5, cents: 12, delay: 0.4 },
  },
] as const satisfies readonly (Omit<BendFeel, 'id'> & { id: string })[]
export type BendFeelId = (typeof BEND_FEELS)[number]['id']

/** A feel by id; an unknown one is the first. */
export const bendFeel = (id: BendFeelId): BendFeel =>
  BEND_FEELS.find((f) => f.id === id) ?? BEND_FEELS[0]

// The feel in use: read at each bend and note, so a change needs no rebuild.
let feel: BendFeel = BEND_FEELS[0]
export const currentBendFeel = () => feel
export function setBendFeel(id: BendFeelId) {
  feel = bendFeel(id)
}

/**
 * Seconds a bend move takes: a full bend takes the bend time, smaller moves less, scaled by the
 * feel for a move away from centre or back towards it.
 */
export function bendRampSeconds(
  from: number,
  to: number,
  settings: ExpressionSettings,
  feel?: BendFeel,
): number {
  const factor = feel ? (Math.abs(to) > Math.abs(from) ? feel.out : feel.back) : 1
  return ((Math.abs(to - from) / bendRange(settings)) * settings.bendTimeMs * factor) / 1000
}

/** A note's scoop under a feel: how far below it starts (semitones) and how long the slide takes. */
export function scoopFor(
  feel: BendFeel,
  velocity: number,
): { semitones: number; seconds: number } | null {
  const s = feel.scoop
  if (!s || velocity < s.fromVelocity) return null
  const amount = 0.5 + (0.5 * (Math.min(1, velocity) - s.fromVelocity)) / (1 - s.fromVelocity)
  return { semitones: (s.cents / 100) * amount, seconds: s.ms / 1000 }
}

export interface SustainLatch {
  /** Pedal down or up. On up, returns the withheld note-offs to send now, one per press. */
  hold(down: boolean): number[]
  /** True: send the note-off now. False: withheld until the pedal lifts. */
  noteOff(note: number): boolean
  /** Forgets one pitch's withheld note-offs (its voice was stolen, so they'd stop a new press). */
  forget(note: number): void
  /** Forgets withheld note-offs (after the instrument released everything itself). */
  clear(): void
}

/** Withholds note-offs while the sustain pedal is down. Per instrument. */
export function createSustainLatch(): SustainLatch {
  let down = false
  // A count, not a set: instruments ref-count pitches, so a note pressed again while
  // sustained is held twice and needs two note-offs.
  const withheld = new Uint8Array(128)

  return {
    hold(next) {
      down = next
      if (down) return []
      const notes: number[] = []
      for (let note = 0; note < 128; note++) {
        for (let i = 0; i < withheld[note]; i++) notes.push(note)
      }
      withheld.fill(0)
      return notes
    },
    noteOff(note) {
      if (!down) return true
      if (withheld[note] < 255) withheld[note]++
      return false
    },
    forget(note) {
      withheld[note] = 0
    },
    clear: () => void withheld.fill(0),
  }
}

// The lick format (P6-T3): a short original phrase as plain JSON, in tonic-relative semitones so
// it plays in any key, on the grooves' 16th-step grid. Pure. The licks themselves are in licks.ts;
// P6-T4 drills them as `lick:<id>:<key>` items and P6-T5 saves personal licks in this shape.
//
// A note's `degree` is the key pressed. `glide` and `bend` are markings on top of it: glide means
// the key before is held into this one (legato, so a mono lead slides), bend means the pitch rises
// after the press, by one step of the lick's scale, which the app's default bend amount reaches.
// shortcut: straight 16ths only, no triplets or grace notes; add a steps-per-beat field when a lick
// needs them.

import { chordOf, type KeyMode, type ScaleId } from '../music/harmony.ts'
import { harmonyAt, PPQ, STEPS_PER_BEAT, type Groove, type ProgressionStep } from './groove.ts'

export type LickTag = 'slide' | 'blue' | 'motif' | 'target'

export interface LickNote {
  /** 16th-note step from the lick's first beat. */
  step: number
  /** In steps. */
  length: number
  /** Semitones above the key's tonic; negative is below it. */
  degree: number
  /** Slide into this note from the one before, which is held until it starts. */
  glide?: true
  /** Semitones the pitch rises after the press: one step of the lick's scale. */
  bend?: number
}

export interface Lick {
  /** Kebab-case, unique; the `lick:` item ID's segment. */
  id: string
  /** Original and descriptive, never after a real artist. */
  name: string
  mode: KeyMode
  scale: ScaleId
  /** The chords under the lick from its first beat, as numerals of its key. */
  over: ProgressionStep[]
  /** Ids of the shipped grooves it fits (`fitsAt`). */
  grooves: string[]
  tags: LickTag[]
  /** One line, in time order, no two overlapping. */
  notes: LickNote[]
}

/** The MIDI note the tonic sits on: middle C up to B above, the lead's register. */
export const LICK_BASE = 60

/** The keys to press, as MIDI notes, in a key whose tonic is pitch class `tonic`. */
export const lickPitches = (lick: Lick, tonic: number): number[] =>
  lick.notes.map((n) => LICK_BASE + tonic + n.degree)

/** The lick's chord under a step, from `over`; the last chord holds past its end. */
export function lickChordAt(lick: Lick, step: number): string {
  let beats = step / STEPS_PER_BEAT
  for (const c of lick.over) {
    if (beats < c.beats) return c.rn
    beats -= c.beats
  }
  return lick.over[lick.over.length - 1]!.rn
}

/**
 * The beats of the groove's loop where the lick can start: its key's mode and its scale are the
 * groove's (the solo scale or one of the alternatives), and under every note the groove's chord
 * has the root and every tone of the chord the lick was written over, so a lick over i7 fits a
 * groove's i9 but not over IV7 a groove's iv9.
 */
export function fitsAt(lick: Lick, groove: Groove): number[] {
  if (lick.mode !== groove.key.mode) return []
  if (lick.scale !== groove.soloScale && !groove.altScales.includes(lick.scale)) return []
  const loopBeats = groove.progression.reduce((sum, c) => sum + c.beats, 0)
  const holds = (beat: number, n: LickNote) => {
    const want = chordOf(lickChordAt(lick, n.step), 0)
    const h = harmonyAt(groove, beat * PPQ + (n.step * PPQ) / STEPS_PER_BEAT)
    const root = (h.chordRoot - groove.key.tonic + 12) % 12
    return (
      root === want.root &&
      want.tones.every((t) => h.chordTones.includes((t + groove.key.tonic) % 12))
    )
  }
  return Array.from({ length: loopBeats }, (_, b) => b).filter((b) =>
    lick.notes.every((n) => holds(b, n)),
  )
}

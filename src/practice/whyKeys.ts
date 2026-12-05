// The why's two chords on the keys (P4-T22): each held note marked with its name and its degree,
// so the note that moved wears its degree's colour in both. Pure.

import { Chord, Note } from 'tonal'
import { detectChord } from '../analysis/recognize.ts'
import type { Degree } from '../music/degrees.ts'
import { pc } from '../music/harmony.ts'
import { pretty } from '../music/spelling.ts'
import type { Mark } from './why.ts'

/** What the marks read from the drill: its pitch-class names, degrees and root. */
export interface Asked {
  names: readonly string[]
  degrees: ReadonlyMap<number, Degree>
  tones: readonly number[]
}

/**
 * The moved note's degree, by its half-steps above the root.
 * shortcut: semitones, which P4-T7 avoids, are safe only here: a why is for two qualities on one
 * root one key apart (why.ts's pairs), where each distance has one reading; read the heard
 * chord's intervals if a pair ever needs a ♯9 or a °7.
 */
const MOVED: Degree[] = ['R', '9', '9', '3', '3', 'ext', '5', '5', '5', 'ext', '7', '7']

/**
 * The chord played, then the one asked, as marks, low to high. The asked chord and the notes the
 * two share read the drill's own names and degrees (so a voicing without its root still marks the
 * 3rd as the 3rd); the moved note is spelled as the chord played spells it (C7's B♭), never with a
 * double accidental, as the miss line does.
 */
export function whyMarks(asked: Asked, heard: readonly number[], right: readonly number[]) {
  const spelled = new Map(
    Chord.get(detectChord(heard, asked.names)[0] ?? '')
      .notes.filter((n) => !/bb|##/.test(n))
      .map((n) => [Note.chroma(n)!, pretty(n)]),
  )
  const mark = (note: number): Mark => {
    const own = asked.degrees.get(pc(note))
    const degree = own ?? MOVED[pc(note - asked.tones[0]!)]!
    const label = own ? asked.names[pc(note)]! : (spelled.get(pc(note)) ?? asked.names[pc(note)]!)
    return { note, label, degree }
  }
  const low = (notes: readonly number[]) => [...notes].sort((a, b) => a - b).map(mark)
  return [low(heard), low(right)] as const
}

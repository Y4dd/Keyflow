// Call and response (P4-T3): a cadence sets a major key, then a short phrase plays; play it back,
// note for note, the whole phrase in any octave. Items are `ear:phrase:<pool>`, the degrees its
// notes come from; how many notes (2 to 5) adapts to every phrase item's attempts (phraseLength).
// Pitch only: the phrase plays in even notes and rhythm isn't scored. Pure.

import type { Grade } from 'ts-fsrs'
import { pc } from '../../music/harmony.ts'
import { noteNames } from '../../music/spelling.ts'
import type { Drill, DrillOptions } from '../drills.ts'
import { cadence, CADENCE_END, degreeKey, degreeLabel, toward } from './shell.ts'

/** The item IDs' prefix: the session store loads their attempts to size each phrase. */
export const PHRASE = 'ear:phrase:'

/** Each item's degrees, as semitones above home; every pool holds 1, 3 and 5. */
const POOLS: Record<string, readonly number[]> = {
  home: [0, 4, 7],
  major: [0, 2, 4, 5, 7, 9, 11],
  // the soul and blues notes over a major key: major pentatonic with ♭3 and ♭7
  blue: [0, 2, 3, 4, 7, 9, 10],
}
/**
 * Answer the groove's pool (P12-T2) over the funk and soul grooves in a minor key: no drill item
 * (a drill's cadence is major), so it isn't in POOLS. Its home triad is the minor one.
 */
export const MINOR_PENTATONIC: readonly number[] = [0, 3, 5, 7, 10]

export const LENGTH = { min: 2, max: 5 }
/**
 * A phrase grows by a note after this many right in a row and shrinks after one Again, so with
 * attempts back to back it settles where that streak is as likely as not: 0.5^(1/3) ≈ 79% right
 * (learning-design.md's "about 80–85%").
 */
const UP_AFTER = 3

/** An attempt as the length needs it: a ReviewLog's rating and hint step. */
export interface Tried {
  rating: Grade
  hintLevel: number
}

/**
 * The phrase length all the phrase items' attempts (oldest first) have climbed to: one level
 * shared by every pool, since it is how much you can hold in your head, and FSRS spaces any one
 * item's reviews too far apart (days 0, 5, 31…) to climb on its own. An Easy (fast, no slips, no
 * hints) grows it at once: that length was too easy. An answer helped to its notes (hint 2 or
 * more, which at 2 notes is the whole phrase) isn't counted as right.
 * shortcut: the 79% holds for attempts back to back; at FSRS's pace it climbs slower. Tune
 * UP_AFTER from the logged ratings at the phase end.
 */
export function phraseLength(tries: readonly Tried[]): number {
  let n = LENGTH.min
  let streak = 0
  for (const { rating, hintLevel } of tries) {
    if (rating === 1) [n, streak] = [Math.max(LENGTH.min, n - 1), 0]
    else if (hintLevel >= 2) streak = 0
    else if (rating === 4 || ++streak === UP_AFTER) [n, streak] = [Math.min(LENGTH.max, n + 1), 0]
  }
  return n
}

/** Seconds from one phrase note to the next. */
const GAP = 0.5
const START = CADENCE_END + 0.4
/**
 * Hear the last note, then play them all: the degree game's 4 s for one note, then 0.75 s more a note.
 * shortcut: a guess; tune it from the logged times once there are some.
 */
const targetMs = (n: number) => 2500 + 750 * n

const pick = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!

/**
 * `n` notes from the pool's notes between a 4th below home and the octave above: it starts and
 * ends on 1, 3 or 5 (so it sounds finished in the key; the 3rd is the pool's, ♭3 in a minor one)
 * and moves one or two pool notes at a time.
 */
export function phraseOf(pool: readonly number[], home: number, n: number): number[] {
  const TRIAD = [0, pool.includes(4) ? 4 : 3, 7]
  const ladder = [-12, 0, 12]
    .flatMap((o) => pool.map((s) => home + o + s))
    .filter((m) => m >= home - 5 && m <= home + 12)
  const chordTone = (i: number) => TRIAD.includes(pc(ladder[i]! - home))
  const moves = (i: number) =>
    [-2, -1, 1, 2].map((d) => i + d).filter((j) => ladder[j] !== undefined)
  // ends[k]: the rungs from which k more moves can still end on a chord tone, so the walk never
  // takes a step it can't finish (a retry loop gave up now and then and ended on ♭7)
  const ends = [new Set(ladder.map((_, i) => i).filter(chordTone))]
  for (let k = 1; k < n; k++)
    ends.push(
      new Set(ladder.map((_, i) => i).filter((i) => moves(i).some((j) => ends[k - 1]!.has(j)))),
    )
  const starts = ladder
    .map((_, i) => i)
    .filter((i) => chordTone(i) && ladder[i]! >= home && ends[n - 1]!.has(i))
  // every pool holds 1 3 5, so some start can always finish (the tests walk every pool and length)
  const at = [pick(starts)]
  while (at.length < n)
    at.push(pick(moves(at.at(-1)!).filter((j) => ends[n - at.length - 1]!.has(j))))
  return at.map((i) => ladder[i]!)
}

/** A miss's lines: the action, then what was played (null for the right note an octave out). */
export interface PhraseMiss {
  act: string
  played: string | null
}

/**
 * Matches a play-back of `notes`, the whole phrase in any octave, press by press: 'right' once
 * every note came in order, null to go on, or the miss, after which it starts again from the top
 * (from note 2 when the slip was onto the first note, as a scale run does). `degree` names a
 * pitch's degree in the key and `names` its 12 note names.
 */
export function phraseMatcher(
  notes: readonly number[],
  degree: (m: number) => string,
  names: readonly string[],
): (note: number) => 'right' | null | PhraseMiss {
  let next = 0 // the phrase's next note to play
  let shift = 0 // octaves the answer is played in, as semitones, set by its first note
  return (note) => {
    const ok = next === 0 ? pc(note - notes[0]!) === 0 : note === notes[next]! + shift
    if (ok) {
      if (next === 0) shift = note - notes[0]!
      return ++next === notes.length ? 'right' : null
    }
    // a direction, not the note (learning-design.md checklist, rule 2): from the note asked
    // in the answer's octave once its first note set one, else the nearest right key
    const want = notes[next]! + shift
    const way = next > 0 ? (note < want ? 'Higher' : 'Lower') : toward(note, notes[0]!)
    const say =
      next > 0 && pc(note - want) === 0 // the note heard, an octave out
        ? { act: `Note ${next + 1}: an octave ${way.toLowerCase()}. From the top.`, played: null }
        : {
            act: `Note ${next + 1} is ${way.toLowerCase()}. From the top.`,
            played: `You played ${degree(note)}, ${names[pc(note)]}.`,
          }
    next = pc(note - notes[0]!) === 0 ? 1 : 0
    shift = note - notes[0]!
    return say
  }
}

/** The drill for `ear:phrase:<arg>` in the major key on `tonic` (a pitch class). */
export function phraseDrill(item: string, arg: string, tonic: number, opts: DrillOptions): Drill {
  if (!Object.hasOwn(POOLS, arg)) throw new Error(`Unknown item "${item}"`)
  const n = Math.min(LENGTH.max, Math.max(LENGTH.min, opts.length ?? LENGTH.min))
  const names = noteNames({ tonic, mode: 'major' }, 'major')
  const key = `${names[tonic]} major`
  const home = 60 + tonic
  const notes = phraseOf(POOLS[arg]!, home, n)
  const degree = (m: number) => degreeLabel(pc(m - tonic))
  const askAt = START + (n - 1) * GAP // its last note: the call is over, the response is timed
  const solution = `${notes.map(degree).join(' ')}: ${notes.map((m) => names[pc(m)]).join(' ')}`
  const tagged = (m: number) => degreeKey(m, pc(m - tonic))
  const lit = [...new Set(notes)].map(tagged)
  return {
    kind: 'ear',
    item,
    prompt: 'Play back the phrase you hear',
    detail: `In ${key}: the chords set home, then ${n} notes play. Any octave.`,
    names,
    cue: [
      ...cadence(tonic),
      ...notes.map((note, i) => ({ note, at: START + i * GAP, dur: GAP * 0.9, velocity: 0.8 })),
    ],
    askAt,
    targetMs: targetMs(n),
    solution,
    listen: () => {
      const match = phraseMatcher(notes, degree, names)
      return (e) => (e.kind === 'noteOn' ? match(e.note) : null)
    },
    hintStart: 1,
    hints: [
      {
        level: 1,
        say: `Home is ${names[tonic]}. It starts on ${degree(notes[0]!)}, ${names[pc(notes[0]!)]}.`,
        keys: [...new Set([home, notes[0]!])].map(tagged),
      },
      { level: 2, say: 'It uses these notes. Find their order.', keys: lit },
      { level: 3, say: `It goes ${solution}. Play it, then once more on your own.`, keys: lit },
    ],
  }
}

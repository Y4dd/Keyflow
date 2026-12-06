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
const TRIAD = [0, 4, 7]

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
 * ends on 1, 3 or 5 (so it sounds finished in the key) and moves one or two pool notes at a time.
 */
function phraseOf(pool: readonly number[], home: number, n: number): number[] {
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
      let next = 0 // the phrase's next note to play
      let shift = 0 // octaves the answer is played in, as semitones, set by its first note
      return (e) => {
        if (e.kind !== 'noteOn') return null
        const ok = next === 0 ? pc(e.note - notes[0]!) === 0 : e.note === notes[next]! + shift
        if (ok) {
          if (next === 0) shift = e.note - notes[0]!
          return ++next === n ? 'right' : null
        }
        // a direction, not the note (learning-design.md checklist, rule 2): from the note asked
        // in the answer's octave once its first note set one, else the nearest right key
        const want = notes[next]! + shift
        const way = next > 0 ? (e.note < want ? 'Higher' : 'Lower') : toward(e.note, notes[0]!)
        const say =
          next > 0 && pc(e.note - want) === 0 // the note heard, an octave out
            ? {
                act: `Note ${next + 1}: an octave ${way.toLowerCase()}. From the top.`,
                played: null,
              }
            : {
                act: `Note ${next + 1} is ${way.toLowerCase()}. From the top.`,
                played: `You played ${degree(e.note)}, ${names[pc(e.note)]}.`,
              }
        // a slip onto the first note starts the phrase again from it, as a scale run does
        next = pc(e.note - notes[0]!) === 0 ? 1 : 0
        shift = e.note - notes[0]!
        return say
      }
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

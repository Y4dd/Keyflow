// Soloing exercises (P4-T2): an opt-in challenge over a groove with one measurable goal, read
// from P4-T1's analyzeSolo, then met or not yet with one tip, and an FSRS rating on its `solo:`
// item so it comes back spaced. Pure: no DOM, no Tone, no React.
//
// A run is one pass of the groove, its chords repeated to EXERCISE.bars, after a count-in
// (exerciseGroove); Jam's Record plays it and keeps it as a take. Only the run's bars count:
// notes in the count-in, and after the last bar, are left out.
// shortcut: the rating is two-valued (met is Good, not yet is Again), with no Easy for a goal
// met with room to spare; add a margin per exercise if logged runs show them all due too soon.

import type { Grade } from 'ts-fsrs'
import { blueNote } from '../analysis/stats.ts'
import { SOLO, type SoloAnalysis, type SoloNote } from '../analysis/solo.ts'
import { BEATS_PER_BAR, harmonyAt, PPQ, type Groove } from '../grooves/groove.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { heardTones, pc, type ScaleId } from '../music/harmony.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import { degreeLabel } from './ear/shell.ts'
import { helpLine } from './blockStep.ts'
import { RATING } from './grading.ts'
import type { AttemptResult } from './items.ts'

/** Starting values, to be tuned from logged runs. */
export const EXERCISE = {
  /** A run's length after the count-in. */
  bars: 8,
  /** Under this many notes there's too little to hear the idea, in every exercise. */
  minNotes: 8,
  /** Play two, rest two: notes each pair of playing bars needs. */
  callNotes: 2,
  /** Space: the most notes a bar, over at least this many bars. */
  maxPerBar: 4,
  spaceBars: 4,
  /** Rhythm motif: bars that share a rhythm with another. */
  motifBars: 4,
  /** Target the 3rd: the share of changes that land on it ("each change", with one to spare). */
  thirdShare: 0.75,
  /** Slide into it: phrases of two notes or more, each sliding into a chord tone. */
  slidePhrases: 2,
  /** Bend into it: phrases with a note bent up. */
  bendPhrases: 2,
}

export type ExerciseId =
  'three' | 'rest' | 'motif' | 'third' | 'slide' | 'bend' | 'space' | 'blue' | 'answer'

export interface Exercise {
  id: ExerciseId
  name: string
  /** The goal in a few words, read from the stand before a run (P13-T7). */
  goal: string
  /** What it asks, for its "?" (P3-T13), in the learner's words. */
  about: string
}

const B = EXERCISE.bars

export const EXERCISES: readonly Exercise[] = [
  {
    id: 'three',
    name: 'Three-note solo',
    goal: 'Solo on three notes.',
    about: `Play your three notes once in the count-in, keys dark, then solo on them for ${B} bars, in any octave, and make it move with rhythm alone.`,
  },
  {
    id: 'rest',
    name: 'Play two, rest two',
    goal: 'Play two bars, rest two.',
    about: `Play for two bars, then rest for two while the groove answers, twice through the ${B} bars.`,
  },
  {
    id: 'motif',
    name: 'Rhythm motif',
    goal: 'Keep one rhythm, change the notes.',
    about: `Pick one rhythm and play it in at least ${EXERCISE.motifBars} of the ${B} bars, with different notes each time.`,
  },
  {
    id: 'third',
    name: 'Target the 3rd',
    goal: 'Land on each chord’s 3rd.',
    about:
      'Land on each chord’s 3rd right as the chord comes in, the note that says major or minor, at 3 changes in 4 or more.',
  },
  {
    id: 'slide',
    name: 'Slide into it',
    goal: 'Slide in every phrase.',
    about:
      'In every phrase, hold a note and press a chord tone before you let go, so the lead slides into it.',
  },
  // P14-T4: its runs put the pedal in Bend, to the next scale tone (src/state/takes.ts)
  {
    id: 'bend',
    name: 'Bend into it',
    goal: 'Bend held notes up with the pedal.',
    about: `In at least ${EXERCISE.bendPhrases} phrases, hold a note, then press the pedal: in this run it bends the note up to the scale’s next one. The bend key does too.`,
  },
  {
    id: 'space',
    name: 'Space',
    goal: `Leave space: ${EXERCISE.maxPerBar} notes a bar at most.`,
    about: `At most ${EXERCISE.maxPerBar} notes in any bar, over at least ${EXERCISE.spaceBars} of the ${B} bars: let the rests speak.`,
  },
  {
    id: 'blue',
    name: 'Blue note',
    goal: 'Pass through the blue note.',
    about:
      'Use the blue note, the key’s ♭5, on the way between two notes, never as the note you stop on.',
  },
  // P12-T2: graded by its calls (src/practice/answer.ts), not by checkExercise
  {
    id: 'answer',
    name: 'Answer the groove',
    goal: 'Play each call back.',
    about:
      'The groove plays a short call, then leaves a gap as long: play the call back in it, in any octave, with the keys dark. Each call’s degrees are named after your answer.',
  },
]

/** Whether an exercise runs over a groove: Answer the groove's calls need 16th swing (P12-T2). */
export const exerciseFits = (id: ExerciseId, g: Pick<Groove, 'swingUnit'>) =>
  id !== 'answer' || g.swingUnit !== 8

export const exerciseItem = (id: ExerciseId) => `solo:${id}`

/** The groove an exercise plays: its own patterns, its chords repeated to EXERCISE.bars. */
export function exerciseGroove(g: Groove): Groove {
  const beats = g.progression.reduce((sum, s) => sum + s.beats, 0)
  const passes = Math.ceil((B * BEATS_PER_BAR) / beats)
  return {
    ...g,
    bars: (passes * beats) / BEATS_PER_BAR,
    progression: Array.from({ length: passes }, () => g.progression).flat(),
  }
}

export interface ExerciseCheck {
  met: boolean
  /** The one line under the verdict: what was met, or the one thing to try. */
  text: string
  /** How far off the goal, logged as the attempt's wrong notes for the real-use review. */
  misses: number
}

/** "D, F, A and C". */
const list = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const notesCount = (n: number) => (n === 1 ? 'a note' : `${n} notes`)
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/** Pitch classes as degrees of the key with tonic `tonic`: "1, ♭3 and 5". */
const degrees = (pcs: readonly number[], tonic: number) =>
  list(pcs.map((p) => degreeLabel(pc(p - tonic))))

/** Three-note solo's choice, named (P12-T3): "You chose 1, ♭3 and 5." */
export const threeLine = (chosen: readonly number[], tonic: number) =>
  `You chose ${degrees(chosen, tonic)}.`

/**
 * Whether the run met the exercise's goal. `a` is analyzeSolo of the take over the take's groove
 * in its key (`ctx.groove`), with the left hand left out when it was split off; `bars` is the
 * run's length, EXERCISE.bars unless the groove's chords make it longer. `chosen`: Three-note
 * solo's three pitch classes, played in the count-in (P12-T3); without them, the three played most.
 */
export function checkExercise(
  id: ExerciseId,
  a: SoloAnalysis,
  ctx: { groove: Groove; scale: ScaleId; bars?: number; chosen?: readonly number[] },
): ExerciseCheck {
  const bars = ctx.bars ?? B
  const g = ctx.groove
  const names = noteNames(g.key, ctx.scale)
  const run = (n: SoloNote) => n.bar >= 0 && n.bar < bars
  const notes = a.notes.filter(run)
  if (notes.length < EXERCISE.minNotes)
    return {
      met: false,
      misses: 0,
      text: `${notes.length === 1 ? '1 note is' : `${notes.length} notes are`} too few to hear the idea: keep playing through all ${bars} bars.`,
    }
  const perBar = Array.from({ length: bars }, (_, b) => notes.filter((n) => n.bar === b).length)

  switch (id) {
    case 'answer':
      throw new Error('Answer the groove is graded by its calls (src/practice/answer.ts)')
    case 'three': {
      // pitch classes in the order first played; the three played most are the ones to keep
      const used = [...new Set(notes.map((n) => pc(n.note.note)))]
      const count = (p: number) => notes.filter((n) => pc(n.note.note) === p).length
      const keep = [...used].sort((x, y) => count(y) - count(x)).slice(0, 3)
      const misses = notes.filter((n) => !keep.includes(pc(n.note.note))).length
      const named = (ps: number[]) => list(ps.map((p) => names[p]!))
      const chosen = ctx.chosen
      if (chosen) {
        const yours = degrees(chosen, g.key.tonic)
        const extra = used.filter((p) => !chosen.includes(p))
        const unused = chosen.filter((p) => !used.includes(p))
        const off = notes.filter((n) => !chosen.includes(pc(n.note.note))).length
        if (off > 0)
          return {
            met: false,
            misses: off,
            text: `You chose ${yours}, and played ${degrees(extra, g.key.tonic)} too: keep to your three, and let the rhythm do the work.`,
          }
        if (unused.length > 0)
          return {
            met: false,
            misses: unused.length,
            text: `You chose ${yours}, but never played ${degrees(unused, g.key.tonic)}: use all three.`,
          }
        return {
          met: true,
          misses: 0,
          text: `Only your three: ${yours}.`,
        }
      }
      if (used.length < 3)
        return {
          met: false,
          misses: 3 - used.length,
          text: `You used ${named(used)}: add ${used.length === 1 ? 'two more notes' : 'a third note'} and keep to the three.`,
        }
      if (misses === 0)
        return { met: true, misses, text: `Only three notes: ${degrees(used, g.key.tonic)}.` }
      return {
        met: false,
        misses,
        text: `You used ${used.length} notes: ${named(used)}. Keep to ${named(used.filter((p) => keep.includes(p)))}, and let the rhythm do the work.`,
      }
    }

    case 'rest': {
      // bars 1–2 play, 3–4 rest, and again: in fours from the first bar
      const rests = perBar.flatMap((_, b) => (b % 4 >= 2 ? [b] : []))
      const pairs = perBar.flatMap((_, b) => (b % 4 === 0 ? [b] : []))
      const busy = rests.find((b) => perBar[b]! > 0)
      const empty = pairs.find((b) => perBar[b]! + (perBar[b + 1] ?? 0) < EXERCISE.callNotes)
      const misses =
        rests.reduce((sum, b) => sum + perBar[b]!, 0) +
        pairs.filter((b) => perBar[b]! + (perBar[b + 1] ?? 0) < EXERCISE.callNotes).length
      const restBars = list(rests.filter((b) => b % 4 === 2).map((b) => `${b + 1}–${b + 2}`))
      if (busy !== undefined)
        return {
          met: false,
          misses,
          text: `Bar ${busy + 1} had ${notesCount(perBar[busy]!)}: leave bars ${restBars} empty while the groove answers.`,
        }
      if (empty !== undefined)
        return {
          met: false,
          misses,
          text: `Play something in bars ${empty + 1}–${empty + 2}, then rest two.`,
        }
      return {
        met: true,
        misses,
        text: 'Two bars played, two left for the groove: a conversation.',
      }
    }

    case 'motif': {
      // the run's bars that play analyzeSolo's most repeated rhythm (16th slots, as motifOf
      // compares them), so two rhythms twice each isn't one rhythm four times
      const pattern = new Set(a.motif.pattern)
      const motifBars = perBar.flatMap((_, b) => {
        const inBar = notes.filter((n) => n.bar === b)
        const slots = new Set(
          inBar.map((n) => ((Math.round((n.tick - b * BAR_TICKS) / (PPQ / 4)) % 16) + 16) % 16),
        )
        const shared = [...slots].filter((s) => pattern.has(s)).length
        const like = shared / (slots.size + pattern.size - shared) >= SOLO.motifSimilarity
        return slots.size >= SOLO.motifMinOnsets && like ? [inBar] : []
      })
      const repeated = motifBars.length
      const sequences = new Set(motifBars.map((ns) => ns.map((n) => n.note.note).join(' ')))
      const misses = Math.max(0, EXERCISE.motifBars - repeated)
      if (misses > 0)
        return {
          met: false,
          misses,
          text: `${repeated < 2 ? 'No two bars shared a rhythm.' : `${repeated} bars shared a rhythm.`} Pick one rhythm of ${SOLO.motifMinOnsets} notes or more and play it in at least ${EXERCISE.motifBars} bars, changing the notes.`,
        }
      if (sequences.size < 2)
        return {
          met: false,
          misses: 1,
          text: 'The rhythm repeats: now change the notes each time, and keep the rhythm.',
        }
      return {
        met: true,
        misses,
        text: `${repeated} bars shared a rhythm, with new notes: that’s a motif.`,
      }
    }

    case 'third': {
      const changes = a.changes.filter((c) => c.tick >= 0 && c.tick < bars * BAR_TICKS)
      const hits = changes.filter((c) => c.toneIndex === 1).length
      const done = `${hits} of ${changes.length} changes landed on the 3rd.`
      const miss = changes.find((c) => c.toneIndex !== 1)
      if (!miss || hits / changes.length >= EXERCISE.thirdShare)
        return { met: true, misses: changes.length - hits, text: done }
      const h = harmonyAt(g, miss.tick, ctx.scale)
      return {
        met: false,
        misses: changes.length - hits,
        text: `${done} On ${chordSymbol(h, names)} the 3rd is ${names[h.chordTones[1]!]}: aim for it right as the chord comes in.`,
      }
    }

    case 'slide': {
      const phrases = a.phrases.filter((p) => run(a.notes[p.first]!) && p.count >= 2)
      const slid = phrases.filter((p) =>
        a.notes
          .slice(p.first, p.last + 1)
          .some(
            (n) => n.glide && heardTones(harmonyAt(g, n.tick, ctx.scale)).includes(pc(n.note.note)),
          ),
      ).length
      const misses = phrases.length - slid
      if (phrases.length < EXERCISE.slidePhrases)
        return {
          met: false,
          misses,
          text: `Play at least ${EXERCISE.slidePhrases} phrases with a rest between, each sliding into a chord tone.`,
        }
      if (misses > 0)
        return {
          met: false,
          misses,
          text: `${slid} of ${phrases.length} phrases slid into a chord tone. Hold a note and press a chord tone before you let go, so the lead slides into it.`,
        }
      return { met: true, misses, text: 'Every phrase slid into a chord tone.' }
    }

    case 'bend': {
      const bent = a.phrases.filter(
        (p) => run(a.notes[p.first]!) && a.notes.slice(p.first, p.last + 1).some((n) => n.bent),
      ).length
      const misses = Math.max(0, EXERCISE.bendPhrases - bent)
      if (bent === 0)
        return {
          met: false,
          misses,
          text: 'No bend got there yet: hold a note, press the pedal, and keep both down until it arrives.',
        }
      if (misses > 0)
        return {
          met: false,
          misses,
          text: 'One phrase had a bend: rest a beat, then bend a note in the next one too.',
        }
      return {
        met: true,
        misses,
        text: `${bent} phrases had a note bent up: that’s a synth lead’s voice.`,
      }
    }

    case 'space': {
      const max = EXERCISE.maxPerBar
      const busiest = perBar.indexOf(Math.max(...perBar))
      const misses = perBar.reduce((sum, n) => sum + Math.max(0, n - max), 0)
      if (misses > 0)
        return {
          met: false,
          misses,
          text: `Bar ${busiest + 1} had ${perBar[busiest]} notes: keep to ${max} a bar, and let the rests speak.`,
        }
      if (perBar.filter((n) => n > 0).length < EXERCISE.spaceBars)
        return {
          met: false,
          misses,
          text: `Spread your notes over at least ${EXERCISE.spaceBars} of the ${bars} bars, ${max} at most in each.`,
        }
      return {
        met: true,
        misses,
        text: `No bar over ${max} notes: the space makes each one count.`,
      }
    }

    case 'blue': {
      const tonic = g.key.tonic
      const blue = names[blueNote(tonic)]!
      const way = `from ${names[pc(tonic + 5)]} to ${names[pc(tonic + 7)]} or back`
      const landing = notes.filter((n) => n.blue === 'landing').length
      const passing = notes.filter((n) => n.blue === 'passing').length
      if (landing > 0)
        return {
          met: false,
          misses: landing,
          text: `You landed on ${blue} ${times(landing)}: keep moving through it, ${way}.`,
        }
      if (passing === 0)
        return {
          met: false,
          misses: 0,
          text: `Pass through the blue note, ${blue}, on the way ${way}.`,
        }
      return {
        met: true,
        misses: 0,
        text: `${blue} passed through ${times(passing)} and never landed: that’s the blue colour.`,
      }
    }
  }
}

/**
 * Three-note solo's question after the run (P12-T3), "Which did you land on most?": each pitch
 * class a phrase in the run's `bars` ended on, and how many phrases did.
 */
export function landings(a: SoloAnalysis, bars: number): Map<number, number> {
  const landed = new Map<number, number>()
  for (const p of a.phrases) {
    const n = a.notes[p.last]!
    if (n.bar < 0 || n.bar >= bars) continue
    const k = pc(n.note.note)
    landed.set(k, (landed.get(k) ?? 0) + 1)
  }
  return landed
}

/** The question's answer, `played` (a MIDI note) against the landings: any note tied for most is
 *  right. The count only, no advice: the run's verdict is the one suggestion. */
export function landingLine(played: number, landed: ReadonlyMap<number, number>, tonic: number) {
  const total = [...landed.values()].reduce((a, b) => a + b, 0)
  const most = Math.max(...landed.values())
  const tops = [...landed].filter(([, n]) => n === most).map(([p]) => p)
  const mine = landed.get(pc(played)) ?? 0
  if (mine === most)
    return `Yes: ${most} of your ${total} phrases ended on ${degrees([pc(played)], tonic)}.`
  return `Most of your phrases ended on ${degrees(tops, tonic)}: ${most} of ${total}, and ${mine || 'none'} on ${degrees([pc(played)], tonic)}.`
}

/**
 * The run's rating, log entry and line: met is Good, or Hard with help on the keys shown during
 * the run (P12-T1, its `hintLevel`, as Comp's help caps a run); not yet is Again (it comes back
 * soon).
 */
export function exerciseResult(
  check: ExerciseCheck,
  hintLevel: number,
  repeat = false,
): { rating: Grade; attempt: AttemptResult; text: string } {
  const capped = check.met && hintLevel > 0
  return {
    rating: !check.met ? RATING.again : capped ? RATING.hard : RATING.good,
    attempt: { ms: null, hintLevel, wrongNotes: check.misses },
    // only when help is what held it at Hard (checklist 3: true of this attempt)
    text: capped ? `${check.text} ${helpLine(repeat)}` : check.text,
  }
}

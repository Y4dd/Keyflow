// Learning a lick (P6-T4), pure: the pass that plays it over its groove, what Listen plays, how a
// pass is graded, its one line, and the ladder from Listen to playing it from memory. Licks are
// src/grooves/licks.ts's; each lick in each key is a `lick:<id>:<key>` item, rated only on a
// from-memory pass. The store is src/state/licks.ts.
//
// A pass is the lick's own bars, from a bar where it fits the groove, after a one-bar count-in.
// Keys and timing are graded; glide and bend are heard in Listen and shown, never graded.
// shortcut: glide and bend aren't graded (the default pedal is Sustain and the YPT-380 has no wheel);
// grade them from the take's bend events and overlaps once learners use the pedal bend.

import { Note } from 'tonal'
import type { Grade } from 'ts-fsrs'
import { BEATS_PER_BAR, PPQ, stepTick, type Groove } from '../grooves/groove.ts'
import { fitsAt, lickPitches, type Lick } from '../grooves/lick.ts'
import { LICKS } from '../grooves/licks.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import type { SimEvent } from '../input/sim/script.ts'
import { PROG_KEYS } from '../music/progressions.ts'
import { pc } from '../music/harmony.ts'
import { rampStart, rampStep } from './comprun.ts'
import { RATING } from './grading.ts'
import type { AttemptResult } from './items.ts'

/** Starting values, to be tuned from logged passes. */
export const LICK = {
  /** A note this close to its time is on time, ms. */
  toleranceMs: 60,
  /** Good needs this share of the notes on time, Easy all of them and no extra note. */
  goodOnTime: 0.75,
  /** Listen holds a note to this short of the next one, ms, so repeated keys sound apart. */
  gapMs: 20,
  /** A glide's key before is held this long into it (legato, so a mono lead slides), ms. */
  overlapMs: 40,
  /** A bend starts rising this far into its note, as a share of the note. */
  bendAt: 0.3,
}

// ---- Items ----

/** The item of a lick in the key with tonic `tonic`, spelled as the progressions' keys are. */
export const lickItem = (id: string, tonic: number): string =>
  `lick:${id}:${PROG_KEYS.find((k) => Note.chroma(k) === pc(tonic))!}`

/** A lick item read back, or null if it names no lick or key. */
export function lickOf(item: string): { lick: Lick; tonic: number } | null {
  const [type, id, key, ...extra] = item.split(':')
  const lick = LICKS.find((l) => l.id === id)
  if (type !== 'lick' || !lick || !key || !PROG_KEYS.includes(key) || extra.length) return null
  return { lick, tonic: Note.chroma(key)! }
}

// ---- The pass ----

/** The beats of the groove's loop where the lick fits and a bar starts: where it is suggested. */
export const barStarts = (lick: Lick, groove: Groove): number[] =>
  fitsAt(lick, groove).filter((b) => b % BEATS_PER_BAR === 0)

/** The lick's bars, whole. */
export const lickBars = (lick: Lick): number =>
  Math.ceil(lick.over.reduce((sum, c) => sum + c.beats, 0) / BEATS_PER_BAR)

/**
 * The groove a pass plays: its patterns over its own chords from the lick's first bar start, for
 * the lick's bars. The id differs, as the keyboard caches the comping ghost by groove id.
 * Assumes the lick has a bar start in this groove: licks.test.ts holds it for the shipped licks'
 * grooves, and src/state/mylicks.ts lists yours only for grooves where they have one.
 */
export function lickGroove(groove: Groove, lick: Lick): Groove {
  const start = barStarts(lick, groove)[0] ?? 0
  const beats = lickBars(lick) * BEATS_PER_BAR
  const steps: Groove['progression'] = []
  let at = 0 // beats into the groove's loop where the step before ends
  for (let pass = 0; steps.reduce((s, c) => s + c.beats, 0) < beats; pass++)
    for (const c of groove.progression) {
      const from = Math.max(at, start)
      const to = Math.min(at + c.beats, start + beats)
      if (to > from) steps.push({ rn: c.rn, beats: to - from })
      at += c.beats
    }
  return { ...groove, id: `${groove.id} lick:${lick.id}`, bars: lickBars(lick), progression: steps }
}

/** One note of a pass: its key and when it starts and ends, ms from the transport's start. */
export interface PassNote {
  note: number
  at: number
  end: number
  glide: boolean
  bend: number
}

/**
 * The lick's notes in a pass at `bpm`, swung like the groove, after the count-in bar, its keys
 * in the key with tonic `tonic`, lifted by `lift` semitones (liftOver, above a split).
 */
export function passNotes(
  lick: Lick,
  tonic: number,
  swing: number,
  bpm: number,
  lift = 0,
): PassNote[] {
  const ms = (step: number) => ((BAR_TICKS + stepTick(step, swing)) * 60_000) / (bpm * PPQ)
  const keys = lickPitches(lick, tonic)
  return lick.notes.map((n, i) => ({
    note: keys[i]! + lift,
    at: ms(n.step),
    end: ms(n.step + n.length),
    glide: n.glide === true,
    bend: n.bend ?? 0,
  }))
}

/**
 * What Listen plays: each key held to just short of the next, or into it when the next glides,
 * and a bend rising into its note and back on release. The bend is in semitones: at the bend
 * amount "to next scale tone" (the default) the engine clamps it to one step of its bend scale,
 * which the store makes the lick's scale, so it lands on the lick's next scale tone; a fixed bend
 * amount clamps it to that many semitones instead.
 */
export function listenEvents(notes: readonly PassNote[]): SimEvent[] {
  return notes.flatMap((n, i) => {
    const next = notes[i + 1]
    const off = next?.glide
      ? next.at + LICK.overlapMs
      : Math.min(n.end, next?.at ?? n.end) - LICK.gapMs
    const events: SimEvent[] = [{ kind: 'noteOn', note: n.note, at: n.at }]
    if (n.bend)
      events.push(
        { kind: 'bend', semitones: n.bend, at: n.at + (n.end - n.at) * LICK.bendAt },
        { kind: 'bend', semitones: 0, at: off },
      )
    events.push({ kind: 'noteOff', note: n.note, at: off })
    return events
  })
}

// ---- Grading ----

/** A press as heard (calibrated), ms from the transport's start. */
export interface Press {
  note: number
  at: number
}

export type NoteMark = 'good' | 'early' | 'late' | 'wrong' | 'missed'

/** How far from its time a press still counts for a note: an eighth. */
const windowMs = (bpm: number) => 30_000 / bpm

export interface PassGrade {
  /** Per lick note, in order. */
  marks: NoteMark[]
  /** Per lick note: the key pressed for it, or null when missed. */
  played: (number | null)[]
  /** Per lick note: ms off its time (negative early), or null when missed or wrong. */
  offsets: (number | null)[]
  /** Presses between the lick's notes that weren't one of them. */
  extra: number
  /** The octave the phrase was played in, semitones from the one shown. */
  shift: number
}

/**
 * Lines presses up with the lick's notes in order. Each note takes the first press on its key
 * within an eighth of its time, in the phrase's octave (set by the first press on a right pitch
 * class, so the whole lick may be played an octave up or down); presses skipped to reach it are
 * extra. With none on its key, the next press in the window is this note played wrong, unless it
 * is nearer the next note's time: then this note was missed. Presses outside the lick (the
 * count-in, after its last note) don't count.
 */
export function gradePass(
  notes: readonly PassNote[],
  presses: readonly Press[],
  bpm: number,
): PassGrade {
  const window = windowMs(bpm)
  const first = notes[0]!.at - window
  const last = notes.at(-1)!.end
  const live = presses.filter((p) => p.at >= first && p.at <= last).sort((a, b) => a.at - b.at)
  const g: PassGrade = { marks: [], played: [], offsets: [], extra: 0, shift: 0 }
  let shift: number | null = null
  let p = 0
  const onKey = (press: Press, n: PassNote) =>
    shift === null ? pc(press.note) === pc(n.note) : press.note === n.note + shift
  notes.forEach((n, i) => {
    for (; p < live.length && live[p]!.at < n.at - window; p++) g.extra++
    let hit = p
    while (hit < live.length && live[hit]!.at <= n.at + window && !onKey(live[hit]!, n)) hit++
    if (hit < live.length && live[hit]!.at <= n.at + window) {
      g.extra += hit - p
      p = hit
    } else {
      const press = live[p]
      const next = notes[i + 1]
      if (
        !press ||
        press.at > n.at + window ||
        (next && Math.abs(press.at - next.at) < Math.abs(press.at - n.at))
      ) {
        g.marks.push('missed')
        g.played.push(null)
        g.offsets.push(null)
        return
      }
      p++
      g.marks.push('wrong')
      g.played.push(press.note)
      g.offsets.push(null)
      return
    }
    const press = live[p++]!
    shift ??= Math.round((press.note - n.note) / 12) * 12
    g.played.push(press.note)
    const off = press.at - n.at
    g.offsets.push(off)
    g.marks.push(Math.abs(off) <= LICK.toleranceMs ? 'good' : off < 0 ? 'early' : 'late')
  })
  g.extra += live.length - p
  g.shift = shift ?? 0
  return g
}

// ---- Following a pass (P6-T12) ----

/** Where a pass is: the note sounding, the next to play, and how many have ended. */
export interface PassPlace {
  /** The note sounding (its time reached, its end not), or null in a rest or the count-in. */
  now: number | null
  /** The first note whose time is still ahead, or null once the last has started. */
  next: number | null
  /** The notes before this index have ended. */
  ended: number
}

/** The pass `ms` from the transport's start (as heard), against its notes. */
export function placeAt(notes: readonly PassNote[], ms: number): PassPlace {
  const next = notes.findIndex((n) => n.at > ms)
  const started = next === -1 ? notes.length : next
  const last = notes[started - 1]
  return {
    now: last && ms < last.end ? started - 1 : null,
    next: next === -1 ? null : next,
    ended: notes.filter((n) => n.end <= ms).length,
  }
}

/** The 16th step at a tick after the count-in, fractional, swung as stepTick lays the steps. */
export function stepAt(tick: number, swing: number): number {
  const eighth = PPQ / 2
  const offbeat = eighth * (1 / 2 + swing / 6)
  const e = Math.floor(tick / eighth)
  const r = tick - e * eighth
  return 2 * e + (r < offbeat ? r / offbeat : 1 + (r - offbeat) / (eighth - offbeat))
}

/**
 * The marks a pass has earned so far: a note's mark once its window (an eighth past its time) has
 * closed, when later presses can't change it any more; null for the rest.
 */
export function marksSoFar(
  notes: readonly PassNote[],
  presses: readonly Press[],
  bpm: number,
  ms: number,
): (NoteMark | null)[] {
  const { marks } = gradePass(notes, presses, bpm)
  return notes.map((n, i) => (ms > n.at + windowMs(bpm) ? marks[i]! : null))
}

/** Every key right and in order, with none missed. */
export const keysRight = (g: PassGrade): boolean =>
  g.marks.every((m) => m !== 'wrong' && m !== 'missed')

const onTimeShare = (g: PassGrade) => g.marks.filter((m) => m === 'good').length / g.marks.length

/** A pass the ladder moves on from: every key right, on time to Good's share, nothing extra. */
export const clean = (g: PassGrade): boolean =>
  keysRight(g) && g.extra === 0 && onTimeShare(g) >= LICK.goodOnTime

/** A key the line names, marked on the keyboard (checklist 6). */
export interface LineKey {
  note: number
  label: string
}

/**
 * The pass's one line: a miss leads with the key to play (marked), then timing only when every
 * key was right (checklist 3), then extra presses; null for a clean pass (the store says what's next).
 */
export function passLine(
  g: PassGrade,
  notes: readonly PassNote[],
  names: readonly string[],
): { text: string; keys: LineKey[] } | null {
  const name = (n: number) => names[pc(n)]!
  const miss = g.marks.findIndex((m) => m === 'wrong' || m === 'missed')
  if (miss !== -1) {
    const want = notes[miss]!.note + g.shift
    const key = [{ note: want, label: name(want) }]
    const got = g.played[miss]
    if (got === null) return { text: `Note ${miss + 1} is ${name(want)}: play it.`, keys: key }
    // the right key in another octave than the lick's first note set
    if (pc(got) === pc(want))
      return {
        text: `Note ${miss + 1}: play ${name(want)} an octave ${want > got ? 'up' : 'down'}.`,
        keys: key,
      }
    return { text: `Note ${miss + 1}: play ${name(want)}, not ${name(got)}.`, keys: key }
  }
  if (onTimeShare(g) < LICK.goodOnTime) {
    // the note furthest off
    const off = g.offsets.map((o) => Math.abs(o!))
    const worst = off.indexOf(Math.max(...off))
    const way = g.offsets[worst]! < 0 ? 'early' : 'late'
    const note = notes[worst]!.note + g.shift
    return {
      text: `Right notes. Note ${worst + 1}, ${name(note)}, came ${way}.`,
      keys: [{ note, label: name(note) }],
    }
  }
  if (g.extra > 0)
    return {
      text: `Right notes. Leave out the ${g.extra === 1 ? 'extra note' : `${g.extra} extra notes`}.`,
      keys: [],
    }
  return null
}

/**
 * A from-memory pass's rating (learning-design.md's table): Again with a key wrong or missed, or
 * with the lick heard first (the answer shown, help 3); Hard with notes right but late or extra,
 * or with help 1 or 2; Good with Good's share on time; Easy with every note on time and nothing extra.
 */
export function rateLick(g: PassGrade, help: number): { rating: Grade; attempt: AttemptResult } {
  const wrong = g.marks.filter((m) => m === 'wrong' || m === 'missed').length
  const attempt = { ms: null, hintLevel: help, wrongNotes: wrong + g.extra }
  const share = onTimeShare(g)
  const rating =
    wrong > 0 || help >= 3
      ? RATING.again
      : help > 0 || g.extra > 0 || share < LICK.goodOnTime
        ? RATING.hard
        : share === 1
          ? RATING.easy
          : RATING.good
  return { rating, attempt }
}

// ---- The ladder ----

/**
 * Listen, then play along slowly with every key shown (the tempo ramp, `rampStep`, to the groove's
 * tempo), then at tempo with the keys fading (all, then the first only), then from memory (rated),
 * then jam with it. `shown` is the full-tempo step's fade: 0 all keys, 1 the first.
 */
export type Stage = 'listen' | 'slow' | 'full' | 'memory' | 'jam'

export interface Ladder {
  stage: Stage
  /** The pass tempo. */
  bpm: number
  /** At full tempo: 0 every key shown, 1 the first only. */
  fade: 0 | 1
  /** Help since the last from-memory pass: 1 the first key shown, 2 the keys shown, 3 heard. */
  help: number
}

/** Where a lick starts: a new one at Listen, one already rated from memory (a review). */
export const startLadder = (tempo: number, known: boolean): Ladder =>
  known
    ? { stage: 'memory', bpm: tempo, fade: 0, help: 0 }
    : { stage: 'listen', bpm: tempo, fade: 0, help: 0 }

/**
 * A step chosen by hand. Going back to the keys shown before a known lick's from-memory pass is
 * help (2); a new lick's ladder is its lesson, not help.
 */
export function goTo(l: Ladder, stage: Stage, tempo: number, known: boolean): Ladder {
  const help = known && (stage === 'slow' || stage === 'full') ? Math.max(l.help, 2) : l.help
  const bpm = stage === 'slow' ? rampStart(tempo) : tempo
  return { stage, bpm, fade: 0, help: stage === 'listen' && known ? 3 : help }
}

/**
 * After a pass: the next step and what the line adds ("Next run 84 BPM."). Listen leads a new
 * lick to the slow pass and a known one back to from memory; `rated` is a from-memory pass's.
 */
export function afterPass(
  l: Ladder,
  g: PassGrade | null,
  tempo: number,
  known: boolean,
  rated?: Grade,
): { ladder: Ladder; next: string } {
  const ok = g !== null && clean(g)
  switch (l.stage) {
    case 'listen':
      return known
        ? { ladder: { ...l, stage: 'memory', bpm: tempo }, next: 'Now from memory.' }
        : {
            ladder: { ...l, stage: 'slow', bpm: rampStart(tempo) },
            next: 'Now play along slowly, the keys shown.',
          }
    case 'slow': {
      const step = rampStep(tempo, l.bpm, ok)
      if (ok && step.bpm >= tempo)
        return {
          ladder: { ...l, stage: 'full', bpm: tempo, fade: 0 },
          next: `Full tempo next: ${tempo} BPM.`,
        }
      return { ladder: { ...l, bpm: step.bpm }, next: step.text }
    }
    case 'full':
      if (!ok) return { ladder: l, next: '' }
      return l.fade === 0
        ? { ladder: { ...l, fade: 1 }, next: 'Next: only the first key shown.' }
        : { ladder: { ...l, stage: 'memory' }, next: 'Next: from memory, no keys shown.' }
    case 'memory': {
      const after = { ...l, help: 0 }
      // a key wrong or missed: the keys come back, help for the next pass (the lick is rated now)
      if (g && !keysRight(g))
        return {
          ladder: { ...after, stage: 'full', fade: 0, help: 2 },
          next: 'The keys come back: play along once more.',
        }
      // the keys right but late, extra or helped (the line says which): it stays from memory
      if (rated !== undefined && rated < RATING.good)
        return { ladder: after, next: 'Once more from memory.' }
      return {
        ladder: { ...after, stage: 'jam' },
        next: 'Now use it: jam with it over the groove.',
      }
    }
    case 'jam':
      return { ladder: l, next: '' }
  }
}

/** Which of the lick's keys a pass shows: all of them, the first, or none. */
export function shownKeys(l: Ladder, firstAsked: boolean): 'all' | 'first' | 'none' {
  if (l.stage === 'slow' || (l.stage === 'full' && l.fade === 0)) return 'all'
  if (l.stage === 'full' || (l.stage === 'memory' && firstAsked)) return 'first'
  return 'none'
}

// The comping run (P3-T11): a `prog:` item played over a groove in Comp, scored span by span
// (analysis/comping.ts), then one suggestion and an FSRS rating on the item. Pure: no DOM, no
// Tone, no React.
//
// A run is one pass with Loop off: the progression a bar a chord, repeated to at least
// RUN.minBars, after a count-in. Help on the keys is the run's hint level: a voicing shown (2, 3)
// or its guide tones (1) caps the rating at Hard, as a hint caps a drill's. It never makes it
// Again, as a drill's answer step does: the voicing played in time is still the skill.
// shortcut: Help fades only by hand (a clean run with help asks for less); drive it from the
// item's stability if logged runs show it never fades.

import type { Grade } from 'ts-fsrs'
import {
  bassOf,
  checkVoicing,
  COMPING,
  requiredTones,
  shapeNeeds,
  shapeOk,
  spansOf,
  type BassScore,
  type ChordSpan,
  type SpanScore,
  type Verdict,
} from '../analysis/comping.ts'
import { BEATS_PER_BAR, PPQ, STEPS_PER_BEAT, type Groove } from '../grooves/groove.ts'
import { laneOnsets } from '../grooves/lane.ts'
import { countName, rhythmPattern, type Rhythm } from '../grooves/rhythms.ts'
import type { GrooveEvent } from '../grooves/schedule.ts'
import { chordOf } from '../music/harmony.ts'
import { progOf } from '../music/progressions.ts'
import { partsOf, VOICING, voicingsFor } from '../music/voicing.ts'
import { helpLine } from './blockStep.ts'
import { RATING } from './grading.ts'
import type { AttemptResult } from './items.ts'

/** Starting values, to be tuned from logged runs (the open question in phase-3-comping.md). */
export const RUN = {
  beatsPerChord: 4,
  /** A run repeats the progression to at least this many bars. */
  minBars: 8,
  /** Under this share of chords right the run is Again. */
  againBelow: 0.5,
  /** Good needs this share of chords right and `goodOnTime` of the changes on time. */
  goodChords: 0.875,
  goodOnTime: 0.75,
  /** Easy needs every chord right, this share on time, and no big leap. */
  easyOnTime: 0.9,
  /**
   * The tempo ramp (P3-T6): a run starts at `start` of the groove's tempo and, after each pass
   * (Good or better before help's cap), goes up by `step` of it until the groove's own tempo.
   * `start` is the tempo slider's low end (TEMPO_RANGE): a lower one would be clamped there.
   */
  ramp: { start: 0.7, step: 0.05 },
}

/** Where a ramp starts for a groove at `tempo` BPM. */
export const rampStart = (tempo: number): number => Math.round(tempo * RUN.ramp.start)

/**
 * The next run's tempo on a ramp, and a line saying so: after a pass, the next step of the
 * groove's `tempo` on the ramp's grid, else the same. A tempo at or past the groove's stays.
 */
export function rampStep(tempo: number, bpm: number, pass: boolean): { bpm: number; text: string } {
  if (bpm >= tempo) return { bpm, text: '' }
  if (!pass) return { bpm, text: `Stays at ${bpm} BPM until a cleaner run.` }
  // the grid point past this one, so a tempo moved off the grid by hand rejoins it
  const k = Math.round((bpm / tempo - RUN.ramp.start) / RUN.ramp.step) + 1
  const next = Math.min(tempo, Math.round(tempo * (RUN.ramp.start + k * RUN.ramp.step)))
  return {
    bpm: next,
    text: next === tempo ? `Full tempo next: ${next} BPM.` : `Next run ${next} BPM.`,
  }
}

/**
 * The groove playing `item`: its drums, bass and chord patterns, the item's chords in its key,
 * a bar each, repeated to RUN.minBars or more. Its id differs from the groove's, since the
 * keyboard's suggested voicing is cached by groove id.
 */
export function runGroove(base: Groove, item: string): Groove {
  const { progression, tonic } = progOf(item)
  const passes = Math.ceil(
    (RUN.minBars * BEATS_PER_BAR) / (progression.numerals.length * RUN.beatsPerChord),
  )
  const steps = Array.from({ length: passes }, () =>
    progression.numerals.map((rn) => ({ rn, beats: RUN.beatsPerChord })),
  ).flat()
  return {
    ...base,
    id: `${base.id} ${item}`,
    ...(progression.voicing && { shape: progression.voicing }),
    key: { tonic, mode: progression.mode },
    bars: (steps.length * RUN.beatsPerChord) / BEATS_PER_BAR,
    progression: steps,
  }
}

/**
 * The voicings Comp's ghost shows for a groove's chords from `low`: voice-led close position, or
 * for a run in a jazz shape (P10-T5) that shape's, shells or rootless A and B, as it's scored.
 */
export const runVoicings = (
  g: Pick<Groove, 'progression' | 'key' | 'shape'>,
  low: number,
): number[][] =>
  voicingsFor(
    g.progression.map((s) => chordOf(s.rn, g.key.tonic)),
    g.shape,
    low,
  )

/**
 * The whole run's spans, from the first chord after the count-in to the run's end; with a jazz
 * shape (P10-T5), each chord's shell or rootless tones (music/voicing.ts's parts, as the ghost's).
 */
export function runSpans(g: Groove): ChordSpan[] {
  const spans = spansOf(g.progression, g.key.tonic, g.bars * BEATS_PER_BAR * PPQ)
  if (!g.shape) return spans
  const kind = g.shape
  const steps = g.progression.length
  return spans.map((s, i) => {
    const c = chordOf(g.progression[i % steps]!.rn, g.key.tonic)
    const p = partsOf(c)
    const at = (x: number) => (c.root + x) % 12
    return {
      ...s,
      shape: {
        kind,
        root: c.root,
        third: at(p.third),
        fifth: at(p.fifth),
        seventh: at(p.seventh),
        ninth: at(p.ninth),
        // a dominant (major 3rd, ♭7): its 13th may take the 5th's place
        ...(p.third === 4 && p.seventh === 10 && { thirteenth: at(9) }),
      },
    }
  })
}

/**
 * A span as the lane marks it: the chord right on the change, right but early or late, or not.
 * With two hands (P3-T7, `bass` given) the root is part of the chord: either hand wrong or
 * missing is wrong, either off the change is early or late (the voicing's side first).
 * With a rhythm pattern (P3-T12), a hit of it missed or one between its hits is off the rhythm,
 * drawn as a ring too: a dot means nothing in the span costs the run its rating.
 */
export type Mark = 'good' | 'early' | 'late' | 'rhythm' | 'wrong'

export function markOf(s: SpanScore, bass?: BassScore | null): Mark {
  if (!s.chord?.ok || bass === null || (bass && !bass.ok)) return 'wrong'
  const off = (v: Verdict | undefined) => (v === 'onTime' ? undefined : v)
  const offRhythm = s.rhythm && (s.rhythm.extra > 0 || s.rhythm.missed.length > 0)
  return off(s.timing!.verdict) ?? off(bass?.timing.verdict) ?? (offRhythm ? 'rhythm' : 'good')
}

export interface RunResult {
  rating: Grade
  /** Good or better before help's cap: a pass, which moves a tempo ramp up. */
  pass: boolean
  /** The one suggestion: whichever of the chord, the bass, the rhythm, the timing or the leaps
   *  is weakest, naming its bars where it points at a few (P3-T16). */
  text: string
  /** What leads the result (P3-T16), the lane's checks counted: "7 of 9 changes clean." */
  count: string
  /** Each span not marked clean, for a screen reader (the lane is a canvas): "Bar 5, G7: late." */
  misses: string[]
  /** As logged: ms is the mean distance of each change's first hit from it; wrong notes are the
   *  spans without their chord (or, with two hands, their root). */
  attempt: AttemptResult
}

const BAR = BEATS_PER_BAR * PPQ

/** "B", "B and F", "A, C and E". */
const list = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`

/** A run is a chord a bar (RUN.beatsPerChord is a bar), so span i is bar i + 1. */
const bar = (i: number) => i + 1

/** "in bar 5", "in bars 2 and 6": up to three, so the line points at the lane; more, ''. */
const inBars = (xs: number[]) =>
  xs.length === 0 || xs.length > 3
    ? ''
    : `in ${xs.length === 1 ? 'bar' : 'bars'} ${list(xs.map((i) => String(bar(i))))}`

/** A slash chord's bass as its symbol names it ("G" in "F/G"), or undefined: never 6/9's 9. */
const slashBass = (symbol: string) => /\/([A-G][♭♯]?)$/.exec(symbol)?.[1]

/** An early, late or off-the-rhythm mark in words, for the miss list. */
const OFF_WORDS = { early: 'early', late: 'late', rhythm: 'off the rhythm' }

/**
 * Rates a finished run and picks its one suggestion. `symbols` name each span's chord and `names`
 * the 12 pitch classes (both spelled by the key); `hintLevel` is Help on the keys during the run.
 * `ramping`: a tempo ramp speeds the next run up, so a clean run doesn't ask for that.
 * `bass`: with two hands (P3-T7), each span's left-hand root (scoreBass). The root counts with
 * the chord (a span without it isn't right) and its timing with the voicing's, and a bass weaker
 * than the rest gets the suggestion.
 */
export function runResult(
  scores: readonly SpanScore[],
  symbols: readonly string[],
  names: readonly string[],
  hintLevel: number,
  ramping = false,
  bass?: readonly (BassScore | null)[],
  /** The groove's swing, so a count names a swung 8th's "and" (P10-T4). */
  grid: { swing: number; swingUnit?: 8 | 16 } = { swing: 0 },
  repeat = false,
): RunResult {
  const n = scores.length
  const marks = scores.map((s, i) => markOf(s, bass?.[i]))
  /** The spans where `f` holds. */
  const where = (f: (s: SpanScore, i: number) => boolean) =>
    scores.flatMap((s, i) => (f(s, i) ? [i] : []))
  /** " in bar 5" after a chord's name, or nothing. */
  const at = (xs: number[]) => (inBars(xs) ? ` ${inBars(xs)}` : '')
  const right = scores.filter((s) => s.chord?.ok).length
  const roots = bass ? bass.filter((b) => b?.ok).length : n
  const bassOff = bass ? bass.filter((b) => b && b.timing.verdict !== 'onTime') : []
  // each span once, both hands in it: a span is right, or on time, only if both hands are
  const whole = scores.filter((s, i) => s.chord?.ok && (!bass || bass[i]?.ok)).length
  const together = scores.filter(
    (s, i) => s.timing?.verdict === 'onTime' && (!bass?.[i] || bass[i].timing.verdict === 'onTime'),
  ).length
  const played = scores.filter((s) => s.timing)
  const off = played.filter((s) => s.timing!.verdict !== 'onTime')
  const leaps = scores.filter((s) => s.leap)
  const big = leaps.filter((s) => s.leap!.big).length
  const rhythms = scores.flatMap((s) => (s.rhythm ? [s.rhythm] : []))
  const sum = (f: (r: (typeof rhythms)[number]) => number) => rhythms.reduce((a, r) => a + f(r), 0)
  // the pattern's hits caught, out of its hits or of yours if you played more: striking every
  // 16th catches every onset, but isn't the pattern
  const room = sum((r) => Math.max(r.expected, r.matched + r.extra))

  const inRhythm = room ? sum((r) => r.matched) / room : 1
  const chords = whole / n
  const onTime = Math.min(together / n, inRhythm)
  const unhelped =
    chords < RUN.againBelow
      ? RATING.again
      : chords === 1 && onTime >= RUN.easyOnTime && big === 0
        ? RATING.easy
        : chords >= RUN.goodChords && onTime >= RUN.goodOnTime
          ? RATING.good
          : RATING.hard
  const pass = unhelped >= RATING.good
  // a missed run's suggestion is about what kept it from Good (P13-T10); a pass's, about anything
  const wrong = pass || chords < RUN.goodChords
  const untimed = pass || together / n < RUN.goodOnTime
  // in tie order: with a pattern a span with no hit on it is late or early by the rhythm's
  // onsets, which the rhythm's suggestion names better ("Catch the push…")
  const shares = {
    chord: wrong ? right / n : 1,
    bass: bass
      ? bass.filter((b) => (!wrong || b?.ok) && (!untimed || !b || b.timing.verdict === 'onTime'))
          .length / n
      : 1,
    rhythm: pass || inRhythm < RUN.goodOnTime ? inRhythm : 1,
    timing: untimed ? (played.length - off.length) / n : 1,
    leaps: pass && leaps.length ? 1 - big / leaps.length : 1,
  }
  const rating = hintLevel > 0 && unhelped !== RATING.again ? RATING.hard : unhelped
  // the line says so when help, not the playing, is what held the run at Hard
  const capped = hintLevel > 0 && unhelped > RATING.hard
  // hits between the rhythm's: one just outside the tolerance is a missed hit, not one of these
  const strays = sum((r) => r.extra - r.missed.filter((m) => m.offsetMs !== null).length)

  // The weakest, the earlier on a tie: chord, bass, rhythm, timing, leaps.
  const weakest = (Object.keys(shares) as (keyof typeof shares)[]).reduce((a, b) =>
    shares[b] < shares[a] ? b : a,
  )
  let text: string
  if (shares[weakest] === 1)
    text = hintLevel
      ? 'Help on the keys was on: try it with less help.'
      : ramping
        ? '' // the count says it was clean, and the ramp's line says what comes next
        : 'Try it a few BPM faster.'
  else if (weakest === 'chord') {
    if (!played.length)
      text = 'Play a chord on every change: the lane shows when the next one comes.'
    else {
      // the chord most often not right, the first to come on a tie
      const misses = new Map<string, number>()
      for (const [i, s] of scores.entries())
        if (!s.chord?.ok) misses.set(symbols[i]!, (misses.get(symbols[i]!) ?? 0) + 1)
      const worst = [...misses].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
      const missing = [
        ...new Set(
          scores.flatMap((s, i) => (symbols[i] === worst && s.chord ? s.chord.missing : [])),
        ),
      ]
      const bars = at(where((s, i) => symbols[i] === worst && !s.chord?.ok))
      // a slash chord's bass is missing until it is the lowest note (P8-T4)
      const under = slashBass(worst)
      const needs = missing.map((p) => (names[p] === under ? `${under} at the bottom` : names[p]!))
      // every tone there but not the jazz shape asked (P10-T5): the shape's keys, in its order
      const shape = scores.find((s, i) => symbols[i] === worst && s.chord?.shape)?.chord?.shape
      const keys = (...ps: number[]) => ps.map((p) => names[p]!).join(' ')
      text = missing.length
        ? `Check ${worst}${bars}: it needs ${list(needs)}.`
        : shape?.kind === 'shell'
          ? bass
            ? `Play ${worst}${bars} as a shell: ${list([names[shape.third]!, names[shape.seventh]!])} over ${names[shape.root]} in your left hand.`
            : `Play ${worst}${bars} as a shell: ${names[shape.root]} at the bottom, then ${list([names[shape.third]!, names[shape.seventh]!])}, nothing else.`
          : shape
            ? `Play ${worst}${bars} rootless: ${keys(shape.third, shape.fifth, shape.seventh, shape.ninth)} from the 3rd, or ${keys(shape.seventh, shape.ninth, shape.third, shape.fifth)} from the 7th.`
            : `Play ${worst}${bars} too: it went by with no chord.`
    }
  } else if (weakest === 'bass' && wrong && (!untimed || n - roots >= bassOff.length)) {
    // the chord most often without its root, the first to come on a tie; a symbol starts with
    // its root's name (chordSymbol), the longest name it starts with
    const misses = new Map<string, number>()
    for (const [i, b] of bass!.entries())
      if (!b?.ok) misses.set(symbols[i]!, (misses.get(symbols[i]!) ?? 0) + 1)
    const worst = [...misses].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    const root =
      slashBass(worst) ??
      names.filter((x) => worst.startsWith(x)).reduce((a, b) => (b.length > a.length ? b : a))
    const bars = at(where((_, i) => symbols[i] === worst && !bass![i]?.ok))
    text = `Put ${root} under ${worst}${bars} with your left hand, on the change.`
  } else if (weakest === 'timing' || weakest === 'bass') {
    // the commoner side (late on a tie), and how far off it was on average, of the chords or
    // (with the roots all there) of the bass
    const bassy = weakest === 'bass'
    const timing = (i: number) => (bassy ? bass![i]?.timing : scores[i]!.timing)
    const late = where((_, i) => timing(i)?.verdict === 'late')
    const early = where((_, i) => timing(i)?.verdict === 'early')
    const side = late.length >= early.length ? late : early
    const mean = side.reduce((a, i) => a + Math.abs(timing(i)!.offsetMs), 0) / side.length
    const ms = Math.round(mean / 10) * 10
    const [who, what] = bassy ? ['Your bass', 'bass note'] : ['You', 'chord']
    // which bars or how many, so one change off doesn't read as every change off
    const when =
      side.length === n ? 'on every change' : inBars(side) || `on ${side.length} of ${n} changes`
    // the groove's own stabs come off the beat: with no pattern to time them by, say what is
    // timed, or playing them is just called late (P13-T9)
    const onBeat = !bassy && !rhythms.length && 'with no Rhythm chosen, only beat 1 is timed, so'
    text =
      side === late
        ? `${who} came in late ${when}, about ${ms} ms: ${onBeat ? `${onBeat} land there` : `land each ${what} right on the change`}.`
        : `${who} came in early ${when}, about ${ms} ms: ${onBeat ? `${onBeat} wait for it` : 'wait for the change'}.`
  } else if (weakest === 'leaps') {
    // the big leap that moved the most (a smooth move can total more over four voices)
    const size = (s: SpanScore) => (s.leap?.big ? s.leap.semitones : -1)
    const i = scores.reduce((a, s, j) => (size(s) > size(scores[a]!) ? j : a), 0)
    text = `Move less from ${symbols[i - 1]} to ${symbols[i]}${at([i])}: keep the shared notes and step the rest.`
  } else if (strays > sum((r) => r.missed.length)) {
    text = `Leave the gaps: ${strays} ${strays === 1 ? 'hit' : 'hits'} came between the rhythm’s.`
  } else {
    // the place in the bar missed most, the earliest in the bar on a tie
    const at = (t: number) => ((t % BAR) + BAR) % BAR
    const misses = new Map<number, (number | null)[]>()
    for (const m of rhythms.flatMap((r) => r.missed).sort((a, b) => at(a.tick) - at(b.tick)))
      misses.set(at(m.tick), [...(misses.get(at(m.tick)) ?? []), m.offsetMs])
    const [t, offs] = [...misses].reduce((a, b) => (b[1].length > a[1].length ? b : a))
    const k = offs.length
    const what = t >= BAR - COMPING.pushTicks ? 'push' : 'hit'
    // mostly struck, just off it: say which way, by the mean offset
    const near = offs.filter((o) => o !== null)
    const mean = near.reduce((a, o) => a + o, 0) / near.length
    const ms = Math.round(Math.abs(mean) / 10) * 10
    text =
      near.length * 2 > k
        ? `Catch the ${what} on ${countName(t, grid.swing, grid.swingUnit)}: you were about ${ms} ms ${mean > 0 ? 'late' : 'early'}.`
        : what === 'push'
          ? `Catch the push on ${countName(t, grid.swing, grid.swingUnit)}: play the next chord there, ahead of the change.`
          : `Catch the hit on ${countName(t, grid.swing, grid.swingUnit)}: it went by ${k} ${k === 1 ? 'time' : 'times'}.`
  }

  // no rating word on the screen (P3-T16): what help's cap did is that the run comes back sooner
  if (capped && shares[weakest] < 1) text += ` ${helpLine(repeat)}`

  // the count, as the lane's checks; short, so the longest result still fits two lines at 1280
  const clean = marks.filter((m) => m === 'good').length
  const count = clean === n ? `All ${n} changes clean.` : `${clean} of ${n} changes clean.`
  const misses = marks.flatMap((m, i) => {
    if (m === 'good') return []
    const chord = scores[i]!.chord
    // a dash told apart: nothing played, the wrong chord, or (two hands) no root under it
    const word =
      m !== 'wrong'
        ? OFF_WORDS[m]
        : !chord
          ? 'not played'
          : !chord.ok && chord.shape && !chord.missing.length
            ? chord.shape.kind === 'shell'
              ? 'not a shell'
              : 'not rootless'
            : !chord.ok
              ? 'not the chord'
              : 'no root under it'
    return [`Bar ${bar(i)}, ${symbols[i]}: ${word}.`]
  })

  return {
    rating,
    pass,
    text,
    count,
    misses,
    attempt: {
      ms: played.length
        ? Math.round(played.reduce((a, s) => a + Math.abs(s.timing!.offsetMs), 0) / played.length)
        : null,
      hintLevel,
      wrongNotes: n - whole,
    },
  }
}

/**
 * Comp's ladder (P11-T3): the steps between a drilled chord and the run in time, like the lick
 * ladder's (P6-T4). The first three are practice: the backing waits on a chord's last beat until
 * it's played (src/audio/tone/groove.ts holds the transport), and nothing is rated. In time is
 * the scored run above, on the tempo ramp.
 */
export const COMP_STEPS = ['roots', 'shells', 'voicing', 'time'] as const
export type CompStep = (typeof COMP_STEPS)[number]

/** Each step's chip. */
export const STEP_NAMES: Record<CompStep, string> = {
  roots: 'Roots',
  shells: 'Shells',
  voicing: 'Full voicing',
  time: 'In time',
}

/** The steps a progression offers: a shell-shaped one's voicing is its shell, so no Shells step. */
export const stepsFor = (shape: Groove['shape']): CompStep[] =>
  COMP_STEPS.filter((s) => !(shape === 'shell' && s === 'shells'))

/** Where a progression's ladder opens: a known one (rated in any key) at In time. */
export const firstStep = (known: boolean): CompStep => (known ? 'time' : 'roots')

/** The step a clean pass of `step` offers, or null after In time. */
export function nextStep(step: CompStep, shape: Groove['shape']): CompStep | null {
  const steps = stepsFor(shape)
  return steps[steps.indexOf(step) + 1] ?? null
}

/** Where the backing waits on a span not yet played: its last beat, so the change comes a beat
 *  after it's played, and the keys (half a beat ahead) still show the chord waited on. */
export const holdTick = (s: ChordSpan): number => s.end - PPQ

/** A chord's 7th (pitch classes, root first): a ♭7 or major 7th, or a diminished 7th's ♭♭7. */
function seventhOf(tones: readonly number[]): number | undefined {
  const iv = (t: number) => (t - tones[0]! + 12) % 12
  const has = (i: number) => tones.find((t) => iv(t) === i)
  return has(10) ?? has(11) ?? (has(6) === undefined ? undefined : has(9))
}

/**
 * The jazz shape the keys show a run in at `step` (P11-T3): Shells shows shells where every chord
 * has a 7th; a triad's shell is its bass and triad, which the run's own voicing already shows.
 */
export const stepShape = (
  g: Pick<Groove, 'progression' | 'key' | 'shape'>,
  step: CompStep,
): Groove['shape'] =>
  step === 'shells' &&
  g.progression.every((s) => seventhOf(chordOf(s.rn, g.key.tonic).tones) !== undefined)
    ? 'shell'
    : g.shape

/** Where the keys' suggested voicings start: VOICING.low, or the split above it, never so high
 *  that a voicing runs past `top`, the top key. */
export const ghostLow = (split: number | null, top: number): number =>
  Math.min(Math.max(VOICING.low, split ?? 0), top - VOICING.span)

/**
 * A chord as the keys suggest it at full help (P3-T1, P3-T7, P8-T4, P11-T3): the right hand's
 * `voicing` (none on Roots; with two hands, `split`, a shell's root is the left hand's), and the
 * bass under it, the highest one below `split` or `low` (a slash chord's own, else the root),
 * with two hands, a slash chord or Roots, and not under `bottom`, the lowest key. Hear it (P12-T4)
 * plays the same notes.
 */
export function ghostChord(
  voicing: readonly number[],
  root: number,
  slash: number | undefined,
  step: CompStep,
  shape: Groove['shape'],
  split: number | null,
  low: number,
  bottom: number,
): { hand: number[]; bass: number | null } {
  const hand =
    step === 'roots' ? [] : shape === 'shell' && split !== null ? voicing.slice(1) : [...voicing]
  const under = split ?? low
  const bass = under - 1 - ((under - 1 - (slash ?? root) + 120) % 12)
  const shown = (split !== null || slash !== undefined || step === 'roots') && bass >= bottom
  return { hand, bass: shown ? bass : null }
}

/** Hear it's velocities: an accent from COMPING.accentFrom, any other hit between a ghost and an
 *  accent, and the left hand's root. */
const HEAR_VELOCITY = { accent: 0.85, hit: 0.55, bass: 0.7 }

/**
 * Comp's Hear it (P12-T4): the run played for you on the groove's chords part. Each span gets the
 * keys' chord at `step` (ghostChord), in the rhythm as the run scores it: each pattern onset
 * (laneOnsets: a pickup push in the count-in, none into the run's end) strikes the chord it
 * belongs to, the next one from a push, held as long as the pattern's hit; with no pattern, each
 * change, held to a 16th before the next. With two hands the root is struck on each change, held
 * the same; with one, a bass the keys show joins the chord. Groove ticks; every id starts `hear:`.
 */
export function hearEvents(
  g: Groove,
  step: CompStep,
  rhythm: Rhythm | null,
  split: number | null,
  low: number,
  bottom: number,
): Extract<GrooveEvent, { kind: 'on' | 'off' }>[] {
  const spans = runSpans(g)
  const shape = stepShape(g, step)
  const voicings = runVoicings({ ...g, shape }, low)
  const chords = spans.map((s, i) => {
    const c = ghostChord(voicings[i]!, s.tones[0]!, s.bass, step, shape, split, low, bottom)
    return split === null && c.bass !== null ? { hand: [c.bass, ...c.hand], bass: null } : c
  })
  const end = spans.at(-1)!.end
  const sixteenth = PPQ / STEPS_PER_BEAT
  const events: Extract<GrooveEvent, { kind: 'on' | 'off' }>[] = []
  const strike = (id: string, notes: readonly number[], on: number, off: number, v: number) =>
    notes.forEach((note, n) => {
      const key = `hear:${id}:${n}`
      events.push(
        { tick: on, kind: 'on', part: 'chords', id: key, note, velocity: v },
        { tick: Math.min(off, end), kind: 'off', part: 'chords', id: key, note },
      )
    })
  spans.forEach((s, i) => {
    const { hand, bass } = chords[i]!
    if (bass !== null) strike(`bass:${i}`, [bass], s.start, s.end - sixteenth, HEAR_VELOCITY.bass)
    if (!rhythm) strike(`${i}`, hand, s.start, s.end - sixteenth, HEAR_VELOCITY.accent)
  })
  if (rhythm) {
    const pattern = rhythmPattern(rhythm, g.swing, g.swingUnit)
    for (const o of laneOnsets(pattern, -Infinity, Infinity, end, true)) {
      const at = ((o.tick % pattern.length) + pattern.length) % pattern.length
      const hit = rhythm.hits[pattern.onsets.findIndex((x) => x.tick === at)]!
      // the span it's for: the next one from a push ahead of its change, as scoreComping's spanAt
      const i = spans.findIndex((s) => o.tick + COMPING.pushTicks < s.end)
      const v = o.accent ? HEAR_VELOCITY.accent : HEAR_VELOCITY.hit
      strike(`${o.tick}`, chords[i]!.hand, o.tick, o.tick + hit.length * sixteenth, v)
    }
  }
  // offs first at a tick, as barEvents sorts them: a chord struck again ends before it sounds
  return events.sort(
    (a, b) => a.tick - b.tick || (a.kind === 'off' ? -1 : b.kind === 'off' ? 1 : 0),
  )
}

/**
 * A span's shell as pitch classes: its bass (a slash chord's own, else the root), 3rd and 7th
 * (a diminished 7th's ♭♭7); a chord with no 7th, its bass and triad.
 */
export function shellOf(s: ChordSpan): number[] {
  const root = s.tones[0]!
  const iv = (t: number) => (t - root + 12) % 12
  const has = (...ivs: number[]) => s.tones.find((t) => ivs.includes(iv(t)))
  const seventh = seventhOf(s.tones)
  const shell =
    seventh === undefined
      ? [bassOf(s), ...s.tones.slice(0, 3)]
      : [bassOf(s), (has(3, 4) ?? has(2, 5))!, seventh]
  return [...new Set(shell)]
}

/**
 * Whether the keys down (`held`, MIDI notes) play span `s` at `step`. Roots: its bass anywhere,
 * below the split with two hands (`split`). Shells: every tone of its shell, the bass below the
 * split with two. Voicing (and In time): what a run scores right (analysis/comping.ts), the
 * chord's needed tones and a jazz shape's own, the root in the left hand with two.
 */
export function stepPlayed(
  step: CompStep,
  s: ChordSpan,
  held: readonly number[],
  split: number | null,
): boolean {
  const left = split === null ? held : held.filter((n) => n < split)
  const right = split === null ? held : held.filter((n) => n >= split)
  const has = (notes: readonly number[], t: number) => notes.some((n) => n % 12 === t)
  const bassOk = has(left, bassOf(s))
  if (step === 'roots') return bassOk
  if (step === 'shells') return bassOk && shellOf(s).every((t) => has(held, t))
  const two = split !== null
  const ok = checkVoicing(
    right,
    s.tones,
    two ? undefined : s.bass,
    s.shape && shapeNeeds(s.shape, two),
  ).ok
  return ok && (!s.shape || shapeOk(right, s.shape, two)) && (!two || bassOk)
}

const STEP_NEXT: Record<CompStep, string> = {
  roots: '',
  shells: 'shells, the root with its 3rd and 7th',
  voicing: 'the full voicing',
  time: 'in time, on the tempo ramp',
}

/**
 * A waiting step's end: the chords played before the backing had to wait, counted, and one
 * suggestion: with no wait, the next step (which the ladder moves to); else the chord it waited
 * on most and what to play there. `waits`: whether it waited on each span.
 */
export function ladderResult(
  step: CompStep,
  waits: readonly boolean[],
  spans: readonly ChordSpan[],
  symbols: readonly string[],
  names: readonly string[],
  shape: Groove['shape'],
): { count: string; text: string; next: CompStep | null } {
  const n = spans.length
  const waited = waits.filter(Boolean).length
  if (waited === 0) {
    const next = nextStep(step, shape)
    return {
      count: `All ${n} chords, no waiting.`,
      text: next ? `Next step: ${STEP_NEXT[next]}.` : '',
      next,
    }
  }
  // the chord waited on most, by symbol: the first of a tie
  const by = new Map<string, number>()
  waits.forEach((w, i) => w && by.set(symbols[i]!, (by.get(symbols[i]!) ?? 0) + 1))
  const most = [...by].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
  const s = spans[symbols.indexOf(most)]!
  const say = (pcs: readonly number[]) => list(pcs.map((p) => names[p]!))
  const what =
    step === 'roots'
      ? `play its root, ${names[bassOf(s)]}, on the change`
      : step === 'shells'
        ? `play its shell, ${say(shellOf(s))}, on the change`
        : `play it with ${say(s.shape ? shapeNeeds(s.shape) : requiredTones(s.tones))} on the change`
  return {
    count: `${n - waited} of ${n} chords with no wait.`,
    text: `The backing waited most on ${most}: ${what}.`,
    next: null,
  }
}

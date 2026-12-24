// Extended take analysis (P4-T1): what a solo did, read from a take and the groove's harmony.
// The soloing exercises (P4-T2) pick the one measure each asks for out of `analyzeSolo`, so they
// and the Takes card never count the same thing two ways. Pure: no DOM, no Tone, no React.
//
// Time is groove ticks as heard (calibration applied, the count-in's negative ticks kept), the
// same clock `noteMarks` uses, so "on beat 1" means the same here as on the roll.
//
// shortcut: the take stores neither the pedal's glide nor which keys were the split's left hand, so a
// Glide-hold pedal glide isn't seen (only legato key overlap is) and every note counts, left hand
// included; store both in the take if the numbers read wrong for split playing.

import type { Chart } from '../grooves/chart.ts'
import { harmonyAt, stepIndexAt, PPQ } from '../grooves/groove.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { heardTones, pc } from '../music/harmony.ts'
import { blueNote, heard, noteMarks, STRONG_BEAT_WINDOW, type NoteMark } from './stats.ts'
import { tickAt, type Take } from './take.ts'

/** The analysis's thresholds (starting values, tuned with real takes like SUGGEST's). */
export const SOLO = {
  /** All keys up for at least this many beats ends a phrase. */
  phraseRestBeats: 1,
  /**
   * A press this soon after the last one is a chord, not a legato step, and a press must come
   * later than this to glide: ms.
   */
  chordMs: 40,
  /**
   * A bend up counts for a note that sounds this long under it, so it got there: ms.
   * shortcut: the default bend time; read the learner's own if one set slower counts too soon.
   */
  bendMs: 100,
  /** A change's landing note starts from STRONG_BEAT_WINDOW before it to this many beats after. */
  landBeats: 1,
  /** A bar needs this many different 16th slots played to carry a rhythm. */
  motifMinOnsets: 3,
  /** Overlap (shared 16th slots over all slots played) at which two bars share a rhythm. */
  motifSimilarity: 0.75,
}

export type Contour = 'rising' | 'falling' | 'arch' | 'valley' | 'flat'

/** One note as the exercises count it: the roll's flags plus where it sits in phrase and bar. */
export interface SoloNote extends NoteMark {
  /** Start and end in groove ticks as heard. */
  tick: number
  endTick: number
  /** From the groove's first bar; a press up to STRONG_BEAT_WINDOW before a bar line is in it. */
  bar: number
  /** Index into `phrases`. */
  phrase: number
  /** Pressed while any earlier key (a drone too) was still down: a legato glide on the mono sound. */
  glide: boolean
  /** Bent all the way up (a semitone or a scale step) while it sounded, and held there. */
  bent: boolean
  /**
   * The blue note (the tonic's flat fifth): a landing when on beat 1 or 3, the last note of its
   * phrase, or held for a beat or more; otherwise a passing tone. null for every other pitch.
   */
  blue: 'passing' | 'landing' | null
}

export interface Phrase {
  /** Indexes into `notes`, first to last. */
  first: number
  last: number
  count: number
  startTick: number
  endTick: number
  /** From the first press to the last release. */
  beats: number
  /** Silence since the phrase before it ended, in beats; null for the first phrase. */
  gapBeats: number | null
  contour: Contour
  glides: number
}

/** What was struck at a chord change: the first note from just before it to a beat after. */
export interface ChangeLanding {
  /** Groove tick of the change. */
  tick: number
  /** Index into `notes`; null when nothing was struck. */
  note: number | null
  chordTone: boolean
  /**
   * Position of the note in the new chord's tone list (0 root, 1 third, 2 fifth, 3 seventh, then
   * extensions), or −1. A sus chord has no third at 1; no groove uses one yet.
   */
  toneIndex: number
}

export interface SoloAnalysis {
  notes: SoloNote[]
  phrases: Phrase[]
  /** Landings on 1 and 3, as takeStats counts them; null without the groove. */
  strongBeats: { notes: number; chordTones: number } | null
  /** One entry per chord change from tick 0 to the take's end; empty without the groove. */
  changes: ChangeLanding[]
  /** Notes started per bar, from bar 0 to the take's last bar. */
  density: { perBar: number[]; peak: number; mean: number }
  /** Semitones between the lowest and highest note; null with no notes. */
  range: { lowest: number; highest: number; span: number } | null
  /**
   * Bars whose onset pattern (16th slots, pitches ignored) another bar repeats, over the bars
   * with a pattern; `pattern` is the slots of the most repeated one.
   */
  motif: { bars: number; repeated: number; share: number | null; pattern: number[] | null }
  glides: number
  /** Bends: a gesture is leaving 0 until the bend is back at 0. */
  bends: { count: number; maxSemitones: number }
  blue: { count: number; passing: number; landing: number }
}

function contourOf(pitches: number[]): Contour {
  const hi = Math.max(...pitches)
  const lo = Math.min(...pitches)
  const first = pitches[0]!
  const last = pitches.at(-1)!
  if (hi - lo <= 2) return 'flat'
  if (Math.abs(last - first) >= (hi - lo) / 2) return last > first ? 'rising' : 'falling'
  const ends = (first + last) / 2
  return hi - ends >= ends - lo ? 'arch' : 'valley'
}

/** Slots (0..15) of a bar's 16ths that a note starts nearest to. */
const slotOf = (note: SoloNote) => {
  const slot = Math.round((note.tick - note.bar * BAR_TICKS) / (PPQ / 4))
  return ((slot % 16) + 16) % 16
}

// shortcut: bar-aligned, so a rhythm that slides across bar lines isn't seen; compare onsets
// relative to each phrase's start if the rhythm-motif exercise needs it.
function motifOf(notes: SoloNote[]): SoloAnalysis['motif'] {
  const byBar = new Map<number, Set<number>>()
  for (const n of notes.filter((n) => n.bar >= 0))
    byBar.set(n.bar, (byBar.get(n.bar) ?? new Set()).add(slotOf(n)))
  const patterns = [...byBar.values()].filter((s) => s.size >= SOLO.motifMinOnsets)
  const twins = patterns.map(
    (p, i) =>
      patterns.filter((q, j) => {
        if (i === j) return false
        const shared = [...p].filter((s) => q.has(s)).length
        return shared / (p.size + q.size - shared) >= SOLO.motifSimilarity
      }).length,
  )
  const best = Math.max(0, ...twins)
  return {
    bars: patterns.length,
    repeated: twins.filter((t) => t > 0).length,
    share: patterns.length ? twins.filter((t) => t > 0).length / patterns.length : null,
    pattern: best > 0 ? [...patterns[twins.indexOf(best)]!].sort((a, b) => a - b) : null,
  }
}

/**
 * The take's solo analysis. `groove` is the take's groove in the take's key, or null when the
 * app no longer has it (then there are no chord landings, and nothing is on a strong beat).
 */
export function analyzeSolo(take: Take, groove: Chart | null): SoloAnalysis {
  const marks = noteMarks(take, groove)
  const at = (ms: number) => tickAt(take, heard(take, ms))
  const restTicks = SOLO.phraseRestBeats * PPQ

  // Phrases: a rest is the time with every key up, so a held key carries over a short press.
  const phraseOf: number[] = []
  const spans: { first: number; last: number }[] = []
  let lastUp = -Infinity
  marks.forEach((m, i) => {
    if (i === 0 || at(m.note.start) - lastUp >= restTicks) spans.push({ first: i, last: i })
    else spans.at(-1)!.last = i
    phraseOf.push(spans.length - 1)
    lastUp = Math.max(lastUp, at(m.note.end))
  })

  // full bends up: each from reaching the bend amount until it's let back
  const ups: { start: number; end: number }[] = []
  let up = false
  for (const e of take.events) {
    if (e.kind !== 'bend') continue
    const full = e.semitones >= 1
    if (full && !up) ups.push({ start: e.at, end: take.lengthMs })
    if (!full && up) ups.at(-1)!.end = e.at
    up = full
  }

  const notes: SoloNote[] = marks.map((m, i) => {
    const tick = at(m.note.start)
    const prev = i > 0 ? marks[i - 1]!.note : null
    const endTick = at(m.note.end)
    const blue = pc(m.note.note) === blueNote(take.tonic)
    // Beat 1 or 3 from the tick alone, so a take whose groove is gone still reads right.
    const beat = Math.round(tick / PPQ)
    const onBeat = beat >= 0 && beat % 2 === 0 && Math.abs(tick - beat * PPQ) <= STRONG_BEAT_WINDOW
    const landing = onBeat || spans[phraseOf[i]!]!.last === i || endTick - tick >= PPQ
    return {
      ...m,
      tick,
      endTick,
      bar: Math.floor((tick + STRONG_BEAT_WINDOW) / BAR_TICKS),
      phrase: phraseOf[i]!,
      glide:
        prev !== null &&
        m.note.start - prev.start >= SOLO.chordMs &&
        marks.slice(0, i).some((p) => p.note.end > m.note.start),
      // begun with the note or after it: one already up is where the note starts, not a bend into it
      bent: ups.some(
        (b) =>
          b.start > m.note.start - SOLO.chordMs &&
          Math.min(b.end, m.note.end) - Math.max(b.start, m.note.start) >= SOLO.bendMs,
      ),
      blue: blue ? (landing ? 'landing' : 'passing') : null,
    }
  })

  const phrases: Phrase[] = []
  for (const { first, last } of spans) {
    const inPhrase = notes.slice(first, last + 1)
    const startTick = notes[first]!.tick
    const endTick = Math.max(...inPhrase.map((n) => n.endTick))
    phrases.push({
      first,
      last,
      count: inPhrase.length,
      startTick,
      endTick,
      beats: (endTick - startTick) / PPQ,
      gapBeats: phrases.length ? (startTick - phrases.at(-1)!.endTick) / PPQ : null,
      contour: inPhrase.length < 2 ? 'flat' : contourOf(inPhrase.map((n) => n.note.note)),
      glides: inPhrase.filter((n) => n.glide).length,
    })
  }

  const endTick = at(take.lengthMs)
  const changes: ChangeLanding[] = []
  if (groove)
    // shortcut: a note can count for two changes when a chord lasts under a beat; none does yet.
    for (let t = 0, prev = -1; t < endTick; t += PPQ) {
      const idx = stepIndexAt(groove, t)
      if (idx === prev) continue
      prev = idx
      const n = notes.findIndex(
        (x) => x.tick >= t - STRONG_BEAT_WINDOW && x.tick <= t + SOLO.landBeats * PPQ,
      )
      const tones = heardTones(harmonyAt(groove, t))
      const toneIndex = n < 0 ? -1 : tones.indexOf(pc(notes[n]!.note.note))
      changes.push({ tick: t, note: n < 0 ? null : n, chordTone: toneIndex >= 0, toneIndex })
    }

  const bars = Math.max(1, Math.ceil(endTick / BAR_TICKS), ...notes.map((n) => n.bar + 1))
  const perBar = Array.from({ length: bars }, () => 0)
  for (const n of notes) if (n.bar >= 0) perBar[n.bar]!++

  let bends = 0
  let maxBend = 0
  let bent = false
  for (const e of take.events) {
    if (e.kind !== 'bend') continue
    if (e.semitones !== 0 && !bent) bends++
    bent = e.semitones !== 0
    maxBend = Math.max(maxBend, Math.abs(e.semitones))
  }

  const pitches = notes.map((n) => n.note.note)
  return {
    notes,
    phrases,
    strongBeats: groove
      ? {
          notes: notes.filter((n) => n.strong).length,
          chordTones: notes.filter((n) => n.chordTone).length,
        }
      : null,
    changes,
    density: {
      perBar,
      peak: Math.max(...perBar),
      mean: perBar.reduce((a, b) => a + b, 0) / bars,
    },
    range: pitches.length
      ? {
          lowest: Math.min(...pitches),
          highest: Math.max(...pitches),
          span: Math.max(...pitches) - Math.min(...pitches),
        }
      : null,
    motif: motifOf(notes),
    glides: notes.filter((n) => n.glide).length,
    bends: { count: bends, maxSemitones: maxBend },
    blue: {
      count: notes.filter((n) => n.blue).length,
      passing: notes.filter((n) => n.blue === 'passing').length,
      landing: notes.filter((n) => n.blue === 'landing').length,
    },
  }
}

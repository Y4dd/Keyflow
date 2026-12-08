// Comping scoring (P3-T2): each chord span of a run scored for the chord, the timing, the voice
// leading, the rhythm (when a pattern is set) and the dynamics. Pure: no DOM, no Tone, no React.
// The run is a Take (take.ts), so its calibration offset applies as the Takes card's does
// (`heard`). Scored mid-way (P3-T11, live), a span's score is final once the take (as heard)
// reaches its end plus `settleMs`: until then a hit near the change may still group, hold or
// move on.
//
// Times: spans and pattern onsets are straight groove ticks (PPQ per beat, 0 = the first beat
// after any count-in, as tickAt gives them); offsets are reported in ms at the take's tempo.
//
// shortcut: the pedal isn't applied, so a voicing is the keys down, not what sounds; a chord held
// by the pedal with the hands lifted reads as nothing played. Apply it (createHeldNotes) if the
// learner comps with the pedal.

import { PPQ, type ProgressionStep } from '../grooves/groove.ts'
import { chordOf, pc } from '../music/harmony.ts'
import { heard } from './stats.ts'
import { takeNotes, tickAt, type Take } from './take.ts'

/** Starting values, to be tuned from real runs (the open question in phase-3-comping.md). */
export const COMPING = {
  /** A hit this close to an expected onset is on time, and matches it for the rhythm, ms. */
  toleranceMs: 40,
  /** Presses within this of a hit's first press are the same hit (a rolled chord), ms; see compHits. */
  chordWindowMs: 60,
  /** A key held from before a hit and released within this after it is legato overlap, ms. */
  legatoMs: 80,
  /** An onset up to this many ticks before a chord change belongs to the next chord (a push). */
  pushTicks: PPQ / 2,
  /** A voice moving more than this many semitones between voicings is a big leap. */
  bigLeap: 4,
  /**
   * Velocity (0..1) below which a hit is a ghost, and from which it is an accent.
   * shortcut: guesses, not measured on the YPT-380's velocity curve; tune from logged runs.
   */
  ghostBelow: 0.35,
  accentFrom: 0.75,
}

/** One chord of the run: groove ticks [start, end) and its pitch classes, root first. */
export interface ChordSpan {
  start: number
  end: number
  tones: number[]
  /** A slash chord's bass (G in F/G, P8-T4): played lowest, or by the left hand with two. */
  bass?: number
  /** A jazz shape the chord must be played in (P10-T5). */
  shape?: SpanShape
}

/**
 * A jazz shape a span must be played in (P10-T5), by pitch class: a shell (the root at the bottom,
 * its 3rd and 7th) or rootless (3rd, 5th, 7th and 9th, from the 3rd, A, or the 7th, B). A dominant's
 * rootless shape may take its 13th in the 5th's place (3-13-7-9, 7-9-3-13), as jazz pianists voice it.
 */
export interface SpanShape {
  kind: 'shell' | 'rootless'
  root: number
  third: number
  fifth: number
  seventh: number
  ninth: number
  /** A dominant's 13th, which may stand in for its 5th in a rootless shape. */
  thirteenth?: number
}

/**
 * Whether a voicing is its span's shape: exactly the shape's keys (doublings allowed), its lowest
 * the root (a shell) or the 3rd or 7th (rootless). With two hands the root is the left hand's, so a
 * shell's right hand is its 3rd and 7th, the root over them allowed.
 */
export function shapeOk(voicing: readonly number[], s: SpanShape, leftBass = false): boolean {
  if (!voicing.length) return false
  const played = new Set(voicing.map(pc))
  const low = pc(Math.min(...voicing))
  const want =
    s.kind === 'rootless'
      ? [
          s.third,
          s.thirteenth !== undefined && played.has(s.thirteenth) ? s.thirteenth : s.fifth,
          s.seventh,
          s.ninth,
        ]
      : leftBass
        ? [s.third, s.seventh]
        : [s.root, s.third, s.seventh]
  const same =
    want.every((p) => played.has(p)) &&
    [...played].every((p) => want.includes(p) || (leftBass && s.kind === 'shell' && p === s.root))
  if (!same) return false
  if (s.kind === 'rootless') return low === s.third || low === s.seventh
  return leftBass || low === s.root
}

/**
 * The tones a shaped span must have for its chord, before its shape is checked: the 3rd and 7th,
 * and a shell's root with one hand. A half-diminished shell has no ♭5, so requiredTones won't do.
 */
export const shapeNeeds = (s: SpanShape, leftBass = false): number[] =>
  s.kind === 'shell' && !leftBass ? [s.root, s.third, s.seventh] : [s.third, s.seventh]

/** The note a span wants in the bass: a slash chord's own, else its root. */
export const bassOf = (s: ChordSpan): number => s.bass ?? s.tones[0]!

/** An expected hit of a rhythm pattern: straight ticks from the pattern's start. */
export interface Onset {
  tick: number
  accent: boolean
}

/**
 * A rhythm pattern (P3-T5 supplies them): onsets in [0, length) ticks, length > 0, looping from
 * groove tick 0 (so a pickup push into the first bar counts when there is a count-in). An onset within
 * COMPING.pushTicks before a chord change is a push and expects the next chord; one that close to
 * the run's end has no next chord and is dropped.
 * shortcut: a pattern can't restrike the old chord that close to a change; add a flag on Onset
 * if a pattern needs one.
 */
export interface RhythmPattern {
  length: number
  onsets: Onset[]
}

/** One hit: the presses compHits groups (a rolled chord, or a note added to a held one). */
export interface CompHit {
  /** Keys down at the hit, lowest first: those struck in it and those still held from before. */
  voicing: number[]
  /** Groove ticks of its first press, as heard (after the calibration offset). */
  tick: number
  /** The loudest press in it, 0..1. */
  velocity: number
}

export type Verdict = 'early' | 'onTime' | 'late'

export interface SpanScore {
  /** The hits that belong to this span, in time order. */
  hits: CompHit[]
  /**
   * Every hit's voicing against the chord: ok when each has the required tones (and, with a jazz
   * shape, is that shape); null if no hit. `shape`: some hit had every tone but not the shape.
   */
  chord: { ok: boolean; missing: number[]; extra: number[]; shape?: SpanShape } | null
  /**
   * The first hit against the nearest expected onset (the span's start without a pattern). With a
   * pattern, the first hit that matched an onset, if any: a hit off the pattern, such as one on the
   * change in place of a push, is the rhythm's to report, not a late chord.
   */
  timing: { offsetMs: number; verdict: Verdict } | null
  /** From the previous span's last voicing to this span's first; null when either has no hit. */
  leap: { semitones: number; big: boolean } | null
  /**
   * With a pattern: its onsets in this span, how many a hit matched, hits matching none, and the
   * onsets no hit matched, each with how far off the nearest unmatched hit within a 16th of it
   * was (a hit just outside the tolerance), or null if none was that near.
   */
  rhythm: {
    expected: number
    matched: number
    extra: number
    missed: { tick: number; offsetMs: number | null }[]
  } | null
  /** Hits at accent and ghost velocity; with a pattern, matched hits whose accent is wrong. */
  dynamics: { accents: number; ghosts: number; wrongAccents: number | null }
}

/** The progression looped from tick 0 until `end` ticks, as spans. Each step needs beats > 0. */
export function spansOf(
  progression: readonly ProgressionStep[],
  tonic: number,
  end: number,
): ChordSpan[] {
  const spans: ChordSpan[] = []
  for (let t = 0, i = 0; t < end; i = (i + 1) % progression.length) {
    const step = progression[i]!
    const { tones, bass } = chordOf(step.rn, tonic)
    spans.push({ start: t, end: t + step.beats * PPQ, tones, ...(bass !== undefined && { bass }) })
    t += step.beats * PPQ
  }
  return spans
}

/**
 * The tones a voicing must have: all of a triad's; of a chord with a minor or major 7th, only
 * the 3rd (a sus chord's 4th or 2nd), the 7th and an altered 5th, so a rootless voicing, guide
 * tones, and an m7 voicing over an m9 chord all pass (soul voicings drop the root and the 9th).
 */
export function requiredTones(tones: readonly number[]): number[] {
  const iv = (t: number) => pc(t - tones[0]!)
  if (!tones.some((t) => iv(t) === 10 || iv(t) === 11)) return [...tones]
  const third =
    tones.find((t) => iv(t) === 3 || iv(t) === 4) ?? tones.find((t) => iv(t) === 5 || iv(t) === 2)
  return tones.filter((t) => t === third || [6, 8, 10, 11].includes(iv(t)))
}

/**
 * A voicing (MIDI notes) against a chord. Extra tones (a 9th, say) don't fail it. Over a slash
 * chord's `bass` (P8-T4) the voicing needs it as its lowest note, else it counts as missing.
 */
export function checkVoicing(
  voicing: readonly number[],
  tones: readonly number[],
  bass?: number,
  /** In place of requiredTones: a jazz shape's own (shapeNeeds). */
  required: readonly number[] = requiredTones(tones),
) {
  const played = new Set(voicing.map(pc))
  const missing = required.filter((t) => !played.has(t))
  if (bass !== undefined && (!voicing.length || pc(Math.min(...voicing)) !== bass))
    missing.unshift(bass)
  const extra = [...played].filter((p) => !tones.includes(p) && p !== bass).sort((a, b) => a - b)
  return { ok: voicing.length > 0 && missing.length === 0, missing, extra }
}

/**
 * Semitones each voice moves: voice by voice, low to high, between voicings of the same size;
 * otherwise each note of the larger to the nearest of the smaller (a voice added or dropped
 * comes from its neighbour). Both sorted low to high.
 */
export function moves(a: readonly number[], b: readonly number[]): number[] {
  if (a.length === b.length) return a.map((n, i) => Math.abs(n - b[i]!))
  const [more, fewer] = a.length > b.length ? [a, b] : [b, a]
  return more.map((n) => Math.min(...fewer.map((m) => Math.abs(n - m))))
}

/** A pattern's onsets, looping from groove tick 0, in groove ticks [from, to), in order. */
export function patternOnsets(pattern: RhythmPattern, from: number, to: number): Onset[] {
  const out: Onset[] = []
  const first = Math.floor(from / pattern.length) * pattern.length
  for (let base = first; base < to; base += pattern.length)
    for (const o of pattern.onsets) {
      const tick = base + o.tick
      if (tick >= from && tick < to) out.push({ tick, accent: o.accent })
    }
  return out
}

const sixteenthMs = (bpm: number) => 15_000 / bpm

/**
 * How long after a hit's first press a press can still join it, plus the legato window: a live
 * score is final this long (as heard) past a span's end.
 */
export const settleMs = (bpm: number) =>
  Math.max(COMPING.chordWindowMs, sixteenthMs(bpm)) + COMPING.legatoMs

/**
 * The take's hits, in time order. A press joins the hit before it within COMPING.chordWindowMs
 * of its first press (a rolled chord), or within a 16th while every key of that hit is still
 * down (a note added to a held chord strikes nothing again, so it isn't a hit of its own).
 */
export function compHits(take: Take): CompHit[] {
  const notes = takeNotes(take)
  const groups: (typeof notes)[] = []
  for (const n of notes) {
    const g = groups.at(-1)
    const since = g ? n.start - g[0]!.start : Infinity
    if (
      since <= COMPING.chordWindowMs ||
      // "still down" as `held` means it: not a key lifted within the legato window (a change)
      (since < sixteenthMs(take.bpm) &&
        g!.every((m) => m.end > n.start + COMPING.legatoMs || m.end >= take.lengthMs))
    )
      g!.push(n)
    else groups.push([n])
  }
  return groups.map((g) => {
    const first = g[0]!.start
    const last = g.at(-1)!.start
    // shortcut: O(notes²) over a run; index by time if runs grow past a few thousand notes.
    const held = notes.filter(
      (n) =>
        n.start < first &&
        // still down (in a live prefix the key has no release yet and ends with the take)
        (n.end > last + COMPING.legatoMs || n.end >= take.lengthMs),
    )
    return {
      voicing: [...new Set([...g, ...held].map((n) => n.note))].sort((a, b) => a - b),
      tick: tickAt(take, heard(take, first)),
      velocity: Math.max(...g.map((n) => n.velocity)),
    }
  })
}

/** Two hands (P3-T7): the take without the keys below `splitNote`, so the bass is no voice. */
export const rightHand = (take: Take, splitNote: number): Take => ({
  ...take,
  events: take.events.filter(
    (e) => (e.kind !== 'noteOn' && e.kind !== 'noteOff') || e.note >= splitNote,
  ),
})

/** The left hand's note for a span: the chord's root or not, and when against the change. */
export interface BassScore {
  ok: boolean
  note: number
  timing: { offsetMs: number; verdict: Verdict }
}

/**
 * Two hands (P3-T7): each span's bass, the key below `splitNote` struck nearest its change (a
 * root up to COMPING.pushTicks plus the tolerance from it before any other note), else null. A press within the tolerance before a change is the new chord's; up to COMPING.pushTicks
 * plus the tolerance before it, it is the new chord's only if it is that root and not the old
 * one (early, as a pushed chord is). Any other left-hand notes are free, so a bassline of your
 * own costs nothing as long as each change lands its root.
 * shortcut: the bass is timed against the change, so a bass pushed with a rhythm pattern's push
 * reads early; match it to the pattern's onsets too if logged runs show pushed bass notes.
 */
export function scoreBass(
  take: Take,
  spans: readonly ChordSpan[],
  splitNote: number,
): (BassScore | null)[] {
  const msPerTick = 60_000 / (take.bpm * PPQ)
  const tolTicks = COMPING.toleranceMs / msPerTick
  const own = spans.map((): { note: number; tick: number }[] => [])
  for (const n of takeNotes(take)) {
    if (n.note >= splitNote) continue
    const tick = tickAt(take, heard(take, n.start))
    const root = (i: number) => spans[i] !== undefined && bassOf(spans[i]) === pc(n.note)
    // the span it falls in, the tolerance before each change counting as the next
    let i = spans.findIndex((s) => tick < s.end - tolTicks)
    if (i === -1) continue
    const ahead = (j: number) => spans[j]!.start - tick <= COMPING.pushTicks + tolTicks
    if (tick < spans[i]!.start - tolTicks) {
      if (!(ahead(i) && root(i))) continue // only before the first chord: a push into it
    } else if (
      i + 1 < spans.length &&
      ahead(i + 1) &&
      root(i + 1) &&
      // the same bass under both (I–♭VII/1): early for the next once this one has its note
      (!root(i) || own[i]!.length > 0)
    )
      i++
    own[i]!.push({ note: n.note, tick })
  }
  return spans.map((s, i) => {
    if (!own[i]!.length) return null
    // a root near the change before any other note: a pushed root and a quick 5th after it
    const roots = own[i]!.filter(
      (o) => pc(o.note) === bassOf(s) && Math.abs(o.tick - s.start) <= COMPING.pushTicks + tolTicks,
    )
    const p = (roots.length ? roots : own[i]!).reduce((a, b) =>
      Math.abs(b.tick - s.start) < Math.abs(a.tick - s.start) ? b : a,
    )
    const offsetMs = (p.tick - s.start) * msPerTick
    return {
      ok: pc(p.note) === bassOf(s),
      note: p.note,
      timing: { offsetMs, verdict: verdictOf(offsetMs) },
    }
  })
}

const verdictOf = (offsetMs: number): Verdict =>
  offsetMs < -COMPING.toleranceMs ? 'early' : offsetMs > COMPING.toleranceMs ? 'late' : 'onTime'

/**
 * Scores each span of a run. `spans` are in order and contiguous; hits outside them are ignored.
 * With `leftBass` (two hands), a slash chord's bass is the left hand's (scoreBass), not the voicing's.
 */
export function scoreComping(
  take: Take,
  spans: readonly ChordSpan[],
  pattern: RhythmPattern | null = null,
  leftBass = false,
): SpanScore[] {
  const bassIn = (s: ChordSpan) => (leftBass ? undefined : s.bass)
  const check = (v: readonly number[], s: ChordSpan) =>
    checkVoicing(v, s.tones, bassIn(s), s.shape && shapeNeeds(s.shape, leftBass))
  const msPerTick = 60_000 / (take.bpm * PPQ)
  const tolTicks = COMPING.toleranceMs / msPerTick
  const hits = compHits(take)
  const runEnd = spans.at(-1)?.end ?? 0
  const takeStart = tickAt(take, 0) // before the first bar only with a count-in

  /** The span a tick falls in, or the next one if it is a push (`forward`); -1 for none. */
  const spanAt = (
    tick: number,
    window: number,
    forward: (cur: number, next: number) => boolean,
  ) => {
    let next = spans.findIndex((s) => s.start > tick)
    if (next === -1) next = spans.length
    const cur = next > 0 && tick < spans[next - 1]!.end ? next - 1 : -1
    if (next < spans.length && spans[next]!.start - tick <= window && forward(cur, next))
      return next
    return cur
  }

  const onsets: (Onset & { span: number })[] = []
  // a push into the run's end has no next chord: dropped
  if (pattern)
    for (const o of patternOnsets(pattern, takeStart, runEnd - COMPING.pushTicks)) {
      const span = spanAt(o.tick, COMPING.pushTicks, () => true)
      if (span >= 0) onsets.push({ ...o, span })
    }

  // Each onset takes the nearest hit within the tolerance; a matched hit goes with its onset.
  const matchOf = new Map<CompHit, Onset & { span: number }>()
  for (const o of onsets) {
    let best: CompHit | null = null
    for (const h of hits)
      if (
        !matchOf.has(h) &&
        Math.abs(h.tick - o.tick) <= tolTicks &&
        (!best || Math.abs(h.tick - o.tick) < Math.abs(best.tick - o.tick))
      )
        best = h
    if (best) matchOf.set(best, o)
  }

  const loose = hits.filter((h) => !matchOf.has(h))

  const bySpan = spans.map((): CompHit[] => [])
  for (const h of hits) {
    const okIn = (i: number) => i >= 0 && check(h.voicing, spans[i]!).ok
    // A slash chord whose triad also fits the old chord (F/G after Dm7) is a push when its bass is
    // lowest and new, or with two hands (the bass unseen here) once the old chord was struck.
    const slashPush = (cur: number, next: number) => {
      const b = spans[next]!.bass
      if (b === undefined || cur < 0) return false
      return leftBass
        ? bySpan[cur]!.length > 0
        : pc(h.voicing[0]!) === b && !spans[cur]!.tones.includes(b)
    }
    // Near a change, a hit within the tolerance of it belongs to the new chord (right or wrong);
    // further ahead, it moves on only as a push: fitting the next chord and not the old one.
    const span =
      matchOf.get(h)?.span ??
      spanAt(h.tick, COMPING.pushTicks + tolTicks, (cur, next) => {
        const [c, n] = [okIn(cur), okIn(next)]
        return spans[next]!.start - h.tick <= tolTicks || (n && (!c || slashPush(cur, next)))
      })
    // A push into the run's end (the loop's next chord) has no span, like its onset.
    const last = spans.length - 1
    if (span === last && !matchOf.has(h) && runEnd - h.tick <= COMPING.pushTicks + tolTicks)
      if (!okIn(last)) continue
    if (span >= 0) bySpan[span]!.push(h)
  }

  return spans.map((s, i) => {
    const own = bySpan[i]!
    const first = own[0]
    const timed = own.find((h) => matchOf.has(h)) ?? first
    const mine = onsets.filter((o) => o.span === i)
    const expected = mine.map((o) => o.tick)
    const checks = own.map((h) => check(h.voicing, s))
    // the shape counts for the chord, not for which span a hit belongs to (okIn): a pushed hit
    // in the wrong shape still belongs to the chord it was for
    const misshapen = s.shape
      ? own.some((h, k) => checks[k]!.ok && !shapeOk(h.voicing, s.shape!, leftBass))
      : false
    const union = (xs: number[][]) => [...new Set(xs.flat())].sort((a, b) => a - b)

    let timing: SpanScore['timing'] = null
    if (timed) {
      const targets = expected.length ? expected : [s.start]
      const near = targets.reduce((a, b) =>
        Math.abs(b - timed.tick) < Math.abs(a - timed.tick) ? b : a,
      )
      const offsetMs = (timed.tick - near) * msPerTick
      timing = { offsetMs, verdict: verdictOf(offsetMs) }
    }

    const prev = bySpan[i - 1]?.at(-1)
    // a slash bass, on either side (a pedal under both), is the bass's, not a voice that leaps
    // and a shell's root with one hand (P10-T5): the bass under its guide tones, moving by 4ths
    const basses = [spans[i - 1], s].map(
      (x) =>
        x && (bassIn(x) ?? (x.shape?.kind === 'shell' && !leftBass ? x.shape.root : undefined)),
    )
    const upper = (h: CompHit) =>
      h.voicing.length > 1 && basses.includes(pc(h.voicing[0]!)) ? h.voicing.slice(1) : h.voicing
    const steps = prev && first ? moves(upper(prev), upper(first)) : null
    const accent = (h: CompHit) => h.velocity >= COMPING.accentFrom
    const matched = own.filter((h) => matchOf.has(h))

    return {
      hits: own,
      chord: own.length
        ? {
            ok: checks.every((c) => c.ok) && !misshapen,
            missing: union(checks.map((c) => c.missing)),
            extra: union(checks.map((c) => c.extra)),
            ...(misshapen && { shape: s.shape }),
          }
        : null,
      timing,
      leap: steps && {
        semitones: steps.reduce((a, b) => a + b, 0),
        big: Math.max(...steps) > COMPING.bigLeap,
      },
      rhythm: pattern
        ? {
            expected: expected.length,
            matched: matched.length,
            extra: own.length - matched.length,
            missed: mine
              .filter((o) => !matched.some((h) => matchOf.get(h) === o))
              .map((o) => {
                const off = loose
                  .map((h) => h.tick - o.tick)
                  .filter((d) => Math.abs(d) <= PPQ / 4)
                  .sort((a, b) => Math.abs(a) - Math.abs(b))[0]
                return { tick: o.tick, offsetMs: off === undefined ? null : off * msPerTick }
              }),
          }
        : null,
      dynamics: {
        accents: own.filter(accent).length,
        ghosts: own.filter((h) => h.velocity < COMPING.ghostBelow).length,
        wrongAccents: pattern
          ? matched.filter((h) => accent(h) !== matchOf.get(h)!.accent).length
          : null,
      },
    }
  })
}

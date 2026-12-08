// The groove as a list of timed events, one bar at a time: what the player (src/audio/tone/
// groove.ts) sends to the drums, bass and chords. Pure, so the schedule is tested as data.
//
// Ticks are groove ticks (0 = the first beat of the groove, PPQ per beat), swung by stepTick.
// Every pattern loops on its own length and the bar index keeps counting up, so loop
// boundaries need no special case: a note that crosses one ends in the next bar's events.

import { chordOf, degreeSemitones, pc } from '../music/harmony.ts'
import { rootless } from '../music/voicing.ts'
import {
  BEATS_PER_BAR,
  harmonyAt,
  nextChangeAt,
  PPQ,
  stepIndexAt,
  stepTick,
  STEPS_PER_BEAT,
  type DrumVoice,
  type Groove,
  type Hit,
} from './groove.ts'
import { jazzHits, LOW_ROOT, styleHits, type StyleHit } from './styles.ts'
import { lineNotes } from './walk.ts'

export const BAR_TICKS = BEATS_PER_BAR * PPQ
const STEP_TICKS = PPQ / STEPS_PER_BEAT
const STEPS_PER_BAR = BEATS_PER_BAR * STEPS_PER_BEAT

export type PitchedPart = 'bass' | 'chords'

export type GrooveEvent =
  | { tick: number; kind: 'drum'; voice: DrumVoice; velocity: number }
  /** A count-in click; the first of the bar is accented. */
  | { tick: number; kind: 'click'; accent: boolean }
  /** `id` pairs an on with its off, so the player can end the pitch it started even if the key changed. */
  | { tick: number; kind: 'on'; part: PitchedPart; id: string; note: number; velocity: number }
  | { tick: number; kind: 'off'; part: PitchedPart; id: string; note: number }

// At one tick, offs go first: the mono bass must release a note before the next one starts,
// or a repeated pitch never re-attacks and a new one glides.
const ORDER: Record<GrooveEvent['kind'], number> = { off: 0, click: 1, drum: 1, on: 2 }

/** MIDI notes of a chord voicing (see Groove.chords.voicing), lowest at or above `register`. */
export function voicingNotes(
  root: number,
  tones: readonly number[],
  voicing: readonly number[],
  register: number,
): number[] {
  // Semitones above the root, rising: a 9th (pitch class 2) sits above the 7th, not below the 3rd.
  const above: number[] = []
  for (const t of tones) {
    let s = pc(t - root)
    while (above.length > 0 && s <= above.at(-1)!) s += 12
    above.push(s)
  }
  const offsets = voicing.map((i) => above[i % above.length]! + 12 * Math.floor(i / above.length))
  const lowest = register + pc(root + offsets[0]! - register)
  return offsets.map((o) => lowest + o - offsets[0]!)
}

/** MIDI note of a bass degree over a chord, its root at or above the register. */
export function bassNote(
  root: number,
  quality: string,
  degree: number,
  octave: number,
  register: number,
): number {
  return register + pc(root - register) + degreeSemitones(quality, degree) + 12 * octave
}

/** The rootless voicings the jazz comp plays, by progression and register (barEvents runs a bar at
 *  a time, on a new groove object each time the view asks). */
const rootlessCache = new Map<string, number[][] | null>()

/**
 * The jazz comp's voicing of each progression step (P10-T4): rootless A and B voiced around the
 * loop from the chords' register, or null for a chord with no 3rd (sus, power), which can't be
 * voiced so: the groove's own voicing plays then.
 */
function rootlessOf(groove: Groove): number[][] | null {
  const { progression, key, chords } = groove
  const id = `${key.tonic} ${chords.register} ${progression.map((s) => s.rn).join(' ')}`
  if (!rootlessCache.has(id)) {
    if (rootlessCache.size > 64) rootlessCache.clear() // a chart edited all evening
    let voiced: number[][] | null = null
    try {
      voiced = rootless(
        progression.map((s) => chordOf(s.rn, key.tonic)),
        chords.register,
        chords.register + 22,
      )
    } catch {
      // shortcut: one chord without a 3rd drops the whole loop to the groove's voicing; voice
      // around it when charts with sus chords want the jazz comp
    }
    rootlessCache.set(id, voiced)
  }
  return rootlessCache.get(id)!
}

/** The count-in bar's clicks, at negative ticks: the bar before the groove starts. */
export function countInEvents(): GrooveEvent[] {
  return Array.from({ length: BEATS_PER_BAR }, (_, beat) => ({
    tick: (beat - BEATS_PER_BAR) * PPQ,
    kind: 'click' as const,
    accent: beat === 0,
  }))
}

/**
 * Every event whose tick falls in groove bar `bar` (0-based, counting up past the groove's
 * length as it loops), sorted by tick, offs first at a tick.
 */
export function barEvents(groove: Groove, bar: number): GrooveEvent[] {
  const first = bar * STEPS_PER_BAR
  const end = first + STEPS_PER_BAR
  const tick = (step: number) => stepTick(step, groove.swing, groove.swingUnit)
  const inBar = (step: number) => step >= first && step < end
  const events: GrooveEvent[] = []

  for (const [voice, pattern] of Object.entries(groove.drums) as [DrumVoice, number[]][]) {
    if (pattern.length === 0) continue
    for (let s = first; s < end; s++) {
      const velocity = pattern[s % pattern.length]!
      if (velocity > 0) events.push({ tick: tick(s), kind: 'drum', voice, velocity })
    }
  }

  /** Ons starting in this bar and offs ending in it, for a looping pattern of pitched hits. */
  function pitched<H extends Hit>(
    part: PitchedPart,
    steps: number,
    hits: readonly H[],
    notesOf: (hit: H, step: number) => number[],
  ) {
    // Notes that started up to their own length before this bar can end in it.
    const longest = Math.max(0, ...hits.map((h) => h.length))
    const from = Math.max(0, first - longest)
    for (let s = from; s < end; s++) {
      hits.forEach((hit, i) => {
        if (hit.step !== s % steps) return
        const stop = s + hit.length
        if (!inBar(s) && !inBar(stop)) return
        notesOf(hit, s).forEach((note, n) => {
          const id = `${part}:${s}:${i}:${n}`
          if (inBar(s))
            events.push({ tick: tick(s), kind: 'on', part, id, note, velocity: hit.velocity })
          if (inBar(stop)) events.push({ tick: tick(stop), kind: 'off', part, id, note })
        })
      })
    }
  }

  // The harmony is read where the note starts, unswung.
  const chordAt = (step: number) => harmonyAt(groove, step * STEP_TICKS)
  const { bass, chords } = groove
  /** Whether no bass hit came before step `s` since its chord began. */
  const firstOfChord = (s: number) => {
    const t = s * STEP_TICKS
    const begins = nextChangeAt(groove, t) - groove.progression[stepIndexAt(groove, t)]!.beats * PPQ
    let k = 1
    const at = (step: number) => ((step % bass.steps) + bass.steps) % bass.steps
    while (k < bass.steps && !bass.notes.some((n) => n.step === at(s - k))) k++
    return (s - k) * STEP_TICKS < begins
  }
  // A walking or two-feel line (P10-T2): its notes end by the next bar line, as a style's do.
  // No notes is a muted part (you play bass), whatever the line.
  if (bass.line !== undefined) {
    if (bass.notes.length > 0)
      for (const b of [bar - 1, bar]) {
        if (b < 0) continue
        for (const n of lineNotes(groove, b)) {
          const id = `bass:${n.step}:line`
          const { note, velocity } = n
          if (inBar(n.step))
            events.push({ tick: tick(n.step), kind: 'on', part: 'bass', id, note, velocity })
          const stop = n.step + n.length
          if (inBar(stop)) events.push({ tick: tick(stop), kind: 'off', part: 'bass', id, note })
        }
      }
  } else
    pitched('bass', bass.steps, bass.notes, (n, s) => {
      const h = chordAt(s)
      // a slash chord's bass on its first hit, then the pattern's own degrees
      if (h.chordBass !== undefined && firstOfChord(s))
        return [bass.register + pc(h.chordBass - bass.register) + 12 * (n.octave ?? 0)]
      return [bassNote(h.chordRoot, h.chordQuality, n.degree, n.octave ?? 0, bass.register)]
    })
  const { style } = chords
  const jazz = style === 'jazz' ? rootlessOf(groove) : null
  const indexAt = (s: number) => stepIndexAt(groove, s * STEP_TICKS)
  const voiced = (s: number) => {
    if (jazz) return jazz[indexAt(s)]!
    const h = chordAt(s)
    return voicingNotes(h.chordRoot, h.chordTones, chords.voicing, chords.register)
  }
  /** Whether the chord changes at step s (a loop's first chord after its last). */
  const changes = (s: number) => indexAt(s) !== indexAt(s - 1)
  /** The jazz comp's hits over a span from step s to spanEnd in bar b (jazzHits' flags). */
  const jazzSpan = (s: number, spanEnd: number, b: number): StyleHit[] => {
    const barStart = b * STEPS_PER_BAR
    const barEnd = barStart + STEPS_PER_BAR
    // the last bar anticipated this one's chord when its chord's span there was half a bar or more
    // (the song's first bar had no last bar)
    const lastSpan = barStart - Math.max(barStart - STEPS_PER_BAR, chordStart(barStart - 1))
    const anticipated = barStart > 0 && s === barStart && changes(s) && lastSpan >= 8
    const anticipates = spanEnd === barEnd && changes(barEnd)
    const size = voiced(s).length
    return jazzHits(
      s - barStart,
      spanEnd - s,
      size,
      (changes(s) || s === 0) && !anticipated,
      anticipates,
    )
  }
  /** The step where the chord sounding at step s began. */
  function chordStart(s: number): number {
    const t = s * STEP_TICKS
    return Math.ceil(
      (nextChangeAt(groove, t) - groove.progression[indexAt(s)]!.beats * PPQ) / STEP_TICKS,
    )
  }
  if (style === undefined || style === 'stabs')
    pitched('chords', chords.steps, chords.hits, (_, s) => voiced(s))
  // No hits is a muted part (you play the chords), whatever the style.
  else if (chords.hits.length > 0)
    // A style's notes end by their span's end, so only this bar's and the last one's sound in it.
    for (const b of [bar - 1, bar]) {
      if (b < 0) continue
      const barEnd = (b + 1) * STEPS_PER_BAR
      for (let s = b * STEPS_PER_BAR; s < barEnd;) {
        // a chart's chord can change between 16ths (three to a bar): the span ends on the next one
        const spanEnd = Math.min(
          barEnd,
          Math.ceil(nextChangeAt(groove, s * STEP_TICKS) / STEP_TICKS),
        )
        const notes = voiced(s)
        const low = notes[0]! - (pc(notes[0]! - chordAt(s).chordRoot) || 12) // the root just below
        const hits =
          style === 'jazz'
            ? jazzSpan(s, spanEnd, b)
            : styleHits(style, s - b * STEPS_PER_BAR, spanEnd - s, notes.length)
        hits.forEach((hit, i) => {
          const at = s + hit.step
          const stop = at + hit.length
          const struck = hit.next ? voiced(spanEnd) : notes // an anticipation: the next bar's chord
          hit.notes.forEach((k, n) => {
            const note = k === LOW_ROOT ? low : struck[k]!
            const id = `chords:${at}:${i}:${n}`
            if (inBar(at))
              events.push({
                tick: tick(at),
                kind: 'on',
                part: 'chords',
                id,
                note,
                velocity: hit.velocity,
              })
            if (inBar(stop))
              events.push({ tick: tick(stop), kind: 'off', part: 'chords', id, note })
          })
        })
        s = spanEnd
      }
    }

  return events.sort((a, b) => a.tick - b.tick || ORDER[a.kind] - ORDER[b.kind])
}

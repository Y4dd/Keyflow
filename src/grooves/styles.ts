// Chord styles (P7-T9): how a groove's chords part plays each chord, as data. Funk stabs are the
// groove's own hits (the comping rhythms); the others turn one chord's span into hits on the 16th
// grid, which the schedule swings like every other part (`stepTick`). Pure: no Tone, no DOM.
//
// A span is one chord inside one bar: a bar line or a chord change starts a new one, so a pad or a
// held root never sounds over the next chord, and an arpeggio starts again on each.

import type { Hit } from './groove.ts'

export const CHORD_STYLES = [
  { id: 'stabs', name: 'Funk stabs' },
  { id: 'arp-up-8', name: 'Arpeggio up, 8ths' },
  { id: 'arp-up-16', name: 'Arpeggio up, 16ths' },
  { id: 'arp-updown-8', name: 'Arpeggio up and down, 8ths' },
  { id: 'arp-updown-16', name: 'Arpeggio up and down, 16ths' },
  { id: 'pad', name: 'Pad' },
  { id: 'broken', name: 'Broken (soul)' },
  { id: 'jazz', name: 'Jazz comp' }, // P10-T4: jazzHits, on rootless voicings
] as const

export type ChordStyleId = (typeof CHORD_STYLES)[number]['id']

/** The low root under the voicing (`StyleHit.notes`). */
export const LOW_ROOT = -1

export interface StyleHit extends Hit {
  /** Indexes into the chord's voicing notes, low to high, or LOW_ROOT. */
  notes: number[]
  /** The next bar's chord, struck ahead of its bar line (the jazz comp's anticipation). */
  next?: boolean
}

const ON_BEAT = 0.7
const OFF_BEAT = 0.55

/**
 * One chord's hits over a span of `length` steps starting at step `start` of the bar (so a hit on
 * a beat is accented), for a voicing of `size` notes. Steps are from the span's start, and every
 * hit ends by the span's end.
 */
export function styleHits(
  style: Exclude<ChordStyleId, 'stabs' | 'jazz'>,
  start: number,
  length: number,
  size: number,
): StyleHit[] {
  const hits: StyleHit[] = []
  const add = (step: number, len: number, velocity: number, notes: number[]) => {
    if (step < length) hits.push({ step, length: Math.min(len, length - step), velocity, notes })
  }
  const all = Array.from({ length: size }, (_, i) => i)
  if (style === 'pad') add(0, length, 0.55, all)
  else if (style === 'broken')
    // the root low on 1 and 3, held, then the rest of the chord on the "and" of each
    for (let s = 0; s < length; s += 8) {
      add(s, 8, 0.75, [LOW_ROOT])
      add(s + 2, 6, 0.6, all)
    }
  else {
    const every = style.endsWith('-8') ? 2 : 1
    // up and down without repeating the top or bottom note: 0 1 2 1, then again
    const order = style.startsWith('arp-updown') ? [...all, ...all.slice(1, -1).reverse()] : all
    for (let s = 0, i = 0; s < length; s += every, i++)
      add(s, every, (start + s) % 4 === 0 ? ON_BEAT : OFF_BEAT, [order[i % order.length]!])
  }
  return hits
}

/**
 * The jazz comp (P10-T4): short, sparse chords on the 8ths, which swing as the groove does. A chord
 * that starts a bar (`opens`) strikes on 1 and the "and" of 2, a dotted quarter then an 8th; a bar
 * that goes on with its chord, or whose chord came early, has the "and" of 2 and beat 4. When the
 * next bar brings a new chord (`anticipates`), the "and" of 4 strikes it, ahead of the bar line,
 * in place of beat 4. A chord that starts mid-bar strikes once, on its change. Steps are from the
 * span's start at bar step `start`, as styleHits'; every hit ends by the span's end.
 */
export function jazzHits(
  start: number,
  length: number,
  size: number,
  opens: boolean,
  anticipates: boolean,
): StyleHit[] {
  const all = Array.from({ length: size }, (_, i) => i)
  const hits: StyleHit[] = []
  const at = (barStep: number, len: number, velocity: number, next = false) => {
    const step = barStep - start
    if (step >= 0 && step < length)
      hits.push({
        step,
        length: Math.min(len, length - step),
        velocity,
        notes: all,
        ...(next && { next }),
      })
  }
  if (start > 0) {
    if (opens) at(start + (start % 2), 2, 0.55) // on the 8th at or after the change (three to a bar)
  } else {
    if (opens) at(0, 3, 0.55)
    at(6, 2, 0.5)
    if (!opens && !anticipates) at(12, 2, 0.45)
  }
  // only a span of half a bar or more anticipates, so a quick change keeps its own hit
  if (anticipates && length >= 8) at(14, 2, 0.55, true)
  return hits
}

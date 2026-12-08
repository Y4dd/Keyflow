// The chord model's answer as P9-T1's bars (P9-T4): each frame's best labels (cqt.ts's smoothTop)
// read on the grid's beats, as P9-T3 measured them. A beat's chords are the frame at its middle,
// up to three, one per root and third. A bar splits where the best one changes, and each part is
// read at the beat P9-T1's accuracy line reads. Bars keep the in-house bars' starts and repeats,
// since those come from the song's chroma. Pure: no DOM, no Tone, no React.

import { QUALITIES, type BarSuggestion, type ChordGuess } from './chords.ts'
import { chordOfLabel, MODEL_HOP, MODEL_RATE } from './cqt.ts'

/** Chords a part offers: the best, then two alternates. */
const OFFERED = 3

/** The model's qualities as QUALITIES names; mMaj7 isn't one, so it reads as its minor triad. */
const QUALITY: Record<string, string> = { '': 'M', mMaj7: 'm' }

/** A label as a chord guess, or null for the model's unknown and no-chord labels. */
export function guessOf(label: number, confidence: number): ChordGuess | null {
  const symbol = chordOfLabel(label)
  const m = symbol && /^([A-G]#?)(.*)$/.exec(symbol)
  if (!m) return null
  const root = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(m[1]!)
  return { root, quality: QUALITY[m[2]!] ?? m[2]!, confidence }
}

/** Root and third ("4 M"): the guesses a part offers differ in one or the other. */
const rootAndThird = ({ root, quality }: ChordGuess) => {
  const steps = QUALITIES[quality]!
  return `${root} ${steps.includes(4) ? 'M' : steps.includes(3) ? 'm' : 's'}`
}

export interface FrameTops {
  /** Each frame's `k` best labels, best first (frames × k). */
  labels: Int32Array
  /** Their probabilities. */
  probs: Float32Array
  k: number
}

/** The guesses at `t` s: the frame there, up to OFFERED of them, one per root and third. */
function guessesAt(tops: FrameTops, t: number): ChordGuess[] {
  const frames = tops.labels.length / tops.k
  const f = Math.min(frames - 1, Math.max(0, Math.round((t * MODEL_RATE) / MODEL_HOP)))
  const seen = new Set<string>()
  const out: ChordGuess[] = []
  for (let i = f * tops.k; i < (f + 1) * tops.k && out.length < OFFERED; i++) {
    const g = guessOf(tops.labels[i]!, tops.probs[i]!)
    if (!g || seen.has(rootAndThird(g))) continue
    seen.add(rootAndThird(g))
    out.push(g)
  }
  return out
}

const same = (a: ChordGuess | undefined, b: ChordGuess | undefined) =>
  a?.root === b?.root && a?.quality === b?.quality

/**
 * The model's bars over the in-house bars (their starts and repeats), on a grid of `bpm`. A bar
 * where the model hears no chord keeps the in-house bar; a part where it offers fewer than three
 * chords takes the in-house runners-up.
 */
export function modelBars(
  tops: FrameTops,
  bars: readonly BarSuggestion[],
  bpm: number,
): BarSuggestion[] {
  const beat = 60 / bpm
  return bars.map((bar) => {
    const best = [0, 1, 2, 3].map((b) => guessesAt(tops, bar.start + (b + 0.5) * beat)[0])
    const segments: BarSuggestion['segments'] = []
    for (let b = 0; b < 4; b++) {
      if (b > 0 && same(best[b], best[b - 1])) continue
      let end = b
      while (end < 3 && same(best[end + 1], best[b])) end++
      // P9-T1's read: mid-beat, at or just before the part's middle
      const at = b + Math.ceil((end - b + 1) / 2) - 0.5
      const chords = guessesAt(tops, bar.start + at * beat)
      if (!chords.length) continue
      // three chords, as BarSuggestion promises: the in-house ones there fill a short list
      const seen = new Set(chords.map(rootAndThird))
      for (const c of bar.segments.findLast((x) => x.beat <= b)?.chords ?? [])
        if (chords.length < OFFERED && !seen.has(rootAndThird(c))) {
          seen.add(rootAndThird(c))
          chords.push(c)
        }
      segments.push({ beat: b, chords })
    }
    // a bar that starts without a chord (a rest before a pickup) takes its first from beat 1
    if (segments[0]) segments[0].beat = 0
    return segments.length ? { ...bar, segments } : bar
  })
}

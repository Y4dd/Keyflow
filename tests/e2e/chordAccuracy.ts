// How well chord suggestions match a typed chart (P9-T1's accuracy line; P9-T3 scores its model
// with the same code, so the numbers compare). The rule:
// - every full bar on the grid, the chart a loop (bar n reads chart bar n mod its length);
// - each bar's first chord, read mid-beat at or just before its slot's middle (a bar of one chord:
//   the middle of beat 2; of two or more: of beat 1), never on a beat line, where the read would
//   pick a side of a change by rounding;
//   "%", an empty bar and a numeral are skipped;
// - a hit is the same root and the same third (major, minor, or none for sus), bass ignored;
// - with no known first downbeat, the chart's bar 1 is the best (by top-1) of its bar rotations
//   times 4 beat shifts.

import { Chord, Note } from 'tonal'

export interface Candidate {
  /** Pitch class. */
  root: number
  /** tonal's quality name: "M", "m", "7", "maj7", "sus4"... */
  quality: string
}

/** A chord's root and third, "4 maj", or null when tonal can't read it. */
function rootAndThird(symbol: string): string | null {
  const c = Chord.get(symbol.replaceAll('♭', 'b').replaceAll('♯', '#').replace(/\/.*$/, ''))
  const root = Note.chroma(c.tonic ?? '')
  if (c.empty || root === undefined) return null
  const third = c.intervals.includes('3M') ? 'maj' : c.intervals.includes('3m') ? 'min' : 'none'
  return `${root} ${third}`
}
const candidateKey = ({ root, quality }: Candidate) =>
  rootAndThird(`${Note.pitchClass(Note.fromMidi(60 + root))}${quality === 'M' ? '' : quality}`)

export interface Accuracy {
  bars: number
  top1: number
  top3: number
  /** The alignment used: chart bars rotated, then beats shifted. */
  shift: string
}

/**
 * Scores `suggestAt(t)`, the candidates at `t` s best first, against `chart` ("| Fm7 | Bb7 |") on
 * a grid of `bpm` whose first bar line is `start` s; `align` searches the chart's bar 1.
 */
export function chordAccuracy(
  chart: string,
  { bpm, start, duration, align }: { bpm: number; start: number; duration: number; align: boolean },
  suggestAt: (t: number) => Candidate[],
): Accuracy {
  const typed = chart
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((b) => b.trim().split(/\s+/).filter(Boolean))
  const beat = 60 / bpm
  const bar = 4 * beat
  let best: Accuracy | null = null
  for (let rotate = 0; rotate < (align ? typed.length : 1); rotate++)
    for (let shift = 0; shift < (align ? 4 : 1); shift++) {
      let [bars, top1, top3] = [0, 0, 0]
      for (let n = 0; start + shift * beat + (n + 1) * bar <= duration; n++) {
        const chords = typed[(n + rotate) % typed.length]!
        const want = chords[0] && chords[0] !== '%' ? rootAndThird(chords[0]) : null
        if (want === null) continue
        const slot = 4 / chords.length // beats
        const got = suggestAt(start + (shift + n * 4 + Math.ceil(slot / 2) - 0.5) * beat).map(
          candidateKey,
        )
        bars++
        if (got[0] === want) top1++
        if (got.slice(0, 3).includes(want)) top3++
      }
      const score = {
        bars,
        top1: top1 / (bars || 1),
        top3: top3 / (bars || 1),
        shift: `${rotate}+${shift}`,
      }
      if (!best || score.top1 > best.top1 || (score.top1 === best.top1 && score.top3 > best.top3))
        best = score
    }
  return best!
}

export const accuracyLine = (a: Accuracy) =>
  `${a.bars} bars, top-1 ${Math.round(a.top1 * 100)}%, top-3 ${Math.round(a.top3 * 100)}% (shift ${a.shift})`

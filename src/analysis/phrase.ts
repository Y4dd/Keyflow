// A phrase from your own take, cut into a personal lick (P6-T5): whole bars of the take (the lick
// starts on a bar line, as P6-T4 plays licks only from bar starts), its notes snapped to the
// groove's swung 16th grid, as heard (calibrated), in semitones from the take's key, with the
// groove's own chords under them as numerals. Pure.
//
// shortcut: keys only: a slide or a bend played isn't read from the take, so a personal lick has
// no glide or bend markings; read the take's bend events and legato overlaps when one is missed.
// shortcut: a take stores no split, so a two-handed take's left-hand notes join the line; store
// the split in the take (a TAKE_FORMAT migration) and drop notes below it once two-handed takes
// get cut.

import { BEATS_PER_BAR, PPQ, STEPS_PER_BEAT, stepTick, type Groove } from '../grooves/groove.ts'
import { LICK_BASE } from '../grooves/lick.ts'
import { GROOVES } from '../grooves/library.ts'
import { MAX_BARS, myLickId, SEMIS_RANGE, type MyLick } from '../grooves/mine.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { heard } from './stats.ts'
import { takeNotes, tickAt, type Take } from './take.ts'

const SIXTEENTH = PPQ / STEPS_PER_BEAT
const STEPS_PER_BAR = BEATS_PER_BAR * STEPS_PER_BEAT

/** Why a take can't give a lick at all, or null when it can. */
export function cantCut(take: Take): string | null {
  if (take.song) return 'Only a take over a groove can be saved as a lick.'
  // shortcut: a lick is cut on its groove's swing, which a chart take doesn't keep; keep the
  // backing's id in the take if a chart take's licks are wanted
  if (take.chart) return 'A take over your chart can’t be saved as a lick yet.'
  const groove = GROOVES.find((g) => g.id === take.grooveId)
  if (!groove) return 'Its groove isn’t in the app any more, so it can’t be saved as a lick.'
  // shortcut: a lick plays on 16th swing (fitsAt); cut swung 8ths when licks in the style come
  if ((groove.swingUnit ?? 16) !== 16)
    return 'A take over a swing groove can’t be saved as a lick yet.'
  if (takeBars(take).length === 0) return 'No notes after the count-in to save as a lick.'
  return null
}

/** The nearest step of the swung grid to `tick` (ticks from the lick's start). */
function nearestStep(tick: number, swing: number): number {
  const base = Math.floor(tick / SIXTEENTH)
  let best = Math.max(0, base - 1)
  for (let k = best + 1; k <= base + 1; k++)
    if (Math.abs(stepTick(k, swing) - tick) < Math.abs(stepTick(best, swing) - tick)) best = k
  return best
}

/** Each note's start and end as heard, in groove ticks (negative in the count-in). */
const heardNotes = (take: Take) =>
  takeNotes(take).map((n) => ({
    note: n.note,
    start: tickAt(take, heard(take, n.start)),
    end: tickAt(take, heard(take, n.end)),
  }))

/** The bars (0 = the first after the count-in) where a note starts, a hair early counted in. */
export function takeBars(take: Take): number[] {
  const bars = heardNotes(take).map((n) => Math.floor((n.start + SIXTEENTH / 2) / BAR_TICKS))
  return [...new Set(bars.filter((b) => b >= 0))].sort((a, b) => a - b)
}

/** The bars being chosen in a take's roll (P6-T5), for the take they're from. */
export interface Cut {
  take: number
  from: number
  bars: number
}

/** The take's last bar a lick can start on (0 = the first after the count-in). */
export const lastBar = (take: Take) => Math.max(0, ...takeBars(take))

/** A press (`drag` false) or a drag on the roll at `bar`: the bars chosen next. */
export function pickBar(c: Cut, bar: number, drag: boolean, last: number): Cut {
  const b = Math.min(Math.max(bar, 0), last)
  const next = !drag
    ? { ...c, from: b, bars: 1 }
    : b >= c.from
      ? { ...c, bars: Math.min(MAX_BARS, b - c.from + 1) }
      : c
  // the same bars: the same object, so a drag within a bar re-renders nothing
  return next.from === c.from && next.bars === c.bars ? c : next
}

/** The groove's chords from `beat` of its loop for `beats`, wrapping, a chord's repeats merged. */
export function overFrom(groove: Groove, beat: number, beats: number): MyLick['over'] {
  const loop = groove.progression.reduce((sum, c) => sum + c.beats, 0)
  const out: MyLick['over'] = []
  let at = beat % loop
  for (let left = beats; left > 0;) {
    let i = 0
    let into = at
    for (; into >= groove.progression[i]!.beats; i++) into -= groove.progression[i]!.beats
    const chord = groove.progression[i]!
    const take = Math.min(chord.beats - into, left)
    const last = out.at(-1)
    if (last?.rn === chord.rn) last.beats += take
    else out.push({ rn: chord.rn, beats: take })
    left -= take
    at = (at + take) % loop
  }
  return out
}

/**
 * Bars `from` to `from + bars - 1` of the take as a personal lick, or why not. Notes snap to the
 * groove's swung 16ths, a note a hair before the first bar line counted in; notes struck together
 * keep the top one (the lead line), and a note held into the next is cut where it starts.
 */
export function cutLick(
  take: Take,
  from: number,
  bars: number,
  name: string,
  now: number,
): MyLick | string {
  const why = cantCut(take)
  if (why) return why
  const groove = GROOVES.find((g) => g.id === take.grooveId)!
  const count = Math.min(Math.max(1, bars), MAX_BARS)
  const origin = from * BAR_TICKS
  const steps = count * STEPS_PER_BAR
  const byStep = new Map<number, { note: number; end: number }>()
  for (const n of heardNotes(take)) {
    const rel = n.start - origin
    if (rel < -SIXTEENTH / 2) continue
    const step = nearestStep(Math.max(0, rel), groove.swing)
    if (step >= steps) continue
    const end = Math.min(steps, Math.max(step + 1, nearestStep(n.end - origin, groove.swing)))
    const was = byStep.get(step)
    if (!was || n.note > was.note) byStep.set(step, { note: n.note, end })
  }
  const line = [...byStep.entries()].sort(([a], [b]) => a - b)
  if (line.length < 2)
    return 'Those bars hold fewer than two notes one after another: pick bars with a phrase.'
  const semis = line.map(([, n]) => n.note - LICK_BASE - take.tonic)
  // the lead's register, as the shipped licks: the line's middle near the tonic's octave above
  const mean = semis.reduce((s, x) => s + x, 0) / semis.length
  let shift = 12 * Math.round((6 - mean) / 12)
  while (Math.min(...semis) + shift < SEMIS_RANGE[0]) shift += 12
  while (Math.max(...semis) + shift > SEMIS_RANGE[1]) shift -= 12
  if (Math.min(...semis) + shift < SEMIS_RANGE[0])
    return 'Those notes span more than four octaves, too wide to play in every key.'
  const scale =
    take.scale === groove.soloScale || groove.altScales.includes(take.scale)
      ? take.scale
      : groove.soloScale
  return {
    id: myLickId(now),
    name,
    mode: groove.key.mode,
    scale,
    over: overFrom(groove, from * BEATS_PER_BAR, count * BEATS_PER_BAR),
    tags: [],
    notes: line.map(([step, n], i) => ({
      step,
      length: Math.min(n.end, line[i + 1]?.[0] ?? steps) - step,
      semis: semis[i]! + shift,
    })),
    createdAt: now,
  }
}

// Personal licks (P6-T5): a phrase cut from one of your own takes (src/analysis/phrase.ts), kept
// in the Dexie `licks` table and in backups. The same shape as a shipped lick (lick.ts) but for
// `grooves`, which the app works out with `fitsAt` each time it loads them, so it can't go stale,
// and with no tags or markings. Names are cleaned as a saved sound's are. Pure; `parseMyLick` is
// the check a stored row or a backup's passes.

import { cleanName } from '../audio/presets/user.ts'
import { chordOf, SCALE_IDS, type ScaleId } from '../music/harmony.ts'
import { STEPS_PER_BEAT } from './groove.ts'
import type { Lick, LickNote } from './lick.ts'

/** A personal lick as stored: a lick without its grooves, and when it was saved (epoch ms). */
export type MyLick = Omit<Lick, 'grooves'> & { createdAt: number }

/** Every personal lick's id starts so, which no shipped lick's does (licks.test.ts). */
export const MINE = 'mine-'

/** A personal lick's id: its save time, so two never share one. */
export const myLickId = (now: number) => `${MINE}${now.toString(36)}`

/** At most two bars: the Licks grid shows two at 1280×720 (P6-T4). */
export const MAX_BARS = 2
/** Semitones from the tonic that keep every key inside MIDI 36–96 (LICK_BASE 60, tonic 0–11). */
export const SEMIS_RANGE = [-24, 25] as const

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi

/** A chord numeral the harmony code can read (chordOf throws on one it can't). */
function readsAsChord(rn: unknown): rn is string {
  if (typeof rn !== 'string') return false
  try {
    chordOf(rn, 0)
    return true
  } catch {
    return false
  }
}

/**
 * A stored or imported personal lick, checked, or null: whole bars (MAX_BARS at most) of chords
 * the app reads, then one line of notes in time order, none overlapping, inside those bars and
 * SEMIS_RANGE. Unknown fields are dropped.
 */
export function parseMyLick(raw: unknown): MyLick | null {
  if (!isObj(raw)) return null
  const { id, name, mode, scale, over, notes, createdAt } = raw
  if (typeof id !== 'string' || !/^mine-[a-z0-9]+$/.test(id)) return null
  const shown = cleanName(name)
  if (!shown || (mode !== 'major' && mode !== 'minor')) return null
  if (!SCALE_IDS.includes(scale as ScaleId)) return null
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return null
  if (!Array.isArray(over) || over.length === 0 || !Array.isArray(notes) || notes.length === 0)
    return null
  const chords = over.map((c) =>
    isObj(c) && readsAsChord(c.rn) && isInt(c.beats, 1, 4 * MAX_BARS)
      ? { rn: c.rn, beats: c.beats }
      : null,
  )
  if (chords.includes(null)) return null
  const beats = chords.reduce((sum, c) => sum + c!.beats, 0)
  if (beats % 4 !== 0 || beats > 4 * MAX_BARS) return null
  const steps = beats * STEPS_PER_BEAT
  let free = 0 // the first step the next note may start on
  const line: LickNote[] = []
  for (const n of notes) {
    if (!isObj(n) || !isInt(n.step, free, steps - 1) || !isInt(n.length, 1, steps - n.step))
      return null
    if (!isInt(n.semis, SEMIS_RANGE[0], SEMIS_RANGE[1])) return null
    line.push({ step: n.step, length: n.length, semis: n.semis })
    free = n.step + n.length
  }
  return {
    id,
    name: shown,
    mode,
    scale: scale as ScaleId,
    over: chords as Lick['over'],
    tags: [],
    notes: line,
    createdAt,
  }
}

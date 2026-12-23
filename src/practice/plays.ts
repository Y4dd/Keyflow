// The playing nothing rates (P13-T5): free jams, Comp on a groove's own chords, song play, Comp's
// waiting steps, and runs stopped before their end. A stretch over 20 s with notes sounding is one
// row, so a backup export can tell an hour of jamming from none. Nothing in the app shows it:
// `npm run usage` reads it, so this file has no value imports (plain Node loads it).
//
// A stretch is plays of the same thing with less than a minute between them: a run is about 20 s
// long, so one left early could never reach 20 s by itself, however often it was started again.
// Pure: src/state/plays.ts says what plays, and when.

import type { HeldNotes } from '../analysis/recognize.ts'
import type { InputEvent } from '../input/types.ts'

export interface Play {
  /** When the stretch began, epoch ms: the row's key. */
  at: number
  /** The view it was played in, as its route names it. */
  view: string
  /** The groove's id, or 'song': never which song. */
  groove: string
  /** The run's item (`solo:third`, `prog:dorian-vamp:D`, `lick:…`), or null for free play. */
  what: string | null
  /** Seconds with notes sounding, not the stretch's length. */
  seconds: number
  /** Help on the keys was off all through. */
  dark: boolean
}

const PLAY = { minMs: 20_000, gapMs: 60_000 }

type Context = Pick<Play, 'view' | 'groove' | 'what' | 'dark'>

/**
 * Turns plays into stretches, saving each one again as it grows (same `at`). Times are performance
 * ms, but `begin`'s `at`. `held` is fed by `handle`, which must hear every input event.
 */
export function createPlayLog(held: HeldNotes, save: (play: Play) => void) {
  /** Notes sound, counted up to here; null while none do. */
  let from: number | null = null
  let sounded = 0
  let playing: { key: string; context: Context; at: number; since: number } | null = null
  let stretch: { key: string; play: Play; ms: number; sounded: number; end: number } | null = null

  const count = (now: number) => {
    if (from === null) return
    sounded += Math.max(0, now - from)
    from = now
  }

  const log = {
    handle(e: InputEvent) {
      if (e.kind === 'bend') return
      count(e.time)
      held.apply(e)
      from = held.notes().length > 0 ? e.time : null
    },
    begin(context: Context, now: number, at: number) {
      count(now)
      sounded = 0
      playing = { key: JSON.stringify(context), context: { ...context }, at, since: now }
    },
    /** Help on the keys showed during this play. */
    lit() {
      if (playing) playing.context.dark = false
    },
    /** Adds the play so far to its stretch. */
    bank(now: number) {
      const p = playing
      if (!p) return
      count(now)
      if (stretch?.key !== p.key || p.since - stretch.end >= PLAY.gapMs)
        stretch = {
          key: p.key,
          play: { at: p.at, ...p.context, seconds: 0 },
          ms: 0,
          sounded: 0,
          end: now,
        }
      const s = stretch
      s.ms += now - p.since
      s.sounded += sounded
      s.end = p.since = now
      sounded = 0
      s.play.dark &&= p.context.dark
      s.play.seconds = Math.round(s.sounded / 1000)
      if (s.ms > PLAY.minMs && s.play.seconds > 0) save({ ...s.play })
    },
    end(now: number) {
      log.bank(now)
      playing = null
    },
    /** This play doesn't count: it was rated, or the app played it. */
    drop() {
      playing = null
    },
  }
  return log
}

/** A stored or imported row, checked, or null. */
export function parsePlay(raw: unknown): Play | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { at, view, groove, what, seconds, dark } = raw as Record<string, unknown>
  if (!Number.isFinite(at) || typeof view !== 'string' || typeof groove !== 'string') return null
  if (what !== null && typeof what !== 'string') return null
  if (!Number.isFinite(seconds) || (seconds as number) < 0 || typeof dark !== 'boolean') return null
  return { at: at as number, view, groove, what, seconds: seconds as number, dark }
}

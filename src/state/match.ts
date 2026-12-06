// Match this sound's game (P6-T7): a round's target plays on its own Lab Synth, your knobs start
// off it, and Check judges them (src/practice/match.ts). Each asked knob's `sound:` item is rated
// once the round ends. Loaded with the lab's panel; changes on a button, never per note.

import { create } from 'zustand'
import type { LabKnob } from '../audio/presets/types.ts'
import {
  check,
  isChoice,
  makeRound,
  matchItem,
  matchRating,
  missLines,
  nextRound,
  type MatchContext,
  type Round,
} from '../practice/match.ts'
import { loadItems } from '../storage/db.ts'
import { audio, useAudioStore } from './audio.ts'
import { recordAttempt } from './items.ts'
import { LAB } from './lab.ts'

interface Mark {
  /** Slider travel off the target at the first check; null before it. */
  first: number | null
  /** Checks it was off at, before it matched. */
  misses: number
  /** Matched (and so rated) at a check. */
  matched: boolean
}

export interface MatchState {
  round: Round | null
  /** The target has played this round: Check waits for it. */
  heard: boolean
  marks: Partial<Record<LabKnob, Mark>>
  /** The miss line: one direction, and the other knob when it's right. */
  line: { act: string; also: string | null } | null
  /** How the round ended: matched, or the target shown. */
  result: 'right' | 'shown' | null
}

export const useMatchStore = create<MatchState>(() => ({
  round: null,
  heard: false,
  marks: {},
  line: null,
  result: null,
}))

const set = useMatchStore.setState
const get = useMatchStore.getState
let startedAt = 0
let stop: (() => void) | null = null
/** A shown round's context, asked again next so the answer is followed by a try of your own. */
let again: MatchContext | null = null
let run = 0

const yours = () => useAudioStore.getState().knobs[LAB]

function begin(round: Round) {
  match.stop()
  for (const [id, value] of Object.entries(round.start)) audio.setKnob(LAB, id, value)
  startedAt = performance.now()
  set({ round, heard: false, marks: {}, line: null, result: null })
}

/** Rates each asked knob's item on its first match, or Again when shown. */
function rate(round: Round, marks: MatchState['marks'], shown: boolean) {
  const ms = Math.round(performance.now() - startedAt)
  for (const knob of round.context.asks) {
    const m = marks[knob] ?? { first: null, misses: 0, matched: false }
    const wasShown = shown && !m.matched
    const rating = matchRating(m.first ?? 1, m.misses, wasShown, isChoice(knob))
    const hintLevel = wasShown ? 3 : m.misses > 0 ? 1 : 0
    // shortcut: a failed write loses this rating silently, as the lick passes' do; say so if a
    // storage failure is ever seen.
    void recordAttempt(matchItem(knob), rating, { ms, hintLevel, wrongNotes: 0 }).catch(() => {})
  }
}

export const match = {
  /** A new round: the shown one again, else the next due or new knob. */
  async next(): Promise<void> {
    const mine = ++run
    const repeat = again
    again = null
    if (repeat) return begin(makeRound(repeat, Math.random))
    const items = await loadItems().catch(() => [])
    if (mine === run) begin(nextRound(items, new Date(), Math.random))
  },

  /** Plays the target, or your knobs, on the round's phrase; stops what played before. */
  async hear(which: 'target' | 'yours'): Promise<void> {
    const round = get().round
    if (!round) return
    match.stop()
    await audio.start()
    const engine = audio.engine()
    if (!engine || get().round !== round) return
    match.stop() // a second click while the engine loaded must not play twice
    stop = engine.playPatch(round.context.phrase, which === 'target' ? round.target : yours())
    if (which === 'target') set({ heard: true })
  },

  stop() {
    stop?.()
    stop = null
  },

  /** The game closes: stops the sound, and a round still loading never starts. */
  close() {
    run++
    match.stop()
  },

  /** Judges your knobs: the round ends once every asked knob matches, else one direction. */
  check() {
    const { round, marks, result } = get()
    if (!round || result) return
    const now = yours()
    const checks = check(round, now)
    const next = { ...marks }
    for (const c of checks) {
      // a knob that matched and was then moved off counts its later misses too
      const m = next[c.knob] ?? { first: null, misses: 0, matched: false }
      next[c.knob] = {
        first: m.first ?? c.off,
        misses: m.misses + (c.close ? 0 : 1),
        matched: c.close,
      }
    }
    if (checks.every((c) => c.close)) {
      rate(round, next, false)
      set({ marks: next, line: null, result: 'right' })
    } else set({ marks: next, line: missLines(round, now) })
  },

  /** Puts the target on your knobs: the round ends, and the next asks it again. */
  show() {
    const { round, marks, result } = get()
    if (!round || result) return
    for (const knob of round.context.asks) audio.setKnob(LAB, knob, round.target[knob]!)
    rate(round, marks, true)
    again = round.context
    set({ line: null, result: 'shown' })
  },
}

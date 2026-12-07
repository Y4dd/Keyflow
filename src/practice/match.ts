// Match this sound (P6-T7), pure: a target Lab Synth patch plays, you turn one knob (later two)
// until yours sounds the same. Each knob the lab teaches is a `sound:<knob>` item, opt-in like
// licks: made by its first round, never in a session, its ratings not pacing the drills.
// A knob is judged by where its slider sits (the curve's position, so a log knob is judged as
// heard), a choice knob by its choice. A miss says which way to turn, never where to stop.

import { knobToPosition, positionToKnob } from '../audio/curves.ts'
import { defaultKnobs, LAB_SYNTH } from '../audio/presets/index.ts'
import type { KnobValues, LabKnob } from '../audio/presets/types.ts'
import type { Grade } from 'ts-fsrs'
import type { CueNote } from './ear/shell.ts'
import { RATING } from './grading.ts'
import type { Item } from './items.ts'

/** Starting values, to be tuned with real data. */
export const MATCH = {
  // shortcut: guesses at what an ear can hold apart on these sliders; tune per knob from the
  // logged misses (P6-T7's manual check hears them first).
  /** Within this much slider travel (0..1) it's a match. */
  close: 0.12,
  /** Within this on the first check: Easy. */
  easy: 0.05,
  /** How far the slider starts from the target: between these, on a side with room. */
  startFrom: [0.3, 0.5] as const,
  /** A knob joins two-knob rounds once its item's stability is this many days (as unlocks). */
  pairDays: 7,
}

/** A phrase note: seconds from the start. */
const n = (note: number, at: number, dur: number, velocity = 0.8): CueNote => ({
  note,
  at,
  dur,
  velocity,
})

/** A short lead line around C4: brightness, ring and grit show on every note. */
const RIFF = [
  n(60, 0, 0.2),
  n(63, 0.25, 0.2),
  n(65, 0.5, 0.2),
  n(67, 0.75, 0.4),
  n(65, 1.25, 0.2),
  n(63, 1.5, 0.5),
]
/** One note held, then let go: the envelope's shape, start to end. */
const HELD = [n(60, 0, 1.6)]
/** A short note, a long gap, another: how long each rings on after you let go. */
const GAPS = [n(60, 0, 0.3), n(64, 2.8, 0.3)]
/** Each note pressed before the last lets go: legato, so the pitch slides. */
const LEGATO = [n(55, 0, 0.55), n(62, 0.5, 0.55), n(60, 1, 0.55), n(67, 1.5, 0.8)]
/** A low held note: room for a wobble to swing. */
const LOW = [n(36, 0, 2.4)]
/** A bass line around C3, where a sub an octave down is still heard. */
const BASS = [n(48, 0, 0.35), n(48, 0.5, 0.2), n(55, 0.75, 0.2), n(58, 1, 0.35), n(48, 1.5, 0.6)]
/** A held note, then two around it: width shows on long notes. */
const WIDE = [n(60, 0, 1.4), n(63, 1.6, 0.3), n(67, 2, 0.6)]

/** A knob's targets and the words for turning it, as heard. */
interface KnobGame {
  knob: LabKnob
  /** Original target values (knob units), spread over the slider. */
  targets: readonly number[]
  /** What to do when the target is further up the slider, then further down. */
  up: string
  down: string
}

/**
 * The knobs the lab teaches, in its steps' order. Filter env and Filter decay aren't taught by a
 * step yet (P6-T2's editor added them), so they aren't asked.
 */
export const KNOBS: readonly KnobGame[] = [
  { knob: 'wave', targets: [0, 1, 2], up: '', down: '' }, // no words: see towardWords
  {
    knob: 'cutoff',
    targets: [250, 600, 1400, 3500],
    up: 'Brighter: turn Cutoff up.',
    down: 'Darker: turn Cutoff down.',
  },
  {
    knob: 'resonance',
    targets: [0, 0.35, 0.65, 0.9],
    up: 'More ring: turn Resonance up.',
    down: 'Less ring: turn Resonance down.',
  },
  {
    knob: 'attack',
    targets: [0.003, 0.06, 0.3, 1],
    up: 'Softer start: more Attack.',
    down: 'Sharper start: less Attack.',
  },
  {
    knob: 'decay',
    targets: [0.06, 0.25, 0.7, 1.8],
    up: 'A slower fall: more Decay.',
    down: 'A quicker fall: less Decay.',
  },
  {
    knob: 'sustain',
    targets: [0.05, 0.35, 0.65, 1],
    up: 'Louder while held: more Sustain.',
    down: 'Quieter while held: less Sustain.',
  },
  {
    knob: 'release',
    targets: [0.03, 0.3, 0.9, 2.4],
    up: 'A longer tail: more Release.',
    down: 'A shorter tail: less Release.',
  },
  {
    knob: 'glide',
    targets: [0, 0.05, 0.15, 0.35],
    up: 'Slower slides: more Glide time.',
    down: 'Quicker slides: less Glide time.',
  },
  {
    knob: 'wobble',
    targets: [0, 0.3, 0.6, 0.9],
    up: 'Deeper: more Wobble.',
    down: 'Shallower: less Wobble.',
  },
  {
    knob: 'wobbleRate',
    targets: [0, 1, 2, 3],
    up: 'Faster wobble: a quicker Wobble rate.',
    down: 'Slower wobble: a slower Wobble rate.',
  },
  {
    knob: 'drive',
    // past about 0.75 more drive is barely heard: the tanh is flat out (match.spec.ts renders)
    targets: [0, 0.25, 0.5, 0.75],
    up: 'Grittier: more Drive.',
    down: 'Cleaner: less Drive.',
  },
  {
    knob: 'sub',
    targets: [0, 0.35, 0.7, 1],
    up: 'More low end: more Sub.',
    down: 'Less low end: less Sub.',
  },
  {
    knob: 'subPath',
    targets: [0, 1],
    up: '', // no words: see towardWords
    down: '',
  },
  {
    knob: 'voices',
    targets: [0, 1, 2, 3],
    up: 'Wider: more Unison voices.',
    down: 'Narrower: fewer Unison voices.',
  },
  {
    knob: 'detune',
    targets: [0, 0.25, 0.5, 0.85],
    up: 'More shimmer: more Detune.',
    down: 'Steadier: less Detune.',
  },
]

/** Where a round's knobs are heard: a patch over Lab Synth's defaults and what it plays. */
export interface MatchContext {
  id: string
  /** The knobs asked, one or two. */
  asks: readonly LabKnob[]
  base: Partial<Record<LabKnob, number>>
  phrase: readonly CueNote[]
  /** Fewer targets than the knob's own, where only some are heard beside the other knob. */
  targets?: Partial<Record<LabKnob, readonly number[]>>
}

/**
 * One context per knob, then the pairs, each pair from one lab step. Every knob the context
 * doesn't ask is fixed by it, so only the asked ones differ from the target (each target heard:
 * tests/e2e/match.spec.ts renders them).
 */
export const CONTEXTS: readonly MatchContext[] = [
  { id: 'wave', asks: ['wave'], base: { cutoff: 3000 }, phrase: RIFF },
  { id: 'cutoff', asks: ['cutoff'], base: { resonance: 0.15 }, phrase: RIFF },
  { id: 'resonance', asks: ['resonance'], base: { cutoff: 900 }, phrase: RIFF },
  { id: 'attack', asks: ['attack'], base: { decay: 0.4, sustain: 0.7 }, phrase: HELD },
  { id: 'decay', asks: ['decay'], base: { sustain: 0.15 }, phrase: HELD },
  { id: 'sustain', asks: ['sustain'], base: { decay: 0.12 }, phrase: HELD },
  { id: 'release', asks: ['release'], base: {}, phrase: GAPS },
  { id: 'glide', asks: ['glide'], base: { cutoff: 3000 }, phrase: LEGATO },
  { id: 'wobble', asks: ['wobble'], base: { cutoff: 2500, wobbleRate: 1 }, phrase: LOW },
  { id: 'wobbleRate', asks: ['wobbleRate'], base: { cutoff: 2500, wobble: 0.7 }, phrase: LOW },
  { id: 'drive', asks: ['drive'], base: { cutoff: 2000 }, phrase: BASS },
  { id: 'sub', asks: ['sub'], base: { cutoff: 1500 }, phrase: BASS },
  { id: 'subPath', asks: ['subPath'], base: { cutoff: 1500, drive: 0.8, sub: 0.8 }, phrase: BASS },
  { id: 'voices', asks: ['voices'], base: { cutoff: 3000, detune: 0.6 }, phrase: WIDE },
  { id: 'detune', asks: ['detune'], base: { cutoff: 3000, voices: 2 }, phrase: WIDE },
  {
    id: 'filter',
    asks: ['cutoff', 'resonance'],
    base: {},
    phrase: RIFF,
    targets: { cutoff: [400, 900, 1800], resonance: [0, 0.4, 0.8] },
  },
  {
    id: 'ends',
    asks: ['attack', 'release'],
    base: { decay: 0.4, sustain: 0.7 },
    phrase: [n(60, 0, 1.2), n(64, 3.8, 1.2)],
  },
  {
    id: 'middle',
    asks: ['decay', 'sustain'],
    base: {},
    phrase: HELD,
    targets: { decay: [0.1, 0.3, 0.8], sustain: [0.1, 0.35, 0.6] },
  },
  {
    id: 'wobbles',
    asks: ['wobble', 'wobbleRate'],
    base: { cutoff: 2500 },
    phrase: LOW,
    targets: { wobble: [0.5, 0.8] },
  },
  { id: 'grit', asks: ['drive', 'sub'], base: { cutoff: 1500 }, phrase: BASS },
  {
    id: 'width',
    asks: ['voices', 'detune'],
    base: { cutoff: 3000 },
    phrase: WIDE,
    targets: { voices: [1, 2, 3], detune: [0.25, 0.5, 0.85] },
  },
]

export const matchItem = (knob: LabKnob) => `sound:${knob}`
const knobOfItem = (id: string) => id.slice('sound:'.length) as LabKnob

const spec = (knob: LabKnob) => LAB_SYNTH.knobs[knob]
export const isChoice = (knob: LabKnob) => !!spec(knob).choices
const position = (knob: LabKnob, value: number) => {
  const s = spec(knob)
  return knobToPosition(value, s.min, s.max, s.curve)
}

export interface Round {
  context: MatchContext
  /** The whole patch to match. */
  target: KnobValues
  /** The patch you start from: the target with the asked knobs moved off it. */
  start: KnobValues
}

/** A value in [0, 1), as Math.random gives (injected, so rounds are testable). */
export type Rand = () => number
const pick = <T>(xs: readonly T[], rand: Rand): T => xs[Math.floor(rand() * xs.length)]!

/** The asked knob's start: another choice, or the slider moved MATCH.startFrom off, on a side with room. */
export function startValue(knob: LabKnob, target: number, rand: Rand): number {
  const s = spec(knob)
  if (s.choices)
    return pick(
      s.choices.map((_, i) => i).filter((i) => i !== target),
      rand,
    )
  const [lo, hi] = MATCH.startFrom
  const away = lo + (hi - lo) * rand()
  const p = position(knob, target)
  // away is at most 0.5, so one side always has room
  const side = pick(
    [p + away <= 1 ? 1 : 0, p - away >= 0 ? -1 : 0].filter((x) => x !== 0),
    rand,
  )
  return positionToKnob(Math.min(1, Math.max(0, p + side * away)), s.min, s.max, s.curve)
}

export function makeRound(context: MatchContext, rand: Rand): Round {
  const target: KnobValues = { ...defaultKnobs(LAB_SYNTH), ...context.base }
  for (const knob of context.asks)
    target[knob] = pick(
      context.targets?.[knob] ?? KNOBS.find((k) => k.knob === knob)!.targets,
      rand,
    )
  const start = { ...target }
  for (const knob of context.asks) start[knob] = startValue(knob, target[knob]!, rand)
  return { context, target, start }
}

const known = (item: Item | undefined) => !!item && item.card.stability >= MATCH.pairDays

/**
 * The next round: the most overdue knob, else the next knob never asked (in the lab's order),
 * else the one due soonest. A knob whose item is settled, with a settled partner in a pair,
 * comes as that pair.
 */
export function nextRound(items: readonly Item[], now: Date, rand: Rand): Round {
  const mine = new Map(
    items.filter((i) => i.id.startsWith('sound:')).map((i) => [knobOfItem(i.id), i]),
  )
  const asked = KNOBS.map((k) => k.knob).filter((k) => mine.has(k))
  const byDue = asked.sort((a, b) => +mine.get(a)!.card.dueAt - +mine.get(b)!.card.dueAt)
  const fresh = KNOBS.find((k) => !mine.has(k.knob))?.knob
  const due = byDue.filter((k) => mine.get(k)!.card.dueAt <= now)
  const knob = due[0] ?? fresh ?? byDue[0]!
  const pair = known(mine.get(knob))
    ? CONTEXTS.find(
        (c) =>
          c.asks.length === 2 && c.asks.includes(knob) && c.asks.every((k) => known(mine.get(k))),
      )
    : undefined
  return makeRound(pair ?? CONTEXTS.find((c) => c.asks.length === 1 && c.asks[0] === knob)!, rand)
}

export interface KnobCheck {
  knob: LabKnob
  /** Slider travel between yours and the target, 0..1; a choice is 0 or 1. */
  off: number
  close: boolean
  /** Which way the target is, when it isn't close. */
  toward: 'up' | 'down' | null
}

/** How each asked knob sits against the target. */
export function check(round: Round, yours: KnobValues): KnobCheck[] {
  return round.context.asks.map((knob) => {
    const t = round.target[knob]!
    const y = yours[knob] ?? spec(knob).default
    const off = isChoice(knob)
      ? Math.round(y) === t
        ? 0
        : 1
      : Math.abs(position(knob, y) - position(knob, t))
    const close = off <= MATCH.close
    return { knob, off, close, toward: close ? null : t > y ? 'up' : 'down' }
  })
}

/** The words for turning one knob toward its target: a direction, never the target's value. */
export function towardWords(knob: LabKnob, yours: number, target: number): string {
  const game = KNOBS.find((k) => k.knob === knob)!
  // a quality word for a choice of two or three would name the answer (the lab's steps give
  // each waveform and sub path its own): say only that this one isn't it, and one thing to do
  if (!game.up)
    return `Not this ${spec(knob).label}: try ${spec(knob).choices!.length === 2 ? 'the other' : 'another'}.`
  return target > yours ? game.up : game.down
}

/**
 * After a check that isn't a match: one direction, for the knob furthest off, and the other
 * knob's state when it's right (at most two lines).
 */
export function missLines(round: Round, yours: KnobValues): { act: string; also: string | null } {
  const checks = check(round, yours)
  const worst = checks.filter((c) => !c.close).sort((a, b) => b.off - a.off)[0]!
  const right = checks.find((c) => c.close)
  return {
    act: towardWords(worst.knob, yours[worst.knob]!, round.target[worst.knob]!),
    also: right ? `${spec(right.knob).label} is right.` : null,
  }
}

/**
 * A knob's rating once it matches: Easy within MATCH.easy (a choice: Good) on the first check,
 * Good on the first check, Hard after a direction (a hint, as learning-design.md's table caps
 * hints), Again when it was shown.
 */
export function matchRating(
  firstOff: number,
  misses: number,
  shown: boolean,
  choice: boolean,
): Grade {
  if (shown) return RATING.again
  if (misses > 0) return RATING.hard
  return !choice && firstOff <= MATCH.easy ? RATING.easy : RATING.good
}

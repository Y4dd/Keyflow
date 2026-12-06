// Today's plan (P7-T1): the day learning-design.md's "Session structure" describes, Core, then
// Apply with today's material, then Free play, sized to the minutes chosen. Pure: the Today
// screen (P7-T2) loads the inputs and runs the blocks; each block's `opens` is plain data the
// modes read (P7-T3), so neither shares this file's code.

import { Note } from 'tonal'
import type { Groove } from '../grooves/groove.ts'
import type { Lick } from '../grooves/lick.ts'
import type { ScaleId } from '../music/harmony.ts'
import { progOf, PROG_KEYS } from '../music/progressions.ts'
import { pretty } from '../music/spelling.ts'
import { EXERCISES, exerciseItem, type ExerciseId } from './exercises.ts'
import { RATING } from './grading.ts'
import type { Item, ReviewLog } from './items.ts'
import { chordJam, jamOf, type Plan } from './session.ts'

export const MINUTES = [5, 15, 30, 60] as const
export type Minutes = (typeof MINUTES)[number]

/**
 * shortcut: estimates picked by feel (15 s a drill is session.ts's own; an Apply block is a few
 * runs or passes with a listen between); tune them from logged block times once P7-T2 runs days.
 */
export const TODAY = {
  /** A drill, with its feedback, in seconds. */
  drillS: 15,
  /** Apply blocks a day holds, by its minutes. */
  applies: { 5: 0, 15: 1, 30: 2, 60: 2 } as Record<Minutes, number>,
  /** An Apply block's length: shorter than `min` isn't worth opening a mode for. */
  apply: { min: 5, max: 15 },
  /** Free play, on a 60-minute day only, at least this long. */
  free: 10,
  /** The logs that rank the pillars: the last `days`, and at least `minLogs` of a pillar's. */
  days: 14,
  minLogs: 3,
}

/** What a block practises; learning-design.md's priorities, solo first. */
export type Pillar = 'core' | 'solo' | 'comping' | 'leads' | 'sound'
const APPLY_ORDER = ['solo', 'comping', 'leads'] as const
type ApplyPillar = (typeof APPLY_ORDER)[number]

/** Where a block goes and what it sets there: plain data, round-tripping through JSON. */
export type Opens =
  /** Practice's Start: today's session (planSession, planned again at Start), or Practice more. */
  | { route: 'practice' }
  /** Jam on a groove in a key and scale, with a soloing exercise, a lick, or neither (free). */
  | {
      route: 'jam'
      grooveId: string
      /** Pitch class. */
      tonic: number
      scale: ScaleId
      exercise: ExerciseId | null
      /** A lick's id, for the Licks panel. */
      lick: string | null
    }
  /** Comp on a groove in a key: a progression's scored run, or (null) the groove's own chords. */
  | { route: 'comp'; grooveId: string; tonic: number; prog: string | null }
  /** The Sound lab: Match a sound, or (null) the step it opens on. */
  | { route: 'lab'; step: 'match' | null }

export interface Block {
  kind: 'core' | 'apply' | 'free'
  pillar: Pillar
  minutes: number
  title: string
  /** One line: why it's today's. */
  why: string
  opens: Opens
}

export interface TodayInput {
  minutes: Minutes
  /** planSession's plan, as Practice's Start plays it. */
  core: Plan
  items: readonly Item[]
  /** Recent attempts, any order; older than TODAY.days are ignored. */
  logs: readonly ReviewLog[]
  now: Date
  grooves: readonly Groove[]
  /** Every lick, shipped and personal (src/state/mylicks.ts's allLicks). */
  licks: readonly Lick[]
}

const typeOf = (id: string) => id.split(':')[0]!
const byId = (a: Item, b: Item) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
/** Due ones first (most overdue first), then the least settled: what to apply today. */
const pick = (items: readonly Item[], now: Date) =>
  [...items].sort((a, b) => {
    const da = a.card.dueAt <= now
    const db = b.card.dueAt <= now
    if (da !== db) return da ? -1 : 1
    const by = da
      ? a.card.dueAt.getTime() - b.card.dueAt.getTime()
      : a.card.stability - b.card.stability
    return by || byId(a, b)
  })[0]
const isDue = (i: Item, now: Date) => i.card.dueAt <= now
const noteOf = (k: string) => Note.chroma(k)!
/** A key's tonic as the progressions' keys spell it: E♭, F♯. */
const keyName = (tonic: number) => pretty(PROG_KEYS.find((k) => noteOf(k) === tonic)!)

const isProg = (id: string) => {
  try {
    return Boolean(progOf(id))
  } catch {
    return false
  }
}

/**
 * Where today's session sits: the last scale it drills that a groove solos in, else a groove
 * playing the last chord it drills (session.ts's own jam offers), or null.
 */
const todayJam = (core: Plan, grooves: readonly Groove[]) =>
  jamOf(core.drills, grooves) ??
  [...core.drills]
    .reverse()
    .map((d) => chordJam(d, grooves))
    .find((j) => j) ??
  null

// ---- Apply candidates ----

interface Candidate {
  pillar: ApplyPillar
  title: string
  why: string
  opens: Opens
}

function solo(input: TodayInput): Candidate {
  const { core, items, now, grooves } = input
  const jam = todayJam(core, grooves)
  const groove = grooves.find((g) => g.id === jam?.grooveId) ?? grooves[0]!
  const tonic = jam?.tonic ?? groove.key.tonic
  const scale = jam?.scale ?? groove.soloScale
  // a soloing exercise is opt-in (P4-T2), but this block is the offer: running it opts in
  const tried = items.filter(
    (i) => i.card.reps > 0 && EXERCISES.some((e) => exerciseItem(e.id) === i.id),
  )
  const next = EXERCISES.find((e) => !tried.some((i) => i.id === exerciseItem(e.id)))
  const best = pick(tried, now)
  const ex =
    best && (isDue(best, now) || !next)
      ? EXERCISES.find((e) => exerciseItem(e.id) === best.id)!
      : next!
  const which =
    best?.id === exerciseItem(ex.id)
      ? isDue(best, now)
        ? 'Due again'
        : 'Your least settled one'
      : 'New to you'
  const where = !jam
    ? `over ${groove.name}, in its own scale`
    : jam.chord
      ? `over a groove that plays ${jam.chord}, from today’s session`
      : 'in a scale from today’s session'
  return {
    pillar: 'solo',
    title: `${ex.name}: ${keyName(tonic)} ${scale}`,
    why: `${which}, ${where}.`,
    opens: { route: 'jam', grooveId: groove.id, tonic, scale, exercise: ex.id, lick: null },
  }
}

function comping(input: TodayInput): Candidate {
  const { core, items, now, grooves } = input
  // a row whose progression is gone (renamed, an old backup) is passed over
  const progs = items.filter((i) => typeOf(i.id) === 'prog' && i.unlocked && isProg(i.id))
  // today's key: the last chord in a key the session drills (rn:G:major:vi is G major)
  const rn = [...core.drills].reverse().find((d) => typeOf(d.item) === 'rn')
  const [, root, mode] = rn?.item.split(':') ?? []
  const inKey = progs.filter((i) => {
    const p = progOf(i.id)
    return rn && p.tonic === noteOf(root!) && p.progression.mode === mode
  })
  const due = progs.filter((i) => isDue(i, now))
  const prog = pick(due, now) ?? pick(inKey, now)
  if (prog) {
    const p = progOf(prog.id)
    const groove = grooves.find((g) => g.key.mode === p.progression.mode) ?? grooves[0]!
    return {
      pillar: 'comping',
      title: `Comp the ${p.progression.title} in ${pretty(p.key)}`,
      why: isDue(prog, now) ? 'Due again.' : 'In the key of today’s session.',
      opens: { route: 'comp', grooveId: groove.id, tonic: p.tonic, prog: p.progression.id },
    }
  }
  // no progression open yet: a groove that plays one of today's chords, on its own chords
  const chord = [...core.drills]
    .reverse()
    .map((d) => chordJam(d, grooves))
    .find((j) => j)
  const groove = grooves.find((g) => g.id === chord?.grooveId) ?? grooves[0]!
  const tonic = chord?.tonic ?? groove.key.tonic
  return {
    pillar: 'comping',
    title: `Comp ${groove.name} in ${keyName(tonic)} ${groove.key.mode}`,
    why: chord
      ? `${chord.chord} is in today’s session, and this groove plays it.`
      : 'Its own chords: one voicing on each change.',
    opens: { route: 'comp', grooveId: groove.id, tonic, prog: null },
  }
}

function leads(input: TodayInput): Candidate | null {
  const { items, now, grooves, licks } = input
  // opt-in: only licks rated from memory (any rating), whose lick still exists and fits a groove
  const usable = items.flatMap((i) => {
    if (typeOf(i.id) !== 'lick' || i.card.reps === 0) return []
    const [, id, key] = i.id.split(':')
    const lick = licks.find((l) => l.id === id)
    const groove = grooves.find((g) => lick?.grooves.includes(g.id))
    const tonic = key && PROG_KEYS.includes(key) ? noteOf(key) : null
    return lick && groove && tonic !== null ? [{ item: i, lick, groove, tonic }] : []
  })
  const best = pick(
    usable.map((u) => u.item),
    now,
  )
  const u = usable.find((x) => x.item === best)
  if (!u) return null
  return {
    pillar: 'leads',
    title: `${u.lick.name} in ${keyName(u.tonic)}`,
    why: isDue(u.item, now) ? 'Due again.' : 'Your least settled lick.',
    opens: {
      route: 'jam',
      grooveId: u.groove.id,
      tonic: u.tonic,
      scale: u.lick.scale,
      exercise: null,
      lick: u.lick.id,
    },
  }
}

// ---- Ranking ----

const PILLAR_OF: Record<string, ApplyPillar> = {
  solo: 'solo',
  scale: 'solo',
  prog: 'comping',
  chord: 'comping',
  rn: 'comping',
  lick: 'leads',
}

/**
 * The Apply pillars, the weakest lately first: the most Again, then the most Hard (slow or
 * helped, by grading's table; a run's or a pass's `ms` isn't an answer time, so it can't rank),
 * then learning-design.md's priorities. A pillar with fewer than TODAY.minLogs recent attempts
 * counts as neither weak nor strong.
 */
export function rankPillars(logs: readonly ReviewLog[], now: Date): ApplyPillar[] {
  const since = now.getTime() - TODAY.days * 86_400_000
  const score = (p: ApplyPillar) => {
    const mine = logs.filter(
      (l) => PILLAR_OF[typeOf(l.item)] === p && l.at.getTime() >= since && l.at <= now,
    )
    if (mine.length < TODAY.minLogs) return [0, 0]
    const share = (r: number) => mine.filter((l) => l.rating === r).length / mine.length
    return [share(RATING.again), share(RATING.hard)]
  }
  const scores = new Map(APPLY_ORDER.map((p) => [p, score(p)]))
  return [...APPLY_ORDER].sort((a, b) => {
    const [sa, sb] = [scores.get(a)!, scores.get(b)!]
    return sb[0]! - sa[0]! || sb[1]! - sa[1]! || APPLY_ORDER.indexOf(a) - APPLY_ORDER.indexOf(b)
  })
}

// ---- The day ----

function coreBlock(core: Plan, items: readonly Item[]): Block {
  const known = new Set(items.filter((i) => i.unlocked).map((i) => i.id))
  const fresh = core.drills.filter((d) => !known.has(d.item)).length
  const due = core.drills.length - fresh
  const things = (n: number) => `${n} new thing${n === 1 ? '' : 's'}`
  return {
    kind: 'core',
    pillar: 'core',
    minutes: Math.max(1, Math.ceil((core.drills.length * TODAY.drillS) / 60)),
    title: core.kind === 'core' ? 'Today’s session' : 'Practice more',
    why:
      core.kind === 'more'
        ? 'Nothing is due: the ones you know least, early.'
        : due && fresh
          ? `${due} due, then ${things(fresh)}.`
          : due
            ? `${due} due.`
            : `${things(fresh)}, nothing due.`,
    opens: { route: 'practice' },
  }
}

/**
 * Today's blocks in order: Core (planSession's plan, never trimmed: at 5 minutes it's the whole
 * day), then up to TODAY.applies Apply blocks, no pillar twice in a row, then on a 60-minute day
 * one Free play suggestion. Apply blocks share what Core leaves, each TODAY.apply.min to max
 * minutes; one that wouldn't get its minimum is left out.
 */
export function planToday(input: TodayInput): Block[] {
  const { minutes, core, items, logs, now } = input
  const blocks: Block[] = core.drills.length ? [coreBlock(core, items)] : []
  const used = blocks.reduce((s, b) => s + b.minutes, 0)
  const free = minutes === 60 ? TODAY.free : 0

  const all = { solo: solo(input), comping: comping(input), leads: leads(input) }
  const ranked = rankPillars(logs, now).filter((p) => all[p])
  let count = Math.min(TODAY.applies[minutes], ranked.length)
  const each = () => Math.min(TODAY.apply.max, Math.floor((minutes - used - free) / count))
  while (count && each() < TODAY.apply.min) count--
  ranked.slice(0, count).forEach((p, i) => {
    const c = all[p]!
    // cite the logs only when they put this pillar first, ahead of one the priorities put
    // first: ranked by score, the first is then the hardest
    const moved =
      i === 0 && ranked.slice(1).some((q) => APPLY_ORDER.indexOf(q) < APPLY_ORDER.indexOf(p))
    blocks.push({
      kind: 'apply',
      pillar: p,
      minutes: each(),
      title: c.title,
      why: moved ? 'Your hardest lately, so it comes first.' : c.why,
      opens: c.opens,
    })
  })

  if (minutes === 60) {
    const left = minutes - blocks.reduce((s, b) => s + b.minutes, 0)
    blocks.push(freePlay(input, blocks.at(-1)?.pillar ?? null, left))
  }
  return blocks
}

/**
 * One ungraded suggestion: Match a sound when a knob you've opted into is due (the game rates
 * its knobs, as it always does; the block itself grades nothing), else a jam in today's key,
 * else (after a solo block) the Sound lab.
 * shortcut: no song: a song's file stays in its tab, so the plan can't know one is loaded; add it
 * once the Song view keeps one.
 */
function freePlay(input: TodayInput, last: Pillar | null, minutes: number): Block {
  const { items, now, core, grooves } = input
  const knobs = items.filter((i) => typeOf(i.id) === 'sound' && i.card.reps > 0 && isDue(i, now))
  const free = (pillar: Pillar, title: string, why: string, opens: Opens): Block => ({
    kind: 'free',
    pillar,
    minutes,
    title,
    why,
    opens,
  })
  if (knobs.length)
    return free(
      'sound',
      'Match a sound',
      `${knobs.length} knob${knobs.length === 1 ? ' is' : 's are'} due.`,
      { route: 'lab', step: 'match' },
    )
  if (last !== 'solo') {
    const jam = todayJam(core, grooves)
    const groove = grooves.find((g) => g.id === jam?.grooveId) ?? grooves[0]!
    const tonic = jam?.tonic ?? groove.key.tonic
    const scale = jam?.scale ?? groove.soloScale
    return free(
      'solo',
      `Jam: ${keyName(tonic)} ${scale}`,
      'No goal and no grading: play what you like over the groove.',
      { route: 'jam', grooveId: groove.id, tonic, scale, exercise: null, lick: null },
    )
  }
  return free('sound', 'Sound lab', 'Shape a sound of your own, a knob at a time.', {
    route: 'lab',
    step: null,
  })
}

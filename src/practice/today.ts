// Today's plan (P7-T1): the day learning-design.md's "Session structure" describes, Core, then
// Apply with today's material, then Free play, sized to the minutes chosen. Pure: the Today
// screen (P7-T2) loads the inputs and runs the blocks; each block's `opens` is plain data the
// modes read (P7-T3), so neither shares this file's code.

import { Note } from 'tonal'
import { requiredTones } from '../analysis/comping.ts'
import type { Groove } from '../grooves/groove.ts'
import { ELECTRO_FUNK_VAMP, grooveFor } from '../grooves/library.ts'
import type { Lick } from '../grooves/lick.ts'
import { chordOf, pc, scalePcs, type ScaleId } from '../music/harmony.ts'
import {
  progItem,
  progOf,
  PROGRESSIONS,
  PROG_KEYS,
  type Progression,
} from '../music/progressions.ts'
import { pretty } from '../music/spelling.ts'
import { ANSWER_ITEM } from './answer.ts'
import { currentSet } from './curriculum.ts'
import { EXERCISES, exerciseFits, exerciseItem, type ExerciseId } from './exercises.ts'
import { drillOf, SCALE_BPM, type Drill } from './drills.ts'
import { RATING } from './grading.ts'
import type { Item, ReviewLog } from './items.ts'
import { lickItem } from './licks.ts'
import { dayStart } from './progress.ts'
import { chordJam, jamOf, SESSION, type Jam, type Plan } from './session.ts'

export const MINUTES = [5, 15, 30, 60] as const
export type Minutes = (typeof MINUTES)[number]

/**
 * shortcut: estimates picked by feel (15 s a drill is session.ts's own; an Apply block is a few
 * runs or passes with a listen between); tune them from logged block times once P7-T2 runs days.
 */
export const TODAY = {
  /** A drill, with its feedback, in seconds. */
  drillS: 15,
  /**
   * The drills Core has time for, by the day's minutes (planSession's `places`): 2 minutes of a short
   * day, else 10, so there's always time left to play (P14-T5).
   */
  core: { 5: 8, 15: 40, 30: 40, 60: 40 } as Record<Minutes, number>,
  /** Apply blocks a day holds, by its minutes; Answer the groove's turn adds one (P13-T2). */
  applies: { 5: 1, 15: 1, 30: 2, 60: 2 } as Record<Minutes, number>,
  /**
   * An Apply block's length: a second one shorter than `min` isn't worth opening a mode for. A
   * 5-minute day's one block is shorter, about 3 minutes.
   */
  apply: { min: 5, max: 15 },
  /** Free play, on a 60-minute day only, at least this long. */
  free: 10,
  /** Answer the groove comes at least one practice day in this many (P13-T2). */
  answerEvery: 4,
  /** The logs that rank the pillars: the last `days`, and at least `minLogs` of a pillar's. */
  days: 14,
  minLogs: 3,
}

/**
 * What a block practises; learning-design.md's priorities, solo first. `jam` is an ungraded jam
 * filling an Apply slot no pillar could (P11-T1), its own pillar so it isn't a second solo.
 */
export type Pillar = 'core' | 'solo' | 'comping' | 'leads' | 'sound' | 'jam'
const APPLY_ORDER = ['solo', 'comping', 'leads'] as const
type ApplyPillar = (typeof APPLY_ORDER)[number]

/** Where a block goes and what it sets there: plain data, round-tripping through JSON. */
export type Opens =
  /** Practice's drills (planSession, planned again at Start, in the time of `places` drills). */
  | { route: 'practice'; places: number }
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
  /** planSession's plan in TODAY.core's places, as Practice's Start plays it. */
  core: Plan
  items: readonly Item[]
  /** Recent attempts, any order; older than TODAY.days are ignored. */
  logs: readonly ReviewLog[]
  now: Date
  grooves: readonly Groove[]
  /** Every lick, shipped and personal (src/state/mylicks.ts's allLicks). */
  licks: readonly Lick[]
  lastSolo: LastSolo | null
  /** A pedal has been pressed, on any visit: Bend into it asks for one (P14-T4). */
  pedal: boolean
  /** Every log of FIRST_GOALS, however old, a block's repeats included. */
  goals: readonly ReviewLog[]
}

/** The solo block a day last opened or skipped (P13-T9), rated or not: its soloId, and when. */
export interface LastSolo {
  id: string
  /** Epoch ms. */
  at: number
  /** A comp block has been opened or skipped since (P13-T10). */
  comped?: true
}
/** What a solo block is on: its exercise or its lick; null for anything else. */
const soloId = (o: Opens): string | null => (o.route === 'jam' ? (o.exercise ?? o.lick) : null)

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

const scaleJam = (id: string, grooves: readonly Groove[]) => {
  try {
    return jamOf([drillOf(id, { bpm: SCALE_BPM })], grooves)
  } catch {
    return null // a row no drill reads (an old import)
  }
}

/**
 * Where today's Apply sits (P11-T1: only in what's open): the last scale today's drills hold
 * that a groove solos in, else an open scale a groove solos in (due first, then the least
 * settled), else a groove playing the last chord the session drills, or null. `open` marks the
 * open scale, for the why.
 */
function todayJam(input: TodayInput): (Jam & { open?: true }) | null {
  const { core, items, now, grooves } = input
  const session = jamOf(core.drills, grooves)
  if (session) return session
  const jams = new Map(
    items.flatMap((i) => {
      const j = i.unlocked && typeOf(i.id) === 'scale' ? scaleJam(i.id, grooves) : null
      return j ? [[i, j] as const] : []
    }),
  )
  const scale = pick([...jams.keys()], now)
  return (
    (scale ? { ...jams.get(scale)!, open: true as const } : null) ??
    [...core.drills]
      .reverse()
      .map((d) => chordJam(d, grooves))
      .find((j) => j) ??
    null
  )
}

/** What Today's blocks learn on the first groove (P13-T10): its chord tones, then its chords. */
export const FIRST_GOALS: readonly string[] = [
  exerciseItem('third'),
  progItem('dorian-vamp', ELECTRO_FUNK_VAMP.key.tonic),
]
/**
 * Whether the solo, comp and Answer blocks still stay on the first groove (P13-T10): until each
 * goal has been Good once, first run or not. The drills move on by currentSet alone.
 */
const onFirst = ({ goals }: Pick<TodayInput, 'goals'>) =>
  !FIRST_GOALS.every((id) => goals.some((l) => l.item === id && l.rating >= RATING.good))
/**
 * The groove set Today's blocks are on, by its groove's id, or null after the sets. Learn opens on
 * it too (P13-T12).
 * shortcut: a learner whose drills pass the second set before both goals are met (about 1 in 20
 * simulated ones on 30-minute days, half on 15) goes from the first groove straight past the second; give
 * the second set goals too if the ten days show it matters.
 */
export const blockSet = (input: Pick<TodayInput, 'items' | 'goals'>) =>
  onFirst(input) ? ELECTRO_FUNK_VAMP.id : currentSet(input.items)

/**
 * Today's groove, key and scale. While a groove set is being learned (P13-T2), the set's own, in
 * the last of its scales the session drills; after the sets, todayJam's, else the first groove's.
 */
function todayKey(input: TodayInput) {
  const { core, grooves } = input
  const set = grooves.find((g) => g.id === blockSet(input))
  const inKey = (d: Drill) => d.kind === 'scale' && pc(d.target[0]!) === set?.key.tonic
  const jam: ReturnType<typeof todayJam> = set
    ? jamOf(core.drills.filter(inKey), [set])
    : todayJam(input)
  const groove = set ?? grooves.find((g) => g.id === jam?.grooveId) ?? grooves[0]!
  return {
    jam,
    groove,
    tonic: jam?.tonic ?? groove.key.tonic,
    scale: jam?.scale ?? groove.soloScale,
  }
}

/**
 * The chords open as drills, today's new ones included, each by its root and pitch classes: a
 * groove's chord counts as open when one has its root and only its tones (Dm or Dm7 for Dm7), the
 * fit chordJam uses. A slash chord's place is the runs over its progressions, so it's left out.
 */
function openChords(input: TodayInput) {
  const ids = new Set([
    ...input.items.filter((i) => i.unlocked).map((i) => i.id),
    ...input.core.drills.map((d) => d.item),
  ])
  return [...ids].flatMap((id) => {
    if ((typeOf(id) !== 'chord' && typeOf(id) !== 'rn') || id.endsWith(':over2')) return []
    try {
      const d = drillOf(id)
      return d.kind === 'chord' || d.kind === 'build' || d.kind === 'chordInKey'
        ? [{ root: pc(d.tones[0]!), pcs: d.tones.map(pc) }]
        : []
    } catch {
      return []
    }
  })
}

/** Whether every chord of a groove in a key is open; `graded`: with every note a run scores it on. */
const opensGroove = (
  g: Groove,
  tonic: number,
  open: ReturnType<typeof openChords>,
  graded = false,
) =>
  g.progression.every(({ rn }) => {
    const c = chordOf(rn, tonic)
    const needs = graded ? requiredTones(c.tones) : []
    return open.some(
      (o) =>
        o.root === c.root &&
        o.pcs.every((p) => c.tones.includes(p)) &&
        needs.every((t) => o.pcs.includes(t)),
    )
  })

// ---- Apply candidates ----

interface Candidate {
  pillar: ApplyPillar | 'jam'
  title: string
  why: string
  opens: Opens
}

// the soloing exercises the Solo block offers: Answer the groove is the fill slot's (P12-T2)
const SOLO_EXERCISES = EXERCISES.filter((e) => e.id !== 'answer').map((e) => e.id)
// P13-T9: over the first groove set, a few notes in time, one syncopated phrase from memory, a
// rhythm of your own, then chord tones; P14-T4: a slide early, as smooth leads are what the learner
// came for, and a bend once those are met, so it holds none of them up; the rest wait for the next set
const PHRASE = 'pocket-pickup'
const FIRST_SET: readonly (ExerciseId | typeof PHRASE)[] = [
  'three',
  'slide',
  PHRASE,
  'motif',
  'third',
  'bend',
]

/**
 * The scale Target the 3rd opens in (P13-T9): the first of today's, the groove's own and its
 * others that holds every chord's 3rd, or null, where staying in a scale can't meet the goal.
 */
export function thirdsScale(g: Groove, tonic: number, today: ScaleId): ScaleId | null {
  const thirds = g.progression.map(({ rn }) => chordOf(rn, tonic).tones[1]!)
  const holds = (s: ScaleId) => thirds.every((t) => scalePcs(s, tonic).includes(t))
  return [today, g.soloScale, ...g.altScales].find(holds) ?? null
}

/** A lick over a groove in a key, in the Licks panel. */
const lickBlock = (lick: Lick, grooveId: string, tonic: number) => ({
  title: `${lick.name} in ${keyName(tonic)}`,
  opens: {
    route: 'jam' as const,
    ...{ grooveId, tonic, scale: lick.scale, exercise: null, lick: lick.id },
  },
})

/** What the Solo block can open today, in the order it's offered when new. */
function soloOffers(input: TodayInput): (Pick<Candidate, 'title' | 'why' | 'opens'> & {
  item: string
})[] {
  const { jam, groove, tonic, scale } = todayKey(input)
  const where = !jam
    ? `over ${groove.name}, in its own scale`
    : jam.chord
      ? `over a groove that plays ${jam.chord}, from today’s drills`
      : jam.open
        ? 'in a scale you’ve opened'
        : 'in a scale from today’s drills'
  const phrase = input.licks.find((l) => l.id === PHRASE)
  const ids = blockSet(input) === ELECTRO_FUNK_VAMP.id ? FIRST_SET : SOLO_EXERCISES
  return ids.flatMap((id) => {
    if (id === 'bend' && !input.pedal) return []
    if (id === PHRASE)
      return phrase
        ? {
            item: lickItem(id, tonic),
            why: 'a phrase on three notes',
            ...lickBlock(phrase, groove.id, tonic),
          }
        : []
    const s = id === 'third' ? thirdsScale(groove, tonic, scale) : scale
    if (!s) return []
    return {
      item: exerciseItem(id),
      title: `${EXERCISES.find((e) => e.id === id)!.name}: ${keyName(tonic)} ${s}`,
      why: s === scale ? where : 'in a scale with every chord’s 3rd',
      opens: { route: 'jam', grooveId: groove.id, tonic, scale: s, exercise: id, lick: null },
    }
  })
}

/**
 * The solo block: what's due first, else a new one in its order, else the longest unplayed, but never
 * what the last solo block was on while there's another (P13-T10), nor due ones two solo blocks
 * running while a new one waits (P13-T9), so missing one can't keep the rest of a short set away. A
 * lick is rated only from memory, so one the last block left before that is still new: the next new
 * one goes first.
 */
function solo(input: TodayInput): Candidate {
  const { items, logs, now, lastSolo } = input
  const offers = soloOffers(input)
  // these are opt-in (P4-T2), but this block is the offer: running one opts in
  const tried = items.filter((i) => i.card.reps > 0 && offers.some((o) => o.item === i.id))
  const fresh = offers.filter((o) => !tried.some((i) => i.id === o.item))
  const last = lastSolo && offers.find((o) => soloId(o.opens) === lastSolo.id)
  const was = tried.find((i) => i.id === last?.item)
  const others = tried.filter((i) => i !== was)
  const pool = others.length ? others : tried
  const due = pick(
    pool.filter((i) => isDue(i, now)),
    now,
  )
  const played = (i: Item) => Number(i.card.lastReviewAt)
  const best = due ?? [...pool].sort((a, b) => played(a) - played(b) || byId(a, b))[0]
  // that block was a due one's turn, unless it gave its item its first rating
  const wasNew =
    was?.card.reps === 1 && logs.some((l) => l.item === was.id && l.at.getTime() >= lastSolo!.at)
  // shortcut: only a lick steps aside, as an exercise is rated by finishing one run; let any new one
  // left unrated step aside if someone keeps leaving runs early
  const left = last?.item.startsWith('lick:') && last === fresh[0]
  const next = left ? fresh[1] : fresh[0]
  const waits = left || (was && (was === best || !wasNew))
  const again = best && (!next || (due && !waits))
  const offer = again ? offers.find((o) => o.item === best.id)! : (next ?? fresh[0]!)
  const which = again
    ? due
      ? 'Due again'
      : 'Its turn again'
    : offer.item.startsWith('lick:')
      ? 'Not yet played from memory' // played along or not: only that is rated
      : 'New to you'
  const { title, why, opens } = offer
  return { pillar: 'solo', title, why: `${which}, ${why}.`, opens }
}

/**
 * The progression whose chords a groove plays, in order (P13-T3), or undefined: only a progression
 * has Comp's ladder and a rating. Not one in a jazz shape: shells and rootless are steps of their own.
 */
const progressionOf = (g: Groove) =>
  PROGRESSIONS.find(
    (p) =>
      !p.voicing &&
      p.mode === g.key.mode &&
      p.numerals.join() === g.progression.map((s) => s.rn).join(),
  )

const NEW_RUN = 'New to you: it starts at Roots, the backing waiting on each chord.'

/**
 * A progression's run, in this order (P13-T3): the one today's groove plays while it's never been
 * rated, then a due one, then today's groove's again, then one in the session's key. With none, a
 * groove whose chords are all open: its progression, or its own chords, unscored. While the blocks
 * stay on the first groove (P13-T10), only that groove's, or none until its chords are open. A
 * 5-minute day has the one block, so it stays on today's groove too (P14-T5).
 */
function comping(input: TodayInput): Candidate | null {
  const { core, items, now, grooves } = input
  // never rated in any key: Comp opens it at Roots (P11-T3), and it was never due "again"
  const rated = (p: Progression) =>
    items.some((i) => i.id.startsWith(`prog:${p.id}:`) && i.card.reps > 0)
  const run = (p: Progression, groove: Groove, tonic: number, why: string): Candidate => ({
    pillar: 'comping',
    title: `Comp the ${p.title} in ${keyName(tonic)}`,
    why: rated(p) ? why : NEW_RUN,
    opens: { route: 'comp', grooveId: groove.id, tonic, prog: p.id },
  })
  const open = openChords(input)
  // the progression to open a groove on. Rated in another key only, it opens In time (P11-T3), so
  // the 7ths it's graded on must be open too, not just their triads
  const runOf = (g: Groove, tonic: number) => {
    const p = progressionOf(g)
    const here = (i: Item) => p && i.id === progItem(p.id, tonic) && i.card.reps > 0
    return opensGroove(g, tonic, open, p && rated(p) && !items.some(here)) ? p : undefined
  }
  const today = todayKey(input)
  const own = runOf(today.groove, today.tonic)
  // a row whose progression is gone (renamed, an old backup) is passed over
  const first = onFirst(input)
  const progs = items.filter(
    (i) =>
      typeOf(i.id) === 'prog' &&
      i.unlocked &&
      isProg(i.id) &&
      (!first || FIRST_GOALS.includes(i.id)),
  )
  // today's key: the last chord in a key the session drills (rn:G:major:vi is G major)
  const rn = [...core.drills].reverse().find((d) => typeOf(d.item) === 'rn')
  const [, root, mode] = rn?.item.split(':') ?? []
  const inKey = progs.filter((i) => {
    const p = progOf(i.id)
    return rn && p.tonic === noteOf(root!) && p.progression.mode === mode
  })
  const due = pick(
    progs.filter((i) => isDue(i, now)),
    now,
  )
  const short = input.minutes === 5
  if (own && (short || !rated(own) || !due))
    return run(own, today.groove, today.tonic, `Over the ${today.groove.name}, today’s groove.`)
  if (short) return null
  const known = due ?? pick(inKey, now)
  if (known) {
    const p = progOf(known.id)
    const groove = grooveFor(p.progression, undefined, grooves)
    const why = due ? 'Due again.' : 'In the key of today’s drills.'
    return run(p.progression, groove, p.tonic, why)
  }
  if (first) return null
  // none of those: a groove only once its chords are all open (P11-T1), one that plays a
  // chord from today first; with none, no comping today
  const grooveOf = (id: string) => grooves.find((g) => g.id === id)!
  const chord = [...core.drills]
    .reverse()
    .map((d) => chordJam(d, grooves))
    .find((j) => j && opensGroove(grooveOf(j.grooveId), j.tonic, open))
  const other = chord
    ? null
    : grooves
        .flatMap((g) => [g.key.tonic, ...PROG_KEYS.map(noteOf)].map((tonic) => ({ g, tonic })))
        .find(({ g, tonic }) => opensGroove(g, tonic, open))
  if (!chord && !other) return null
  const groove = chord ? grooveOf(chord.grooveId) : other!.g
  const tonic = chord?.tonic ?? other!.tonic
  const why = chord
    ? `${chord.chord} is in today’s drills, and this groove plays it.`
    : 'Its chords are all ones you’ve opened: one voicing on each change.'
  const p = runOf(groove, tonic)
  if (p) return run(p, groove, tonic, why)
  return {
    pillar: 'comping',
    title: `Comp the ${groove.name} in ${keyName(tonic)} ${groove.key.mode}`,
    why,
    opens: { route: 'comp', grooveId: groove.id, tonic, prog: null },
  }
}

/** The lick due or least settled, never the one today's solo block plays (`taken`, P13-T9). */
function leads(input: TodayInput, taken: string | null): Candidate | null {
  const { items, now, grooves, licks } = input
  // opt-in: only licks rated from memory (any rating), whose lick still exists and fits a groove
  const usable = items.flatMap((i) => {
    if (typeOf(i.id) !== 'lick' || i.card.reps === 0) return []
    const [, id, key] = i.id.split(':')
    const lick = licks.find((l) => l.id === id && id !== taken)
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
    why: isDue(u.item, now) ? 'Due again.' : 'Your least settled lick.',
    ...lickBlock(u.lick, u.groove.id, u.tonic),
  }
}

/** An ungraded jam in today's key and scale: no exercise, no lick. */
function jam(input: TodayInput) {
  const { groove, tonic, scale } = todayKey(input)
  return {
    pillar: 'jam' as const,
    title: `Jam: ${keyName(tonic)} ${scale}`,
    why: 'No goal and no grading: play what you like over the groove.',
    opens: { route: 'jam', grooveId: groove.id, tonic, scale, exercise: null, lick: null } as Opens,
  }
}

/**
 * The slot no pillar fills (P11-T1): Answer the groove in today's key (P12-T2), call and response
 * with the keys dark, or on a swing-8 groove, where it doesn't run, the ungraded jam.
 */
function fill(input: TodayInput) {
  const { groove, tonic } = todayKey(input)
  const j = jam(input)
  if (!exerciseFits('answer', groove)) return j
  return {
    ...j,
    title: `Answer the groove: ${keyName(tonic)} ${groove.key.mode}`,
    why: 'The groove plays a short call, then leaves a gap: play it back by ear.',
    opens: { ...j.opens, exercise: 'answer' } as Opens,
  }
}

const isAnswer = (c: Candidate) => c.opens.route === 'jam' && c.opens.exercise === 'answer'

// ---- Ranking ----

const PILLAR_OF: Record<string, ApplyPillar> = {
  solo: 'solo',
  scale: 'solo',
  prog: 'comping',
  chord: 'comping',
  rn: 'comping',
  lick: 'leads',
}
// the first set's phrase is its solo block's (P13-T9): counted as a lead, missing it would put a
// block of that one lick ahead of solo or comping for days
const PHRASE_ITEM = lickItem(PHRASE, ELECTRO_FUNK_VAMP.key.tonic)
const pillarOf = (item: string) => (item === PHRASE_ITEM ? 'solo' : PILLAR_OF[typeOf(item)])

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
      (l) => pillarOf(l.item) === p && l.at.getTime() >= since && l.at <= now,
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

/**
 * Whether today is Answer the groove's turn (P13-T2): not rated today, nor on the last
 * TODAY.answerEvery - 1 practice days. Skipped or left early, it's offered again the next day.
 */
function answersTurn(logs: readonly ReviewLog[], now: Date): boolean {
  const day = (l: ReviewLog) => dayStart(l.at).getTime()
  const before = [...new Set(logs.map(day))].filter((d) => d < dayStart(now).getTime())
  const since = before.sort((a, b) => b - a)[TODAY.answerEvery - 2] ?? 0
  return !logs.some((l) => l.item === ANSWER_ITEM && day(l) >= since)
}

// ---- The day ----

function coreBlock({ core, items, minutes }: TodayInput): Block {
  const known = new Set(items.filter((i) => i.unlocked).map((i) => i.id))
  const fresh = core.drills.filter((d) => !known.has(d.item)).length
  const due = core.drills.length - fresh
  // a short day's leftovers wait their turn: said only when the next one couldn't take them all
  const behind = minutes === 5 && core.due - due > TODAY.core[5]
  const things = (n: number) => `${n} new thing${n === 1 ? '' : 's'}`
  return {
    kind: 'core',
    pillar: 'core',
    // a new item missed comes back in the session (P11-T2): its expected repeats take time too
    minutes: Math.max(
      1,
      Math.ceil(((core.drills.length + fresh * SESSION.newRepeats) * TODAY.drillS) / 60),
    ),
    title: 'Drills', // the day is "today’s practice" (P14-T5)
    why:
      core.kind === 'more'
        ? 'Nothing is due: the ones you know least, early.'
        : behind
          ? `${due} of the ${core.due} due, oldest first. A 15-minute day gets through more.`
          : due && fresh
            ? `${due} due, then ${things(fresh)}.`
            : due
              ? `${due} due.`
              : `${things(fresh)}, nothing due.`,
    opens: { route: 'practice', places: TODAY.core[minutes] },
  }
}

/**
 * Today's blocks in order: Core (planSession's plan), then TODAY.applies Apply blocks (one more on
 * Answer the groove's turn), no pillar twice in a row, then on a 60-minute day one Free play
 * suggestion. Apply blocks share what Core leaves, each TODAY.apply.min to max minutes; one that
 * wouldn't get its minimum is left out, but never the last: every day has playing in it (P14-T5).
 */
export function planToday(input: TodayInput): Block[] {
  const { minutes, core, logs, now, lastSolo } = input
  const blocks: Block[] = core.drills.length ? [coreBlock(input)] : []
  const used = blocks.reduce((s, b) => s + b.minutes, 0)
  const free = minutes === 60 ? TODAY.free : 0

  const soloing = solo(input)
  const all = {
    solo: soloing,
    comping: comping(input),
    leads: leads(input, soloId(soloing.opens)),
    jam: fill(input),
  }
  const applies = TODAY.applies[minutes]
  const hardest = rankPillars(logs, now).filter((p) => all[p])
  // on the first groove (P13-T10) a hard pillar can't keep solo or comp out, or its goal would never
  // be met: a lick comes after both, and with one slot they take turns, on a 5-minute day always
  const turn = lastSolo && !lastSolo.comped && all.comping ? 'comping' : 'solo'
  const ranked: ApplyPillar[] =
    !onFirst(input) && minutes > 5
      ? hardest
      : applies === 1
        ? [turn]
        : [...hardest].sort((a, b) => Number(a === 'leads') - Number(b === 'leads'))
  // a slot no pillar fills is Answer the groove, or an ungraded jam, in today's key (P11-T1,
  // fill): solo always qualifies, so it's a day's second slot, when nothing but solo is open.
  // Once pillars fill the day, Answer the groove gets a slot of its own on its turn (P13-T2), so
  // it never costs comping its place; the blocks are shorter that day.
  const own = applies > 1 && isAnswer(all.jam) && answersTurn(logs, now) ? 1 : 0
  const slots = [
    ...ranked.slice(0, applies),
    ...Array<'jam'>(Math.max(0, applies - ranked.length) || own).fill('jam'),
  ]
  let count = slots.length
  const each = () => Math.min(TODAY.apply.max, Math.floor((minutes - used - free) / count))
  while (count > 1 && each() < TODAY.apply.min) count--
  slots.slice(0, count).forEach((p, i) => {
    const c = all[p]!
    // cite the logs only when they put this pillar first, ahead of one the priorities put
    // first: ranked by score, the first is then the hardest. Never a progression not played yet
    const moved =
      i === 0 &&
      p === hardest[0] &&
      c.why !== NEW_RUN &&
      ranked.slice(1).some((q) => APPLY_ORDER.indexOf(q) < APPLY_ORDER.indexOf(ranked[0]!))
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
  const { items, now } = input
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
  // after a solo block or a jam, not a jam again
  if (last !== 'solo' && last !== 'jam') {
    const j = jam(input)
    return free('solo', j.title, j.why, j.opens)
  }
  return free('sound', 'Sound lab', 'Shape a sound of your own, a knob at a time.', {
    route: 'lab',
    step: null,
  })
}

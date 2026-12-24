// P13-T2: thirty practice days replayed through the real planners (planSession, planToday), with a
// made-up learner and seeded ratings, to hold the order of the days, which no single plan shows.

import type { Grade } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { GROOVES } from '../grooves/library.ts'
import { LICKS } from '../grooves/licks.ts'
import { CURRICULUM, isSettled } from './curriculum.ts'
import { exerciseItem } from './exercises.ts'
import { RATING } from './grading.ts'
import { newItem, review, type Item, type ReviewLog } from './items.ts'
import { lickItem } from './licks.ts'
import { planSession, SESSION } from './session.ts'
import { FIRST_GOALS, planToday, TODAY, type Block, type LastSolo } from './today.ts'
import { progItem } from '../music/progressions.ts'

const DAY = 86_400_000
const START = new Date('2026-12-22T18:00:00')
const daysAgo = (d: number) => new Date(START.getTime() - d * DAY)
const attempt = { ms: null, hintLevel: 0, wrongNotes: 0 }

/** Shares of Again, Hard and Good; the rest is Easy. */
const MOSTLY_GOOD = [0.05, 0.15, 0.6]
const QUARTER_AGAIN = [0.25, 0.2, 0.45]

/** Seeded ratings (mulberry32), so a run repeats exactly. */
function rater(mix: readonly number[], seed: number): () => Grade {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    let x = ((t ^ (t >>> 14)) >>> 0) / 4294967296
    const i = mix.findIndex((share) => (x -= share) < 0)
    return (i < 0 ? 4 : i + 1) as Grade
  }
}

interface PracticeDay {
  /** The items as the day began. */
  items: Item[]
  /** The items its session opens. */
  opened: string[]
  blocks: Block[]
  /** Both of the first groove's goals had been Good as the day began (P13-T10). */
  met: boolean
  /** Reviews due that its drills left for another day, and how late the latest due one was, days. */
  waiting: number
  late: number
  /** How late the latest due soloing exercise was as the day began, days. */
  soloLate: number
}

interface Learner {
  /** No lick is rated: its ladder never gets to its pass from memory. */
  stuck?: boolean
  /** Items missed every time. */
  never?: readonly string[]
  minutes?: 5 | 15 | 30
  /** Practice days replayed. */
  days?: number
  /** A pedal is plugged in and has been pressed (P14-T4). */
  pedal?: boolean
  /** A lick of their own choosing, rated from memory on the last three days. */
  lick?: string
}

/**
 * Practice days, 30 unless told, one every `every` days: each drill, exercise, run and lick offered is rated.
 */
function replay(
  mix: readonly number[],
  seed: number,
  every: number,
  black: number,
  { stuck = false, never = [], minutes = 30, days = 30, pedal = false, lick }: Learner = {},
): PracticeDay[] {
  const rate = rater(mix, seed)
  const items = new Map<string, Item>()
  const logs: ReviewLog[] = []
  const play = (id: string, at: Date, rated = rate()) => {
    const rating = never.includes(id) ? RATING.again : rated
    const was = items.get(id) ?? newItem(id, at)
    const done = review({ ...was, unlocked: was.unlocked ?? at }, rating, attempt, at)
    items.set(id, done.item)
    logs.push(done.log)
  }
  // the white keys known, some black ones begun, a few ear items, and a chord and a scale in
  // other keys opened from Learn, which mustn't pull the solo block out of the set's key
  for (const d of [14, 7])
    for (const [i, n] of [...'CDEFGAB'].entries()) play(`geo:${n}`, daysAgo(d - (i % 4)), 3)
  const names = CURRICULUM.find((u) => u.id === 'geo-black')!.items.slice(0, black)
  for (const id of [...names, 'ear:degree:1']) play(id, daysAgo(3), 3)
  for (const id of ['chord:A:min:root', 'scale:E:minPent:asc1']) play(id, daysAgo(2), 3)

  if (lick) for (const d of [3, 2, 1]) play(lick, daysAgo(d))

  let lastSolo: LastSolo | null = null
  return Array.from({ length: days }, (_, d) => {
    const now = new Date(START.getTime() + d * every * DAY)
    const before = [...items.values()]
    // the ratings and logs the app loads (loadRecentRatings, loadReviewLogsSince)
    const ratings = logs.filter((l) => !/^(ear|solo|lick|sound):/.test(l.item)).map((l) => l.rating)
    const recent = logs.filter((l) => now.getTime() - l.at.getTime() <= TODAY.days * DAY)
    const places = TODAY.core[minutes]
    const core = planSession(before, ratings.slice(-SESSION.window), now, null, [], false, places)
    const blocks = planToday({
      ...{ minutes, core, items: before, logs: recent, now, goals: logs },
      ...{ grooves: GROOVES, licks: LICKS, lastSolo, pedal },
    })
    const good = (id: string) => logs.some((l) => l.item === id && l.rating >= RATING.good)
    const met = FIRST_GOALS.every(good)
    const opened = core.drills.map((x) => x.item).filter((id) => !items.get(id)?.unlocked)
    const due = before.filter((i) => /^(geo|chord|scale|rn|ear):/.test(i.id) && i.card.dueAt <= now)
    const waiting = due.filter((i) => !core.drills.some((x) => x.item === i.id)).length
    const lateness = (i: Item) => (now.getTime() - i.card.dueAt.getTime()) / DAY
    const late = Math.max(0, ...due.map(lateness))
    const solos = before.filter((i) => i.id.startsWith('solo:') && i.id !== 'solo:answer')
    const soloLate = Math.max(0, ...solos.map(lateness))
    for (const x of core.drills) play(x.item, now)
    for (const { opens: o, pillar, kind } of blocks) {
      if (kind === 'apply' && pillar === 'solo' && o.route === 'jam')
        lastSolo = { id: (o.exercise ?? o.lick)!, at: now.getTime() }
      if (pillar === 'comping' && lastSolo) lastSolo = { ...lastSolo, comped: true }
      if (o.route === 'jam' && o.exercise) play(exerciseItem(o.exercise), now)
      if (o.route === 'jam' && o.lick && !stuck) play(lickItem(o.lick, o.tonic), now)
      if (o.route === 'comp' && o.prog) play(progItem(o.prog, o.tonic), now) // its In time run
    }
    return { items: before, opened, blocks, met, waiting, late, soloLate }
  })
}

/** Whether a set has passed: half its items settled. */
function passed(set: string, items: readonly Item[]): boolean {
  const ids = CURRICULUM.filter((u) => u.set === set).flatMap((u) => u.items)
  return items.filter((i) => ids.includes(i.id) && isSettled(i)).length >= ids.length / 2
}

/** What a day's solo block is on: its exercise or its lick. */
const soloOf = (d: PracticeDay) => {
  const o = d.blocks.find((b) => b.pillar === 'solo')?.opens
  return o?.route === 'jam' ? (o.exercise ?? o.lick) : null
}
/** The first groove's solo steps, in order (P13-T9, P14-T4). */
const FIRST = ['three', 'slide', 'pocket-pickup', 'motif', 'third']
const answers = (d: PracticeDay) =>
  d.blocks.some((b) => b.opens.route === 'jam' && b.opens.exercise === 'answer')

describe.each([
  ['mostly Good', MOSTLY_GOOD],
  ['a quarter Again', QUARTER_AGAIN],
])('30 practice days, %s', (name, mix) => {
  // every day and every second day: a rule in calendar days would pass one and fail the other
  // with every black key's name open, nothing is left to fill the sessions while a set settles
  const replays = (learner: Learner = {}, seeds = [1, 2, 3]) =>
    [1, 2].flatMap((every) =>
      [3, 10].flatMap((black) => seeds.map((seed) => replay(mix, seed, every, black, learner))),
    )
  const runs = replays()
  const stuck = replays({ stuck: true })
  // never Good at the 3rds, at the vamp's run, or at either with the phrase unrated too
  const [third, vampRun] = FIRST_GOALS as [string, string]
  const never = [
    ...replays({ never: [third] }, [1]),
    ...replays({ never: [vampRun] }, [1]),
    ...replays({ never: [third, vampRun], stuck: true }, [1]),
  ]
  const licks = replays({ lick: 'lick:stab-and-answer:D' }, [8, 9])
  const short = [...replays({ minutes: 15 }, [1]), ...replays({ minutes: 15, never: [third] }, [1])]

  // P14-T4: with a pedal, Bend into it joins the first groove's
  const footed = [...replays({ pedal: true }, [1]), ...replays({ pedal: true, stuck: true }, [1])]

  // P14-T5: 60 days, long enough for a pile to show
  const five = replays({ minutes: 5, days: 60 }, [1, 2])

  it('has playing in every day, at 5, 15 and 30 minutes', () => {
    for (const [minutes, all] of [
      [5, five],
      [15, short],
      [30, runs],
    ] as const)
      for (const { blocks } of all.flat()) {
        expect(blocks.some((b) => b.kind === 'apply')).toBe(true)
        expect(blocks.reduce((s, b) => s + b.minutes, 0)).toBeLessThanOrEqual(minutes)
      }
    for (const { blocks } of five.flat()) {
      expect(blocks.map((b) => b.pillar)).toEqual([
        'core',
        expect.stringMatching(/^(solo|comping)$/),
      ])
      expect(blocks[1]!.minutes).toBeGreaterThanOrEqual(3)
    }
  })

  it('never leaves a 5-minute day more reviews than the next one holds, nor any five days late', () => {
    for (const { waiting, late } of five.flat()) {
      expect(waiting).toBeLessThanOrEqual(TODAY.core[5])
      expect(late).toBeLessThan(5)
    }
    // and the drills still move on: the first groove's set, then the second's while most go right
    for (const days of five) expect(passed('electro-funk-vamp', days[14]!.items)).toBe(true)
    if (name === 'mostly Good')
      for (const days of five) expect(passed('soul-groove', days[20]!.items)).toBe(true)
  })

  it('offers comping by the third day', () => {
    for (const days of [...runs, ...short])
      expect(days.slice(0, 3).flatMap((d) => d.blocks.map((b) => b.pillar))).toContain('comping')
  })

  it('solos over the vamp in D minor, then the soul groove in E♭, never back', () => {
    for (const days of runs) {
      const vamp = days.findIndex((d) => passed('electro-funk-vamp', d.items))
      const soul = days.findIndex((d) => passed('soul-groove', d.items))
      expect(vamp).toBeGreaterThanOrEqual(3)
      expect(soul).toBeGreaterThan(vamp)
      for (const [i, d] of days.slice(0, soul).entries())
        expect(d.blocks.find((b) => b.pillar === 'solo')!.opens).toMatchObject(
          i < vamp || !d.met
            ? { grooveId: 'electro-funk-vamp', tonic: 2 }
            : { grooveId: 'soul-groove', tonic: 3 },
        )
    }
  })

  // P13-T10: the drills move on by themselves, but not the playing
  it('keeps solo, Comp and Answer on the vamp until both its goals are Good, for as long as it takes', () => {
    for (const days of [...runs, ...stuck, ...never, ...short])
      for (const { blocks, met } of days)
        for (const { kind, pillar, opens } of blocks)
          if (!met && kind === 'apply' && pillar !== 'leads') {
            expect(opens).toMatchObject({ grooveId: 'electro-funk-vamp', tonic: 2 })
            if (opens.route === 'comp') expect(opens.prog).toBe('dorian-vamp')
          }
    for (const days of never) expect(days.at(-1)!.met).toBe(false)
    for (const days of never) expect(passed('electro-funk-vamp', days.at(-1)!.items)).toBe(true)
    for (const days of runs) expect(days.at(-1)!.met).toBe(true) // and most get there
  })

  it('still brings every exercise of the first set to a learner stuck on one of its goals', () => {
    for (const days of never) {
      const solos = days.map(soloOf).filter(Boolean)
      expect(solos.filter((id, i) => id === solos[i - 1])).toEqual([])
      expect(solos).toEqual(expect.arrayContaining(FIRST))
      // and each again once it's due, though a goal never met is due every day
      for (const { soloLate } of days) expect(soloLate).toBeLessThan(15)
    }
  })

  it('gives solo and Comp a block each until the goals are met, however hard a lick is', () => {
    for (const days of [...runs, ...stuck, ...never, ...licks]) {
      const on = days.findIndex((d) => d.blocks.some((b) => b.pillar === 'comping'))
      expect(on).toBeLessThan(3)
      for (const d of days.slice(on).filter((x) => !x.met))
        expect(d.blocks.map((b) => b.pillar)).toEqual(expect.arrayContaining(['solo', 'comping']))
    }
  })

  it('gives solo and Comp turns on 15-minute days until the goals are met', () => {
    for (const days of short) {
      const pillars = days.filter((d) => !d.met).map((d) => d.blocks[1]!.pillar)
      expect(pillars.slice(0, 3)).toContain('comping')
      const turns = pillars.slice(pillars.indexOf('comping'))
      expect(turns).toEqual(turns.map((_, i) => (i % 2 ? 'solo' : 'comping')))
    }
  })

  // P13-T9: a phrase and a rhythm in the first groove, however often a run is missed, and for a
  // learner whose phrase never gets to its rated pass
  it('asks for a slide, a phrase and a rhythm in the first set, and the 3rds too within ten days', () => {
    for (const days of [...runs, ...stuck, ...footed]) {
      const vamp = days.findIndex((d) => passed('electro-funk-vamp', d.items))
      const solos = days.map(soloOf)
      for (const [i, id] of solos.entries())
        if (i < vamp || !days[i]!.met) expect([...FIRST, 'bend']).toContain(id)
      expect(solos.slice(0, vamp)).toEqual(expect.arrayContaining(FIRST.slice(0, 3)))
      expect(solos.slice(0, 10)).toEqual(expect.arrayContaining(FIRST))
    }
  })

  // P14-T4
  it('brings a slide in the first four days, however short they are', () => {
    for (const days of [...runs, ...stuck, ...footed, ...short, ...five])
      expect(days.slice(0, 4).map(soloOf)).toContain('slide')
    // a day with one block gives solo every second one, so the 3rds come later there
    for (const days of [...short, ...five])
      expect(days.slice(0, 15).map(soloOf)).toEqual(expect.arrayContaining(FIRST))
  })

  it('asks for a bend after the 3rds, and only once a pedal has been seen', () => {
    for (const days of footed) {
      const solos = days.map(soloOf)
      const at = solos.indexOf('bend')
      expect(at).toBeGreaterThan(solos.indexOf('third'))
      expect(at).toBeLessThan(14)
    }
    for (const days of [...runs, ...stuck, ...never, ...short, ...five])
      expect(days.map(soloOf)).not.toContain('bend')
  })

  // P13-T3
  it('comps the vamp in D on the ladder, then the turnaround in E♭ beside it', () => {
    for (const days of runs) {
      const on = days.findIndex((d) => d.met && passed('electro-funk-vamp', d.items))
      const soul = days.findIndex((d) => passed('soul-groove', d.items))
      const comps = days.slice(0, soul).map((d) => {
        const o = d.blocks.find((b) => b.pillar === 'comping')?.opens
        return o?.route === 'comp' ? progItem(String(o.prog), o.tonic) : null
      })
      expect(new Set(comps.slice(0, on).filter(Boolean))).toEqual(new Set(['prog:dorian-vamp:D']))
      for (const id of comps.slice(on))
        expect(['prog:dorian-vamp:D', 'prog:turnaround:Eb']).toContain(id)
      if (on < soul) expect(comps.slice(on)).toContain('prog:turnaround:Eb')
    }
  })

  it('brings Answer the groove at least once in every four days', () => {
    for (const days of [...runs, ...never])
      for (let i = 0; i + 4 <= days.length; i++)
        expect(days.slice(i, i + 4).some(answers), `days ${i + 1} to ${i + 4}`).toBe(true)
  })

  it('never goes more than five sessions with nothing new but ear items until the sets pass', () => {
    for (const days of runs) {
      let dry = 0
      for (const d of days.filter((x) => !passed('soul-groove', x.items))) {
        dry = d.opened.some((id) => !id.startsWith('ear:')) ? 0 : dry + 1
        expect(dry).toBeLessThanOrEqual(5)
      }
    }
  })
})

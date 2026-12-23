// P13-T2: thirty practice days replayed through the real planners (planSession, planToday), with a
// made-up learner and seeded ratings, to hold the order of the days, which no single plan shows.

import type { Grade } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { GROOVES } from '../grooves/library.ts'
import { LICKS } from '../grooves/licks.ts'
import { CURRICULUM, isSettled } from './curriculum.ts'
import { exerciseItem } from './exercises.ts'
import { newItem, review, type Item, type ReviewLog } from './items.ts'
import { lickItem } from './licks.ts'
import { planSession, SESSION } from './session.ts'
import { planToday, TODAY, type Block, type LastSolo } from './today.ts'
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
}

/**
 * 30 practice days of 30 minutes, one every `every` days: each drill, exercise, run and lick offered
 * is rated, but with `stuck`, no lick: its ladder never gets to its pass from memory.
 */
function replay(
  mix: readonly number[],
  seed: number,
  every: number,
  black: number,
  stuck = false,
): PracticeDay[] {
  const rate = rater(mix, seed)
  const items = new Map<string, Item>()
  const logs: ReviewLog[] = []
  const play = (id: string, at: Date, rating = rate()) => {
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

  let lastSolo: LastSolo | null = null
  return Array.from({ length: 30 }, (_, d) => {
    const now = new Date(START.getTime() + d * every * DAY)
    const before = [...items.values()]
    // the ratings and logs the app loads (loadRecentRatings, loadReviewLogsSince)
    const ratings = logs.filter((l) => !/^(ear|solo|lick|sound):/.test(l.item)).map((l) => l.rating)
    const recent = logs.filter((l) => now.getTime() - l.at.getTime() <= TODAY.days * DAY)
    const core = planSession(before, ratings.slice(-SESSION.window), now)
    const blocks = planToday({
      ...{ minutes: 30, core, items: before, logs: recent, now },
      ...{ grooves: GROOVES, licks: LICKS, lastSolo },
    })
    const opened = core.drills.map((x) => x.item).filter((id) => !items.get(id)?.unlocked)
    for (const x of core.drills) play(x.item, now)
    for (const { opens: o, pillar } of blocks) {
      if (pillar === 'solo' && o.route === 'jam')
        lastSolo = { id: (o.exercise ?? o.lick)!, at: now.getTime() }
      if (o.route === 'jam' && o.exercise) play(exerciseItem(o.exercise), now)
      if (o.route === 'jam' && o.lick && !stuck) play(lickItem(o.lick, o.tonic), now)
      if (o.route === 'comp' && o.prog) play(progItem(o.prog, o.tonic), now) // its In time run
    }
    return { items: before, opened, blocks }
  })
}

/** Whether a set has passed: half its items settled. */
function passed(set: string, items: readonly Item[]): boolean {
  const ids = CURRICULUM.filter((u) => u.set === set).flatMap((u) => u.items)
  return items.filter((i) => ids.includes(i.id) && isSettled(i)).length >= ids.length / 2
}

const answers = (d: PracticeDay) =>
  d.blocks.some((b) => b.opens.route === 'jam' && b.opens.exercise === 'answer')

describe.each([
  ['mostly Good', MOSTLY_GOOD],
  ['a quarter Again', QUARTER_AGAIN],
])('30 practice days, %s', (_name, mix) => {
  // every day and every second day: a rule in calendar days would pass one and fail the other
  // with every black key's name open, nothing is left to fill the sessions while a set settles
  const replays = (stuck: boolean) =>
    [1, 2].flatMap((every) =>
      [3, 10].flatMap((black) => [1, 2, 3].map((seed) => replay(mix, seed, every, black, stuck))),
    )
  const runs = replays(false)
  const stuck = replays(true)

  it('offers comping by the third day', () => {
    for (const days of runs)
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
          i < vamp
            ? { grooveId: 'electro-funk-vamp', tonic: 2 }
            : { grooveId: 'soul-groove', tonic: 3 },
        )
    }
  })

  // P13-T9: a phrase and a rhythm in the first groove, however often a run is missed, and for a
  // learner whose phrase never gets to its rated pass
  it('asks for a phrase and a rhythm in the first set, and the 3rds too within ten days', () => {
    const first = ['three', 'pocket-pickup', 'motif', 'third']
    for (const days of [...runs, ...stuck]) {
      const vamp = days.findIndex((d) => passed('electro-funk-vamp', d.items))
      const solos = days.map((d) => {
        const o = d.blocks.find((b) => b.pillar === 'solo')!.opens
        return o.route === 'jam' ? (o.exercise ?? o.lick) : null
      })
      for (const id of solos.slice(0, vamp)) expect(first).toContain(id)
      expect(solos.slice(0, vamp)).toEqual(expect.arrayContaining(first.slice(0, 3)))
      expect(solos.slice(0, 10)).toEqual(expect.arrayContaining(first))
    }
  })

  // P13-T3
  it('comps the vamp in D on the ladder, then the turnaround in E♭ beside it', () => {
    for (const days of runs) {
      const vamp = days.findIndex((d) => passed('electro-funk-vamp', d.items))
      const soul = days.findIndex((d) => passed('soul-groove', d.items))
      const comps = days.slice(0, soul).map((d) => {
        const o = d.blocks.find((b) => b.pillar === 'comping')?.opens
        return o?.route === 'comp' ? progItem(String(o.prog), o.tonic) : null
      })
      expect(new Set(comps.slice(0, vamp).filter(Boolean))).toEqual(new Set(['prog:dorian-vamp:D']))
      expect(new Set(comps.slice(vamp))).toEqual(
        new Set(['prog:dorian-vamp:D', 'prog:turnaround:Eb']),
      )
    }
  })

  it('brings Answer the groove at least once in every four days', () => {
    for (const days of runs)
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

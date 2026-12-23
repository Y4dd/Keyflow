import type { Grade } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { GROOVES } from '../grooves/library.ts'
import { LICKS } from '../grooves/licks.ts'
import { CURRICULUM, UNLOCK } from './curriculum.ts'
import { drillOf, SCALE_BPM } from './drills.ts'
import { newItem, review, type Item, type ReviewLog } from './items.ts'
import { planSession, SESSION, type Plan } from './session.ts'
import { MINUTES, planToday, rankPillars, TODAY, type Block, type TodayInput } from './today.ts'

const NOW = new Date('2026-12-05T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000)
/** An item attempted once, `d` days ago, and due `due` days from now (negative: overdue). */
const tried = (id: string, due: number): Item => {
  const it = review(
    newItem(id, daysAgo(30)),
    3,
    { ms: null, hintLevel: 0, wrongNotes: 0 },
    daysAgo(30),
  ).item
  return { ...it, card: { ...it.card, dueAt: daysAgo(-due) } }
}
const log = (item: string, rating: Grade, d = 1) =>
  ({ item, rating, at: daysAgo(d), ms: null, hintLevel: 0, wrongNotes: 0 }) as unknown as ReviewLog
const scaleDrill = drillOf('scale:E:minPent:asc1', { bpm: SCALE_BPM })
/** The scale coreOf drills, opened before today: its drills are due reviews, not new. */
const known = [{ ...tried('scale:E:minPent:asc1', -1), unlocked: daysAgo(30) }]
/** A core session of `n` drills of one scale, as planSession would hand it over. */
const coreOf = (n: number): Plan => ({
  kind: 'core',
  drills: Array.from({ length: n }, () => scaleDrill),
  due: n,
  nextDue: null,
})
/** The longest core session as P11-T2 counts it: 31 due, then 5 new, each expected back once. */
const longest: Plan = {
  ...coreOf(31),
  drills: [...coreOf(31).drills, ...Array(5).fill(drillOf('scale:D:minPent:asc1', { bpm: 60 }))],
}
const input = (over: Partial<TodayInput> = {}): TodayInput => ({
  minutes: 30,
  core: coreOf(12),
  items: [],
  logs: [],
  now: NOW,
  grooves: GROOVES,
  licks: LICKS,
  ...over,
})
/** The groove sets behind the learner (P13-T2): Today then follows what the session drills. */
const pastSets = CURRICULUM.filter((u) => u.set)
  .flatMap((u) => u.items)
  .map((id) => {
    const i = { ...tried(id, 5), unlocked: daysAgo(30) }
    return { ...i, card: { ...i.card, stability: UNLOCK.stableDays } }
  })
const kinds = (blocks: Block[]) => blocks.map((b) => b.kind)
const total = (blocks: Block[]) => blocks.reduce((s, b) => s + b.minutes, 0)

describe('planToday', () => {
  it('fits each budget by its blocks’ estimates, up to the longest core session', () => {
    // planSession's longest: 20 due, 4 new and their ear items, a third of the session
    for (const minutes of [15, 30, 60] as const)
      for (const n of [1, 4, 12, 24, 36, longest] as const) {
        const core = typeof n === 'number' ? coreOf(n) : n
        const blocks = planToday(input({ minutes, core, items: known }))
        expect(total(blocks), `${minutes} min, ${core.drills.length} drills`).toBeLessThanOrEqual(
          minutes,
        )
        for (const b of blocks.filter((b) => b.kind === 'apply')) {
          expect(b.minutes).toBeGreaterThanOrEqual(TODAY.apply.min)
          expect(b.minutes).toBeLessThanOrEqual(TODAY.apply.max)
        }
        if (minutes === 60) expect(blocks.at(-1)!.minutes).toBeGreaterThanOrEqual(TODAY.free)
      }
  })

  it('holds Core alone at 5, one Apply at 15, two at 30, two and Free play at 60', () => {
    expect(kinds(planToday(input({ minutes: 5 })))).toEqual(['core'])
    expect(kinds(planToday(input({ minutes: 15 })))).toEqual(['core', 'apply'])
    expect(kinds(planToday(input({ minutes: 30 })))).toEqual(['core', 'apply', 'apply'])
    expect(kinds(planToday(input({ minutes: 60 })))).toEqual(['core', 'apply', 'apply', 'free'])
  })

  it('keeps Core as planSession plans it, and 5 minutes is all of it however long', () => {
    const blocks = planToday(input({ minutes: 5, core: coreOf(36), items: known }))
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ kind: 'core', minutes: 9, opens: { route: 'practice' } })
    const more = planToday(input({ core: { ...coreOf(8), kind: 'more' } }))[0]!
    expect(more.title).toBe('Practice more')
  })

  it('counts the repeats a new item is expected to need (P11-T2)', () => {
    // 8 drills, all new: each expected back SESSION.newRepeats times, at TODAY.drillS each
    const [core] = planToday(input({ minutes: 5, core: coreOf(8) }))
    const s = (8 + 8 * SESSION.newRepeats) * TODAY.drillS
    expect(core!.minutes).toBe(Math.ceil(s / 60))
    expect(planToday(input({ minutes: 5, core: coreOf(8), items: known }))[0]!.minutes).toBe(2)
  })

  it('never puts the same pillar twice in a row', () => {
    const histories = [
      [],
      Array.from({ length: 5 }, () => log('prog:ii-V-I:G', 1)),
      Array.from({ length: 5 }, () => log('solo:three', 1)),
      Array.from({ length: 5 }, () => log('lick:pocket-pickup:D', 1)),
    ]
    const lick = tried('lick:pocket-pickup:D', -1)
    for (const minutes of MINUTES)
      for (const logs of histories)
        for (const items of [[], [lick], [lick, tried('sound:cutoff', -1)]]) {
          const pillars = planToday(input({ minutes, logs, items })).map((b) => b.pillar)
          expect(pillars.filter((p, i) => p === pillars[i - 1])).toEqual([])
        }
  })

  // P11-T1: no chord is open on a first day, so no comping: Answer the groove fills the slot
  // (P12-T2)
  it('gives an empty history a solo first, then Answer the groove, and no comping', () => {
    const core = planSession([], [], NOW)
    const blocks = planToday(input({ minutes: 60, core, items: [] }))
    expect(blocks.map((b) => b.pillar)).toEqual(['core', 'solo', 'jam', 'sound'])
    const [, soloBlock, jam, free] = blocks
    const vamp = GROOVES[0]!
    expect(soloBlock!.opens).toEqual({
      route: 'jam',
      grooveId: vamp.id,
      tonic: vamp.key.tonic,
      scale: vamp.soloScale,
      exercise: 'three',
      lick: null,
    })
    expect(soloBlock!.why).toBe(`New to you, over ${vamp.name}, in its own scale.`)
    // an Apply slot only solo could fill: call and response in the same key
    expect(jam!).toMatchObject({ kind: 'apply', title: 'Answer the groove: D minor' })
    expect(jam!.opens).toEqual({ ...soloBlock!.opens, exercise: 'answer' })
    // after a jam, not another: the Sound lab
    expect(free!.opens).toEqual({ route: 'lab', step: null })
  })

  it('gives the same plan for the same inputs, as plain data', () => {
    const a = planToday(input({ minutes: 60 }))
    expect(planToday(input({ minutes: 60 }))).toEqual(a)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
  })

  it('solos in the scale today’s session drills', () => {
    const [, s] = planToday(input({ minutes: 15, items: pastSets }))
    expect(s!.opens).toMatchObject({ route: 'jam', tonic: 4, scale: 'minor pentatonic' })
    expect(s!.title).toBe('Three-note solo: E minor pentatonic')
    expect(s!.why).toBe('New to you, in a scale from today’s session.')
  })

  it('takes a due exercise before a new one', () => {
    // a stray item no exercise names (an old import) is passed over
    const items = [tried('solo:three', 5), tried('solo:space', -2), tried('solo:gone', -9)]
    const [, s] = planToday(input({ minutes: 15, items: [...pastSets, ...items] }))
    expect(s!.opens).toMatchObject({ exercise: 'space' })
    expect(s!.why).toMatch(/^Due again,/)
  })

  it('comps a due progression as a scored run', () => {
    const prog = { ...tried('prog:ii-V-I:G', -1), unlocked: daysAgo(30) }
    const comp = planToday(input({ items: [prog] })).find((b) => b.pillar === 'comping')!
    expect(comp.opens).toMatchObject({ route: 'comp', tonic: 7, prog: 'ii-V-I' })
    expect(comp.title).toBe('Comp the ii–V–I in G')
    expect(comp.why).toBe('Due again.')
    // a row whose progression is gone is passed over, not a broken plan
    const gone = { ...tried('prog:gone:G', -9), unlocked: daysAgo(30) }
    const again = planToday(input({ items: [gone, prog] })).find((b) => b.pillar === 'comping')!
    expect(again.opens).toMatchObject({ prog: 'ii-V-I' })
    expect(() => planToday(input({ minutes: 5, items: [gone] }))).not.toThrow()
  })

  it('comps a shaped progression over a walking swing, a plain one over its mode’s first groove', () => {
    const comp = (id: string) =>
      planToday(input({ items: [{ ...tried(id, -1), unlocked: daysAgo(30) }] })).find(
        (b) => b.pillar === 'comping',
      )!.opens
    expect(comp('prog:ii-V-I-shells:G')).toMatchObject({ grooveId: 'medium-swing' })
    expect(comp('prog:minor-ii-V-i-rootless:D')).toMatchObject({ grooveId: 'minor-walk' })
    expect(comp('prog:ii-V-I:G')).toMatchObject({ grooveId: 'soul-groove' })
  })

  it('calls a progression never rated in any key new, starting at Roots, not due again (P11-T7)', () => {
    // open since its unlock, so due, but never played: Comp opens it at Roots
    const fresh = newItem('prog:ii-V-I:G', daysAgo(30), daysAgo(30))
    const comp = planToday(input({ items: [fresh] })).find((b) => b.pillar === 'comping')!
    expect(comp.opens).toMatchObject({ route: 'comp', prog: 'ii-V-I' })
    expect(comp.why).toBe('New to you: it starts at Roots, the backing waiting on each chord.')
    // rated in another key, it's known: Comp opens it at In time, and this key is due again
    const other = { ...tried('prog:ii-V-I:C', 5), unlocked: daysAgo(30) }
    const known = planToday(input({ items: [fresh, other] })).find((b) => b.pillar === 'comping')!
    expect(known.why).toBe('Due again.')
  })

  it('comps a groove no progression matches on its own chords, by a chord from today', () => {
    // E♭9 is the Neo-soul drift's ♭VII, not its home: the line mustn't claim home
    const core = {
      ...coreOf(0),
      drills: ['chord:E:min:root', 'chord:Eb:9:rootless'].map((id) => drillOf(id)),
    }
    const items = ['chord:F:min:root', 'chord:Bb:min:root', 'chord:Db:maj:root'].map((id) => ({
      ...tried(id, 5),
      unlocked: daysAgo(30),
    }))
    const comp = planToday(input({ core, items })).find((b) => b.pillar === 'comping')!
    expect(comp.title).toBe('Comp the Neo-soul drift in F minor')
    expect(comp.opens).toMatchObject({ route: 'comp', tonic: 5, prog: null })
    expect(comp.why).toMatch(/^E♭9.* is in today’s session, and this groove plays it\.$/)
  })

  it('grades a known progression in a new key only once its 7ths are open there', () => {
    // past the sets, the day's groove is the vamp in E: rated in D, it would open In time
    const triads = ['chord:E:min:root', 'chord:A:maj:root']
    const comp = (ids: string[], core = coreOf(12)) =>
      planToday(
        input({
          core,
          items: [
            ...pastSets,
            ...[...triads, 'prog:dorian-vamp:D', ...ids].map((id) => ({
              ...tried(id, 5),
              unlocked: daysAgo(30),
            })),
          ],
        }),
      ).find((b) => b.pillar === 'comping')!.opens
    const inE = { tonic: 4, prog: 'dorian-vamp' }
    const inD = { ...inE, tonic: 2 } // the set's own key, its chords all open
    expect(comp([])).toMatchObject(inD)
    expect(comp(['chord:E:m7:any'])).toMatchObject(inD)
    expect(comp(['chord:E:m7:any', 'chord:A:7:guide'])).toMatchObject(inE)
    expect(comp(['prog:dorian-vamp:E'])).toMatchObject(inE) // graded in E before
    // a day drilling E minor still comps in E, on the groove's own chords: nothing graded
    const core = { ...coreOf(0), drills: [scaleDrill, drillOf('chord:E:min:root')] }
    expect(comp([], core)).toMatchObject({ tonic: 4, prog: null })
  })

  it('solos in the key of today’s chords when the session drills no scale', () => {
    const core = { ...coreOf(0), drills: [drillOf('chord:E:min:root')] }
    const items = pastSets.filter((i) => i.id.startsWith('chord:')) // no scale open to solo in
    const [, s, , answer] = planToday(input({ core, items }))
    // E minor is the electro-funk vamp's home chord, moved to E
    expect(s!.opens).toMatchObject({ route: 'jam', tonic: 4 })
    expect(answer!.opens).toMatchObject({ tonic: 4, exercise: 'answer' })
    expect(s!.why).toBe('New to you, over a groove that plays E minor, from today’s session.')
  })
})

// P11-T1: Apply uses only what the learner has opened
describe('only what’s open', () => {
  const open = (...ids: string[]) => ids.map((id) => ({ ...tried(id, 5), unlocked: daysAgo(30) }))
  const notes = open('geo:C', 'geo:D', 'geo:E', 'geo:F', 'geo:G', 'geo:A', 'geo:B')

  it('gives a learner in the note names no comping, and Jam in the first set’s key', () => {
    const items = [...notes, ...open('scale:E:minPent:asc1')]
    for (const minutes of [15, 30] as const) {
      const blocks = planToday(input({ minutes, items }))
      expect(blocks.map((b) => b.pillar)).not.toContain('comping')
      expect(blocks[1]).toMatchObject({
        pillar: 'solo',
        opens: { route: 'jam', tonic: 2, scale: 'minor pentatonic' }, // not the drilled E minor
      })
    }
    // past the sets, a day drilling only note names solos in the open scale that's due
    const geoDrill = drillOf('geo:C')
    const core = { ...coreOf(0), drills: [geoDrill] }
    const due = { ...tried('scale:A:minPent:asc1', -1), unlocked: daysAgo(30) }
    const [, s] = planToday(input({ minutes: 15, core, items: [...pastSets, due] }))
    expect(s!.opens).toMatchObject({ tonic: 9, scale: 'minor pentatonic' })
    expect(s!.why).toBe('New to you, in a scale you’ve opened.')
  })

  it('with triads open and no progression rated, comps only a groove whose chords are all open', () => {
    // D minor alone: the vamp in D also plays G7, so no comping
    const dm = planToday(input({ items: [...notes, ...open('chord:D:min:root')] }))
    expect(dm.map((b) => b.pillar)).not.toContain('comping')
    // E minor and A major: the vamp in E is Em7 and A7, each with its triad open
    const items = [...notes, ...open('chord:E:min:root', 'chord:A:maj:root')]
    const comp = planToday(input({ items })).find((b) => b.pillar === 'comping')!
    expect(comp.title).toBe('Comp the Dorian funk vamp in E')
    expect(comp.opens).toMatchObject({ grooveId: GROOVES[0]!.id, tonic: 4, prog: 'dorian-vamp' })
  })
})

// P13-T2: a groove set's day stays on its groove
describe('a groove set', () => {
  const names = CURRICULUM.find((u) => u.id === 'geo-white')!.items.map((id) => tried(id, 5))
  const set1 = pastSets.filter((i) => /^(chord|scale):(D|G):/.test(i.id))
  const solo = (over: Partial<TodayInput>) =>
    planToday(input(over)).find((b) => b.pillar === 'solo')!

  it('solos in the scale of the set the session drills, else the groove’s own', () => {
    const drills = ['scale:D:dorian:asc1', 'scale:E:minPent:asc1', 'chord:G:maj:root']
    const core = { ...coreOf(0), drills: drills.map((id) => drillOf(id)) }
    expect(solo({ core, items: names })).toMatchObject({
      title: 'Three-note solo: D dorian',
      opens: { grooveId: 'electro-funk-vamp', tonic: 2, scale: 'dorian' },
    })
    expect(solo({ items: names }).opens).toMatchObject({ tonic: 2, scale: 'minor pentatonic' })
  })

  it('offers two exercises in the first set, however due another is, and all in the second', () => {
    const space = tried('solo:space', -9)
    expect(solo({ items: [...names, space] }).opens).toMatchObject({ exercise: 'three' })
    const three = tried('solo:three', 5)
    expect(solo({ items: [...names, space, three] }).opens).toMatchObject({ exercise: 'third' })
    const both = [space, three, tried('solo:third', -1)]
    expect(solo({ items: [...names, ...both] }).opens).toMatchObject({ exercise: 'third' })
    expect(solo({ items: [...names, ...set1, ...both] }).opens).toMatchObject({
      grooveId: 'soul-groove',
      tonic: 3,
      exercise: 'space',
    })
  })

  // P13-T3: Comp's block is a progression's run, so it has the ladder and a rating
  it('comps the progression its groove plays once its chords are open, at Roots until rated', () => {
    const comp = (...items: Item[]) =>
      planToday(input({ items: [...names, ...items] })).find((b) => b.pillar === 'comping')
    const chords = (...ids: string[]) => pastSets.filter((i) => ids.includes(i.id))
    const isNew = 'New to you: it starts at Roots, the backing waiting on each chord.'
    const vamp = { route: 'comp', grooveId: 'electro-funk-vamp', tonic: 2, prog: 'dorian-vamp' }
    const soul = { route: 'comp', grooveId: 'soul-groove', tonic: 3, prog: 'turnaround' }
    const one = chords('chord:D:min:root', 'chord:G:maj:root')
    expect(comp(one[0]!)).toBeUndefined()
    expect(comp(...one)).toMatchObject({
      ...{ title: 'Comp the Dorian funk vamp in D', why: isNew, opens: vamp },
    })
    // rated by an In time run: every day over its groove, and due when its card says so
    const run = (id: string, due: number) => ({ ...tried(id, due), unlocked: daysAgo(30) })
    expect(comp(...one, run('prog:dorian-vamp:D', 5))).toMatchObject({
      ...{ why: 'Over the Electro-funk vamp, today’s groove.', opens: vamp },
    })
    expect(comp(...one, run('prog:dorian-vamp:D', -1))).toMatchObject({
      ...{ why: 'Due again.', opens: vamp },
    })
    // still new when the chords' misses put comping first: not yet its hardest (P13-T3)
    const missed = Array.from({ length: 4 }, () => log('chord:G:7:any', 1))
    const first = planToday(input({ items: [...names, ...one], logs: missed }))[1]!
    expect(first).toMatchObject({ pillar: 'comping', why: isNew })
    // a run due in another key doesn't hold up the groove's own, still new
    expect(comp(...one, run('prog:ii-V-I:G', -9))).toMatchObject({ why: isNew, opens: vamp })

    // the second set: the vamp until the soul groove's four chords are open, then the turnaround,
    // new before the vamp's due run, and rated, after it
    const due = run('prog:dorian-vamp:D', -1)
    const eb = chords('chord:Eb:maj:root', 'chord:C:min:root', 'chord:F:min:root')
    expect(comp(...set1, ...eb)).toMatchObject({ opens: vamp })
    const two = [...set1, ...eb, ...chords('chord:Bb:maj:root'), due]
    expect(comp(...two)).toMatchObject({
      ...{ title: 'Comp the I–vi–ii–V turnaround in E♭', why: isNew, opens: soul },
    })
    expect(comp(...two, run('prog:turnaround:Eb', 5))).toMatchObject({ opens: vamp })
  })

  it('gives Answer the groove a slot of its own on its turn, and never comping’s', () => {
    const pillars = (minutes: 15 | 30 | 60, ...logs: ReviewLog[]) =>
      planToday(input({ minutes, items: [...names, ...set1], logs })).map((b) => b.pillar)
    const other = [1, 2, 3, 4].map((d) => log('geo:C', 3, d))
    const three = ['core', 'solo', 'comping', 'jam']
    expect(pillars(30, ...other)).toEqual(three)
    // rated on one of the last three practice days, or today: not yet
    for (const d of [0, 1, 2, 3])
      expect(pillars(30, ...other, log('solo:answer', 3, d))).toEqual(three.slice(0, 3))
    expect(pillars(30, ...other, log('solo:answer', 3, 4))).toEqual(three)
    // practice days, not calendar days: every fifth day, the last two both count
    expect(pillars(30, log('geo:C', 3, 5), log('solo:answer', 3, 10))).toEqual(three.slice(0, 3))
    expect(pillars(60, ...other)).toEqual([...three, 'sound'])
    expect(pillars(15, ...other)).toEqual(['core', 'solo'])
  })
})

describe('opt-in items', () => {
  // the priorities put solo and comping first; the lick's misses lately rank leads first, so
  // only the opt-in rule can keep a lick out
  const logs = Array.from({ length: 3 }, () => log('lick:pocket-pickup:D', 1))
  const pillars = (items: Item[]) =>
    planToday(input({ minutes: 60, items, logs })).map((b) => b.pillar)

  it('makes a lick an Apply block only once it’s been rated from memory', () => {
    expect(pillars([])).not.toContain('leads')
    expect(pillars([newItem('lick:pocket-pickup:D', daysAgo(3))])).not.toContain('leads')
    expect(pillars([tried('lick:gone-lick:D', -1)])).not.toContain('leads')
    expect(pillars([tried('lick:pocket-pickup:D', -1)])).toContain('leads')
    const blocks = planToday(
      input({ minutes: 30, items: [tried('lick:pocket-pickup:D', -1)], logs }),
    )
    const lick = blocks.find((b) => b.pillar === 'leads')
    expect(lick?.opens).toMatchObject({
      route: 'jam',
      lick: 'pocket-pickup',
      tonic: 2,
      exercise: null,
    })
  })

  it('suggests Match a sound only when a knob you’ve matched is due', () => {
    const free = (items: Item[]) => planToday(input({ minutes: 60, items })).at(-1)!
    expect(free([]).opens).not.toEqual({ route: 'lab', step: 'match' })
    expect(free([tried('sound:cutoff', 3)]).opens).not.toEqual({ route: 'lab', step: 'match' })
    // due but never matched: not opted in
    expect(free([newItem('sound:cutoff', daysAgo(3))]).opens).not.toEqual({
      route: 'lab',
      step: 'match',
    })
    expect(free([tried('sound:cutoff', -1)])).toMatchObject({
      kind: 'free',
      opens: { route: 'lab', step: 'match' },
      why: '1 knob is due.',
    })
  })
})

describe('rankPillars', () => {
  it('puts the pillar missed most lately first, and says so', () => {
    const logs = [
      ...Array.from({ length: 4 }, () => log('prog:ii-V-I:G', 1)),
      ...Array.from({ length: 4 }, () => log('solo:three', 3)),
    ]
    expect(rankPillars(logs, NOW)).toEqual(['comping', 'solo', 'leads'])
    const items = [{ ...tried('prog:ii-V-I:G', -1), unlocked: daysAgo(30) }] // open, due (P11-T1)
    const [, first, second] = planToday(input({ logs, items }))
    expect(first!.pillar).toBe('comping')
    expect(first!.why).toBe('Your hardest lately, so it comes first.')
    expect(second!.why).not.toMatch(/hardest/)
  })

  it('cites the logs only for the block they put first', () => {
    // solo missed most, the lick next: the lick jumps comping, but it isn't the hardest
    const logs = [
      ...Array.from({ length: 4 }, () => log('solo:three', 1)),
      log('lick:pocket-pickup:D', 1),
      log('lick:pocket-pickup:D', 1),
      log('lick:pocket-pickup:D', 3),
    ]
    const items = [tried('lick:pocket-pickup:D', -1)]
    const [, first, second] = planToday(input({ logs, items }))
    expect([first!.pillar, second!.pillar]).toEqual(['solo', 'leads'])
    expect(first!.why).not.toMatch(/hardest/) // solo is first by the priorities too
    expect(second!.why).not.toMatch(/hardest/)
  })

  it('counts Hard after Again, and ignores old attempts and too few', () => {
    const hard = Array.from({ length: 3 }, () => log('lick:pocket-pickup:D', 2))
    expect(rankPillars(hard, NOW)).toEqual(['leads', 'solo', 'comping'])
    const old = Array.from({ length: 5 }, () => log('prog:ii-V-I:G', 1, TODAY.days + 1))
    const few = [log('prog:ii-V-I:G', 1), log('prog:ii-V-I:G', 1)]
    expect(rankPillars([...old, ...few], NOW)).toEqual(['solo', 'comping', 'leads'])
  })
})

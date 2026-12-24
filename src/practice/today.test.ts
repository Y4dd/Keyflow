import type { Grade } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { GROOVES } from '../grooves/library.ts'
import { LICKS } from '../grooves/licks.ts'
import { CURRICULUM, UNLOCK } from './curriculum.ts'
import { drillOf, SCALE_BPM } from './drills.ts'
import { newItem, review, type Item, type ReviewLog } from './items.ts'
import { chordOf, scalePcs } from '../music/harmony.ts'
import { planSession, SESSION, type Plan } from './session.ts'
import {
  blockSet,
  FIRST_GOALS,
  MINUTES,
  planToday,
  rankPillars,
  TODAY,
  type Block,
  type TodayInput,
} from './today.ts'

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
/** The longest core session, TODAY.core's 40 places: 30 due, then 5 new, each expected back once. */
const longest: Plan = {
  ...coreOf(30),
  drills: [...coreOf(30).drills, ...Array(5).fill(drillOf('scale:D:minPent:asc1', { bpm: 60 }))],
}
/** Both of the first groove's goals Good, long ago: Today's blocks follow the sets (P13-T10). */
const met = FIRST_GOALS.map((id) => log(id, 3, 90))
const input = (over: Partial<TodayInput> = {}): TodayInput => ({
  minutes: 30,
  core: coreOf(12),
  items: [],
  logs: [],
  now: NOW,
  grooves: GROOVES,
  licks: LICKS,
  lastSolo: null,
  pedal: false,
  goals: met,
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

  it('holds one Apply at 5 and 15, two at 30, two and Free play at 60', () => {
    expect(kinds(planToday(input({ minutes: 5 })))).toEqual(['core', 'apply'])
    expect(kinds(planToday(input({ minutes: 15 })))).toEqual(['core', 'apply'])
    expect(kinds(planToday(input({ minutes: 30 })))).toEqual(['core', 'apply', 'apply'])
    expect(kinds(planToday(input({ minutes: 60 })))).toEqual(['core', 'apply', 'apply', 'free'])
  })

  // P14-T5
  it('gives a 5-minute day two minutes of drills, then three of playing', () => {
    // a week away: 16 note names due
    const items = CURRICULUM.filter((u) => u.id.startsWith('geo-'))
      .flatMap((u) => u.items)
      .slice(0, 16)
      .map((id, i) => ({ ...tried(id, -1 - i), unlocked: daysAgo(30) }))
    const plan = (minutes: 5 | 15) => {
      const core = planSession(items, [], NOW, null, [], false, TODAY.core[minutes])
      return { core, blocks: planToday(input({ minutes, core, items })) }
    }
    const { core, blocks } = plan(5)
    expect(core.drills.map((d) => d.item).sort()).toEqual(
      items
        .slice(-8)
        .map((i) => i.id)
        .sort(), // the most overdue
    )
    expect(blocks.map((b) => [b.title, b.minutes])).toEqual([
      ['Drills', 2],
      [expect.any(String), 3],
    ])
    expect(blocks[0]!.opens).toEqual({ route: 'practice', places: 8 })
    // eight wait: the next 5-minute day takes them, so nothing is said
    expect(blocks[0]!.why).toBe('8 due.')
    expect(plan(15).core.drills.length).toBeGreaterThan(8)
  })

  it('says a short day leaves reviews waiting only once the next couldn’t take them', () => {
    const why = (due: number, minutes: 5 | 15 = 5) =>
      planToday(input({ minutes, core: { ...coreOf(8), due }, items: known }))[0]!.why
    expect(why(16)).toBe('8 due.')
    expect(why(17)).toBe('8 of the 17 due, oldest first. A 15-minute day gets through more.')
    expect(why(17, 15)).toBe('8 due.')
  })

  it('takes turns at solo and Comp on a 5-minute day, both on today’s groove, goals met or not', () => {
    const items = [
      ...pastSets,
      { ...tried('prog:dorian-vamp:D', 5), unlocked: daysAgo(30) },
      { ...tried('prog:ii-V-I:G', -9), unlocked: daysAgo(30) }, // due, over another groove
      tried('lick:pocket-pickup:D', -9),
    ]
    const block = (comped: boolean, minutes: 5 | 15, goals = met) =>
      planToday(
        input({
          ...{ minutes, items, goals, core: coreOf(0) },
          lastSolo: { id: 'three', at: daysAgo(1).getTime(), ...(comped && { comped: true }) },
        }),
      )[0]!
    for (const goals of [met, []]) {
      const [solo, comp] = [block(true, 5, goals), block(false, 5, goals)]
      expect([solo.pillar, comp.pillar]).toEqual(['solo', 'comping'])
      expect(comp.opens).toMatchObject({ route: 'comp', prog: 'dorian-vamp' })
      expect(solo.opens).toMatchObject({
        grooveId: (comp.opens as { grooveId: string }).grooveId,
        tonic: (comp.opens as { tonic: number }).tonic,
      })
    }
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

  it('solos in the scale of today’s drills', () => {
    const [, s] = planToday(input({ minutes: 15, items: pastSets }))
    expect(s!.opens).toMatchObject({ route: 'jam', tonic: 4, scale: 'minor pentatonic' })
    expect(s!.title).toBe('Three-note solo: E minor pentatonic')
    expect(s!.why).toBe('New to you, in a scale from today’s drills.')
  })

  it('takes a due exercise before a new one', () => {
    // a stray item no exercise names (an old import) is passed over
    const items = [tried('solo:three', 5), tried('solo:space', -2), tried('solo:gone', -9)]
    const [, s] = planToday(input({ minutes: 15, items: [...pastSets, ...items] }))
    expect(s!.opens).toMatchObject({ exercise: 'space' })
    expect(s!.why).toMatch(/^Due again,/)
  })

  // P13-T9: the goal is 3 changes in 4, so the scale it names has to hold them
  it('opens Target the 3rd only in a scale with every chord’s 3rd, over any groove', () => {
    const rest = ['three', 'rest', 'motif', 'slide', 'space', 'blue'].map((e) =>
      tried(`solo:${e}`, 5),
    )
    const scales = ['minPent', 'blues', 'dorian', 'majPent', 'mixolydian', 'major']
    const opened = new Set<string>()
    for (const g of GROOVES)
      for (const root of ['D', 'Eb', 'G'])
        for (const drills of [[], ...scales.map((s) => [`scale:${root}:${s}:asc1`])]) {
          const core = { ...coreOf(0), drills: drills.map((id) => drillOf(id)) }
          const items = [...pastSets, ...rest]
          const s = planToday(input({ core, items, grooves: [g] })).find(
            (b) => b.pillar === 'solo',
          )!
          const o = s.opens
          if (o.route !== 'jam' || o.exercise !== 'third') {
            // none of its scales holds them all: another exercise, never one that can't be met
            expect(['neo-soul-drift', 'minor-walk']).toContain(g.id)
            continue
          }
          opened.add(g.id)
          expect([g.soloScale, ...g.altScales]).toContain(o.scale)
          for (const { rn } of g.progression)
            expect(scalePcs(o.scale, o.tonic), `${rn} over ${g.id}`).toContain(
              chordOf(rn, o.tonic).tones[1],
            )
        }
    expect(opened.size).toBe(GROOVES.length - 2)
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
    expect(comp.why).toMatch(/^E♭9.* is in today’s drills, and this groove plays it\.$/)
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
    expect(s!.why).toBe('New to you, over a groove that plays E minor, from today’s drills.')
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

  // P13-T9
  it('offers a slide, a phrase, a rhythm and the 3rds after three notes in the first set, all in the second', () => {
    const later = (id: string) => tried(id, 5)
    const space = tried('solo:space', -9) // however due, it waits for the second set
    const at = (...items: Item[]) => solo({ items: [...names, space, ...items] })
    const first = later('solo:three')
    const phrase = later('lick:pocket-pickup:D')
    const motif = later('solo:motif')
    expect(at().opens).toMatchObject({ exercise: 'three' })
    expect(at(first).opens).toMatchObject({ exercise: 'slide', scale: 'minor pentatonic' })
    const three = [first, later('solo:slide')]
    expect(at(...three)).toEqual({
      ...{ kind: 'apply', pillar: 'solo', minutes: expect.any(Number) },
      title: 'Pocket pickup in D',
      why: 'Not yet played from memory, a phrase on three notes.',
      opens: {
        ...{ route: 'jam', grooveId: 'electro-funk-vamp', tonic: 2, scale: 'minor pentatonic' },
        ...{ exercise: null, lick: 'pocket-pickup' },
      },
    })
    // rated in another key only, it's still new in the groove's
    expect(at(...three, later('lick:pocket-pickup:E')).opens).toMatchObject({
      lick: 'pocket-pickup',
    })
    expect(at(...three, phrase).opens).toMatchObject({ exercise: 'motif', lick: null })
    expect(at(...three, phrase, motif)).toMatchObject({
      title: 'Target the 3rd: D dorian', // neither D minor pentatonic nor blues has G7's B
      why: 'New to you, in a scale with every chord’s 3rd.',
      opens: { exercise: 'third', scale: 'dorian' },
    })
    expect(at(...three, tried('lick:pocket-pickup:D', -1), motif)).toMatchObject({
      ...{ title: 'Pocket pickup in D', why: 'Due again, a phrase on three notes.' },
    })
    expect(at(...three, phrase, motif, tried('solo:third', -1)).opens).toMatchObject({
      exercise: 'third',
    })
    expect(at(...set1, ...three, tried('solo:third', -1)).opens).toMatchObject({
      ...{ grooveId: 'soul-groove', tonic: 3, exercise: 'space' },
    })
  })

  it('offers Bend into it last, once a pedal has been seen (P14-T4)', () => {
    const set = ['solo:three', 'solo:slide', 'lick:pocket-pickup:D', 'solo:motif', 'solo:third']
    const items = [...names, ...set.map((id) => tried(id, 5))]
    expect(solo({ items, pedal: true })).toMatchObject({
      title: 'Bend into it: D minor pentatonic',
      opens: { grooveId: 'electro-funk-vamp', tonic: 2, exercise: 'bend' },
    })
    // not without one, not even when it's due from a bend key's runs in Jam
    const bent = [...items, tried('solo:bend', -1)]
    expect(solo({ items: bent }).opens).not.toMatchObject({ exercise: 'bend' })
    expect(solo({ items: bent, pedal: true }).opens).toMatchObject({ exercise: 'bend' })
  })

  describe('taking turns', () => {
    const reps = (i: Item, n: number): Item => ({ ...i, card: { ...i.card, reps: n } })
    /** The block's exercise or lick and its why's first words, after a last solo block on `id`
     *  `d` days ago, rated then or left (`rated` false). */
    const after = (id: string, d: number, items: Item[], rated = true) => {
      const item = id === 'pocket-pickup' ? 'lick:pocket-pickup:D' : `solo:${id}`
      const b = solo({
        items: [...names, tried('solo:slide', 9), ...items], // the slide's behind them
        logs: rated ? [log(item, 1, d)] : [],
        lastSolo: { id, at: daysAgo(d).getTime() },
      })
      const why = b.why.split(',')[0]
      return b.opens.route === 'jam' ? [b.opens.exercise ?? b.opens.lick, why] : null
    }
    const three = tried('solo:three', -1)
    const phrase = tried('lick:pocket-pickup:D', -0.5)
    const PHRASE = ['pocket-pickup', 'Not yet played from memory']

    it('gives a new one the block after a miss, then a due one, then the next new one', () => {
      expect(after('three', 1, [three])).toEqual(PHRASE)
      expect(after('pocket-pickup', 1, [three, phrase])).toEqual(['three', 'Due again'])
      expect(after('three', 1, [reps(three, 2), phrase])).toEqual(['motif', 'New to you'])
      // solo blocks, not days: Comp's days between have none
      expect(after('pocket-pickup', 9, [three, phrase])).toEqual(['three', 'Due again'])
      // a due one skipped was still its turn
      expect(after('three', 1, [three, phrase], false)).toEqual(['motif', 'New to you'])
    })

    // P13-T10: set 1 lasts until its goals are met, so one missed again and again, or a phrase never
    // rated, mustn't take every block
    it('never plays one twice running while there’s another, with nothing new left', () => {
      const rest = [tried('solo:motif', 5), tried('solo:third', 5)]
      expect(after('three', 1, [reps(three, 2), phrase, ...rest])).toEqual([
        'pocket-pickup',
        'Due again',
      ])
      // nothing else due: the longest since it was played
      const old = { ...rest[1]!, card: { ...rest[1]!.card, lastReviewAt: daysAgo(40) } }
      const later = tried('lick:pocket-pickup:D', 5)
      expect(after('three', 1, [reps(three, 2), later, rest[0]!, old])).toEqual([
        'third',
        'Its turn again',
      ])
    })

    it('lets the next new one past a phrase left before its rated pass, once', () => {
      expect(after('pocket-pickup', 1, [three], false)).toEqual(['motif', 'New to you'])
      expect(after('motif', 1, [tried('solo:three', 5), tried('solo:motif', 5)])).toEqual(PHRASE)
      // the only new one left: it takes turns with what's due, and comes when nothing is
      const rest = [tried('solo:motif', 5), tried('solo:third', 5)]
      expect(after('pocket-pickup', 1, [three, ...rest], false)).toEqual(['three', 'Due again'])
      expect(after('three', 1, [reps(three, 2), ...rest])).toEqual(PHRASE)
      const later = tried('solo:three', 5)
      expect(after('pocket-pickup', 1, [later, ...rest], false)![1]).toBe('Its turn again')
      expect(after('three', 1, [later, ...rest])).toEqual(PHRASE)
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

// P13-T10: the drills go on to the next set by themselves; the blocks wait for the first groove's goals
describe('staying on the first groove', () => {
  const vamp = { grooveId: 'electro-funk-vamp', tonic: 2 }
  const [third, prog] = FIRST_GOALS as [string, string]
  const open = ['chord:D:min:root', 'chord:G:maj:root', 'chord:Eb:maj:root']
  // past both sets, with the groove's chords open and a progression due elsewhere
  const items = [
    ...pastSets,
    ...open.map((id) => ({ ...tried(id, 5), unlocked: daysAgo(30) })),
    { ...tried('prog:ii-V-I:G', -9), unlocked: daysAgo(30) },
  ]
  const opens = (goals: ReviewLog[], over: Partial<TodayInput> = {}) =>
    planToday(input({ minutes: 60, items, goals, ...over }))
      .filter((b) => b.kind === 'apply')
      .map((b) => b.opens)

  it('keeps solo, Comp and Answer on the vamp until both goals have been Good', () => {
    const short = [[], [log(third, 3)], [log(prog, 4)], [log(third, 2), log(prog, 3)]]
    for (const goals of short) {
      const all = opens(goals)
      expect(all).toHaveLength(3)
      for (const o of all) expect(o).toMatchObject(vamp)
      expect(all.map((o) => (o.route === 'comp' ? o.prog : o.route))).toContain('dorian-vamp')
    }
    // another key's Good isn't this one's
    expect(opens([log(third, 3), log('prog:dorian-vamp:Db', 3)])[0]).toMatchObject(vamp)
    // a repeat's Good counts, and so does one from before the logs the plan ranks by
    const repeat = { ...log(prog, 3, 200), repeat: true, run: true } as ReviewLog
    const after = opens([log(third, 3, 200), repeat])
    expect(after.some((o) => o.route === 'comp' && o.prog === 'ii-V-I')).toBe(true)
    expect(after.filter((o) => o.route === 'jam').every((o) => o.tonic === 4)).toBe(true)
  })

  it('has no Comp block before the vamp’s chords are open, whatever else is due', () => {
    const due = { ...tried('prog:ii-V-I:G', -9), unlocked: daysAgo(30) }
    const all = opens([], { items: [due] })
    expect(all.every((o) => o.route === 'jam')).toBe(true)
    for (const o of all) expect(o).toMatchObject(vamp)
  })

  it('names the groove being practised for Learn too (P13-T12), from the same rule', () => {
    const second = pastSets.filter((i) => /^(chord|scale):(D|G):/.test(i.id))
    expect(blockSet({ items: [], goals: [] })).toBe('electro-funk-vamp') // a first visit
    expect(blockSet({ items: second, goals: [] })).toBe('electro-funk-vamp') // the drills moved on
    expect(blockSet({ items, goals: [log(third, 3)] })).toBe('electro-funk-vamp')
    expect(blockSet({ items: [], goals: met })).toBe('electro-funk-vamp') // its drills aren't settled
    expect(blockSet({ items: pastSets, goals: met })).toBeNull()
    const names = CURRICULUM.find((u) => u.id === 'geo-white')!.items.map((id) => tried(id, 5))
    expect(blockSet({ items: [...names, ...second], goals: met })).toBe('soul-groove')
  })

  it('gives a day’s one slot to solo and Comp in turn, however hard one is', () => {
    const only = (lastSolo: TodayInput['lastSolo'], over: Partial<TodayInput> = {}) =>
      planToday(input({ minutes: 15, items, goals: [], lastSolo, ...over })).map((b) => b.pillar)
    const logs = Array.from({ length: 5 }, () => log('solo:three', 1))
    const at = daysAgo(1).getTime()
    expect(only(null)).toEqual(['core', 'solo'])
    expect(only({ id: 'three', at }, { logs })).toEqual(['core', 'comping'])
    expect(only({ id: 'three', at, comped: true })).toEqual(['core', 'solo'])
    // no chord of it open: solo again; the goals met, the harder one again
    expect(only({ id: 'three', at }, { items: [] })).toEqual(['core', 'solo'])
    expect(only({ id: 'three', at }, { logs, goals: met })).toEqual(['core', 'solo'])
  })
})

describe('opt-in items', () => {
  // the priorities put solo and comping first; the lick's misses lately rank leads first, so
  // only the opt-in rule can keep a lick out
  const logs = Array.from({ length: 3 }, () => log('lick:stab-and-answer:D', 1))
  const pillars = (items: Item[]) =>
    planToday(input({ minutes: 60, items, logs })).map((b) => b.pillar)

  it('makes a lick an Apply block only once it’s been rated from memory', () => {
    expect(pillars([])).not.toContain('leads')
    expect(pillars([newItem('lick:stab-and-answer:D', daysAgo(3))])).not.toContain('leads')
    expect(pillars([tried('lick:gone-lick:D', -1)])).not.toContain('leads')
    expect(pillars([tried('lick:stab-and-answer:D', -1)])).toContain('leads')
    const blocks = planToday(
      input({ minutes: 30, items: [tried('lick:stab-and-answer:D', -1)], logs }),
    )
    const lick = blocks.find((b) => b.pillar === 'leads')
    expect(lick?.opens).toMatchObject({
      route: 'jam',
      lick: 'stab-and-answer',
      tonic: 2,
      exercise: null,
    })
  })

  // P13-T9
  it('never plays one lick as both the solo and the leads block of a day', () => {
    const licksOf = (...items: Item[]) =>
      planToday(input({ minutes: 60, items, logs })).flatMap((b) =>
        b.opens.route === 'jam' && b.opens.lick ? [`${b.pillar} ${b.opens.lick}`] : [],
      )
    const phrase = (due: number) => tried('lick:pocket-pickup:D', due)
    expect(licksOf(phrase(-1))).toEqual(['solo pocket-pickup'])
    expect(licksOf(phrase(-1), tried('lick:pocket-pickup:E', -2))).toEqual(['solo pocket-pickup'])
    expect(licksOf(phrase(-2), tried('lick:stab-and-answer:D', -1)).sort()).toEqual([
      ...['leads stab-and-answer', 'solo pocket-pickup'],
    ])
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
      log('lick:stab-and-answer:D', 1),
      log('lick:stab-and-answer:D', 1),
      log('lick:stab-and-answer:D', 3),
    ]
    const items = [tried('lick:stab-and-answer:D', -1)]
    const [, first, second] = planToday(input({ logs, items }))
    expect([first!.pillar, second!.pillar]).toEqual(['solo', 'leads'])
    expect(first!.why).not.toMatch(/hardest/) // solo is first by the priorities too
    expect(second!.why).not.toMatch(/hardest/)
  })

  it('counts the first set’s phrase as solo, so missing it can’t give a lick solo’s slot (P13-T9)', () => {
    const missed = Array.from({ length: 4 }, () => log('lick:pocket-pickup:D', 1))
    expect(rankPillars(missed, NOW)).toEqual(['solo', 'comping', 'leads'])
    const known = Array.from({ length: 4 }, () => log('prog:dorian-vamp:D', 2))
    expect(rankPillars([...missed, ...known], NOW)).toEqual(['solo', 'comping', 'leads'])
  })

  it('counts Hard after Again, and ignores old attempts and too few', () => {
    const hard = Array.from({ length: 3 }, () => log('lick:stab-and-answer:D', 2))
    expect(rankPillars(hard, NOW)).toEqual(['leads', 'solo', 'comping'])
    const old = Array.from({ length: 5 }, () => log('prog:ii-V-I:G', 1, TODAY.days + 1))
    const few = [log('prog:ii-V-I:G', 1), log('prog:ii-V-I:G', 1)]
    expect(rankPillars([...old, ...few], NOW)).toEqual(['solo', 'comping', 'leads'])
  })
})

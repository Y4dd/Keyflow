import type { Grade } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { GROOVES } from '../grooves/library.ts'
import { chordOf } from '../music/harmony.ts'
import { drillOf, type Drill } from './drills.ts'
import { CURRICULUM, stagesOf } from './curriculum.ts'
import { newItem, review, type Item } from './items.ts'
import {
  buildSession,
  comeBack,
  comesBack,
  chordJam,
  freshOf,
  nameOf,
  dueWhen,
  interleave,
  jamOf,
  newItemCap,
  planSession,
  earCap,
  endOf,
  type Try,
  SESSION,
} from './session.ts'

const NOW = new Date('2026-11-27T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000)
/** An unlocked item due `d` days ago. */
const due = (id: string, d = 1): Item => newItem(id, daysAgo(d), daysAgo(d))
/** An unlocked item reviewed Good just now, so not due. */
const fresh = (id: string): Item =>
  review(due(id), 3, { ms: 900, hintLevel: 0, wrongNotes: 0 }, NOW).item
const type = (id: string) => id.split(':')[0]
const repeats = (ids: string[]) => ids.slice(1).filter((id, i) => type(id) === type(ids[i]!))
const ratings = (good: number, again: number): Grade[] => [
  ...Array<Grade>(good).fill(3),
  ...Array<Grade>(again).fill(1),
]

describe('interleave', () => {
  it('keeps the same type apart whenever the mix allows', () => {
    const ids = ['chord:D:min:root', 'chord:E:min:root', 'chord:F:min:root', 'chord:G:min:root']
    const mixed = interleave([...ids, 'scale:D:minPent:asc1', 'geo:C', 'rn:G:major:vi'])
    expect(repeats(mixed)).toEqual([])
    expect(new Set(mixed).size).toBe(7)
  })

  it('repeats a type only as often as it must', () => {
    const ids = ['chord:D:min:root', 'chord:E:min:root', 'chord:F:min:root', 'geo:C']
    expect(repeats(interleave(ids))).toHaveLength(1)
  })

  it('moves to another key within a type', () => {
    const ids = ['chord:D:min:root', 'chord:D:maj:root', 'chord:E:min:root']
    expect(interleave(ids)).toEqual(['chord:D:min:root', 'chord:E:min:root', 'chord:D:maj:root'])
  })

  it('never opens with the item shown just before', () => {
    expect(interleave(['geo:C', 'geo:D'], 'geo:C')[0]).toBe('geo:D')
    expect(interleave(['geo:C', 'chord:E:min:root'], 'geo:D')[0]).toBe('chord:E:min:root')
  })
})

describe('newItemCap', () => {
  it.each([
    ['too few attempts to judge', ratings(3, 0), SESSION.newItems.normal],
    ['above 90%', ratings(19, 1), SESSION.newItems.high],
    ['between', ratings(16, 4), SESSION.newItems.normal],
    ['below 70%', ratings(13, 7), SESSION.newItems.low],
    [
      'only the latest window counts',
      [...ratings(0, 30), ...ratings(20, 0)],
      SESSION.newItems.high,
    ],
  ])('%s', (_, r, cap) => expect(newItemCap(r)).toBe(cap))

  it('stays within learning-design.md’s 2 to 4', () => {
    for (const n of Object.values(SESSION.newItems)) expect(n >= 2 && n <= 4).toBe(true)
  })
})

describe('buildSession', () => {
  it('starts a new learner on the curriculum’s first items', () => {
    const s = buildSession([], [], NOW)
    expect(s.map((d) => d.item)).toEqual(['geo:C', 'geo:D', 'geo:E'])
  })

  it('serves due items first, most overdue first within a type, then new ones', () => {
    const items = [due('geo:D', 1), due('geo:C', 3), fresh('geo:E'), due('scale:D:minPent:asc1', 2)]
    const s = buildSession(items, [], NOW).map((d) => d.item)
    expect(s.slice(0, 3)).toEqual(['geo:C', 'scale:D:minPent:asc1', 'geo:D'])
    expect(s).not.toContain('geo:E') // not due yet
    expect(s.slice(3)).toEqual(['geo:F', 'geo:G', 'geo:A']) // white keys still to unlock
  })

  it('leaves locked items out', () => {
    const locked = newItem('geo:C', daysAgo(5))
    expect(buildSession([locked], [], NOW).map((d) => d.item)).toEqual([
      'geo:C', // offered as new, not as a review
      'geo:D',
      'geo:E',
    ])
  })

  it('caps the due reviews and still offers new items', () => {
    // 24 due triads; the white keys are still new
    const triads = CURRICULUM.flatMap((u) => u.items).filter((id) => /:(min|maj):root$/.test(id))
    const items = triads.map((id) => due(id))
    const s = buildSession(items, [], NOW)
    expect(s).toHaveLength(SESSION.dueCap + SESSION.newItems.normal)
    // opened triads stay as reviews; new items come from the first stage, note names
    expect(s.slice(SESSION.dueCap).every((d) => d.item.startsWith('geo:'))).toBe(true)
  })

  it('adds new items by the success rate', () => {
    expect(buildSession([], ratings(20, 0), NOW)).toHaveLength(SESSION.newItems.high)
    expect(buildSession([], ratings(10, 10), NOW)).toHaveLength(SESSION.newItems.low)
  })

  it('builds a new chord, plays a due one, and times scales', () => {
    // note names, the groove sets and scales stable, so triads open
    const stage = stagesOf()
    const before = CURRICULUM.filter((x) => x.set || stage.get(x.id)! < 2).flatMap((x) => x.items)
    const stable = before.map((id) => {
      const item = due(id, 30)
      return { ...item, card: { ...item.card, stability: 30, dueAt: daysAgo(-9) } }
    })
    const s = buildSession(
      [...stable, due('chord:E:min:root'), due('scale:D:minPent:asc1')],
      [],
      NOW,
    )
    expect(s.find((d) => d.item === 'chord:E:min:root')?.kind).toBe('chord')
    const others = s.filter((d) => d.item.startsWith('chord:') && d.item !== 'chord:E:min:root')
    expect(others.map((d) => d.kind)).toContain('build')
    const scale = s.find((d) => d.kind === 'scale')
    expect(scale?.kind === 'scale' && scale.bpm).toBe(70)
  })

  it('says what to look and listen for before a chord quality’s first drill, once (P4-T16)', () => {
    const stage = stagesOf()
    const before = CURRICULUM.filter((x) => x.set || stage.get(x.id)! < 2).flatMap((x) => x.items)
    const stable = before.map((id) => {
      const item = due(id, 30)
      return { ...item, card: { ...item.card, stability: 30, dueAt: daysAgo(-9) } }
    })
    const intros = (items: Item[]) =>
      buildSession([...stable, ...items], ratings(20, 0), NOW).filter((d) =>
        d.detail?.includes('It sounds'),
      )
    const minor = /^chord:[^:]+:min:/
    const fresh1 = buildSession(stable, ratings(20, 0), NOW).filter((d) => minor.test(d.item))
    expect(fresh1.length).toBeGreaterThan(1)
    expect(intros([]).map((d) => d.item)).toEqual([fresh1[0]!.item])
    // a minor triad drilled before: minor is no longer new
    expect(intros([fresh('chord:E:min:root')])).toEqual([])
  })

  it('skips rows no drill can play', () => {
    expect(
      buildSession([due('lick:riff1:C')], ratings(10, 0), NOW).map((d) => d.item),
    ).not.toContain('lick:riff1:C')
  })
})

// P3-T4: a progression item has no drill until the comping run (P3-T11), so sessions skip it
describe('progression items', () => {
  const progs = CURRICULUM.filter((x) => x.track === 'progressions').flatMap((x) => x.items)

  it('are left out of a session while open and due', () => {
    const items = progs.map((id) => due(id))
    const prog = (d: { item: string }) => d.item.startsWith('prog:')
    expect(buildSession(items, [], NOW).filter(prog)).toEqual([])
    expect(planSession(items, [], NOW).drills.filter(prog)).toEqual([])
  })
})

describe('jamOf', () => {
  const jam = (...items: Item[]) => jamOf(buildSession(items, [], NOW), GROOVES)

  it('offers the last scale practised, in its key, on a groove that solos in it', () => {
    expect(jam(due('scale:Eb:majPent:asc1'), due('scale:F:dorian:asc1', 2))).toEqual({
      grooveId: 'soul-groove',
      scale: 'major pentatonic',
      tonic: 3,
      root: 'Eb',
    })
  })

  it('skips a scale no groove offers, and offers nothing without one', () => {
    expect(jam(due('scale:A:mixolydian:asc1'))).toBeNull()
    expect(jam(due('scale:D:minPent:asc1', 2), due('scale:A:mixolydian:asc1'))).toMatchObject({
      grooveId: 'electro-funk-vamp',
      tonic: 2,
    })
    expect(jam()).toBeNull()
  })
})

describe('planSession', () => {
  // every white key unlocked, so no new item opens until they are stable for a week
  const white = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map((n) => fresh(`geo:${n}`))
  const good = (id: string, rating: Grade) =>
    review(due(id, 3), rating, { ms: 900, hintLevel: 0, wrongNotes: 0 }, NOW).item

  it('plays the day’s drills while there are any', () => {
    const plan = planSession([...white.slice(1), due('geo:C')], [], NOW)
    expect(plan.kind).toBe('core')
    expect(plan.drills.map((d) => d.item)).toEqual(['geo:C'])
    expect(plan.due).toBe(1)
  })

  it('a new learner still gets new items', () => {
    const plan = planSession([], [], NOW)
    expect(plan.kind).toBe('core')
    expect(plan.drills.map((d) => d.item)).toEqual(['geo:C', 'geo:D', 'geo:E'])
    expect(plan.nextDue).toBeNull()
  })

  it('once nothing is due or new: the least known first, capped, interleaved, no new ones', () => {
    const roots = ['D', 'Eb', 'Db', 'F', 'A', 'E', 'G', 'C', 'Bb', 'Ab']
    const items = [
      ...white.map((i) =>
        i.id === 'geo:G' ? good('geo:G', 4) : i.id === 'geo:D' ? good('geo:D', 2) : i,
      ),
      ...roots.map((r) => fresh(`chord:${r}:min:root`)),
    ]
    const plan = planSession(items, [], NOW)
    expect(plan.kind).toBe('more')
    const ids = plan.drills.map((d) => d.item)
    expect(ids).toHaveLength(SESSION.extra)
    expect(ids[0]).toBe('geo:D') // the Hard one
    expect(type(ids[1]!)).toBe('chord') // interleaved
    expect(ids).not.toContain('geo:G') // the Easy one is the best known
    expect(plan.drills.some((d) => d.kind === 'build')).toBe(false) // reviews, not new items
    expect(plan.due).toBe(0)
    expect(plan.nextDue!.getTime()).toBeGreaterThan(NOW.getTime())
  })

  // P14-T5
  it('keeps a short day to its places: the most overdue first, new items in the time left', () => {
    const roots = ['D', 'Eb', 'Db', 'F', 'A', 'E', 'G', 'C', 'Bb', 'Ab']
    const plan = (items: Item[], places?: number) =>
      planSession(items, [], NOW, null, [], false, places)
    const ids = (p: ReturnType<typeof plan>) => p.drills.map((d) => d.item)
    const late = roots.map((r, i) => due(`chord:${r}:min:root`, 20 - i))
    // ear items count too, by how late they are: one due today takes no older chord's place
    const ears = [due('ear:degree:1', 30), due('ear:degree:5', 1)]
    const full = plan([...late, ...ears], 8)
    expect(ids(full).sort()).toEqual(['ear:degree:1', ...late.slice(0, 7).map((i) => i.id)].sort())
    expect(full.due).toBe(12)
    // no more than a third are ear items, however late, and other reviews take the places over
    const lateEars = ['1', '3', '4', '5', '6'].map((n, i) => due(`ear:degree:${n}`, 40 - i))
    const mixed = ids(plan([...lateEars, ...late.slice(0, 7)], 8))
    expect(mixed).toHaveLength(8)
    expect(mixed.filter((id) => id.startsWith('ear:')).sort()).toEqual([
      'ear:degree:1',
      'ear:degree:3',
      'ear:degree:4',
    ])
    expect(mixed.filter((id) => id.startsWith('chord:'))).toHaveLength(5)
    // a new item takes two places, the time of its repeat too
    for (const [places, news] of [
      [8, 2],
      [5, 1],
      [4, 0],
    ] as const) {
      const p = ids(
        plan(
          ['C', 'D', 'E'].map((n) => due(`geo:${n}`)),
          places,
        ),
      )
      expect(p.slice(0, 3).sort()).toEqual(['geo:C', 'geo:D', 'geo:E'])
      expect(p.length - 3, `${places} places`).toBe(news)
    }
    expect(ids(plan(white, 4))).toHaveLength(4) // Practice more keeps to them too
  })

  it('plays Practice more when asked, even with drills due or new items waiting (P7-T8 backlog)', () => {
    const plan = planSession([...white.slice(1), due('geo:C')], [], NOW, null, [], true)
    expect(plan.kind).toBe('more')
    expect(plan.drills.some((d) => d.kind === 'build')).toBe(false) // nothing new
    // with nothing open, the day's drills: a new learner has nothing to practise more of
    expect(planSession([], [], NOW, null, [], true).kind).toBe('core')
  })

  it('never opens a Practice more session with the item just shown', () => {
    const plan = planSession(white, [], NOW, 'geo:C')
    expect(plan.kind).toBe('more')
    expect(plan.drills[0]!.item).not.toBe('geo:C')
  })
})

describe('dueWhen', () => {
  const now = new Date(2026, 10, 29, 9, 0)
  it.each([
    [new Date(2026, 10, 29, 9, 0, 20), 'in 1 minute'],
    [new Date(2026, 10, 29, 9, 20), 'in 20 minutes'],
    [new Date(2026, 10, 29, 10, 10), 'in 1 hour'],
    [new Date(2026, 10, 29, 21, 0), 'in 12 hours'],
    [new Date(2026, 10, 30, 1, 0), 'tomorrow'],
    [new Date(2026, 11, 3, 8, 0), 'in 4 days'],
  ])('%s', (next, said) => expect(dueWhen(next, now)).toBe(said))
})

describe('ear items (P4-T4)', () => {
  const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  const ears = (ids: string[]) => ids.filter((id) => id.startsWith('ear:'))
  /** Unlocked, not due, at the stable line: what opens the next units. */
  const stable = (id: string): Item => {
    const item = fresh(id)
    return { ...item, card: { ...item.card, stability: 7 } }
  }

  it('mix in at most half as many as the other drills, spread out', () => {
    const items = [
      ...['C', 'D', 'E', 'F', 'G'].map((n) => due(`geo:${n}`)),
      ...['1', '5', '3', '2', '4', '6'].map((d) => due(`ear:degree:${d}`)),
    ]
    const ids = buildSession(items, ratings(10, 0), NOW).map((d) => d.item)
    const others = ids.length - ears(ids).length
    expect(others).toBe(7) // five due, then geo:A and geo:B new
    expect(ears(ids)).toEqual(['ear:degree:1', 'ear:degree:5', 'ear:degree:3', 'ear:degree:2'])
    expect(ears(ids)).toHaveLength(earCap(others))
    expect(repeats(ids.slice(0, 9))).toEqual([]) // the due part alternates; then geo:A, geo:B
  })

  it('still make a session when only ear items are due', () => {
    const items = [due('ear:degree:1'), ...WHITE.map((n) => fresh(`geo:${n}`))]
    const plan = planSession(items, ratings(10, 0), NOW)
    expect(plan.kind).toBe('core')
    expect(plan.drills.map((d) => d.item)).toEqual(['ear:degree:1'])
  })

  it('open one new ear item a session once the white keys are stable', () => {
    const ids = buildSession(
      WHITE.map((n) => stable(`geo:${n}`)),
      ratings(10, 0),
      NOW,
    ).map((d) => d.item)
    expect(ears(ids)).toEqual(['ear:degree:1'])
    expect(ids).toHaveLength(SESSION.newItems.high + SESSION.earNew) // all Good: 4 new
  })

  it('size every phrase by the phrase items’ attempts (P4-T3)', () => {
    const good = { rating: 3 as Grade, hintLevel: 0 }
    // 2 → 4 notes, then an Again: 3
    const logs = [...Array(6).fill(good), { rating: 1 as Grade, hintLevel: 0 }]
    const notes = (d: { kind: string; cue?: unknown[] }) => (d.cue?.length ?? 0) - 16 // the cadence's 16
    const items = [due('ear:phrase:home'), due('ear:phrase:major'), due('geo:C'), due('geo:D')]
    const core = planSession(items, ratings(10, 0), NOW, null, logs)
    const byItem = new Map(core.drills.map((d) => [d.item, notes(d)]))
    expect(byItem.get('ear:phrase:home')).toBe(3)
    expect(byItem.get('ear:phrase:major')).toBe(3)
    // with no logs (the database unreadable) a phrase starts at its shortest
    const plain = planSession(items, ratings(10, 0), NOW)
    expect(plain.drills.filter((d) => d.item.startsWith('ear:phrase:')).map(notes)).toEqual([2, 2])
  })

  it('keep to the cap in Practice more', () => {
    const items = [
      ...WHITE.map((n) => fresh(`geo:${n}`)),
      ...['1', '5', '3', '2', '4', '6'].map((d) => fresh(`ear:degree:${d}`)),
    ]
    const plan = planSession(items, ratings(10, 0), NOW)
    expect(plan.kind).toBe('more')
    expect(ears(plan.drills.map((d) => d.item))).toHaveLength(earCap(WHITE.length))
  })
})

// P4-T19 audit: the session's end names what was new and one place to use it (checklist rule 12)
describe('the new items at the end', () => {
  it.each([
    ['geo:F#', {}, 'the note F♯'],
    ['chord:E:min:root', {}, 'E minor, root position'],
    ['chord:F:m7:inv1', {}, 'Fm7, 1st inversion'],
    ['chord:E:min:root', { build: true }, 'E minor'],
    ['chord:D:min:contrast', {}, 'D major to D minor'],
    ['scale:D:minPent:asc1', { bpm: 80 }, 'D minor pentatonic'],
    ['rn:C:major:ii', {}, 'the ii chord in C'],
    ['ear:degree:b3', {}, 'hearing ♭3'],
    ['ear:chord:m7', {}, 'hearing minor 7ths'],
    ['ear:phrase:home', {}, 'playing back phrases on 1, 3 and 5'],
    ['ear:key:minor', {}, 'finding home in a minor groove'],
  ])('calls %s by what it is', (id, opts, name) => {
    expect(nameOf(drillOf(id, opts))).toBe(name)
  })

  it('offers a new chord in a groove where it sounds, moved to its root', () => {
    // the electro-funk vamp's i7 holds a minor triad on its root
    expect(chordJam(drillOf('chord:E:min:root'), GROOVES)).toEqual({
      grooveId: 'electro-funk-vamp',
      scale: 'minor pentatonic',
      tonic: 4,
      root: 'E',
      chord: 'E minor',
    })
    // and the jam really plays it there
    const jam = chordJam(drillOf('chord:A:m7:root'), GROOVES)!
    const g = GROOVES.find((g) => g.id === jam.grooveId)!
    const tones = g.progression.map(({ rn }) => chordOf(rn, jam.tonic).tones.toSorted())
    expect(tones).toContainEqual([0, 4, 7, 9]) // A C E G
    // a home chord before another step: C major is the soul groove's I, not the vamp's IV7
    expect(chordJam(drillOf('chord:C:maj:root'), GROOVES)).toMatchObject({
      grooveId: 'soul-groove',
      tonic: 0,
    })
    // no home chord holds G7, so the vamp's IV7 does, in D minor: the root names the key
    expect(chordJam(drillOf('chord:G:7:root'), GROOVES)).toEqual({
      grooveId: 'electro-funk-vamp',
      scale: 'minor pentatonic',
      tonic: 2,
      root: 'D',
      chord: 'G7',
    })
  })

  it('offers nothing for a chord no groove holds, or a note', () => {
    expect(chordJam(drillOf('chord:C:aug:root'), GROOVES)).toBeNull() // C dim is B♭ minor's iiø7 (P10-T4)
    // F/G's notes fit an F9, a chord over F, not G: its place is the Comp runs
    expect(chordJam(drillOf('chord:F:maj:over2'), GROOVES)).toBeNull()
    expect(chordJam(drillOf('geo:C'), GROOVES)).toBeNull()
  })

  // P13-T2: G major alone would offer the soul groove in G, F minor the vamp in F
  it('offers a groove set’s new item over the set’s own groove, in its key', () => {
    for (const [set, tonic] of [
      ['electro-funk-vamp', 2],
      ['soul-groove', 3],
    ] as const) {
      const ids = CURRICULUM.filter((u) => u.set === set).flatMap((u) => u.items)
      for (const { item, jam } of freshOf(
        ids.map((id) => drillOf(id)),
        [],
        GROOVES,
      ))
        expect(jam, item).toMatchObject({ grooveId: set, tonic })
    }
    const [g] = freshOf([drillOf('chord:G:maj:root', { build: true })], [], GROOVES)
    expect(g!.jam).toMatchObject({ grooveId: 'electro-funk-vamp', chord: 'G major' })
  })

  it('takes only the items not unlocked before the session', () => {
    const session = ['geo:C', 'chord:E:min:root', 'scale:D:minPent:asc1'].map((id) => drillOf(id))
    expect(freshOf(session, [due('geo:C')], GROOVES)).toEqual([
      {
        item: 'chord:E:min:root',
        name: 'E minor, root position',
        jam: expect.objectContaining({ chord: 'E minor' }),
      },
      {
        item: 'scale:D:minPent:asc1',
        name: 'D minor pentatonic',
        jam: expect.objectContaining({ scale: 'minor pentatonic', tonic: 2 }),
      },
    ])
  })
})

describe('comesBack (P11-T6)', () => {
  it('says whether a try brings its item back, as comeBack queues it', () => {
    const rest = ['geo:D', 'geo:E', 'geo:F'].map((id) => drillOf(id, { bpm: 60 }))
    const cases = [
      [1, 1, false], // a due item's Again
      [2, 1, false], // a due item's Hard: no
      [2, 1, true], // a new item's Hard
      [2, 2, false], // a repeat's Hard
      [3, 2, true], // Good: no
      [1, SESSION.tries, true], // its last try: no
      [null, 1, true], // nothing tried: no
    ] as const
    for (const [rating, tries, isNew] of cases)
      expect(comesBack(rating, tries, isNew)).toBe(
        comeBack(rest, drillOf('geo:C', { bpm: 60 }), rating, tries, isNew).length > rest.length,
      )
    expect(cases.map(([r, t, n]) => comesBack(r, t, n))).toEqual([
      true,
      false,
      true,
      true,
      false,
      false,
      false,
    ])
  })
})

describe('comeBack (P11-T2)', () => {
  const d = (id: string) => drillOf(id, { bpm: 60 })
  const ids = (q: readonly { item: string }[]) => q.map((x) => x.item)
  const rest = ['geo:D', 'geo:E', 'geo:F'].map(d)
  const chord = drillOf('chord:E:min:root', { build: true, intro: true })

  it('brings a missed new item back after two other drills', () => {
    expect(ids(comeBack(rest, d('geo:C'), 1, 1, true))).toEqual([
      'geo:D',
      'geo:E',
      'geo:C',
      'geo:F',
    ])
    // slow or helped (Hard) isn't unaided either, for a new item
    expect(ids(comeBack(rest, d('geo:C'), 2, 1, true))).toContain('geo:C')
  })

  it('stops once a try is Good or Easy, or after three tries', () => {
    expect(ids(comeBack(rest, d('geo:C'), 3, 2, true))).toEqual(ids(rest))
    expect(ids(comeBack(rest, d('geo:C'), 4, 1, true))).toEqual(ids(rest))
    expect(ids(comeBack(rest, d('geo:C'), 1, 2, true))).toContain('geo:C')
    expect(ids(comeBack(rest, d('geo:C'), 1, SESSION.tries, true))).toEqual(ids(rest))
  })

  it('brings a due item back only when its first try is Again; a repeat until unaided', () => {
    expect(ids(comeBack(rest, d('geo:C'), 2, 1, false))).toEqual(ids(rest))
    expect(ids(comeBack(rest, d('geo:C'), 1, 1, false))).toContain('geo:C')
    expect(ids(comeBack(rest, d('geo:C'), 2, 2, false))).toContain('geo:C')
  })

  it('leaves a skip with nothing tried alone', () => {
    expect(ids(comeBack(rest, d('geo:C'), null, 1, true))).toEqual(ids(rest))
  })

  it('comes last when fewer than two are left, straight back when none are', () => {
    expect(ids(comeBack(rest.slice(0, 1), d('geo:C'), 1, 1, true))).toEqual(['geo:D', 'geo:C'])
    expect(ids(comeBack([], d('geo:C'), 1, 1, true))).toEqual(['geo:C'])
  })

  it('builds a new chord again without its first-time intro', () => {
    const [, , again] = comeBack(rest, chord, 1, 1, true)
    expect(again).toMatchObject({ kind: 'build', item: 'chord:E:min:root' })
    expect(again!.detail).toBe(drillOf('chord:E:min:root', { build: true }).detail)
    expect(again!.detail).not.toBe(chord.detail)
  })
})

describe('endOf (P11-T2 audit)', () => {
  const chord = drillOf('chord:E:min:root', { build: true })
  const d = (id: string) => drillOf(id, { bpm: 60 })
  const t = (drill: Drill, how: Try['how'], rating: Grade | null): Try => ({ drill, how, rating })

  // 5 items, the new chord back twice: its last try right after a miss marked a key (Hard), then Good
  const tries = [
    t(chord, 'skipped', 1),
    t(d('geo:C'), 'helped', 2),
    t(d('geo:D'), 'skipped', null),
    t(chord, 'alone', 2),
    t(d('geo:E'), 'skipped', null),
    t(chord, 'alone', 3),
    t(d('geo:F'), 'skipped', null),
  ]

  it('counts each item once, by its first try, and says the repeats plainly', () => {
    expect(endOf(tries)).toBe(
      '5 drills: 1 with hints, 4 skipped. E minor came back twice, the last time played on your own.',
    )
  })

  it('credits no unaided end when the last try still wasn’t Good', () => {
    const capped = tries.map((x, i) => (i === 5 ? t(chord, 'alone', 2) : x))
    expect(endOf(capped)).toBe('5 drills: 1 with hints, 4 skipped. E minor came back twice.')
  })

  it('names several repeats in one list, and none when nothing came back', () => {
    const two = [
      t(d('geo:C'), 'skipped', 1),
      t(d('geo:D'), 'alone', 3),
      t(d('geo:C'), 'alone', 3),
      t(d('geo:E'), 'skipped', 1),
      t(d('geo:E'), 'alone', 4),
    ]
    expect(endOf(two)).toBe(
      '3 drills: 1 right on your own, 2 skipped. The note C and the note E came back, each until played on your own.',
    )
    expect(endOf(two.slice(0, 2))).toBe('2 drills: 1 right on your own, 1 skipped.')
  })
})

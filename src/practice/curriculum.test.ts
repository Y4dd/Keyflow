import { describe, expect, it } from 'vitest'
import {
  CURRICULUM,
  currentStage,
  STAGES,
  stagesOf,
  UNLOCK,
  unitProgress,
  unlockNext,
  validateCurriculum,
  type Unit,
} from './curriculum.ts'
import { progOf, PROG_KEYS, PROGRESSIONS } from '../music/progressions.ts'
import { drillOf } from './drills.ts'
import { newItem, type Item } from './items.ts'

const now = new Date('2026-11-27T10:00:00Z')
const unit = (
  id: string,
  items: string[],
  after: string[] = [],
  track: Unit['track'] = 'scales',
): Unit => ({
  id,
  track,
  title: id,
  items,
  after,
})
/** An unlocked item with a given stability in days. */
const known = (id: string, stability: number): Item => {
  const item = newItem(id, now, now)
  return { ...item, card: { ...item.card, stability } }
}
const stableAll = (ids: readonly string[]) => ids.map((id) => known(id, UNLOCK.stableDays))
const unitOf = (id: string) => CURRICULUM.find((x) => x.id === id)!
const stage = stagesOf()
/** The items of every stage before stage n. */
const stageItems = (n: number) =>
  CURRICULUM.filter((x) => stage.get(x.id)! < n).flatMap((x) => x.items)

describe('the shipped curriculum', () => {
  it('is a valid graph', () => expect(validateCurriculum()).toEqual([]))

  it('every item is one the drills can make', () => {
    for (const { items } of CURRICULUM)
      for (const id of items)
        // a progression item is played in a comping run (P3-T11), which drills don't make yet
        expect(() => (id.startsWith('prog:') ? progOf(id) : drillOf(id))).not.toThrow()
  })

  it('has every track, and 7th chords need minor triads', () => {
    expect(new Set(CURRICULUM.map((x) => x.track)).size).toBe(9) // P10-T5's jazz
    expect(unitOf('m7').after).toContain('triads-min')
  })
})

describe('validateCurriculum', () => {
  it.each([
    ['a duplicate unit', [unit('a', ['geo:C']), unit('a', ['geo:D'])], 'duplicate unit a'],
    ['a missing prerequisite', [unit('a', ['geo:C'], ['zzz'])], 'a: unknown prerequisite zzz'],
    ['a bad item ID', [unit('a', ['geo'])], 'a: bad item ID geo'],
    [
      'an item in two units',
      [unit('a', ['geo:C']), unit('b', ['geo:C'])],
      'geo:C is in both a and b',
    ],
    ['an empty unit', [unit('a', [])], 'a: no items'],
    ['a self-cycle', [unit('a', ['geo:C'], ['a'])], 'cycle: a → a'],
    [
      'a longer cycle',
      [unit('a', ['geo:C'], ['c']), unit('b', ['geo:D'], ['a']), unit('c', ['geo:E'], ['b'])],
      'cycle: a → c → b → a',
    ],
  ])('finds %s', (_name, units, error) => expect(validateCurriculum(units)).toContain(error))

  it('accepts a diamond', () => {
    const units = [
      unit('a', ['geo:C']),
      unit('b', ['geo:D'], ['a']),
      unit('c', ['geo:E'], ['a']),
      unit('d', ['geo:F'], ['b', 'c']),
    ]
    expect(validateCurriculum(units)).toEqual([])
  })
})

describe('unitProgress', () => {
  const u = unit('a', ['geo:C', 'geo:D', 'geo:E', 'geo:F'])
  it('counts items that are unlocked and at the stability threshold', () => {
    const items = [
      known('geo:C', UNLOCK.stableDays),
      known('geo:D', UNLOCK.stableDays - 0.1),
      { ...known('geo:E', 99), unlocked: null },
    ]
    expect(unitProgress(u, items)).toBe(0.25)
  })
})

describe('stages', () => {
  it.each([
    ['geo-white', 0],
    ['geo-black', 0],
    ['major-minor', 1],
    ['minpent-groove', 1],
    ['mixolydian', 1],
    ['triads-min', 2],
    ['triads-maj', 2],
    ['rn-triads', 3],
    ['m7', 4],
    ['maj7', 4],
    ['rn-sevenths', 4], // chords in key, but it needs the 7th chords
    ['triads-dim', 5], // P2-T41: the triads' variations open after the 7ths
    ['triads-sus', 5],
    ['triads-inv1', 5],
    ['triads-inv2', 5],
    ['guide-m7', 6], // P3-T3: the voicings open after the variations
    ['sevenths-inv2', 6],
    ['m9', 6],
    ['sus7', 6],
    ['prog-ii-V-I', 7], // P3-T4: the progressions open last
  ])('%s is in stage %i', (id, n) => expect(stage.get(id)).toBe(n))

  it('every unit needs only units of its own or an earlier stage', () => {
    for (const x of CURRICULUM)
      for (const p of x.after) expect(stage.get(p)).toBeLessThanOrEqual(stage.get(x.id)!)
  })

  it.each([
    ['a fresh learner', [], 0],
    ['white keys stable, black keys not', stableAll(unitOf('geo-white').items), 0],
    ['note names stable', stableAll(stageItems(1)), 1],
    [
      'scales stable but note names not',
      stableAll(stageItems(2).filter((id) => !id.startsWith('geo:'))),
      0,
    ],
    ['everything up to chords in key stable', stableAll(stageItems(4)), 4],
    ['everything up to the 7ths stable', stableAll(stageItems(5)), 5],
    ['everything up to the variations stable', stableAll(stageItems(6)), 6],
    ['everything but the progressions stable', stableAll(stageItems(7)), 7],
  ])('currentStage: %s', (_name, items, n) => expect(currentStage(items)).toBe(n))
})

describe('unlockNext', () => {
  const stageOfItem = new Map(
    CURRICULUM.flatMap((x) => x.items.map((id) => [id, stage.get(x.id)!])),
  )

  it('starts with the white keys, three at a time', () => {
    expect(unlockNext([])).toEqual(['geo:C', 'geo:D', 'geo:E'])
    expect(unlockNext([], 4)).toHaveLength(4)
  })

  it('skips items already unlocked', () => {
    const items = [known('geo:C', 0), known('geo:D', 0)]
    expect(unlockNext(items)).toEqual(['geo:E', 'geo:F', 'geo:G'])
  })

  it('opens the black keys once the white keys are half stable, and nothing past note names', () => {
    const white = unitOf('geo-white').items // 7: four stable is over half
    const next = (n: number) =>
      unlockNext([...stableAll(white.slice(0, n)), ...white.slice(n).map((id) => known(id, 0))], 99)
    expect(next(3)).toEqual([])
    expect(next(4)).toEqual(unitOf('geo-black').items)
    expect(next(7)).toEqual(unitOf('geo-black').items) // P2-T5 opened scales and triads here
  })

  it('a learner mid-stage: the earlier stage’s locked items first, then the current one', () => {
    // half of each note-names unit stable (the stage is done), the last three black keys locked
    const black = unitOf('geo-black').items
    const items = [...stableAll(unitOf('geo-white').items), ...stableAll(black.slice(0, 7))]
    expect(currentStage(items)).toBe(1)
    expect(unlockNext(items, 5)).toEqual([
      ...black.slice(7),
      'scale:D:major:asc1',
      'scale:D:minor:asc1',
    ])
  })

  it('a learner with later items open: they stay open, and new ones come from the current stage', () => {
    const items = [
      ...stableAll(unitOf('geo-white').items),
      ...unitOf('triads-min').items.map((id) => known(id, 0)),
      known('rn:Eb:major:ii', 0),
    ]
    const picks = unlockNext(items, 99)
    expect(picks).toEqual(unitOf('geo-black').items)
    expect(picks.some((id) => id.startsWith('chord:'))).toBe(false)
  })

  it('opens the groove keys first in each stage', () => {
    expect(unlockNext(stableAll(stageItems(1)), 4)).toEqual([
      'scale:D:major:asc1',
      'scale:D:minor:asc1',
      'scale:Eb:major:asc1',
      'scale:Eb:minor:asc1',
    ])
    expect(unlockNext(stableAll(stageItems(2)), 4)).toEqual([
      'chord:D:min:root',
      'chord:Eb:min:root',
      'chord:Db:min:root',
      'chord:F:min:root',
    ])
  })

  it('needs every prerequisite within a stage, not just one', () => {
    const before = stableAll(stageItems(4)) // through chords in key
    const m7 = unitOf('m7').items
    const dom7 = (items: Item[]) => unlockNext(items, 999).some((id) => id.includes(':7:any'))
    expect(dom7(before)).toBe(false)
    expect(dom7([...before, ...m7.map((id) => known(id, 0))])).toBe(false)
    expect(dom7([...before, ...stableAll(m7)])).toBe(true)
  })

  it('opens every staged item in the end, stage by stage', () => {
    const staged = CURRICULUM.filter((x) => x.track !== 'ear')
    let items: Item[] = []
    const opened: string[] = []
    for (let round = 0; round < 500; round++) {
      const picks = unlockNext(items)
      if (!picks.length) break
      opened.push(...picks)
      items = [...items, ...stableAll(picks)]
    }
    expect(new Set(opened)).toEqual(new Set(staged.flatMap((x) => x.items)))
    const stages = opened.map((id) => stageOfItem.get(id)!)
    expect(stages).toEqual([...stages].sort((a, b) => a - b))
  })

  it('a lapse that drops an earlier stage below half holds the next stage back', () => {
    // the white keys exactly half stable (4 of 7), the black keys stable: scales open
    const white = unitOf('geo-white').items
    const rest = [...stableAll(white.slice(1, 4)), ...stableAll(unitOf('geo-black').items)]
    const lapsed = known('geo:C', 2)
    expect(unlockNext([...rest, known('geo:C', UNLOCK.stableDays)])[0]).toBe('geo:G')
    expect(currentStage([...rest, known('geo:C', UNLOCK.stableDays)])).toBe(1)
    expect(currentStage([...rest, lapsed])).toBe(0)
    // the white keys still locked (stage 0) can open, but no scale
    expect(unlockNext([...rest, lapsed], 99)).toEqual(white.slice(4))
  })

  // P2-T41: the scales stage starts with major and natural minor; the triads stage is root-position
  // major and minor only, the rest waits for the 7ths
  it.each([
    ['scale:D:major:asc1', 1],
    ['scale:F#:minor:asc1', 1],
    ['chord:D:min:root', 2],
    ['chord:Eb:maj:root', 2],
    ['chord:D:dim:root', 5],
    ['chord:D:sus4:root', 5],
    ['chord:D:maj:inv1', 5],
    ['chord:D:min:inv2', 5],
  ])('%s opens in stage %i', (id, n) => expect(stageOfItem.get(id)).toBe(n))

  it('opens every major and minor scale, all 12 keys, before any other scale', () => {
    const picks = unlockNext(stableAll(stageItems(1)), 30)
    expect(picks.slice(0, 24)).toEqual(unitOf('major-minor').items)
    expect(new Set(picks.slice(0, 24).map((id) => id.split(':')[1]))).toHaveProperty('size', 12)
    expect(picks[24]).toBe('scale:D:minPent:asc1')
  })

  it('opens chords in a key right after major and minor triads, without the variations', () => {
    const triads = [...unitOf('triads-min').items, ...unitOf('triads-maj').items]
    const items = stableAll([...stageItems(2), ...triads])
    expect(currentStage(items)).toBe(3)
    expect(unlockNext(items)).toEqual(unitOf('rn-triads').items.slice(0, 3))
  })

  it('a learner past the scales before P2-T41: open items stay, new major and minor scales come first', () => {
    // the old stages 0 and 1 stable, triads open: the new scales unit isn't, so stage 1 again
    const old = stageItems(2).filter((id) => !unitOf('major-minor').items.includes(id))
    const items = [...stableAll(old), ...unitOf('triads-inv1').items.map((id) => known(id, 0))]
    expect(currentStage(items)).toBe(1)
    expect(unlockNext(items)).toEqual(unitOf('major-minor').items.slice(0, 3))
  })

  // P3-T4: every progression in every key is an item, and they need the Roman-numeral 7ths
  it('has each progression in all 12 keys, opening in the grooves’ keys first', () => {
    const progs = CURRICULUM.filter((x) => x.track === 'progressions')
    expect(progs.map((x) => x.id)).toEqual(PROGRESSIONS.map((p) => `prog-${p.id}`))
    for (const x of progs) {
      expect(x.items.map((id) => id.split(':')[2])).toEqual(PROG_KEYS)
      // P8-T3: a °7 waits for the diminished triads, which name the °
      const dim = PROGRESSIONS.find((p) => `prog-${p.id}` === x.id)!.numerals.some((n) =>
        n.includes('°'),
      )
      // P8-T4: one over a bass waits for the triads over a bass
      const slash = x.id.startsWith('prog-slash-')
      // P10-T5: one in a jazz shape waits for that shape's units
      const shape: Record<string, string> = {
        'prog-ii-V-I-shells': 'jazz-shells',
        'prog-minor-ii-V-i-shells': 'jazz-shells-minor',
        'prog-ii-V-I-rootless': 'jazz-rootless-b',
        'prog-minor-ii-V-i-rootless': 'jazz-rootless-minor',
      }
      expect(x.after).toEqual([
        'rn-sevenths',
        ...(dim ? ['triads-dim'] : []),
        ...(slash ? ['slash-over2'] : []),
        ...(shape[x.id] ? [shape[x.id]] : []),
      ])
    }
    expect(progs.filter((x) => x.after.includes('triads-dim')).map((x) => x.id)).toEqual([
      'prog-passing-dim',
      'prog-rising-dim',
    ])
    expect(unlockNext(stableAll(stageItems(7)), 5)).toEqual(progs[0]!.items.slice(0, 5))
  })

  // P3-T3: the soul voicings, guide tones first, each after the 7th chord it voices
  it('opens the voicings once the variations are stable, guide tones first', () => {
    const voicings = CURRICULUM.filter((x) => stage.get(x.id) === 6).map((x) => [x.id, x.after])
    expect(voicings).toEqual([
      ['guide-m7', ['m7']],
      ['guide-dom7', ['dom7']],
      ['guide-maj7', ['maj7']],
      ['sevenths-inv2', ['m7', 'dom7', 'maj7', 'triads-inv1']],
      ['m9', ['guide-m7']],
      ['dom9', ['guide-dom7']],
      ['maj9', ['guide-maj7']],
      ['sus7', ['dom7', 'triads-sus']],
      ['slash-over2', ['triads-maj']],
    ])
    expect(unlockNext(stableAll(stageItems(6)))).toEqual([
      'chord:D:m7:guide',
      'chord:Eb:m7:guide',
      'chord:Db:m7:guide',
    ])
  })

  it('returns nothing once everything is unlocked', () => {
    const all = CURRICULUM.flatMap((x) => x.items).map((id) => known(id, 0))
    expect(unlockNext(all)).toEqual([])
  })
})

describe('the ear track (P4-T4)', () => {
  const white = stableAll(unitOf('geo-white').items)
  const ear = (items: Item[], cap = 99) => unlockNext(items, cap, CURRICULUM, true)

  it('opens beside the stages once the white keys are stable, in unit order', () => {
    expect(ear([])).toEqual([])
    // with 1 5 3, a phrase of those notes (P4-T3), after them; then major and minor by ear, and
    // finding home (P4-T5)
    expect(ear(white)).toEqual([
      ...['ear:degree:1', 'ear:degree:5', 'ear:degree:3', 'ear:phrase:home'],
      ...['ear:chord:maj', 'ear:chord:min'], // P4-T6: any major and minor shape answers
      ...['ear:key:minor', 'ear:key:major'], // P4-T5
    ])
    let items = white
    const opened: string[] = []
    for (let round = 0; round < 50; round++) {
      const picks = ear(items, 1)
      if (!picks.length) break
      opened.push(...picks)
      items = [...items, ...stableAll(picks)]
    }
    const all = CURRICULUM.filter((x) => x.track === 'ear').flatMap((x) => x.items)
    expect(opened).toEqual(all)
    for (const id of all) expect(drillOf(id, { tonic: 3 }).kind).toBe('ear')
  })

  it('neither holds a stage back nor comes with the staged items', () => {
    const shaky = [...white, known('ear:degree:1', 0), known('ear:degree:5', 0)]
    expect(currentStage(shaky)).toBe(currentStage(white))
    expect(unlockNext(shaky, 99)).toEqual(unlockNext(white, 99))
    expect(unlockNext(shaky, 99).some((id) => id.startsWith('ear:'))).toBe(false)
  })
})

// P4-T17: the user met inversions while still confusing major and minor
describe('major and minor before inversions (P4-T17)', () => {
  const triads = [...unitOf('triads-min').items, ...unitOf('triads-maj').items]
  // six keys of each stable, as UNLOCK.share allows, the other six open but shaky
  const learning = triads.filter((_, i) => i % 12 >= 6).map((id) => known(id, 2))
  const half = triads.filter((_, i) => i % 12 < 6)
  const others = stageItems(5).filter((id) => !triads.includes(id))
  const contrast = unitOf('triads-contrast').items

  it('has a contrast item for every root, ahead of the other variations', () => {
    expect(contrast).toEqual(unitOf('triads-min').items.map((id) => id.replace('root', 'contrast')))
    expect(stage.get('triads-contrast')).toBe(5)
    const variations = CURRICULUM.filter((x) => stage.get(x.id) === 5).map((x) => x.id)
    expect(variations[0]).toBe('triads-contrast')
  })

  it('opens the contrast drills first, and no inversion while triads are half learned', () => {
    const items = [...stableAll([...others, ...half]), ...learning]
    const picks = unlockNext(items, 999)
    expect(picks.slice(0, 3)).toEqual(contrast.slice(0, 3))
    expect(picks.some((id) => /:inv[12]$/.test(id))).toBe(false)
  })

  it('opens the inversions once major and minor are stable in all 12 keys', () => {
    const items = stableAll([...others, ...triads, ...contrast])
    expect(unlockNext(items, 999)).toEqual(expect.arrayContaining([...unitOf('triads-inv1').items]))
    const short = items.map((i) => (i.id === 'chord:F#:maj:root' ? known(i.id, 6) : i))
    expect(unlockNext(short, 999).some((id) => id.endsWith(':inv1'))).toBe(false)
  })

  it('waiting inversions hold no stage back: the voicings still open', () => {
    const variations = CURRICULUM.filter((x) => stage.get(x.id) === 5 && !/inv/.test(x.id))
    const items = [
      ...stableAll([...others, ...half, ...variations.flatMap((x) => x.items)]),
      ...learning,
    ]
    expect(currentStage(items)).toBe(6)
    const picks = unlockNext(items, 999)
    expect(picks[0]).toBe('chord:D:m7:guide')
    expect(picks.some((id) => /:inv[12]$/.test(id))).toBe(false) // 7ths' inversions wait too
  })

  it('keeps inversions already open: they come back as reviews', () => {
    const open = unitOf('triads-inv1').items.map((id) => known(id, 1))
    const picks = unlockNext([...stableAll([...others, ...half]), ...learning, ...open], 999)
    expect(picks.some((id) => open.some((i) => i.id === id))).toBe(false)
    expect(picks[0]).toBe(contrast[0])
  })
})

// P8-T4: the triads over a bass open in the order the progressions' keys do, each key's IV
it('opens the triads over a bass by the keys the slash progressions open in', () => {
  const unit = CURRICULUM.find((x) => x.id === 'slash-over2')!
  // counted in keys, as every shape is (P8-T10, checklist rule 1)
  expect(unit.title).toBe('Major triads over the note 2 keys above the root: F/G')
  expect(unit.items.slice(0, 4)).toEqual([
    'chord:G:maj:over2', // G/A, the IV/5 of D
    'chord:Ab:maj:over2',
    'chord:F#:maj:over2',
    'chord:Bb:maj:over2',
  ])
  expect(new Set(unit.items.map((id) => (drillOf(id) as { tones: number[] }).tones[3])).size).toBe(
    12,
  )
})

// P10-T5: jazz voicings in their own stage, after the progressions
describe('the jazz voicings', () => {
  const JAZZ = STAGES.indexOf('jazz')

  it('come last, so they hold no progression back', () => {
    expect(JAZZ).toBe(STAGES.length - 1)
    const jazz = CURRICULUM.filter((x) => stage.get(x.id) === JAZZ).map((x) => x.id)
    // the shaped runs first, so each opens once its shapes are half known, before the next shapes
    expect(jazz).toEqual([
      'prog-ii-V-I-shells',
      'prog-minor-ii-V-i-shells',
      'prog-ii-V-I-rootless',
      'prog-minor-ii-V-i-rootless',
      'jazz-shells',
      'jazz-shells-minor',
      'jazz-rootless-a',
      'jazz-rootless-b',
      'jazz-rootless-minor',
    ])
    // every earlier stage stable: the shells open, the grooves' key first, its ii, V and I together
    expect(unlockNext(stableAll(stageItems(JAZZ)), 4)).toEqual([
      'chord:E:m7:shell',
      'chord:A:7:shell',
      'chord:D:maj7:shell',
      'chord:F:m7:shell',
    ])
    // the shells known: their Comp run is next, ahead of the half-diminished shells
    const shells = stableAll([...stageItems(JAZZ), ...unitOf('jazz-shells').items])
    expect(unlockNext(shells, 1)[0]).toMatch(/^prog:ii-V-I-shells:/)
  })

  it('each pair a ii–V–I alternates A and B, the minor units only the iiø7 and V7♭9', () => {
    expect(unitOf('jazz-rootless-a').items.slice(0, 3)).toEqual([
      'chord:E:m9:rootA',
      'chord:A:9:rootB',
      'chord:D:maj9:rootA',
    ])
    expect(unitOf('jazz-rootless-b').items.slice(0, 3)).toEqual([
      'chord:E:m9:rootB',
      'chord:A:9:rootA',
      'chord:D:maj9:rootB',
    ])
    expect(unitOf('jazz-shells-minor').items.slice(0, 2)).toEqual([
      'chord:E:m7b5:shell',
      'chord:F:m7b5:shell',
    ])
    expect(unitOf('jazz-rootless-minor').items.slice(0, 4)).toEqual([
      'chord:E:m7b5:rootA',
      'chord:A:7b9:rootB',
      'chord:E:m7b5:rootB',
      'chord:A:7b9:rootA',
    ])
    for (const id of ['jazz-shells-minor', 'jazz-rootless-minor'])
      expect(unitOf(id).items).toHaveLength(id.includes('shells') ? 12 : 48)
  })
})

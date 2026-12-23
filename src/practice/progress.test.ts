import { describe, expect, test } from 'vitest'
import { CURRICULUM, STAGES, stagesOf, UNLOCK } from './curriculum.ts'
import {
  daysRunning,
  heatmap,
  KEYS,
  levelOf,
  openRows,
  practiceDays,
  splitAt,
  todayTrack,
  type Level,
} from './progress.ts'
import { newItem, review, type Item } from './items.ts'

const DAY0 = new Date(2026, 10, 1, 9)
const ok = { ms: 1000, hintLevel: 0, wrongNotes: 0 }

const withStability = (id: string, stability: number, reps = 1): Item => {
  const item = newItem(id, DAY0, DAY0)
  return { ...item, card: { ...item.card, stability, reps } }
}

describe('levelOf', () => {
  test.each<[string, Item | undefined, Level]>([
    ['no row', undefined, 'locked'],
    ['a locked row', newItem('chord:D:min:root', DAY0), 'locked'],
    ['unlocked, never reviewed', newItem('chord:D:min:root', DAY0, DAY0), 'new'],
    ['below the stable line', withStability('chord:D:min:root', UNLOCK.stableDays - 0.1), 'shaky'],
    ['at the stable line', withStability('chord:D:min:root', UNLOCK.stableDays), 'cold'],
  ])('%s', (_, item, level) => expect(levelOf(item).level).toBe(level))

  test('one Good review is shaky, a second spaced one is cold', () => {
    let item = newItem('chord:E:min:root', DAY0, DAY0)
    item = review(item, 3, ok, DAY0).item
    expect(levelOf(item).level).toBe('shaky')
    item = review(item, 3, ok, item.card.dueAt).item
    expect(levelOf(item).level).toBe('cold')
  })

  test('fill grows with stability and stops at the stable line', () => {
    expect(levelOf(withStability('chord:D:min:root', UNLOCK.stableDays / 2)).fill).toBe(0.5)
    expect(levelOf(withStability('chord:D:min:root', 90)).fill).toBe(1)
  })
})

describe('heatmap', () => {
  const groups = heatmap([])

  test('groups the scale, triad and 7th rows, every cell a curriculum item in its key column', () => {
    expect(groups.map((g) => g.track)).toEqual(['scales', 'triads', 'sevenths', 'voicings', 'jazz'])
    const ids = new Set(CURRICULUM.flatMap((u) => u.items))
    for (const row of groups.flatMap((g) => g.rows)) {
      expect(row.label).not.toBe('')
      expect(row.cells).toHaveLength(12)
      row.cells.forEach((cell, k) => {
        // no key missing, a groove set's items included (P13-T2)
        if (!cell) throw new Error(`${row.label} has no ${KEYS[k]}`)
        expect(ids.has(cell.item)).toBe(true)
        expect(cell.item.split(':')[1]).toBe(KEYS[k])
      })
    }
  })

  test('covers every chord and scale item in the curriculum, once', () => {
    const shown = groups.flatMap((g) =>
      g.rows.flatMap((r) => r.cells.flatMap((c) => c?.item ?? [])),
    )
    const expected = CURRICULUM.flatMap((u) => u.items).filter((id) => /^(chord|scale):/.test(id))
    expect(shown.sort()).toEqual(expected.sort())
  })

  test('labels rows by quality and inversion', () => {
    const labels = groups.flatMap((g) => g.rows.map((r) => r.label))
    expect(labels).toContain('Minor pentatonic')
    expect(labels).toContain('Minor')
    expect(labels).toContain('Major, 1st inversion')
    expect(labels).toContain('Major, over the note 2 keys above the root')
    expect(labels).toContain('Dominant 7th')
    expect(labels).toContain('Major 7th, 2nd inversion')
    expect(labels).toContain('Minor 7th, guide tones')
    expect(labels).toContain('Dominant 9th, rootless')
    expect(labels).toContain('7sus4')
  })

  test('reads stored items and ignores ones outside the grid', () => {
    const stored = [
      withStability('chord:E:min:root', 30),
      newItem('chord:C:aug:root', DAY0, DAY0), // a random drill's, not in the curriculum
      newItem('geo:C', DAY0, DAY0),
    ]
    const minor = heatmap(stored)
      .find((g) => g.track === 'triads')!
      .rows.find((r) => r.label === 'Minor')!
    expect(minor.cells[KEYS.indexOf('E')]).toMatchObject({
      item: 'chord:E:min:root',
      level: 'cold',
    })
    expect(minor.cells[KEYS.indexOf('D')]!.level).toBe('locked')
  })

  // P10-T7 audit: a shape's rootless A and B sit together, in one table
  test('puts a shape’s rootless B right after its A, and never splits the two', () => {
    const jazz = groups.find((g) => g.track === 'jazz')!.rows
    expect(jazz.map((r) => r.label)).toEqual([
      'Minor 7th, shell',
      'Dominant 7th, shell',
      'Major 7th, shell',
      'Half-diminished, shell',
      'Minor 9th, rootless A',
      'Minor 9th, rootless B',
      'Dominant 9th, rootless A',
      'Dominant 9th, rootless B',
      'Major 9th, rootless A',
      'Major 9th, rootless B',
      'Half-diminished, rootless A',
      'Half-diminished, rootless B',
      'Dominant 7th ♭9, rootless A',
      'Dominant 7th ♭9, rootless B',
    ])
    // halfway is 7, between Dominant 9th A and B: the B goes left with its A
    expect(splitAt(jazz)).toBe(8)
    expect(splitAt(jazz.slice(0, 12))).toBe(6)
  })
})

describe('openRows', () => {
  const total = heatmap([]).flatMap((g) => g.rows).length

  test('nothing open: no tracks, every type still to open', () => {
    expect(openRows(heatmap([]))).toEqual({ groups: [], rest: total })
  })

  test('keeps only rows with an open cell, and only tracks with such a row', () => {
    const { groups, rest } = openRows(
      heatmap([
        newItem('chord:E:min:root', DAY0, DAY0),
        withStability('chord:D:min:root', 30),
        newItem('scale:A:minPent:asc1', DAY0, DAY0),
        newItem('chord:C:maj:root', DAY0), // locked: its row stays hidden
      ]),
    )
    expect(groups.map((g) => [g.track, g.rows.map((r) => r.label)])).toEqual([
      ['scales', ['Minor pentatonic']],
      ['triads', ['Minor']],
    ])
    expect(groups[1]!.rows[0]!.cells.filter(Boolean)).toHaveLength(12) // a shown row keeps all keys
    expect(rest).toBe(total - 2)
  })
})

describe('practiceDays and daysRunning', () => {
  const now = new Date(2026, 10, 27, 20)
  const day = (back: number, hour = 12) => {
    const d = new Date(2026, 10, 27, hour)
    d.setDate(d.getDate() - back)
    return d
  }

  test('marks local days with at least one attempt, oldest first, today last', () => {
    const days = practiceDays([day(0, 0), day(0, 23), day(2), day(13), day(14)], now, 14)
    expect(days).toHaveLength(14)
    expect(days[13]).toBe(true)
    expect(days[12]).toBe(false)
    expect(days[11]).toBe(true)
    expect(days[0]).toBe(true)
    expect(days.filter(Boolean)).toHaveLength(3)
  })

  test.each<[string, number[], number]>([
    ['nothing yet', [], 0],
    ['today only', [0], 1],
    ['three days up to today', [0, 1, 2], 3],
    ['not yet today: the run up to yesterday still counts', [1, 2], 2],
    ['a gap ends the run', [0, 2, 3], 1],
  ])('%s', (_, back, run) => {
    expect(
      daysRunning(
        practiceDays(
          back.map((b) => day(b)),
          now,
          14,
        ),
      ),
    ).toBe(run)
  })
})

describe('todayTrack', () => {
  test('the track new items come from, not the newest open', () => {
    // note names, the groove sets and every scale stable, so new items come from the triads
    const stage = stagesOf()
    const before = CURRICULUM.filter((u) => u.set || stage.get(u.id)! < STAGES.indexOf('triads'))
    const items = [
      ...before.flatMap((u) => u.items.map((id) => withStability(id, 30))),
      newItem('chord:E:min:root', DAY0, DAY0),
      newItem('chord:C:m7:any', DAY0, DAY0), // a 7th opened early: newer, but not today's
    ]
    const { groups } = openRows(heatmap(items))
    expect(groups.map((g) => g.track)).toEqual(['scales', 'triads', 'sevenths', 'voicings'])
    expect(todayTrack(items, groups)).toBe('triads')
  })

  test('the newest open track when today’s new items are outside the grid, none when nothing is', () => {
    const items = [newItem('chord:E:min:root', DAY0, DAY0), newItem('chord:C:m7:any', DAY0, DAY0)]
    const { groups } = openRows(heatmap(items)) // note names come first: not in the grid
    expect(todayTrack(items, groups)).toBe('sevenths')
    // the last opened, not the last in the list: a groove set opens a scale after its guide tones
    const later = new Date(DAY0.getTime() + 86_400_000)
    const set = [
      newItem('chord:D:m7:guide', DAY0, DAY0),
      newItem('scale:D:dorian:asc1', DAY0, later),
    ]
    expect(todayTrack(set, openRows(heatmap(set)).groups)).toBe('scales')
    expect(todayTrack([], [])).toBeNull()
  })
})

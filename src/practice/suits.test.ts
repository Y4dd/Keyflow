import { describe, expect, it } from 'vitest'
import type { Groove } from '../grooves/groove.ts'
import { barsOf, chartGroove, chartOf, DEFAULT_JAM_CHART } from '../grooves/chart.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, SOUL_GROOVE } from '../grooves/library.ts'
import { RHYTHMS } from '../grooves/rhythms.ts'
import { PROGRESSIONS } from '../music/progressions.ts'
import { EXERCISES, exerciseFits } from './exercises.ts'
import { exercisesFor, progressionsFor, rhythmsFor } from './suits.ts'
import { FIRST_GOALS, thirdsScale } from './today.ts'

const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id)

/** Each menu's first group: a new groove adds its row. */
const FIRST: Record<string, { chords: string[]; rhythms: string[]; exercises: string[] }> = {
  'electro-funk-vamp': {
    chords: ['dorian-vamp'],
    rhythms: ['funk-stabs', 'funk-ghosts', 'funk-push'],
    exercises: ['third', 'blue', 'answer'],
  },
  'soul-groove': {
    chords: ['turnaround', 'ii-V-I'],
    rhythms: ['soul-hold', 'soul-push'],
    exercises: ['third', 'answer'],
  },
  'slow-jam': {
    chords: ['neo-descent', 'maj-IV'],
    rhythms: ['soul-hold', 'soul-push'],
    exercises: ['third', 'answer'],
  },
  'neo-soul-drift': {
    chords: ['minor-iv'],
    rhythms: ['soul-hold', 'soul-push'],
    exercises: ['blue', 'answer'],
  },
  'brushes-ballad': {
    chords: ['turnaround', 'ii-V-I', 'ii-V-I-shells', 'ii-V-I-rootless'],
    rhythms: ['soul-hold'],
    exercises: ['third'],
  },
  'medium-swing': {
    chords: ['ii-V-I', 'ii-V-I-shells', 'ii-V-I-rootless'],
    rhythms: ['soul-hold'],
    exercises: ['third'],
  },
  'minor-walk': {
    chords: ['minor-ii-V-i-shells', 'minor-ii-V-i-rootless'],
    rhythms: ['soul-hold'],
    exercises: ['blue'],
  },
}

describe.each(GROOVES)('over $name', (g) => {
  const menus = {
    chords: progressionsFor(g),
    rhythms: rhythmsFor(g),
    exercises: exercisesFor(g),
  }

  it('lists its own choices first', () => {
    expect({
      chords: ids(menus.chords.first),
      rhythms: ids(menus.rhythms.first),
      exercises: ids(menus.exercises.first),
    }).toEqual(FIRST[g.id])
  })

  it('still offers every choice once, the rest in their usual order', () => {
    const all = {
      chords: ids(PROGRESSIONS),
      rhythms: ids(RHYTHMS),
      exercises: ids(EXERCISES.filter((x) => exerciseFits(x.id, g))),
    }
    for (const menu of ['chords', 'rhythms', 'exercises'] as const) {
      const first = ids(menus[menu].first)
      const rest = ids(menus[menu].rest)
      expect([...first, ...rest].sort()).toEqual([...all[menu]].sort())
      expect(rest).toEqual(all[menu].filter((id) => !first.includes(id)))
    }
  })

  it('has Target the 3rd first exactly where Today can offer it', () => {
    const today = thirdsScale(g, g.key.tonic, g.soloScale) !== null
    expect(ids(menus.exercises.first).includes('third')).toBe(today)
  })
})

it('opens the vamp’s menus on its two first goals', () => {
  const [vamp] = GROOVES
  expect(FIRST_GOALS).toContain(`solo:${exercisesFor(vamp!).first[0]!.id}`)
  expect(FIRST_GOALS).toContain(`prog:${progressionsFor(vamp!).first[0]!.id}:D`)
})

it('keeps a chosen exercise that can’t run over the groove, after the ones that suit it', () => {
  const swing = GROOVES.find((g) => g.id === 'medium-swing')!
  expect(ids(exercisesFor(swing).rest)).not.toContain('answer')
  expect(ids(exercisesFor(swing, 'answer').rest)).toContain('answer')
})

describe('over Jam’s chart', () => {
  const over = (text: string, mode: 'major' | 'minor', style = DEFAULT_JAM_CHART.style) =>
    on(SOUL_GROOVE, text, mode, style)
  const on = (
    pattern: Groove,
    text = DEFAULT_JAM_CHART.text,
    mode: 'major' | 'minor' = 'major',
    style = DEFAULT_JAM_CHART.style,
    backing = true,
    bpm = 96,
  ) =>
    chartGroove(chartOf(barsOf(text), { tonic: 0, mode }).chart!, pattern, {
      ...{ style, backing, bpm },
    })

  it('lists a progression its chords play, and no jazz shape, which would leave the chart', () => {
    expect(ids(progressionsFor(over('| Dm7 | G7 | Cmaj7 |', 'major')).first)).toEqual(['ii-V-I'])
    expect(ids(progressionsFor(over('| Dm7 | G7 | Cmaj7 |', 'major', 'jazz')).first)).toEqual([
      'ii-V-I',
    ])
  })

  it('takes its rhythms from the drums under it, whatever its tempo', () => {
    const first = (pattern: Groove, bpm: number, backing = true) =>
      ids(rhythmsFor(on(pattern, undefined, undefined, undefined, backing, bpm)).first)
    for (const bpm of [60, 99, 100, 140]) {
      expect(first(ELECTRO_FUNK_VAMP, bpm)).toEqual(FIRST['electro-funk-vamp']!.rhythms)
      expect(first(SOUL_GROOVE, bpm)).toEqual(FIRST['soul-groove']!.rhythms)
      expect(first(ELECTRO_FUNK_VAMP, bpm, false)).toEqual([]) // the chords alone
    }
  })

  it('has Target the 3rd first only when every chord has a 3rd', () => {
    const first = (text: string) => ids(exercisesFor(over(text, 'major')).first)
    expect(first('| C | F |')).toContain('third')
    expect(first('| Csus4 | F |')).not.toContain('third')
    expect(first('| C5 | F5 |')).not.toContain('third')
  })

  it('has no first group when no progression is made of its chords', () => {
    const { first, rest } = progressionsFor(over('| C | F |', 'major'))
    expect(first).toEqual([])
    expect(rest).toEqual(PROGRESSIONS)
  })
})

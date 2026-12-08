import { describe, expect, it } from 'vitest'
import { BEATS_PER_BAR, stepTick, type Groove } from '../grooves/groove.ts'
import { LICK_BASE } from '../grooves/lick.ts'
import { LICKS } from '../grooves/licks.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, SOUL_GROOVE } from '../grooves/library.ts'
import { MINE, parseMyLick, type MyLick } from '../grooves/mine.ts'
import { BAR_TICKS } from '../grooves/schedule.ts'
import { barStarts } from '../practice/licks.ts'
import { cantCut, cutLick, overFrom, pickBar, takeBars } from './phrase.ts'
import { msAt, TAKE_FORMAT, type Take, type TakeEvent } from './take.ts'

const NOW = Date.parse('2026-12-06T10:00:00Z')
/** A note played at a bar's step for `length` 16ths, a hair short of its end, as hands do. */
interface Played {
  bar: number
  step: number
  length: number
  note: number
  /** ms off the grid. */
  nudge?: number
}

function takeOf(groove: Groove, played: Played[], tonic = 2, bpm = 100): Take {
  const base: Take = {
    format: TAKE_FORMAT,
    createdAt: NOW,
    grooveId: groove.id,
    tonic,
    bpm,
    scale: groove.soloScale,
    countIn: true,
    lengthMs: 0,
    events: [],
    offsetMs: null,
    offsetLeadMs: null,
    leadMs: null,
  }
  const at = (bar: number, step: number) =>
    msAt(base, bar * BAR_TICKS + stepTick(step, groove.swing))
  const events: TakeEvent[] = played.flatMap((p) => [
    { kind: 'noteOn', note: p.note, velocity: 0.7, at: at(p.bar, p.step) + (p.nudge ?? 0) },
    { kind: 'noteOff', note: p.note, at: at(p.bar, p.step + p.length) - 25 },
  ])
  events.sort((a, b) => a.at - b.at)
  return { ...base, events, lengthMs: events.at(-1)!.at + 500 }
}

const cut = (take: Take, from: number, bars: number) => {
  const l = cutLick(take, from, bars, 'Mine', NOW)
  if (typeof l === 'string') throw new Error(l)
  return l
}

describe('cutting a lick from a take', () => {
  it('gives back a shipped lick played into a take, in every groove it fits', () => {
    for (const lick of LICKS)
      for (const id of lick.grooves) {
        const groove = GROOVES.find((g) => g.id === id)!
        const start = barStarts(lick, groove)[0]! / BEATS_PER_BAR
        const played = lick.notes.map((n) => ({
          bar: start + 1, // a loop later, past the first bar
          step: n.step,
          length: n.length,
          note: LICK_BASE + 2 + n.semis,
        }))
        const bars = Math.ceil(lick.notes.at(-1)!.step / 16 + 0.01)
        const mine = cut(takeOf(groove, played), start + 1, bars)
        // the same keys, maybe an octave off: the cut picks the lead register itself
        const octave = mine.notes[0]!.semis - lick.notes[0]!.semis
        expect(Math.abs(octave % 12)).toBe(0)
        expect(mine.notes, `${lick.id} in ${id}`).toEqual(
          lick.notes.map((n) => ({ step: n.step, length: n.length, semis: n.semis + octave })),
        )
        expect(mine).toMatchObject({ mode: lick.mode, scale: groove.soloScale })
      }
  })

  it('fits the groove it came from, at its bar, for every bar of every groove', () => {
    // a swing groove's takes aren't cut (P10-T4): licks are on the 16th grid's swing
    for (const groove of GROOVES.filter((g) => (g.swingUnit ?? 16) === 16)) {
      const loopBars = groove.progression.reduce((s, c) => s + c.beats, 0) / BEATS_PER_BAR
      for (let bar = 0; bar < loopBars; bar++)
        for (const bars of [1, 2]) {
          const take = takeOf(groove, [
            { bar, step: 0, length: 2, note: 62 },
            { bar: bar + bars - 1, step: 8, length: 4, note: 65 },
          ])
          const mine = cut(take, bar, bars)
          expect(mine.over.reduce((s, c) => s + c.beats, 0)).toBe(bars * BEATS_PER_BAR)
          expect(barStarts({ ...mine, grooves: [] }, groove), `${groove.id} bar ${bar}`).toContain(
            (bar * BEATS_PER_BAR) % (loopBars * BEATS_PER_BAR),
          )
        }
    }
  })

  it('keeps the top note of a chord, cuts a held note at the next, and counts an early first note', () => {
    const take = takeOf(ELECTRO_FUNK_VAMP, [
      { bar: 1, step: 0, length: 2, note: 69, nudge: -20 }, // a hair early on the bar line
      { bar: 1, step: 4, length: 8, note: 62 }, // held under the next
      { bar: 1, step: 6, length: 2, note: 65 },
      { bar: 1, step: 6, length: 2, note: 72 }, // struck with it: the top note stays
      { bar: 0, step: 14, length: 2, note: 60 }, // the bar before: left out
    ])
    expect(cut(take, 1, 1).notes).toEqual([
      { step: 0, length: 2, semis: 7 },
      { step: 4, length: 2, semis: 0 },
      { step: 6, length: 2, semis: 10 },
    ])
  })

  it('moves a line played low or high to the lead register, the same in every key', () => {
    const low = takeOf(SOUL_GROOVE, [
      { bar: 0, step: 0, length: 2, note: 38 },
      { bar: 0, step: 4, length: 2, note: 41 },
    ])
    expect(cut(low, 0, 1).notes.map((n) => n.semis)).toEqual([0, 3])
  })

  it('names the chords under the bars, wrapping the loop', () => {
    const loop = SOUL_GROOVE.progression.reduce((s, c) => s + c.beats, 0)
    const all = overFrom(SOUL_GROOVE, 0, loop)
    expect(all.reduce((s, c) => s + c.beats, 0)).toBe(loop)
    expect(overFrom(SOUL_GROOVE, loop - 4, 8)[0]).toEqual({
      rn: SOUL_GROOVE.progression.at(-1)!.rn,
      beats: Math.min(4, SOUL_GROOVE.progression.at(-1)!.beats),
    })
  })

  it('says why a take or bars give no lick', () => {
    const one = takeOf(ELECTRO_FUNK_VAMP, [{ bar: 0, step: 0, length: 2, note: 62 }])
    expect(cutLick(one, 0, 1, 'x', NOW)).toMatch(/fewer than two notes one after another/)
    expect(takeBars(one)).toEqual([0])
    expect(cantCut({ ...one, grooveId: 'gone' })).toMatch(/isn’t in the app/)
    expect(cantCut({ ...one, grooveId: 'medium-swing' })).toMatch(/swing groove/) // P10-T4
    const song = { ...one, song: {} as NonNullable<Take['song']> }
    expect(cantCut(song)).toMatch(/over a groove/)
  })
})

describe('a stored personal lick', () => {
  const take = takeOf(ELECTRO_FUNK_VAMP, [
    { bar: 0, step: 0, length: 2, note: 69 },
    { bar: 0, step: 4, length: 4, note: 72 },
  ])
  const mine: MyLick = cut(take, 0, 1)

  it('reads back as saved, through JSON', () => {
    expect(parseMyLick(JSON.parse(JSON.stringify(mine)))).toEqual(mine)
    expect(mine.id.startsWith(MINE)).toBe(true)
    expect(LICKS.some((l) => l.id.startsWith(MINE))).toBe(false)
  })

  it('rejects a row the Licks panel could not play', () => {
    const bad = (patch: object) => parseMyLick({ ...mine, ...patch })
    expect(bad({ id: 'pocket-pickup' })).toBeNull()
    expect(bad({ name: '  \u0007 ' })).toBeNull()
    expect(bad({ scale: 'lydian dominant' })).toBeNull()
    expect(bad({ over: [{ rn: 'xyz', beats: 4 }] })).toBeNull()
    expect(bad({ over: [{ rn: 'i7', beats: 3 }] })).toBeNull() // not whole bars
    expect(bad({ over: [{ rn: 'i7', beats: 12 }] })).toBeNull() // past two bars
    expect(bad({ notes: [] })).toBeNull()
    expect(
      bad({
        notes: [
          { step: 0, length: 4, semis: 0 },
          { step: 2, length: 1, semis: 3 },
        ],
      }),
    ).toBeNull()
    expect(bad({ notes: [{ step: 15, length: 2, semis: 0 }] })).toBeNull() // past the bar
    expect(bad({ notes: [{ step: 0, length: 1, semis: 30 }] })).toBeNull() // past MIDI 96
    expect(bad({ name: ' A\nlick ', notes: [{ step: 0, length: 1, semis: 0, bend: 9 }] })).toEqual({
      ...mine,
      name: 'A lick',
      notes: [{ step: 0, length: 1, semis: 0 }],
    })
  })
})

describe('choosing bars on the roll', () => {
  const c = { take: 1, from: 2, bars: 1 }
  it('presses a bar, drags on to at most two, and stays inside the take', () => {
    expect(pickBar(c, 4, false, 6)).toEqual({ ...c, from: 4, bars: 1 })
    expect(pickBar(c, 3, true, 6)).toEqual({ ...c, bars: 2 })
    expect(pickBar(c, 6, true, 6)).toEqual({ ...c, bars: 2 })
    expect(pickBar(c, 1, true, 6)).toBe(c) // dragging back leaves it
    expect(pickBar(c, 2, false, 6)).toBe(c) // the same bar: nothing to redraw
    expect(pickBar(c, -1, false, 6).from).toBe(0) // the count-in
    expect(pickBar(c, 9, false, 6).from).toBe(6)
  })
})

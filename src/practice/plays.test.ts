import { describe, expect, it } from 'vitest'
import { createHeldNotes } from '../analysis/recognize.ts'
import { createPlayLog, parsePlay, type Play } from './plays.ts'

const JAM = { view: 'jam', groove: 'electro-funk-vamp', what: null, dark: false }
const RUN = { ...JAM, what: 'solo:three', dark: true }

/** A log on a clock the test moves, s; `rows` holds the last save under each start, as the table. */
function setup() {
  const rows = new Map<number, Play>()
  const log = createPlayLog(
    createHeldNotes(() => 'sustain'),
    (p) => rows.set(p.at, p),
  )
  const event = (kind: 'noteOn' | 'noteOff', s: number, note = 60) =>
    log.handle({ kind, note, velocity: 0.6, time: s * 1000, source: 'sim' })
  return {
    log,
    rows: () => [...rows.values()],
    begin: (c: typeof JAM | typeof RUN, s: number) => log.begin(c, s * 1000, s * 1000),
    bank: (s: number) => log.bank(s * 1000),
    end: (s: number) => log.end(s * 1000),
    /** One note held from `from` to `to`. */
    hold: (from: number, to: number, note = 60) => {
      event('noteOn', from, note)
      event('noteOff', to, note)
    },
    event,
    pedal: (down: boolean, s: number) =>
      log.handle({ kind: 'pedal', down, time: s * 1000, source: 'sim' }),
  }
}

describe('createPlayLog', () => {
  it('logs one row for a jam, with the seconds notes sounded', () => {
    const t = setup()
    t.begin(JAM, 100)
    t.hold(102, 107)
    t.event('noteOn', 110)
    t.event('noteOn', 112, 64) // overlapping notes count once
    t.event('noteOff', 114)
    t.event('noteOff', 116, 64)
    t.end(130)
    expect(t.rows()).toEqual([{ at: 100_000, ...JAM, seconds: 11 }])
  })

  it('logs nothing for 20 seconds or less, or with no notes', () => {
    const t = setup()
    t.begin(JAM, 0)
    t.hold(1, 19)
    t.end(20)
    t.begin(JAM, 500)
    t.end(900)
    expect(t.rows()).toEqual([])
  })

  it('counts notes the pedal holds, a note still down at the end, and none from before the play', () => {
    const t = setup()
    t.event('noteOn', 90)
    t.begin(JAM, 100) // held 10 s before the play: only from here on
    t.pedal(true, 101)
    t.event('noteOff', 102)
    t.pedal(false, 105)
    t.event('noteOn', 125)
    t.end(130)
    expect(t.rows()).toMatchObject([{ seconds: 10 }])
  })

  it('saves a long jam as it goes, on one row', () => {
    const t = setup()
    t.begin(JAM, 0)
    t.event('noteOn', 0)
    t.bank(25)
    expect(t.rows()).toMatchObject([{ at: 0, seconds: 25 }])
    t.bank(50)
    t.end(60)
    expect(t.rows()).toMatchObject([{ at: 0, seconds: 60 }])
  })

  it('joins restarts of the same thing: a run left early three times is one stretch', () => {
    const t = setup()
    for (const s of [0, 20, 40]) {
      t.begin(RUN, s)
      t.hold(s + 1, s + 6)
      t.end(s + 9)
    }
    expect(t.rows()).toEqual([{ at: 0, ...RUN, seconds: 15 }])
  })

  it('starts another stretch after a minute, or for another view, groove, run or help level', () => {
    for (const [context, gap] of [
      [JAM, 60],
      [{ ...JAM, view: 'comp' }, 1],
      [{ ...JAM, groove: 'soul' }, 1],
      [{ ...JAM, what: 'solo:three' }, 1],
      [{ ...JAM, dark: true }, 1],
    ] as const) {
      const t = setup()
      t.begin(JAM, 0)
      t.hold(1, 11)
      t.end(30)
      t.begin(context as typeof JAM, 30 + gap)
      t.hold(31 + gap, 36 + gap)
      t.end(60 + gap)
      expect(t.rows()).toMatchObject([{ seconds: 10 }, { ...context, seconds: 5 }])
    }
  })

  it('drops a run that ended rated, keeping the play around it', () => {
    const t = setup()
    t.begin(RUN, 0)
    t.hold(1, 11)
    t.end(15)
    t.begin(RUN, 16)
    t.hold(17, 27)
    t.log.drop()
    t.begin(RUN, 40)
    t.hold(41, 45)
    t.end(50)
    expect(t.rows()).toEqual([{ at: 0, ...RUN, seconds: 14 }])
  })

  it('is not dark once help was shown during it', () => {
    const t = setup()
    t.begin(RUN, 0)
    t.hold(1, 11)
    t.log.lit()
    t.end(30)
    expect(t.rows()).toMatchObject([{ dark: false }])
  })
})

describe('parsePlay', () => {
  const play: Play = { at: 1_790_000_000_000, ...RUN, seconds: 14 }
  it('reads a stored row, dropping anything else on it', () => {
    expect(parsePlay({ ...play, name: 'a song' })).toEqual(play)
    expect(parsePlay({ ...play, what: null })).toEqual({ ...play, what: null })
  })
  it('refuses a damaged one', () => {
    for (const bad of [
      null,
      'x',
      { ...play, at: '2026-12-22' },
      { ...play, view: 3 },
      { ...play, groove: undefined },
      { ...play, what: 1 },
      { ...play, seconds: -1 },
      { ...play, dark: 'yes' },
    ])
      expect(parsePlay(bad)).toBeNull()
  })
})

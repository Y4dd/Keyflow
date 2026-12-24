import { describe, expect, it } from 'vitest'
import { heardTones, pc } from '../music/harmony.ts'
import {
  BEATS_PER_BAR,
  formBars,
  harmonyAt,
  STEPS_PER_BEAT,
  transpose,
  type DrumVoice,
  type Hit,
} from './groove.ts'
import { PROGRESSIONS } from '../music/progressions.ts'
import { answerCalls } from '../practice/answer.ts'
import { exerciseGroove } from '../practice/exercises.ts'
import { GROOVES, grooveFor } from './library.ts'
import { BAR_TICKS, barEvents } from './schedule.ts'

// The shipped grooves are data, so these are the invariants the player and the ear rely on.
const BAR_STEPS = BEATS_PER_BAR * STEPS_PER_BEAT
const KEY_STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }

describe.each(GROOVES.map((g) => [g.name, g] as const))('%s', (_, g) => {
  const loopSteps = formBars(g) * BAR_STEPS
  const events = (groove = g) =>
    Array.from({ length: formBars(groove) }, (_, bar) => barEvents(groove, bar)).flat()

  it('fills its bars with the progression', () => {
    expect(g.progression.reduce((sum, c) => sum + c.beats, 0)).toBe(g.bars * BEATS_PER_BAR)
  })

  it('has patterns that loop evenly inside its form, as its chords do, with hits on their grid', () => {
    expect(formBars(g) % g.bars).toBe(0)
    for (const pattern of Object.values(g.drums)) {
      expect(loopSteps % pattern.length).toBe(0)
      for (const v of pattern) expect(v).toBeGreaterThanOrEqual(0)
      for (const v of pattern) expect(v).toBeLessThanOrEqual(1)
    }
    const check = (steps: number, hits: readonly Hit[]) => {
      expect(loopSteps % steps).toBe(0)
      for (const h of hits) {
        expect(h.step).toBeGreaterThanOrEqual(0)
        expect(h.step).toBeLessThan(steps)
        expect(h.length).toBeGreaterThanOrEqual(1)
        expect(h.velocity).toBeGreaterThan(0)
        expect(h.velocity).toBeLessThanOrEqual(1)
      }
    }
    check(g.bass.steps, g.bass.notes)
    check(g.chords.steps, g.chords.hits)
  })

  it('never overlaps two bass notes, even across the loop (the bass is mono)', () => {
    const notes = [...g.bass.notes].sort((a, b) => a.step - b.step)
    notes.forEach((n, i) => {
      const next = notes[i + 1]?.step ?? notes[0]!.step + g.bass.steps
      expect(n.step + n.length).toBeLessThanOrEqual(next)
    })
  })

  it('keeps the bass in the key or on the chord', () => {
    for (const e of events()) {
      if (e.kind !== 'on' || e.part !== 'bass') continue
      const h = harmonyAt(g, e.tick)
      // a walking or two-feel line (P10-T2) steps in chromatically: its beat 1 is the chord's
      // (walk.test.ts checks the rest of the line)
      if (g.bass.line !== undefined) {
        if (e.tick % BAR_TICKS === 0) expect(heardTones(h)).toContain(pc(e.note))
        continue
      }
      const inKey = KEY_STEPS[g.key.mode].includes(pc(e.note - g.key.tonic))
      expect(inKey || h.chordTones.includes(pc(e.note))).toBe(true)
    }
  })

  it('keeps the chords on the chord: its tones, or the 9th or 6th a voicing colours it with', () => {
    const allowed = (h: ReturnType<typeof harmonyAt>) => [
      ...h.chordTones,
      ...[2, 9].map((i) => pc(h.chordRoot + i)),
    ]
    for (const e of events()) {
      if (e.kind !== 'on' || e.part !== 'chords') continue
      const ok = allowed(harmonyAt(g, e.tick))
      // a jazz comp's last 8th anticipates the next bar's chord (P10-T4)
      if (e.tick % BAR_TICKS >= (BAR_TICKS * 7) / 8)
        ok.push(...allowed(harmonyAt(g, e.tick - (e.tick % BAR_TICKS) + BAR_TICKS)))
      expect(ok, `${g.id} tick ${e.tick}`).toContain(pc(e.note))
    }
  })

  it('stays in a playable register in all 12 keys', () => {
    for (let k = 0; k < 12; k++) {
      for (const e of events(transpose(g, k))) {
        if (e.kind !== 'on') continue
        const [lo, hi] = e.part === 'bass' ? [24, 60] : [48, 88]
        expect(e.note).toBeGreaterThanOrEqual(lo)
        expect(e.note).toBeLessThanOrEqual(hi)
      }
    }
  })

  it('offers alternatives other than its default solo scale', () => {
    expect(g.altScales).not.toContain(g.soloScale)
    expect(new Set(g.altScales).size).toBe(g.altScales.length)
  })
})

// P14-T2: the funk and soul grooves play eight bars: one bar four times, a fuller second half, and a
// fill that closes it. The learner still finds the one.
describe.each(GROOVES.filter((g) => !g.swingUnit).map((g) => [g.name, g] as const))(
  '%s: the arrangement',
  (_, g) => {
    /** Bar `b` (0-based) of a part, on its own steps. */
    const drums = (b: number) =>
      Object.fromEntries(
        Object.entries(g.drums).map(([voice, p]) => [
          voice,
          Array.from({ length: BAR_STEPS }, (_, s) => p[(b * BAR_STEPS + s) % p.length]!),
        ]),
      ) as Record<DrumVoice, number[]>
    const inBar = (hits: readonly Hit[], b: number) =>
      hits
        .filter((h) => Math.floor(h.step / BAR_STEPS) === b)
        .map((h) => ({ ...h, step: h.step % BAR_STEPS }))
    const steps = Array.from({ length: BAR_STEPS }, (_, s) => s)
    const voices = Object.keys(g.drums) as DrumVoice[]
    const [plain, fuller, last] = [drums(0), drums(6), drums(7)]
    const backbeat = (bar: typeof plain) => steps.filter((s) => bar.snare[s]! >= 0.7)
    /** The first step of bar 8 that isn't the bar before's. */
    const fillAt = steps.find((s) => voices.some((v) => last[v][s] !== fuller[v][s]))!

    it('is eight bars long, its first four one bar repeated', () => {
      expect(formBars(g)).toBe(8)
      for (const b of [1, 2, 3]) {
        expect(drums(b)).toEqual(plain)
        expect(inBar(g.bass.notes, b)).toEqual(inBar(g.bass.notes, 0))
        expect(inBar(g.chords.hits, b)).toEqual(inBar(g.chords.hits, 0))
      }
    })

    it('adds to the drums in bars 5 to 7, softer than the backbeat, and takes nothing away', () => {
      for (const b of [4, 5, 6]) {
        const more = voices.flatMap((v) => steps.map((s) => drums(b)[v][s]! - plain[v][s]!))
        expect(Math.max(...more)).toBeGreaterThan(0)
        expect(Math.max(...more)).toBeLessThanOrEqual(0.6)
        expect(Math.min(...more)).toBe(0)
      }
    })

    it('keeps the backbeat in every bar up to the fill, in the second half of bar 8', () => {
      const own = g.id === 'slow-jam' ? [8] : [4, 12] // a half-time groove's is on 3
      for (let b = 0; b < 7; b++) expect(backbeat(drums(b))).toEqual(own)
      expect(fillAt).toBeGreaterThanOrEqual(8)
    })

    it('fills under the backbeat, rising into the one', () => {
      const loudest = Math.max(...plain.snare)
      for (const v of voices) for (const x of last[v].slice(fillAt)) expect(x).toBeLessThan(loudest)
      expect(last.snare[14]).toBeGreaterThan(0)
      expect(last.snare[15]).toBeGreaterThan(last.snare[14]!)
    })

    it('plays the root on every bar’s one, so on each chord change', () => {
      for (let b = 0; b < 8; b++) {
        const one = g.bass.notes.find((n) => n.step === b * BAR_STEPS)
        expect([one?.degree, one?.octave ?? 0]).toEqual([1, 0])
      }
    })

    it('varies the bass and the chords in the second half', () => {
      for (const hits of [g.bass.notes, g.chords.hits]) {
        const own = JSON.stringify(inBar(hits, 0))
        expect([4, 5, 6, 7].some((b) => JSON.stringify(inBar(hits, b)) !== own)).toBe(true)
      }
    })

    it('fills in a gap of Answer the groove, never under a call', () => {
      for (const callBars of [1, 2])
        for (const n of [2, 3, 4, 5])
          expect(
            answerCalls({ runBars: exerciseGroove(g).bars, callBars, n, ...g.key }).some(
              ({ gap: [from, to] }) =>
                from <= 7 * BEATS_PER_BAR + fillAt / STEPS_PER_BEAT && to >= 8 * BEATS_PER_BAR,
            ),
          ).toBe(true)
    })
  },
)

it('gives every groove its own id and name', () => {
  expect(new Set(GROOVES.map((g) => g.id)).size).toBe(GROOVES.length)
  expect(new Set(GROOVES.map((g) => g.name)).size).toBe(GROOVES.length)
})

// P10-T7 audit: a shaped run opened over the funk vamp
describe('grooveFor', () => {
  const prog = (id: string) => PROGRESSIONS.find((p) => p.id === id)!
  const byId = (id: string) => GROOVES.find((g) => g.id === id)!

  it('opens a shaped run over a walking swing of its mode, from the funk vamp', () => {
    expect(grooveFor(prog('ii-V-I-shells'), byId('electro-funk-vamp')).id).toBe('medium-swing')
    expect(grooveFor(prog('ii-V-I-rootless')).id).toBe('medium-swing')
    expect(grooveFor(prog('minor-ii-V-i-shells'), byId('soul-groove')).id).toBe('minor-walk')
    expect(grooveFor(prog('minor-ii-V-i-rootless')).id).toBe('minor-walk')
  })

  it('keeps a jazz groove of the run’s mode, and a plain run any groove of its mode', () => {
    expect(grooveFor(prog('ii-V-I-shells'), byId('brushes-ballad')).id).toBe('brushes-ballad')
    expect(grooveFor(prog('ii-V-I-shells'), byId('minor-walk')).id).toBe('medium-swing')
    expect(grooveFor(prog('ii-V-I'), byId('slow-jam')).id).toBe('slow-jam')
    expect(grooveFor(prog('ii-V-I'), byId('electro-funk-vamp')).id).toBe('soul-groove')
  })
})

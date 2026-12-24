import { describe, expect, it } from 'vitest'
import { ChordType } from 'tonal'
import { chordOf, chordScale } from '../music/harmony.ts'
import { PROGRESSIONS, progItemsOf } from '../music/progressions.ts'
import { runGroove, runVoicings } from '../practice/comprun.ts'
import { chartGroove, chartOf } from './chart.ts'
import { PPQ, stepIndexAt, stepTick, type Groove } from './groove.ts'
import { GROOVES } from './library.ts'
import {
  BAR_TICKS,
  barEvents,
  bassNote,
  countInEvents,
  voicingNotes,
  type GrooveEvent,
} from './schedule.ts'
import { CHORD_STYLES, type ChordStyleId } from './styles.ts'
import { lineNotes } from './walk.ts'

const STEP = PPQ / 4

// C minor, i7 for a bar then IV7 for a bar; a small pattern so one bar's list can be read whole.
const groove: Groove = {
  id: 'test',
  name: 'Test',
  tempo: 100,
  swing: 0,
  key: { tonic: 0, mode: 'minor' },
  bars: 2,
  progression: [
    { rn: 'i7', beats: 4 },
    { rn: 'IV7', beats: 4 },
  ],
  drums: { kick: [1, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 0.5, 0, 0, 0] },
  bass: {
    steps: 16,
    register: 36,
    notes: [
      { step: 0, length: 4, velocity: 1, degree: 1 },
      { step: 4, length: 2, velocity: 0.8, degree: 5, octave: -1 },
    ],
  },
  chords: {
    steps: 16,
    voicing: [1, 3, 4],
    register: 55,
    hits: [{ step: 2, length: 2, velocity: 0.7 }],
  },
  soloScale: 'minor pentatonic',
  altScales: [],
}

const brief = (events: GrooveEvent[]) =>
  events.map((e) =>
    e.kind === 'drum'
      ? `${e.tick} ${e.voice} ${e.velocity}`
      : e.kind === 'click'
        ? `${e.tick} click${e.accent ? '!' : ''}`
        : `${e.tick} ${e.part} ${e.kind} ${e.note}${e.kind === 'on' ? ` ${e.velocity}` : ''}`,
  )

describe('barEvents', () => {
  it('gives the expected event list for one bar', () => {
    expect(brief(barEvents(groove, 0))).toEqual([
      '0 kick 1',
      '0 bass on 36 1', // C2, the i7 root
      `${2 * STEP} chords on 63 0.7`, // Eb4 (3rd) at or above G3,
      `${2 * STEP} chords on 70 0.7`, // Bb4 (7th),
      `${2 * STEP} chords on 72 0.7`, // C5 (root above)
      `${4 * STEP} bass off 36`,
      `${4 * STEP} chords off 63`,
      `${4 * STEP} chords off 70`,
      `${4 * STEP} chords off 72`,
      `${4 * STEP} snare 0.5`,
      `${4 * STEP} bass on 31 0.8`, // G1: degree 5 an octave down
      `${6 * STEP} bass off 31`,
      `${8 * STEP} kick 1`, // the 8-step drum pattern loops inside the bar
      `${12 * STEP} snare 0.5`,
    ])
  })

  it('follows the changes: the next bar plays the same pattern over IV7', () => {
    const notes = barEvents(groove, 1).filter((e) => e.kind === 'on')
    expect(notes.map((e) => e.tick - BAR_TICKS)).toEqual([
      0,
      2 * STEP,
      2 * STEP,
      2 * STEP,
      4 * STEP,
    ])
    // F2, then A3 / Eb4 / F4 (3rd, b7, root of F7), then C2.
    expect(notes.map((e) => e.kind === 'on' && e.note)).toEqual([41, 57, 63, 65, 36])
  })

  it('loops: bar 2 of a 2-bar groove is bar 0 again, a loop later', () => {
    const again = barEvents(groove, 2).map((e) => ({ ...e, tick: e.tick - 2 * BAR_TICKS }))
    expect(brief(again)).toEqual(brief(barEvents(groove, 0)))
  })

  it('ends a note crossing the bar line (and the loop end) in the next bar, at its pitch', () => {
    const g: Groove = {
      ...groove,
      bass: { ...groove.bass, notes: [{ step: 14, length: 4, velocity: 1, degree: 1 }] },
    }
    const bass = (bar: number, kind: 'on' | 'off') =>
      barEvents(g, bar).filter((e) => e.kind === kind && e.part === 'bass')
    expect(bass(1, 'on')).toMatchObject([{ id: 'bass:30:0:0', note: 41 }])
    expect(bass(2, 'off')).toEqual([
      { tick: 2 * BAR_TICKS + 2 * STEP, kind: 'off', part: 'bass', id: 'bass:30:0:0', note: 41 },
    ])
    // The very first bar has no off for a note that never started.
    expect(bass(0, 'off')).toEqual([])
  })

  it('handles a pattern longer than a bar', () => {
    const g: Groove = {
      ...groove,
      bass: { steps: 32, register: 36, notes: [{ step: 20, length: 1, velocity: 1, degree: 3 }] },
    }
    expect(barEvents(g, 0).filter((e) => e.kind === 'on' && e.part === 'bass')).toEqual([])
    const [on] = barEvents(g, 1).filter((e) => e.kind === 'on' && e.part === 'bass')
    expect(on).toMatchObject({ tick: BAR_TICKS + 4 * STEP, note: 45 }) // A2, the 3rd of F7
  })

  it('swings the offbeat 16ths, ons and offs alike', () => {
    const g: Groove = {
      ...groove,
      swing: 1,
      drums: {},
      chords: { ...groove.chords, hits: [] },
      bass: { ...groove.bass, notes: [{ step: 1, length: 2, velocity: 1, degree: 1 }] },
    }
    expect(barEvents(g, 0).map((e) => e.tick)).toEqual([64, 160])
  })

  it('puts a release before a new note at the same tick, so a repeated pitch re-attacks', () => {
    const g: Groove = {
      ...groove,
      drums: {},
      chords: { ...groove.chords, hits: [] },
      bass: {
        ...groove.bass,
        notes: [
          { step: 0, length: 2, velocity: 1, degree: 1 },
          { step: 2, length: 2, velocity: 1, degree: 1 },
        ],
      },
    }
    expect(brief(barEvents(g, 0)).slice(0, 4)).toEqual([
      '0 bass on 36 1',
      `${2 * STEP} bass off 36`,
      `${2 * STEP} bass on 36 1`,
      `${4 * STEP} bass off 36`,
    ])
  })

  it('pairs every on with one off by id, over several loops of every shipped groove', () => {
    for (const g of GROOVES) {
      const events = Array.from({ length: g.bars * 3 }, (_, bar) => barEvents(g, bar)).flat()
      const open = new Map<string, number>()
      for (const e of events) {
        if (e.kind === 'on') open.set(e.id, e.note)
        else if (e.kind === 'off') {
          expect(open.get(e.id)).toBe(e.note)
          open.delete(e.id)
        }
      }
      // Only notes still sounding at the very end are left.
      for (const id of open.keys()) {
        const start = Number(id.split(':')[1])
        expect(start).toBeGreaterThanOrEqual(g.bars * 3 * 16 - 16)
      }
      const ticks = events.map((e) => e.tick)
      expect(ticks).toEqual([...ticks].sort((a, b) => a - b))
    }
  })
})

describe('countInEvents', () => {
  it('clicks the four beats of the bar before the groove, the first accented', () => {
    expect(brief(countInEvents())).toEqual([
      `${-4 * PPQ} click!`,
      `${-3 * PPQ} click`,
      `${-2 * PPQ} click`,
      `${-PPQ} click`,
    ])
  })
})

describe('voicingNotes', () => {
  it('stacks the tones above the register', () => {
    expect(voicingNotes(0, [0, 3, 7, 10], [0, 1, 2, 3], 48)).toEqual([48, 51, 55, 58])
    expect(voicingNotes(0, [0, 3, 7, 10], [1, 3, 4], 64)).toEqual([75, 82, 84])
  })

  it('keeps a 9th above the 7th', () => {
    // C9: C E G Bb D; index 4 is the 9th, 14 semitones up.
    expect(voicingNotes(0, [0, 4, 7, 10, 2], [0, 4], 48)).toEqual([48, 62])
  })
})

describe('bassNote', () => {
  it('puts the root at or above the register, then the degree and octave', () => {
    expect(bassNote(5, '7', 1, 0, 36)).toBe(41)
    expect(bassNote(0, 'm7', 3, 0, 36)).toBe(39)
    expect(bassNote(0, 'm7', 8, -1, 36)).toBe(36)
  })
})

describe('barEvents: chord styles', () => {
  const styled = (style: ChordStyleId, g: Groove = groove): Groove => ({
    ...g,
    drums: {},
    bass: { ...g.bass, notes: [] },
    chords: { ...g.chords, style },
  })
  const chords = (g: Groove, bar: number) => brief(barEvents(g, bar).filter((e) => 'part' in e))

  it('plays every shipped groove exactly as before with no style or funk stabs', () => {
    for (const g of GROOVES.filter((g) => !g.chords.style))
      for (let bar = 0; bar < g.bars * 2; bar++)
        expect(barEvents({ ...g, chords: { ...g.chords, style: 'stabs' } }, bar)).toEqual(
          barEvents(g, bar),
        )
  })

  it('pad: one held chord a bar, ending as the next bar starts over the next chord', () => {
    const g = styled('pad')
    expect(chords(g, 0)).toEqual([
      '0 chords on 63 0.55',
      '0 chords on 70 0.55',
      '0 chords on 72 0.55',
    ])
    expect(chords(g, 1)).toEqual([
      `${BAR_TICKS} chords off 63`,
      `${BAR_TICKS} chords off 70`,
      `${BAR_TICKS} chords off 72`,
      `${BAR_TICKS} chords on 57 0.55`, // A3 / Eb4 / F4 over IV7
      `${BAR_TICKS} chords on 63 0.55`,
      `${BAR_TICKS} chords on 65 0.55`,
    ])
  })

  it('broken: the root just below the voicing on 1, the chord on the "and"', () => {
    expect(chords(styled('broken'), 0).slice(0, 5)).toEqual([
      '0 chords on 60 0.75', // C4, below the Eb4 the voicing starts on
      `${2 * STEP} chords on 63 0.6`,
      `${2 * STEP} chords on 70 0.6`,
      `${2 * STEP} chords on 72 0.6`,
      `${8 * STEP} chords off 60`,
    ])
  })

  it('changes chord inside a bar: a pad strikes again, an arpeggio starts over', () => {
    const half: Groove = {
      ...groove,
      progression: [
        { rn: 'i7', beats: 2 },
        { rn: 'IV7', beats: 2 },
      ],
    }
    expect(chords(styled('pad', half), 0)).toEqual([
      '0 chords on 63 0.55',
      '0 chords on 70 0.55',
      '0 chords on 72 0.55',
      `${8 * STEP} chords off 63`,
      `${8 * STEP} chords off 70`,
      `${8 * STEP} chords off 72`,
      `${8 * STEP} chords on 57 0.55`,
      `${8 * STEP} chords on 63 0.55`,
      `${8 * STEP} chords on 65 0.55`,
    ])
    const ons = barEvents(styled('arp-updown-8', half), 0).filter((e) => e.kind === 'on')
    // 3rd, 7th, root, 7th of Cm7, then the same of F7 from its first note
    expect(ons.map((e) => e.kind === 'on' && e.note)).toEqual([63, 70, 72, 70, 57, 63, 65, 63])
  })

  it('splits a bar of three chords on the 16ths after each change', () => {
    const three: Groove = {
      ...groove,
      progression: [
        { rn: 'i7', beats: 4 / 3 },
        { rn: 'IV7', beats: 4 / 3 },
        { rn: 'v7', beats: 4 / 3 },
      ],
      bars: 1,
    }
    const ons = barEvents(styled('pad', three), 0).filter((e) => e.kind === 'on')
    expect(ons.map((e) => e.tick / STEP)).toEqual([0, 0, 0, 6, 6, 6, 11, 11, 11])
    expect(ons.map((e) => e.kind === 'on' && e.note)).toEqual([63, 70, 72, 57, 63, 65, 58, 65, 67])
  })

  it('swings a 16th arpeggio, ons and offs alike', () => {
    const g = { ...styled('arp-up-16'), swing: 1 }
    expect(
      barEvents(g, 0)
        .slice(0, 4)
        .map((e) => `${e.tick} ${e.kind}`),
    ).toEqual(['0 on', '64 off', '64 on', '96 off'])
  })

  it('stays silent with no hits (you play the chords), whatever the style', () => {
    for (const { id } of CHORD_STYLES) {
      const g = styled(id)
      expect(chords({ ...g, chords: { ...g.chords, hits: [] } }, 1)).toEqual([])
    }
  })

  it('pairs every on with one off by id in every style, over several loops of every groove', () => {
    for (const { id } of CHORD_STYLES)
      for (const g0 of GROOVES) {
        const g = { ...g0, chords: { ...g0.chords, style: id } }
        const events = Array.from({ length: g.bars * 3 }, (_, bar) => barEvents(g, bar)).flat()
        const open = new Map<string, number>()
        for (const e of events) {
          if (e.kind === 'on') {
            expect(open.has(e.id)).toBe(false)
            open.set(e.id, e.note)
          } else if (e.kind === 'off') {
            expect(open.get(e.id)).toBe(e.note)
            open.delete(e.id)
          }
        }
        for (const key of open.keys()) {
          const start = Number(key.split(':')[1])
          expect(start).toBeGreaterThanOrEqual(g.bars * 3 * 16 - 16)
        }
        const ticks = events.map((e) => e.tick)
        expect(ticks).toEqual([...ticks].sort((a, b) => a - b))
      }
  })
})

describe('barEvents: walking and two-feel lines (P10-T2)', () => {
  const walking: Groove = {
    ...groove,
    swing: 1,
    swingUnit: 8,
    progression: [
      { rn: 'ii7', beats: 4 },
      { rn: 'V7', beats: 4 },
    ],
    key: { tonic: 0, mode: 'major' },
    bass: { ...groove.bass, line: 'walk', seed: 3 },
  }
  const bassOf = (g: Groove, bar: number) =>
    barEvents(g, bar).filter((e) => 'part' in e && e.part === 'bass')

  it('plays the line in place of the pattern, swung like the groove', () => {
    const notes = lineNotes(walking, 1)
    const ons = bassOf(walking, 1).filter((e) => e.kind === 'on')
    expect(ons.map((e) => [e.tick, e.kind === 'on' && e.note])).toEqual(
      notes.map((n) => [stepTick(n.step, 1, 8), n.note]),
    )
    // each note ends as the next starts, offs first, and the last bar's last note ends at the bar line
    const first = bassOf(walking, 1)
    expect(first[0]).toMatchObject({
      kind: 'off',
      tick: BAR_TICKS,
      note: lineNotes(walking, 0).at(-1)!.note,
    })
  })

  it('pairs every on with one off by id, over several loops, walking and two-feel', () => {
    for (const line of ['walk', 'two'] as const) {
      const g = { ...walking, bass: { ...walking.bass, line } }
      const open = new Map<string, number>()
      for (let bar = 0; bar < 6; bar++)
        for (const e of bassOf(g, bar)) {
          if (e.kind === 'on') open.set(e.id, e.note)
          else if (e.kind === 'off') {
            expect(open.get(e.id)).toBe(e.note)
            open.delete(e.id)
          }
        }
      expect(open.size).toBeLessThanOrEqual(1) // the last note, ending in the next bar
    }
  })

  it('stays silent with no notes (you play bass), whatever the line', () => {
    expect(bassOf({ ...walking, bass: { ...walking.bass, notes: [] } }, 1)).toEqual([])
  })
})

describe('barEvents: a slash chord’s bass (P8-T1)', () => {
  // C major, the bass on every beat (root, root, 5th, root); register 36 puts F at 41, G at 43
  const over = (progression: Groove['progression'], beats = [0, 4, 8, 12]): Groove => ({
    ...groove,
    key: { tonic: 0, mode: 'major' },
    progression,
    bars: progression.reduce((n, s) => n + s.beats, 0) / 4,
    bass: {
      steps: 16,
      register: 36,
      notes: beats.map((step) => ({ step, length: 2, velocity: 1, degree: step === 8 ? 5 : 1 })),
    },
  })
  const bassOns = (g: Groove, bar: number) =>
    barEvents(g, bar).flatMap((e) =>
      e.kind === 'on' && e.part === 'bass' ? [[(e.tick - bar * BAR_TICKS) / STEP, e.note]] : [],
    )

  it('plays the bass on the chord’s first hit only, across the bar line', () => {
    const g = over([{ rn: 'IV/5', beats: 8 }]) // F/G for two bars
    expect(bassOns(g, 0)).toEqual([
      [0, 43],
      [4, 41],
      [8, 48],
      [12, 41],
    ])
    expect(bassOns(g, 1)).toEqual([
      [0, 41],
      [4, 41],
      [8, 48],
      [12, 41],
    ])
    // a loop later, the chord starts again
    expect(bassOns(g, 2)).toEqual(bassOns(g, 0))
  })

  it('finds the first hit of a chord starting mid-bar, or between hits', () => {
    // C for two beats, then F/G: its first hit is beat 3
    expect(
      bassOns(
        over([
          { rn: 'I', beats: 2 },
          { rn: 'IV/5', beats: 2 },
        ]),
        0,
      ),
    ).toEqual([
      [0, 36],
      [4, 36],
      [8, 43],
      [12, 41],
    ])
    // F/G from beat 2, but the bass next strikes on beat 3
    expect(
      bassOns(
        over(
          [
            { rn: 'I', beats: 1 },
            { rn: 'IV/5', beats: 3 },
          ],
          [0, 8],
        ),
        0,
      ),
    ).toEqual([
      [0, 36],
      [8, 43],
    ])
  })

  it('plays a bass that is a chord tone as written: C/E starts on E', () => {
    expect(bassOns(over([{ rn: 'I/3', beats: 4 }]), 0)).toEqual([
      [0, 40],
      [4, 36],
      [8, 43],
      [12, 36],
    ])
  })
})

describe('barEvents: the jazz comp (P10-T4)', () => {
  const jazzy = GROOVES.filter((g) => g.chords.style === 'jazz')
  /** Each bar's chord hits: the step they're written on and the notes struck. */
  const hitsOf = (g: Groove, bar: number) => {
    const at = new Map<number, number[]>()
    for (const e of barEvents(g, bar))
      if (e.kind === 'on' && e.part === 'chords')
        at.set(e.tick, [...(at.get(e.tick) ?? []), e.note])
    return [...at].map(([tick, notes]) => ({ tick, notes }))
  }

  it('ships on three grooves, swung on the 8ths', () => {
    expect(jazzy.map((g) => g.id)).toEqual(['brushes-ballad', 'medium-swing', 'minor-walk'])
    for (const g of jazzy) expect(g.swingUnit).toBe(8)
  })

  it('lands every hit on the swung 8th grid, the off-beats late', () => {
    for (const g of jazzy)
      for (let bar = 0; bar < g.bars * 2; bar++)
        for (const { tick } of hitsOf(g, bar)) {
          const inBar = tick - bar * BAR_TICKS
          const step = [0, 2, 4, 6, 8, 10, 12, 14].find((s) => stepTick(s, g.swing, 8) === inBar)
          expect(step, `${g.id} bar ${bar} tick ${inBar}`).toBeDefined()
          if (step! % 4 === 2) expect(inBar).toBeGreaterThan(step! * STEP)
        }
  })

  it('strikes each chord once on its way in: beat 1 of the song, then the "and" of 4 before', () => {
    for (const g of jazzy)
      for (let bar = 0; bar < g.bars * 2; bar++) {
        const hits = hitsOf(g, bar)
        const t = (s: number) => bar * BAR_TICKS + stepTick(s, g.swing, 8)
        // beat 1 only opens the song; every later change came on the last bar's "and" of 4
        expect(hits.some((h) => h.tick === t(0))).toBe(bar === 0)
        const changes =
          stepIndexAt(g, (bar + 1) * BAR_TICKS) !== stepIndexAt(g, (bar + 1) * BAR_TICKS - 1)
        const early = hits.find((h) => h.tick === t(14))
        expect(Boolean(early), `${g.id} bar ${bar}`).toBe(changes)
        // and it's the chord the next bar goes on with
        if (early) expect(early.notes).toEqual(hitsOf(g, bar + 1)[0]!.notes)
      }
  })

  it('gives the same bar whatever was built before it', () => {
    for (const g of jazzy) {
      const bars = Array.from({ length: g.bars * 2 }, (_, b) => b)
      const forward = bars.map((b) => barEvents(g, b))
      expect(
        [...bars]
          .reverse()
          .map((b) => barEvents(g, b))
          .reverse(),
      ).toEqual(forward)
    }
  })

  it('strikes beat 1 of a one-chord chart, and a change between 8ths on the next 8th', () => {
    const one: Groove = { ...jazzy[1]!, progression: [{ rn: 'ii7', beats: 4 }], bars: 1 }
    expect(hitsOf(one, 0)[0]!.tick).toBe(0)
    // three chords to a bar, as a chart splits | C F G |: the third starts on the 12th 16th
    const three: Groove = {
      ...jazzy[1]!,
      progression: ['I', 'IV', 'V'].map((rn) => ({ rn, beats: 4 / 3 })),
      bars: 1,
    }
    for (let bar = 0; bar < 2; bar++)
      for (const { tick } of hitsOf(three, bar)) {
        const inBar = tick - bar * BAR_TICKS
        expect([0, 2, 4, 6, 8, 10, 12, 14].map((s) => stepTick(s, three.swing, 8))).toContain(inBar)
      }
  })

  it('comps a chart with a sus chord in the groove’s own voicing, without throwing', () => {
    const g: Groove = {
      ...jazzy[1]!,
      progression: [
        { rn: 'ii7', beats: 4 },
        { rn: 'Vsus4', beats: 4 },
        { rn: 'Imaj7', beats: 8 },
      ],
      bars: 4,
    }
    for (let bar = 0; bar < 8; bar++) expect(hitsOf(g, bar).length).toBeGreaterThan(0)
  })
})

// a bar whose events threw was silent, its last notes left hanging: C7sus4, Cmaj9 or C+ over funk
describe('every chord the app takes, over every groove', () => {
  const C = { tonic: 0, mode: 'major' } as const
  /** Each quality a chart reads, as its numeral on C: tonal's whole list. */
  const rns = [
    ...new Set(
      ChordType.all()
        .flatMap((t) => t.aliases)
        .flatMap((a) => chartOf([`C${a}`], C).chart?.progression[0]!.rn ?? []),
    ),
  ]
  /** The parts that play somewhere in the groove's bars from `from`, `bars` of them. */
  const partsIn = (g: Groove, from: number, bars: number) => {
    const events = Array.from({ length: bars }, (_, i) => barEvents(g, from + i)).flat()
    expect(events.every((e) => !('note' in e) || Number.isInteger(e.note))).toBe(true)
    return new Set(
      events.flatMap((e) => (e.kind === 'on' ? e.part : e.kind === 'drum' ? 'drum' : [])),
    )
  }
  const ALL = new Set(['bass', 'chords', 'drum'])

  it('plays each quality a chart reads', () => {
    expect(rns.length).toBeGreaterThan(100)
    for (const g of GROOVES)
      for (const rn of rns) {
        const { chart } = chartOf([rn], C)
        const own = chartGroove(chart!, g, {
          style: g.chords.style ?? 'stabs',
          backing: true,
          bpm: 100,
        })
        expect(partsIn(own, 0, g.bars), `${rn} over ${g.id}`).toEqual(ALL)
      }
  })

  it('has a scale for each that holds the chord’s own notes', () => {
    for (const rn of rns) {
      const chord = chordOf(rn, 0)
      const scale = chordScale(chord, C)
      expect(new Set(scale).size, rn).toBe(scale.length)
      // a ♯9 is a blue note over mixolydian, and one step can't be both 9ths
      if (!['7#9', '7b9#9'].includes(chord.quality))
        expect(scale, rn).toEqual(expect.arrayContaining(chord.tones))
    }
  })

  it('plays each of Comp’s progressions in each key', () => {
    for (const g of GROOVES)
      for (const p of PROGRESSIONS)
        for (const item of progItemsOf(p)) {
          const run = runGroove(g, item)
          expect(partsIn(run, 0, run.bars), `${item} over ${g.id}`).toEqual(ALL)
          expect(runVoicings(run, 48).every((v) => v.length > 0)).toBe(true)
        }
  })
})

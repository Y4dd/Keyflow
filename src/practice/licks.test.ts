import { describe, expect, it } from 'vitest'
import { PPQ, stepTick } from '../grooves/groove.ts'
import { LICKS } from '../grooves/licks.ts'
import { ELECTRO_FUNK_VAMP, GROOVES, NEO_SOUL_DRIFT, SOUL_GROOVE } from '../grooves/library.ts'
import { noteNames } from '../music/spelling.ts'
import { PROG_KEYS } from '../music/progressions.ts'
import { rampStart } from './comprun.ts'
import { RATING } from './grading.ts'
import { isItemId } from './items.ts'
import {
  afterPass,
  barStarts,
  clean,
  goTo,
  gradePass,
  LICK,
  lickGroove,
  lickItem,
  lickOf,
  listenEvents,
  marksSoFar,
  passLine,
  passNotes,
  placeAt,
  rateLick,
  shownKeys,
  startLadder,
  stepAt,
  type Press,
} from './licks.ts'

const lick = (id: string) => LICKS.find((l) => l.id === id)!
const BPM = 120
const BAR = (4 * 60_000) / BPM
const SIXTEENTH = 60_000 / BPM / 4
// Pocket pickup in D minor (tonic 2), straight: A C D, A C D, C A
const pocket = passNotes(lick('pocket-pickup'), 2, 0, BPM)
const names = noteNames({ tonic: 2, mode: 'minor' }, 'minor pentatonic')
const perfect = (shift = 0, nudge = (_i: number) => 0): Press[] =>
  pocket.map((n, i) => ({ note: n.note + shift, at: n.at + nudge(i) }))

describe('lick items', () => {
  it('names a lick in every key, read back the same', () => {
    for (const l of LICKS)
      PROG_KEYS.forEach((k, i) => {
        const item = lickItem(l.id, [2, 3, 1, 5, 0, 7, 9, 4, 11, 6, 8, 10][i]!)
        expect(item).toBe(`lick:${l.id}:${k}`)
        expect(isItemId(item)).toBe(true)
        expect(lickOf(item)?.lick).toBe(l)
      })
    expect(lickOf('lick:nope:D')).toBeNull()
    expect(lickOf('lick:pocket-pickup:D#')).toBeNull()
  })
})

describe('the pass', () => {
  it('finds a bar start for every lick in every groove it lists', () => {
    for (const l of LICKS)
      for (const id of l.grooves)
        expect(
          barStarts(
            l,
            GROOVES.find((g) => g.id === id)!,
          ),
          `${l.id} ${id}`,
        ).not.toEqual([])
  })

  it('plays the groove’s own chords under the lick, from its first bar start', () => {
    const steps = (l: string, g = ELECTRO_FUNK_VAMP) => lickGroove(g, lick(l)).progression
    expect(steps('step-into-the-four')).toEqual([
      { rn: 'i7', beats: 4 },
      { rn: 'IV7', beats: 4 },
    ])
    expect(steps('two-five-walk', SOUL_GROOVE)).toEqual([
      { rn: 'ii7', beats: 4 },
      { rn: 'V7', beats: 4 },
    ])
    expect(steps('pocket-pickup', NEO_SOUL_DRIFT)).toEqual([{ rn: 'i9', beats: 4 }])
    expect(steps('four-chord-answer')).toEqual([{ rn: 'IV7', beats: 4 }])
    const g = lickGroove(ELECTRO_FUNK_VAMP, lick('pocket-pickup'))
    expect(g.bars).toBe(1)
    expect(g.id).not.toBe(ELECTRO_FUNK_VAMP.id)
  })

  it('times the notes after the count-in bar, swung like the groove, in the key', () => {
    expect(pocket[0]).toMatchObject({ note: 69, at: BAR }) // A4: the 5th over D, step 0
    expect(pocket[1]!.at).toBeCloseTo(BAR + SIXTEENTH)
    const swung = passNotes(lick('pocket-pickup'), 2, 1, BPM)
    expect(swung[1]!.at).toBeGreaterThan(pocket[1]!.at) // an odd 16th lands late
    expect(swung[2]!.at).toBeCloseTo(pocket[2]!.at) // an 8th doesn't move
    expect(passNotes(lick('pocket-pickup'), 2, 0, BPM, 12)[0]!.note).toBe(81)
    // at 1 tick of rounding, the same grid the player uses
    expect(Math.abs(swung[1]!.at - BAR - (SIXTEENTH * 4) / 3)).toBeLessThan(60_000 / BPM / PPQ)
  })

  it('listens with every key released, glides held into the next, and bends back', () => {
    const notes = passNotes(lick('slide-to-the-fifth'), 2, 0, BPM)
    const ev = listenEvents(notes)
    const ons = ev.filter((e) => e.kind === 'noteOn')
    const offs = ev.filter((e) => e.kind === 'noteOff')
    expect(ons.length).toBe(notes.length)
    expect(offs.length).toBe(notes.length)
    // note 2 glides: note 1's key is still down when it starts
    expect(offs[0]!.at!).toBeGreaterThan(ons[1]!.at!)
    // note 3 doesn't: note 2's key is up before it
    expect(offs[1]!.at!).toBeLessThan(ons[2]!.at!)
    const bent = listenEvents(passNotes(lick('fourth-curl'), 2, 0, BPM))
    const bends = bent.filter((e) => e.kind === 'bend')
    expect(bends.map((b) => b.kind === 'bend' && b.semitones)).toEqual([2, 0])
    expect(bends[0]!.at!).toBeGreaterThan(bent[0]!.at!)
  })
})

describe('grading a pass', () => {
  it('takes the lick played on time, in any octave, as clean', () => {
    for (const shift of [0, 12, -12]) {
      const g = gradePass(pocket, perfect(shift), BPM)
      expect(g.marks.every((m) => m === 'good')).toBe(true)
      expect(g.shift).toBe(shift)
      expect(clean(g)).toBe(true)
      expect(passLine(g, pocket, names)).toBeNull()
    }
  })

  it('leaves out the count-in and what comes after the lick', () => {
    const presses = [{ note: 50, at: 100 }, ...perfect(), { note: 50, at: BAR * 2 + 50 }]
    expect(clean(gradePass(pocket, presses, BPM))).toBe(true)
  })

  it('leads a wrong key with the key to play, marked', () => {
    const presses = perfect()
    presses[2] = { ...presses[2]!, note: 76 } // E for D
    const g = gradePass(pocket, presses, BPM)
    expect(g.marks[2]).toBe('wrong')
    expect(passLine(g, pocket, names)).toEqual({
      text: 'Note 3: play D, not E.',
      keys: [{ note: 74, label: 'D' }],
    })
  })

  it('says a missed note’s key, in the octave played', () => {
    const presses = perfect(12).filter((_, i) => i !== 3)
    const g = gradePass(pocket, presses, BPM)
    expect(g.marks[3]).toBe('missed')
    expect(passLine(g, pocket, names)).toEqual({
      text: 'Note 4 is A: play it.',
      keys: [{ note: 81, label: 'A' }],
    })
  })

  it('names timing only when every key was right', () => {
    const late = (i: number) => (i >= 5 ? LICK.toleranceMs + 30 : 0)
    const g = gradePass(pocket, perfect(0, late), BPM)
    expect(g.marks.slice(5)).toEqual(['late', 'late', 'late'])
    expect(clean(g)).toBe(false)
    expect(passLine(g, pocket, names)).toEqual({
      text: 'Right notes. Note 6, D, came late.',
      keys: [{ note: pocket[5]!.note, label: 'D' }],
    })
    // the same lateness with a key wrong: the key leads, and the timing isn't said
    const wrong = perfect(0, late)
    wrong[0] = { ...wrong[0]!, note: 70 }
    expect(passLine(gradePass(pocket, wrong, BPM), pocket, names)?.text).toMatch(/^Note 1: play A/)
  })

  it('names the octave when a note is the right key in another octave', () => {
    const presses = perfect()
    presses[2] = { ...presses[2]!, note: presses[2]!.note - 12 }
    const g = gradePass(pocket, presses, BPM)
    expect(g.marks[2]).toBe('wrong')
    expect(passLine(g, pocket, names)?.text).toBe('Note 3: play D an octave up.')
  })

  it('counts a press between the notes as extra', () => {
    const presses = [...perfect(), { note: 62, at: pocket[3]!.at - 2 * SIXTEENTH }]
    const g = gradePass(pocket, presses, BPM)
    expect(g.extra).toBe(1)
    expect(clean(g)).toBe(false)
    expect(passLine(g, pocket, names)?.text).toBe('Right notes. Leave out the extra note.')
  })
})

describe('rating a from-memory pass', () => {
  const rate = (presses: Press[], help = 0) => rateLick(gradePass(pocket, presses, BPM), help)
  const loose = (i: number) => (i % 2 ? LICK.toleranceMs + 30 : 0)

  it('follows the grading table', () => {
    expect(rate(perfect()).rating).toBe(RATING.easy)
    expect(rate(perfect(0, (i) => (i === 0 ? LICK.toleranceMs + 30 : 0))).rating).toBe(RATING.good)
    expect(rate(perfect(0, loose)).rating).toBe(RATING.hard)
    expect(rate(perfect(), 1).rating).toBe(RATING.hard) // the first key shown
    expect(rate(perfect(), 3).rating).toBe(RATING.again) // heard first: the answer shown
    const wrong = perfect()
    wrong[4] = { ...wrong[4]!, note: 60 }
    expect(rate(wrong)).toEqual({
      rating: RATING.again,
      attempt: { ms: null, hintLevel: 0, wrongNotes: 1 },
    })
  })
})

describe('the ladder', () => {
  const tempo = 108
  const g = (ok: boolean) => gradePass(pocket, ok ? perfect() : perfect(0, () => 200), BPM)
  const wrongKey = () => {
    const p = perfect()
    p[4] = { ...p[4]!, note: 60 }
    return gradePass(pocket, p, BPM)
  }

  it('takes a new lick from Listen through the slow ramp, the fading keys, to memory and jam', () => {
    let l = startLadder(tempo, false)
    expect(l).toMatchObject({ stage: 'listen', bpm: tempo })
    expect(shownKeys(l, false)).toBe('none')
    l = afterPass(l, null, tempo, false).ladder
    expect(l).toMatchObject({ stage: 'slow', bpm: rampStart(tempo) })
    expect(shownKeys(l, false)).toBe('all')
    expect(afterPass(l, g(false), tempo, false).ladder.bpm).toBe(l.bpm) // stays until clean
    let passes = 0
    for (; l.stage === 'slow'; passes++) l = afterPass(l, g(true), tempo, false).ladder
    expect(passes).toBe(6) // 70% to 100% in 5% steps
    expect(l).toMatchObject({ stage: 'full', bpm: tempo, fade: 0 })
    expect(shownKeys(l, false)).toBe('all')
    l = afterPass(l, g(true), tempo, false).ladder
    expect(shownKeys(l, false)).toBe('first')
    expect(afterPass(l, g(false), tempo, false).ladder).toEqual(l)
    l = afterPass(l, g(true), tempo, false).ladder
    expect(l).toMatchObject({ stage: 'memory', help: 0 })
    expect(shownKeys(l, false)).toBe('none')
    expect(shownKeys(l, true)).toBe('first')
    expect(afterPass(l, g(true), tempo, false, RATING.hard).ladder.stage).toBe('memory')
    expect(afterPass(l, wrongKey(), tempo, false, RATING.again).ladder).toMatchObject({
      stage: 'full',
      fade: 0,
      help: 2, // rated now: the keys shown before the next from-memory pass are help
    })
    // the keys right but capped (heard first): once more from memory, not the keys back
    expect(afterPass(l, g(true), tempo, true, RATING.again).ladder).toMatchObject({
      stage: 'memory',
      help: 0,
    })
    expect(afterPass(l, g(true), tempo, false, RATING.good).ladder.stage).toBe('jam')
  })

  it('starts a known lick from memory, and counts going back as help', () => {
    const l = startLadder(tempo, true)
    expect(l.stage).toBe('memory')
    expect(goTo(l, 'listen', tempo, true).help).toBe(3)
    expect(goTo(l, 'slow', tempo, true)).toMatchObject({ help: 2, bpm: rampStart(tempo) })
    expect(afterPass(goTo(l, 'listen', tempo, true), null, tempo, true).ladder).toMatchObject({
      stage: 'memory',
      help: 3,
    })
    // climbing back up from the keys shown keeps the help: the next pass is Hard at best
    let up = goTo(l, 'full', tempo, true)
    for (let i = 0; i < 2; i++) up = afterPass(up, g(true), tempo, true).ladder
    expect(up).toMatchObject({ stage: 'memory', help: 2 })
    expect(rateLick(g(true), up.help).rating).toBe(RATING.hard)
    // a new lick's ladder is its lesson
    expect(goTo(startLadder(tempo, false), 'slow', tempo, false).help).toBe(0)
  })
})

describe('following a pass (P6-T12)', () => {
  it('names the note sounding, the next one and the ones ended', () => {
    expect(placeAt(pocket, 0)).toEqual({ now: null, next: 0, ended: 0 }) // the count-in
    expect(placeAt(pocket, pocket[0]!.at)).toEqual({ now: 0, next: 1, ended: 0 })
    expect(placeAt(pocket, pocket[1]!.at - 1)).toEqual({ now: 0, next: 1, ended: 0 })
    expect(placeAt(pocket, pocket[2]!.end + 1)).toEqual({ now: null, next: 3, ended: 3 }) // a rest
    expect(placeAt(pocket, pocket[7]!.at)).toEqual({ now: 7, next: null, ended: 7 })
    expect(placeAt(pocket, BAR * 3)).toEqual({ now: null, next: null, ended: 8 })
  })

  it('reads a swung tick back as its 16th step', () => {
    for (const swing of [0, 0.15, 0.5])
      for (let step = 0; step < 32; step++)
        expect(stepAt(stepTick(step, swing), swing)).toBeCloseTo(step, 1)
    expect(stepAt(PPQ / 8, 0)).toBeCloseTo(0.5)
  })

  it('marks a note once its window has closed, as the whole pass will', () => {
    const presses = perfect()
    presses.splice(3, 1) // the 4th note missed
    presses[4] = { ...presses[4]!, note: 76 } // the 6th played E for D
    const whole = gradePass(pocket, presses, BPM).marks
    const window = 30_000 / BPM
    for (let ms = 0; ms < BAR * 3; ms += 25) {
      const so = marksSoFar(
        pocket,
        presses.filter((p) => p.at <= ms),
        BPM,
        ms,
      )
      pocket.forEach((n, i) => expect(so[i]).toBe(ms > n.at + window ? whole[i] : null))
    }
  })
})

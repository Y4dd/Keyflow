import { describe, expect, it } from 'vitest'
import type { InputEvent } from '../input/types.ts'
import {
  CHORD_QUALITIES,
  createAttempt,
  drillOf,
  liftOver,
  SCALE_QUALITIES,
  type Attempt,
  type Drill,
} from './drills.ts'

const on = (note: number, time = 0): InputEvent => ({
  kind: 'noteOn',
  note,
  velocity: 0.8,
  time,
  source: 'sim',
})
const off = (note: number, time = 0): InputEvent => ({ kind: 'noteOff', note, time, source: 'sim' })

/** Feeds events, tracking held notes the simple way (no pedal), as the drill store does. */
function play(attempt: Attempt, events: InputEvent[]) {
  const held = new Set<number>()
  for (const e of events) {
    if (e.kind === 'noteOn') held.add(e.note)
    if (e.kind === 'noteOff') held.delete(e.note)
    attempt.apply(
      e,
      [...held].sort((a, b) => a - b),
    )
  }
  return attempt.state()
}

const chordNotes = (d: Drill) => (d.kind === 'scale' || d.kind === 'ear' ? [] : d.answer)

describe('drillOf', () => {
  it('reads every chord and scale quality id', () => {
    for (const q of CHORD_QUALITIES) {
      const d = drillOf(`chord:C:${q}:any`)
      expect(d.kind).toBe('chord')
      if (d.kind === 'chord') expect(d.tones.length).toBeGreaterThanOrEqual(3)
    }
    for (const q of SCALE_QUALITIES) {
      const d = drillOf(`scale:C:${q}:asc1`)
      if (d.kind === 'scale') expect(d.target.length).toBeGreaterThanOrEqual(6)
    }
  })

  it.each([
    ['geo:F#', 'The note F♯'],
    ['chord:E:min:any', 'E minor'],
    ['chord:E:min:root', 'E minor, root position'],
    ['chord:F:m7:inv1', 'Fm7, 1st inversion'],
    ['chord:Bb:maj:inv2', 'B♭ major, 2nd inversion'],
    ['chord:B:m7b5:any', 'Bm7♭5'],
    ['scale:A:minPent:asc1', 'A minor pentatonic, up one octave'],
    ['scale:D:dorian:updown1', 'D Dorian, up and down one octave'],
    ['rn:G:major:vi', 'The vi chord in G'],
    ['rn:A:minor:bVII', 'The ♭VII chord in A minor'],
  ])('%s prompts "%s"', (item, prompt) => {
    expect(drillOf(item).prompt).toBe(prompt)
  })

  it('adds the tempo to a scale prompt', () => {
    expect(drillOf('scale:A:minPent:asc1', { bpm: 70 }).prompt).toBe(
      'A minor pentatonic, up one octave, at 70 BPM',
    )
  })

  it('builds a chord from its formula, the ladder starting at the method', () => {
    const d = drillOf('chord:D:min:any', { build: true })
    expect(d).toMatchObject({
      kind: 'build',
      prompt: 'Build D minor from its formula',
      hintStart: 2,
    })
    expect(d.detail).toBe('Minor: 3 and 7 keys up from the root')
    expect(drillOf('chord:D:min:any').hintStart).toBe(1)
    expect(drillOf('chord:C:m7:any', { build: true }).detail).toBe(
      'Minor 7th: 3, 7 and 10 keys up from the root',
    )
  })

  it('names the chord a numeral gives in its key', () => {
    const d = drillOf('rn:G:major:vi')
    expect(d.kind === 'chordInKey' && d.tones).toEqual([4, 7, 11])
    expect(d.kind === 'chordInKey' && d.chordName).toBe('E minor')
    const ii = drillOf('rn:Bb:major:ii7')
    expect(ii.kind === 'chordInKey' && ii.chordName).toBe('Cm7')
  })

  it('plays one octave of a scale up, down, or both', () => {
    const at = (item: string) => {
      const d = drillOf(item)
      return d.kind === 'scale' ? d.target : []
    }
    expect(at('scale:A:minPent:asc1')).toEqual([57, 60, 62, 64, 67, 69])
    expect(at('scale:A:minPent:desc1')).toEqual([69, 67, 64, 62, 60, 57])
    expect(at('scale:A:minPent:updown1')).toEqual([57, 60, 62, 64, 67, 69, 67, 64, 62, 60, 57])
  })

  it('stacks an answer in the asked inversion', () => {
    expect(chordNotes(drillOf('chord:E:min:root'))).toEqual([52, 55, 59])
    expect(chordNotes(drillOf('chord:E:min:inv1'))).toEqual([55, 59, 64])
    expect(chordNotes(drillOf('chord:F:m7:inv3'))).toEqual([63, 65, 68, 72])
  })

  // P3-T3: soul voicings ask for some of the chord's tones; the root may be added
  it.each([
    [
      'chord:D:m7:guide',
      'Dm7 guide tones',
      'The 3rd and 7th. The root is optional.',
      [2, 5, 0],
      [53, 60],
    ],
    [
      'chord:G:7:guide',
      'G7 guide tones',
      'The 3rd and 7th. The root is optional.',
      [7, 11, 5],
      [59, 65],
    ],
    [
      'chord:C:maj7:guide',
      'Cmaj7 guide tones',
      'The 3rd and 7th. The root is optional.',
      [0, 4, 11],
      [52, 59],
    ],
    [
      'chord:D:m9:rootless',
      'Dm9, rootless',
      'The 3rd, 5th, 7th and 9th. The root is optional.',
      [2, 5, 9, 0, 4],
      [53, 57, 60, 64],
    ],
    [
      'chord:G:9:rootless',
      'G9, rootless',
      'The 3rd, 5th, 7th and 9th. The root is optional.',
      [7, 11, 2, 5, 9],
      [59, 62, 65, 69],
    ],
    [
      'chord:Eb:maj9:rootless',
      'E♭maj9, rootless',
      'The 3rd, 5th, 7th and 9th. The root is optional.',
      [3, 7, 10, 2, 5],
      [55, 58, 62, 65],
    ],
  ])('%s: "%s", the voicing alone as the answer', (item, prompt, detail, tones, answer) => {
    const d = drillOf(item)
    expect(d).toMatchObject({
      kind: 'chord',
      prompt,
      detail,
      tones,
      answer,
      mode: { kind: 'rootless' },
    })
    expect(d.kind === 'chord' && d.chordName).toBe(prompt)
  })

  it('every voicing answer fits in one hand, an octave at most', () => {
    for (const r of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
      for (const item of [
        'm7:guide',
        '7:guide',
        'maj7:guide',
        'm9:rootless',
        '9:rootless',
        'maj9:rootless',
        '7sus4:any',
        'm7:inv2',
        '7:inv2',
        'maj7:inv2',
      ]) {
        const notes = chordNotes(drillOf(`chord:${r}:${item}`))
        expect(notes.at(-1)! - notes[0]!).toBeLessThanOrEqual(12)
      }
  })

  it('names a 7sus4', () => {
    const d = drillOf('chord:D:7sus4:any')
    expect(d.prompt).toBe('D7sus4')
    expect(d.kind === 'chord' && d.tones).toEqual([2, 7, 9, 0])
  })

  it.each([
    'chord:C:maj:guide',
    'chord:C:m9:guide',
    'chord:C:m7:rootless',
    'chord:C:7sus4:guide',
    'geo:H',
    'geo:F#:x',
    'chord:E:minor:any',
    'chord:E:min:inv3',
    'chord:E:min',
    'scale:A:penta:asc1',
    'scale:A:minPent:asc2',
    'rn:G:major:viii',
    'rn:G:lydian:IV',
    'prog:ii-V-I:Bb',
    'chord:C:toString:any',
    'chord:C:maj:constructor',
    'scale:C:major:toString',
  ])('rejects %s', (item) => {
    expect(() => drillOf(item)).toThrow()
  })
})

describe('liftOver', () => {
  it.each([
    // lowest, split note, lift
    [52, 55, 12], // E3 under a G3 split: up an octave
    [55, 55, 0], // on the split already
    [60, 55, 0],
    [40, 55, 24],
    [43, 55, 12],
  ])('lifts %i over a split at %i by %i', (lowest, split, lift) => {
    expect(liftOver(lowest, split)).toBe(lift)
  })
})

describe('attempts', () => {
  it('time paused is not counted, and a run broken by the pause starts again', () => {
    const a = createAttempt(drillOf('geo:F#'), 1000)
    a.pauseFor(30_000)
    expect(play(a, [on(66, 32_000)])).toMatchObject({ done: true, ms: 1000 })

    const scale = createAttempt(drillOf('scale:A:minPent:asc1'), 0)
    play(scale, [on(57, 100), off(57, 150), on(60, 200), off(60, 250), on(62, 300)])
    scale.pauseFor(10_000)
    // A C D before the pause, then E G A: the run doesn't carry over
    const rest = [64, 67, 69].flatMap((n, i) => [on(n, 10_400 + i * 100), off(n, 10_450 + i * 100)])
    expect(play(scale, rest).done).toBe(false)
  })

  it('find the note: any octave counts, wrong notes are counted', () => {
    const a = createAttempt(drillOf('geo:F#'), 1000)
    let s = play(a, [on(67, 1500)])
    expect(s).toMatchObject({ done: false, wrongNotes: 1, say: 'That’s G. Find F♯.' })
    s = play(a, [on(90, 2200)])
    expect(s).toMatchObject({ done: true, ms: 1200, wrongNotes: 1 })
  })

  it('play the chord: octave-agnostic, judged when a key goes down', () => {
    const a = createAttempt(drillOf('chord:E:min:any'), 0)
    expect(play(a, [on(64, 10), on(67, 20)]).done).toBe(false)
    expect(play(a, [on(64, 10), on(67, 20), on(47, 30)])).toMatchObject({
      done: true,
      ms: 30,
      wrongNotes: 0,
    })
  })

  it('a chord already held does not answer the next prompt', () => {
    const a = createAttempt(drillOf('chord:E:min:any'), 0)
    // keys from the last answer are still down, but only a new key-down judges
    a.apply(off(1), [52, 55, 59])
    expect(a.state().done).toBe(false)
  })

  it('names a wrong chord and the wrong bass', () => {
    const a = createAttempt(drillOf('chord:E:min:any'), 0)
    expect(play(a, [on(60), on(64), on(67), on(71)])).toMatchObject({
      done: false,
      wrongNotes: 1,
      say: 'Leave out C.',
      played: 'You played Cmaj7.',
    })
    const b = createAttempt(drillOf('chord:E:min:root'), 0)
    expect(play(b, [on(55), on(59), on(64)])).toMatchObject({
      done: false,
      say: 'Put E at the bottom.',
      played: 'You played the right notes.',
    })
  })

  // polish D9: a triad's quality in full, as prompts spell it, so E major never reads as "E"
  it.each([
    // P4-T18: one action first, then what was played in a few words
    ['chord:E:min:any', [64, 68, 71], 'Middle note one key down: G♯ → G.', 'You played E major.'],
    ['chord:C:maj:any', [60, 63, 67], 'Middle note one key up: E♭ → E.', 'You played C minor.'],
    ['chord:Bb:min:any', [58, 62, 65], 'Middle note one key down: D → D♭.', 'You played B♭ major.'],
    ['chord:C:min:any', [60, 63, 66], 'Play G, not G♭.', 'You played C diminished.'],
    ['chord:C:maj:any', [60, 64, 68], 'Play G, not G♯.', 'You played C augmented.'],
    ['chord:E:min:any', [52, 55, 60], 'Play B, not C.', 'You played C major over E.'],
    ['chord:D:maj:root', [62, 65, 69], 'Middle note one key up: F → F♯.', 'You played D minor.'],
    ['chord:D:maj:any', [64, 68, 71], 'Start from D.', 'You played E major.'],
    ['chord:F:m7:any', [53, 56, 60], null, null], // three of four tones: not judged yet
    // a chord in a key: what was played, and no action, which would answer the riddle
    ['rn:G:major:vi', [55, 59, 62], 'You played G major.', null],
  ])('%s, holding %j: %s', (item, notes, say, played) => {
    expect(
      play(
        createAttempt(drillOf(item), 0),
        notes.map((n) => on(n)),
      ),
    ).toMatchObject({ say, played })
  })

  it('keeps the why of the last named miss for after the answer, with both chords’ notes', () => {
    const a = createAttempt(drillOf('chord:D:maj:root'), 0)
    play(a, [on(62), on(65), on(69), off(65, 10), on(66, 20)])
    expect(a.state()).toMatchObject({
      done: true,
      say: null,
      played: null,
      keys: [],
      why: { heard: [62, 65, 69], right: [62, 66, 69] },
    })
    expect(a.state().why!.line).toMatch(/^D minor… D major\. Major and minor share/)
  })

  it('lifting the wrong note answers, once a key went down for this drill', () => {
    const a = createAttempt(drillOf('chord:E:min:any'), 0)
    expect(play(a, [on(72), on(64), on(67), on(71), off(72, 50)])).toMatchObject({
      done: true,
      ms: 50,
      wrongNotes: 1,
    })
  })

  it('chord in key and build it judge like a chord', () => {
    const a = createAttempt(drillOf('rn:G:major:vi'), 0)
    expect(play(a, [on(52), on(55), on(59)]).done).toBe(true)
    const b = createAttempt(drillOf('chord:D:min:any', { build: true }), 0)
    expect(play(b, [on(62), on(65), on(69)]).done).toBe(true)
  })

  it('a voicing: with or without the root, and a wrong try names what was played', () => {
    const guide = () => createAttempt(drillOf('chord:D:m7:guide'), 0)
    expect(play(guide(), [on(53), on(60)])).toMatchObject({ done: true, wrongNotes: 0 })
    expect(play(guide(), [on(60), on(65)]).done).toBe(true) // 7th under the 3rd
    expect(play(guide(), [on(38), on(53), on(60)])).toMatchObject({ done: true, wrongNotes: 0 })
    // root first: nothing is said until the voicing is complete
    expect(play(guide(), [on(50), on(53)]).say).toBeNull()
    expect(
      play(
        createAttempt(drillOf('chord:D:m9:rootless'), 0),
        [50, 53, 57, 60].map((n) => on(n)),
      ).say,
    ).toBeNull()
    // the 5th is not a guide tone; two keys are enough to hear back what they are
    expect(play(guide(), [on(57), on(60)])).toMatchObject({ done: false, wrongNotes: 1 })
    expect(play(guide(), [on(53), on(57), on(60)])).toMatchObject({
      done: false,
      say: 'Leave out A.',
      played: 'You played F major.',
    })

    const m9 = () => createAttempt(drillOf('chord:D:m9:rootless'), 0)
    expect(
      play(
        m9(),
        [53, 57, 60, 64].map((n) => on(n)),
      ).done,
    ).toBe(true)
    expect(
      play(
        m9(),
        [50, 53, 57, 60, 64].map((n) => on(n)),
      ).done,
    ).toBe(true)
    expect(
      play(
        m9(),
        [53, 57, 60, 63].map((n) => on(n)),
      ),
    ).toMatchObject({
      done: false,
      say: 'Play E, not E♭.',
      played: 'You played F7.',
    })
  })

  it('play the scale: a slip restarts the run, from the slipped note if it is the root', () => {
    const a = createAttempt(drillOf('scale:A:minPent:asc1'), 0)
    let s = play(a, [on(57), on(60), on(63)])
    expect(s).toMatchObject({
      done: false,
      wrongNotes: 1,
      say: 'Note 3 should be D. Start again from A.',
    })
    s = play(a, [on(69), on(72), on(74), on(76), on(79), on(81, 900)])
    expect(s).toMatchObject({ done: true, ms: 900, wrongNotes: 1 })
  })

  it('play the scale in time: a run out of time starts again', () => {
    const d = drillOf('scale:A:minPent:asc1', { bpm: 120 })
    const notes = d.kind === 'scale' ? d.target : []
    const a = createAttempt(d, 0)
    // twice as slow as asked
    let s = play(
      a,
      notes.map((n, i) => on(n, i * 1000)),
    )
    expect(s).toMatchObject({ done: false, say: 'Right notes at 60 BPM. Again at 120 BPM.' })
    s = play(
      a,
      notes.map((n, i) => on(n, 10000 + i * 500)),
    )
    expect(s).toMatchObject({ done: true, ms: 12500 })
  })

  it('a run with the right tempo but uneven gaps asks for even gaps', () => {
    const d = drillOf('scale:A:minPent:asc1', { bpm: 60 })
    const notes = d.kind === 'scale' ? d.target : []
    const times = [0, 1000, 2000, 3000, 4000, 5700]
    expect(
      play(
        createAttempt(d, 0),
        notes.map((n, i) => on(n, times[i])),
      ),
    ).toMatchObject({
      done: false,
      say: 'Right notes. Keep the gaps even.',
    })
  })

  it('ignores input once done', () => {
    const a = createAttempt(drillOf('geo:C'), 0)
    play(a, [on(60, 5)])
    expect(play(a, [on(61, 9)])).toMatchObject({ done: true, ms: 5, wrongNotes: 0 })
  })
})

// P4-T17: the same root as major, then minor, so the one key between them is what's drilled
describe('the contrast drill', () => {
  // every root: the line names this item's two chords, spelled as its keys, and calls a side all
  // white only when it is
  it.each(['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])(
    '%s: the line is about its own root',
    (root) => {
      const d = drillOf(`chord:${root}:min:contrast`)
      if (d.kind !== 'chord') throw new Error('unreachable')
      const side = (tones: number[], name: string) =>
        `${name} is ${tones.map((t) => d.names[t]).join(' ')}${tones.every((t) => d.names[t]!.length === 1) ? ', all white keys' : ''}`
      expect(d.detail).toBe(
        `${side(d.from!.tones, d.from!.chordName)}; ${side(d.tones, d.chordName)}.`,
      )
      expect(d.detail).not.toContain('white keys alone')
    },
  )

  it('spells the sides as their keys, white only when both are', () => {
    expect(drillOf('chord:Db:min:contrast').detail).toBe(
      'D♭ major is D♭ F A♭; D♭ minor is D♭ F♭ A♭.',
    )
    expect(drillOf('chord:F#:min:contrast').detail).toBe(
      'F♯ major is F♯ A♯ C♯; F♯ minor is F♯ A C♯.',
    )
    expect(drillOf('chord:C:min:contrast').detail).toBe(
      'C major is C E G, all white keys; C minor is C E♭ G.',
    )
  })

  it('asks for the major, then the minor, spelling both', () => {
    const d = drillOf('chord:D:min:contrast')
    expect(d).toMatchObject({
      kind: 'chord',
      prompt: 'D major, then make it minor',
      // the item's own two chords, not other roots' (P4-T19 audit)
      detail: 'D major is D F♯ A; D minor is D F A, all white keys.',
      chordName: 'D minor',
      tones: [2, 5, 9],
      from: { tones: [2, 6, 9], chordName: 'D major' },
      mode: { kind: 'pcs' },
    })
    const db = drillOf('chord:Db:min:contrast')
    expect([db.names[1], db.names[4], db.names[5], db.names[8]]).toEqual(['D♭', 'F♭', 'F', 'A♭'])
    expect(() => drillOf('chord:D:maj:contrast')).toThrow()
    expect(() => drillOf('chord:D:m7:contrast')).toThrow()
  })

  it('is right once the major becomes the minor', () => {
    const a = createAttempt(drillOf('chord:D:min:contrast'), 0)
    let s = play(a, [on(62, 100), on(66, 110), on(69, 120)])
    expect(s).toMatchObject({ done: false, wrongNotes: 0, say: 'Now make it minor: move one key.' })
    s = play(a, [off(66, 500)])
    expect(s.done).toBe(false)
    a.apply(on(65, 600), [62, 65, 69])
    expect(a.state()).toMatchObject({ done: true, ms: 600, wrongNotes: 0 })
  })

  it('a miss on the way to the major leaves no why once the minor is right', () => {
    const a = createAttempt(drillOf('chord:D:min:contrast'), 0)
    // D augmented, then D major, then the minor (one play: it tracks the keys held)
    play(a, [on(62), on(66), on(70), off(70, 10), on(69, 20), off(66, 30), on(65, 40)])
    expect(a.state()).toMatchObject({ done: true, why: null })
  })

  it('the minor alone is not enough: the major comes first', () => {
    const a = createAttempt(drillOf('chord:D:min:contrast'), 0)
    const s = play(a, [on(62, 100), on(65, 110), on(69, 120)])
    expect(s).toMatchObject({ done: false, say: 'First D major, then make it minor.' })
  })

  it('judges a wrong move against the minor, and a pause keeps the major played', () => {
    const a = createAttempt(drillOf('chord:D:min:contrast'), 0)
    play(a, [on(62, 100), on(66, 110), on(69, 120)])
    a.apply(off(69, 300), [62, 66])
    a.apply(on(68, 400), [62, 66, 68])
    expect(a.state()).toMatchObject({ done: false, wrongNotes: 1 })
    expect(a.state().say).toBe('Middle note one key down: F♯ → F.')
    a.pauseFor(1000)
    a.apply(off(68, 2900), [62, 66])
    a.apply(off(66, 2950), [62])
    a.apply(on(65, 3000), [62, 65])
    a.apply(on(69, 3010), [62, 65, 69])
    expect(a.state()).toMatchObject({ done: true, ms: 2010 })
  })
})

// P8-T4: a major triad over the note 2 keys above its root, graded on the bass and the triad's tones
describe('a triad over a bass (over2)', () => {
  it('asks for F/G with the triad over its bass, the answer bass first', () => {
    const d = drillOf('chord:F:maj:over2')
    expect(d).toMatchObject({
      kind: 'chord',
      prompt: 'F/G',
      detail: 'F major in your right hand, over G in your left.',
      chordName: 'F/G',
      tones: [5, 9, 0, 7],
      mode: { kind: 'inversion', inversion: 3 },
    })
    expect(chordNotes(d)).toEqual([43, 53, 57, 60]) // G2, then F3 A3 C4
    expect(drillOf('chord:Bb:maj:over2').prompt).toBe('B♭/C')
    expect(drillOf('chord:Eb:maj:over2').prompt).toBe('E♭/F')
    expect(() => drillOf('chord:F:min:over2')).toThrow()
  })

  it('passes the bass under the triad, in any octave, and names what is off', () => {
    const right = createAttempt(drillOf('chord:F:maj:over2'), 0)
    expect(play(right, [on(43), on(65), on(69), on(72)])).toMatchObject({
      done: true,
      wrongNotes: 0,
    })
    // the bass doubled above is still the bass under it
    const doubled = createAttempt(drillOf('chord:F:maj:over2'), 0)
    expect(play(doubled, [on(43), on(65), on(67), on(69), on(72)]).done).toBe(true)
  })

  it.each([
    // G on top: the right notes, the bass to the bottom
    [[53, 57, 60, 67], 'Put G at the bottom.', 'You played the right notes.'],
    // D for G, and B♭ for A
    [[41, 57, 60, 62], 'Play G, not D.', null],
    [[43, 53, 58, 60], 'Play A, not B♭.', null],
  ])('holding %j: %s', (notes, say, played) => {
    const s = play(
      createAttempt(drillOf('chord:F:maj:over2'), 0),
      notes.map((n) => on(n)),
    )
    expect(s.done).toBe(false)
    expect(s.say).toBe(say)
    if (played) expect(s.played).toBe(played)
  })
})

// P10-T5: shells and rootless A and B shapes
describe('jazz voicings (shell, rootA, rootB)', () => {
  it('asks for a shell as the root under its 3rd and 7th', () => {
    const d = drillOf('chord:D:m7:shell')
    expect(d).toMatchObject({
      prompt: 'Dm7 shell',
      detail: 'A shell: the root at the bottom, then the 3rd and 7th, no 5th.',
      tones: [2, 5, 0],
      mode: { kind: 'inversion', inversion: 0 },
    })
    expect(chordNotes(d)).toEqual([62, 65, 72]) // D4 F4 C5
    expect(drillOf('chord:B:m7b5:shell')).toMatchObject({ tones: [11, 2, 9] }) // no F: a shell has no 5th
    expect(() => drillOf('chord:D:m9:shell')).toThrow()
  })

  it('passes either shell order, and a close-position chord leaves out its 5th', () => {
    expect(play(createAttempt(drillOf('chord:D:m7:shell'), 0), [on(50), on(53), on(60)]).done).toBe(
      true,
    )
    expect(play(createAttempt(drillOf('chord:D:m7:shell'), 0), [on(50), on(60), on(65)]).done).toBe(
      true,
    )
    const close = play(
      createAttempt(drillOf('chord:D:m7:shell'), 0),
      [50, 53, 57, 60].map((n) => on(n)),
    )
    expect(close.done).toBe(false)
    expect(close.say).toBe('Leave out A.')
    // the root must be the bass
    const high = play(
      createAttempt(drillOf('chord:D:m7:shell'), 0),
      [53, 60, 62].map((n) => on(n)),
    )
    expect(high.say).toBe('Put D at the bottom.')
  })

  it('asks for rootless A from the 3rd and B from the 7th, the root left out', () => {
    const a = drillOf('chord:D:m9:rootA')
    expect(a).toMatchObject({
      prompt: 'Dm9, rootless A',
      detail:
        'Rootless A: the 3rd at the bottom, then the 5th, 7th and 9th. Leave the root to the bass.',
      tones: [2, 5, 9, 0, 4],
      mode: { kind: 'rootless', lowest: 1 },
    })
    expect(chordNotes(a)).toEqual([53, 57, 60, 64]) // F A C E
    const b = drillOf('chord:G:9:rootB')
    expect(b.prompt).toBe('G9, rootless B')
    expect(chordNotes(b)).toEqual([53, 57, 59, 62]) // F A B D
    // a half-diminished takes the ♮9; the minor ii–V–i's V its ♭9
    expect(drillOf('chord:B:m7b5:rootA')).toMatchObject({ tones: [11, 2, 5, 9, 1] })
    expect(drillOf('chord:G:7b9:rootA')).toMatchObject({ tones: [7, 11, 2, 5, 8] })
  })

  it('passes the shape in any octave, and puts the 3rd or 7th at the bottom when it isn’t', () => {
    const a = () => createAttempt(drillOf('chord:D:m9:rootA'), 0)
    expect(
      play(
        a(),
        [65, 69, 72, 76].map((n) => on(n)),
      ).done,
    ).toBe(true)
    // the B shape is right notes in the wrong order for A
    const b = play(
      a(),
      [60, 64, 65, 69].map((n) => on(n)),
    )
    expect(b.done).toBe(false)
    expect(b.say).toBe('Put F at the bottom.')
    // B passes from the 7th
    const bShape = createAttempt(drillOf('chord:D:m9:rootB'), 0)
    expect(
      play(
        bShape,
        [60, 64, 65, 69].map((n) => on(n)),
      ).done,
    ).toBe(true)
  })
})

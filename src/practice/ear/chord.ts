// Chord quality (P4-T6): a chord plays, block then broken; answer with any chord of the same
// quality, on any root, in any voicing or inversion. Items are `ear:chord:<quality>` (maj, min,
// 7, m7, maj7, learning-design.md's ids). No cadence: a chord's quality is heard on its own. Pure.

import { pc } from '../../music/harmony.ts'
import type { Degree } from '../../music/degrees.ts'
import { noteNames } from '../../music/spelling.ts'
import type { Drill } from '../drills.ts'

/** Each quality's steps above its root, and what a feedback line calls it. */
const QUALITIES: Record<string, { steps: number[]; called: string }> = {
  maj: { steps: [0, 4, 7], called: 'a major chord' },
  min: { steps: [0, 3, 7], called: 'a minor chord' },
  '7': { steps: [0, 4, 7, 10], called: 'a dominant 7th' },
  m7: { steps: [0, 3, 7, 10], called: 'a minor 7th' },
  maj7: { steps: [0, 4, 7, 11], called: 'a major 7th' },
}
const TAGS: Degree[] = ['R', '3', '5', '7']

/** Which of the qualities these notes are, on any root and in any octave or order, or null. */
export function qualityOf(held: readonly number[]): string | null {
  const pcs = new Set(held.map(pc))
  for (const [id, q] of Object.entries(QUALITIES))
    for (const root of pcs)
      if (q.steps.length === pcs.size && q.steps.every((s) => pcs.has(pc(root + s)))) return id
  return null
}

/** The broken chord's notes, this far apart (s), after the block chord rings. */
const ARPEGGIO = { at: 1.6, gap: 0.3 }
/**
 * Hear it, find the shape on any root: a chord drill's target (3 s, a 7th chord's 4 s) plus 2 s
 * to hear it. shortcut: a guess; tune it from the logged times once there are some.
 */
const TARGET_MS = { triad: 5000, seventh: 6000 }

/** The drill for `ear:chord:<arg>` on the root `tonic` (a pitch class). */
export function chordDrill(item: string, arg: string, tonic: number): Drill {
  if (!Object.hasOwn(QUALITIES, arg)) throw new Error(`Unknown item "${item}"`)
  const { steps, called } = QUALITIES[arg]!
  const names = noteNames({ tonic, mode: 'major' }, 'major')
  const root = 48 + tonic // C3 to B3, root position
  const notes = steps.map((s) => root + s)
  // the question is the whole chord, so it's asked once the broken chord has played
  const askAt = ARPEGGIO.at + ARPEGGIO.gap * notes.length
  const ringTo = askAt + 0.8
  const tag = (i: number) => ({ note: notes[i]!, label: TAGS[i]!, degree: TAGS[i]! })
  const solution = `${called}, on ${names[tonic]}`
  return {
    kind: 'ear',
    item,
    prompt: 'Play a chord of the kind you hear',
    detail: 'Any root, any voicing: match its sound.',
    hintStart: 1,
    names,
    cue: [
      ...notes.map((note) => ({ note, at: 0, dur: 1.4, velocity: 0.6 })),
      ...notes.map((note, i) => {
        const at = ARPEGGIO.at + i * ARPEGGIO.gap
        return { note, at, dur: ringTo - at, velocity: 0.6 }
      }),
    ],
    askAt,
    targetMs: steps.length === 4 ? TARGET_MS.seventh : TARGET_MS.triad,
    solution,
    listen: () => {
      // keys held from before the question can't answer: a release or the pedal can make it right,
      // as in a chord drill, only after a key goes down; and only a key going down with a whole
      // chord's worth of notes held is a wrong try
      let down = false
      return (e, held) => {
        if (e.kind === 'noteOn') down = true
        if (!down) return null
        const heard = qualityOf(held)
        if (heard === arg) return 'right'
        if (e.kind !== 'noteOn' || new Set(held.map(pc)).size < steps.length) return null
        return heard ? `That’s ${QUALITIES[heard]!.called}.` : 'Not that one. Listen again.'
      }
    },
    hints: [
      {
        level: 1,
        say: `It has ${steps.length} notes${steps.length === 4 ? ', a 7th chord' : ''}. Its root is ${names[tonic]}.`,
        keys: [tag(0)],
      },
      {
        level: 2,
        // the method, not this chord's answer (learning-design.md's ladder): only the root lit
        say:
          'Listen for the 3rd above the root: 4 half-steps sounds major, 3 sounds minor.' +
          (steps.length === 4 ? ' Then the 7th: 11 half-steps is a major 7th, 10 a flat one.' : ''),
        keys: [tag(0)],
      },
      {
        level: 3,
        say: `This is ${solution}. Play it, or its shape on any root, then once more on your own.`,
        keys: notes.map((_, i) => tag(i)),
      },
    ],
  }
}

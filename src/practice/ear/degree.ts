// Scale-degree hearing (P4-T4), the first ear game: a cadence sets a major key, then one note
// plays; answer by playing it, in any octave. Items are `ear:degree:<n>` (n from DEGREES: 1, b3,
// 5…). This is the core skill for finding melody notes by ear. Pure.

import { pc } from '../../music/harmony.ts'
import { noteNames } from '../../music/spelling.ts'
import type { Drill } from '../drills.ts'
import { cadence, CADENCE_END, DEGREES, degreeKey, degreeLabel, toward } from './shell.ts'

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
/** The question comes a breath after the cadence. */
const ASK_AT = CADENCE_END + 0.3
/**
 * Hear it, name it to yourself, find it: twice a note name's 2 s (GRADING.targetMs.note).
 * shortcut: a guess; tune it from the logged times once there are some.
 */
const TARGET_MS = 4000

/** The drill for `ear:degree:<arg>` in the major key on `tonic` (a pitch class). */
export function degreeDrill(item: string, arg: string, tonic: number): Drill {
  const step = (DEGREES as readonly string[]).indexOf(arg)
  if (step < 0) throw new Error(`Unknown item "${item}"`)
  const names = noteNames({ tonic, mode: 'major' }, 'major')
  const key = `${names[tonic]} major`
  const home = 60 + tonic // the question's octave, C4 to B4
  const target = pc(tonic + step)
  const say = (p: number) => `${degreeLabel(pc(p - tonic))}, ${names[p]}`
  const answer = say(target)
  return {
    kind: 'ear',
    item,
    prompt: 'Play the note you hear',
    detail: `In ${key}: the chords set home, then one note plays. Any octave.`,
    names,
    cue: [...cadence(tonic), { note: home + step, at: ASK_AT, dur: 1.5, velocity: 0.8 }],
    askAt: ASK_AT,
    targetMs: TARGET_MS,
    solution: answer,
    listen: () => (e) => {
      if (e.kind !== 'noteOn') return null
      if (pc(e.note) === target) return 'right'
      // a direction, not the note: that would answer it (learning-design.md checklist, rule 2)
      return {
        act: `${toward(e.note, target)} than that.`,
        played: `You played ${say(pc(e.note))}.`,
      }
    },
    // home is no anchor when it's the answer: its ladder starts at the scale, as Find the note's
    // key waits for step 3
    hintStart: step === 0 ? 2 : 1,
    hints: [
      {
        level: 1,
        say: `Home is ${names[tonic]}. Sing from it to the note.`,
        keys: [degreeKey(home, 0)],
      },
      {
        level: 2,
        say: `It’s ${MAJOR.includes(step) ? 'one of these' : 'between two of these'}: the ${key} scale.`,
        keys: MAJOR.map((s) => degreeKey(home + s, s)),
      },
      {
        level: 3,
        say: `This is ${answer}. Play it, then once more on your own.`,
        keys: [degreeKey(home + step, step)],
      },
    ],
  }
}

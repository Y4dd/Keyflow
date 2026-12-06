// Find the key (P4-T5): one of the app's grooves loops in a random key; hunt for its home note
// (the tonic) by playing over it, then play the one you think is home twice in a row to answer.
// Notes played once are the hunt and cost nothing; each wrong answer is a try, shown as you go.
// Items are `ear:key:<mode>`, minor or major grooves. This is the jam skill for a song: find
// home first. Pure: the drill names its groove, and src/state/ear.ts plays it.

import { GROOVES } from '../../grooves/library.ts'
import { pc } from '../../music/harmony.ts'
import { noteNames } from '../../music/spelling.ts'
import type { Drill } from '../drills.ts'

/**
 * Listen a bar or two, hunt, land: a guess; tune it from the logged times once there are some.
 * shortcut: one target for both modes and every groove's tempo.
 */
const TARGET_MS = 15000

const pick = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!

/** The drill for `ear:key:<arg>`: a groove of mode `arg` (minor, major) with its home on `tonic`. */
export function keyDrill(item: string, arg: string, tonic: number): Drill {
  const grooves = GROOVES.filter((g) => g.key.mode === arg)
  if (!grooves.length) throw new Error(`Unknown item "${item}"`)
  const groove = pick(grooves)
  const names = noteNames({ tonic, mode: groove.key.mode }, groove.soloScale)
  const home = 60 + tonic
  let tries = 0 // across the drill: Hear it again and a pause make a fresh judge
  return {
    kind: 'ear',
    item,
    prompt: 'Find home in this groove',
    detail: 'Play over it to hunt for the home note. Found it? Play it twice.',
    names,
    cue: [],
    loop: { groove: groove.id, tonic },
    askAt: 0, // the hunt is playing along: every key counts from the first beat
    targetMs: TARGET_MS,
    solution: `${names[tonic]} is home, ${names[tonic]} ${groove.key.mode}`,
    listen: () => {
      let last: number | null = null // the note before, as a pitch class: twice is an answer
      return (e) => {
        if (e.kind !== 'noteOn') return null
        const p = pc(e.note)
        if (p !== last) {
          last = p
          return null
        }
        last = null // a third in a row starts a new pair
        if (p === tonic) return 'right'
        tries++
        // the hunt's action first, what was played under it; no direction: that would answer it
        return {
          act: 'Keep hunting.',
          played: `${names[p]} twice isn’t home: ${tries} ${tries === 1 ? 'try' : 'tries'} so far.`,
        }
      }
    },
    hintStart: 1,
    hints: [
      {
        level: 1,
        say: 'Home is the note the groove keeps coming back to, often on a bar’s first beat.',
        keys: [],
      },
      {
        level: 2,
        // home with its 4th and 5th, the two notes most often taken for it
        say: 'It’s one of these three. Play each against the groove: home sounds at rest.',
        // plain, not in the degree colours: home's would answer
        keys: [0, 5, 7].map((s) => ({ note: home + s, label: '?' })),
      },
      {
        level: 3,
        say: `Home is ${names[tonic]}. Play it twice, then twice more on your own.`,
        keys: [{ note: home, label: '1', degree: 'R' }],
      },
    ],
  }
}

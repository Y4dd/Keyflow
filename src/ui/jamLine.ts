import type { ScaleId } from '../music/harmony.ts'

// Jam's and Comp's one line in the top bar (P5-T9: pure, so an e2e can measure every wording, each
// of which fits the 451px the five tabs and the setup sticker leave at 1280, with room for Linux's
// wider text: the CI's Chromium measured one line 1% or more wider than Windows does).

/** As the line says it after the tonic: "D minor pentatonic", "D Dorian". */
const SCALE_PHRASE: Record<ScaleId, string> = {
  'minor pentatonic': 'minor pentatonic',
  'minor blues': 'blues',
  dorian: 'Dorian',
  'major pentatonic': 'major pentatonic',
  major: 'major',
  mixolydian: 'Mixolydian',
}

export interface LineState {
  route: 'jam' | 'comp'
  groove: string // the groove's name
  root: string // the key's tonic, spelled
  mode: 'major' | 'minor'
  /** The solo scale, or each chord's own on a groove that follows its chords (P10-T6). */
  scale: ScaleId | 'each chord'
  run?: string // Comp: the scored progression's title
  step?: string // Comp: a waiting step of its ladder (P11-T3), by name; none for In time
  hear?: boolean // Comp: Hear it plays the run for you first (P12-T4)
  exercise?: string // Jam: the exercise chosen
  example?: 'first' | 'playing' // Hear one is its step, or plays (P14-T3)
  lick?: string // Jam: the Licks panel's step, as its button says it
  soloRun: boolean // an exercise run is recording
  running: boolean // sound is on
  playing: boolean
  recording: boolean
  replaying: boolean
  bars: number // an exercise run's length
  blocked?: string // why Play can't start (Jam's chart, P7-T11), said in place of "Press Play"
  held?: boolean // a Today block's buttons or a question have the step (P13-T6): no command here
}

/** What is playing, or the one next step. */
export function jamLine(s: LineState): string {
  const solo =
    s.route !== 'comp'
      ? s.scale === 'each chord'
        ? `solo in ${s.root} ${s.mode}, each chord’s scale`
        : `solo in ${s.root} ${SCALE_PHRASE[s.scale]}`
      : s.run
        ? `comp ${s.run} in ${s.root} ${s.mode}` // a run's title names no key
        : 'comp the chords'
  if (s.recording && s.exercise && s.soloRun)
    return `${s.exercise}: ${s.bars} bars, then it stops for a check.`
  if (s.recording) return 'Recording: play over the groove, then Save take.'
  if (s.replaying) return 'Replaying a take over its groove, key and tempo.'
  if (s.blocked && s.running && !s.playing) return s.blocked
  if (s.held && s.running && !s.playing)
    return s.exercise
      ? `${s.exercise}: ${s.bars} bars, checked.`
      : `${solo[0]!.toUpperCase()}${solo.slice(1)}.`
  if (s.exercise && s.playing && s.example === 'playing')
    return `Listen: an example of ${s.exercise}.`
  if (s.exercise && s.running && !s.playing && s.example === 'first')
    return `Hear one, then start ${s.exercise}.`
  if (s.exercise && s.running && !s.playing) return `Start ${s.exercise}: ${s.bars} bars, checked.`
  if (s.lick && s.running && !s.playing) return `${s.lick}: a lick${solo.slice(4)}.`
  if (!s.running) return `Start audio to ${solo}.`
  // the key is said once: by the solo scale, the run, or (Comp's own chords) after the groove
  if (s.playing)
    return s.route === 'jam'
      ? `${s.groove}: ${solo}.`
      : s.run
        ? s.hear
          ? `Listen, then ${solo}.`
          : `${s.step ?? 'Scored run'}: ${solo}.`
        : `${s.groove} in ${s.root} ${s.mode}: ${solo}.`
  return `Press Play, then ${solo}.`
}

// Counts the playing nothing rates (P13-T5): follows the groove and the song from outside and
// saves each stretch (src/practice/plays.ts) to the `plays` table. The input bus feeds it after
// the audio engine (main.tsx), and it writes on a play's end and every 21 s, never per note.
//
// Not counted: a run played to its rated end (its own log has it), what the app plays through the
// input bus (a take's replay, a lick's Listen, an exercise's Hear one, the chart editor's Hear it), and a groove left on
// under a view that uses the keys for something else (VIEWS).
// shortcut: keys played with no groove or song running aren't counted; time them by the gaps
// between notes if practice days show much of it.

import { createHeldNotes } from '../analysis/recognize.ts'
import { exerciseItem } from '../practice/exercises.ts'
import { createPlayLog } from '../practice/plays.ts'
import { savePlay } from '../storage/db.ts'
import { useAudioStore } from './audio.ts'
import { groove, runItem, shownWheels, useGrooveStore } from './groove.ts'
import { useLibraryStore } from './library.ts'
import { chosenItem, useLickStore } from './licks.ts'
import { routeNow, type Route } from './route.ts'
import { useSongStore } from './song.ts'
import { useSongKeyStore } from './songKey.ts'
import { useTakesStore } from './takes.ts'

/** The views that play a groove or a song: elsewhere keys answer drills, or Learn plays them. */
const VIEWS: readonly (Route | null)[] = ['jam', 'comp', 'song', 'lab']

/**
 * A stretch is saved this often as it plays, so a closed tab loses no more than this. Just over the
 * 20 s a stretch must pass, so the first save counts.
 */
const SAVE_EVERY_MS = 21_000

const log = createPlayLog(
  createHeldNotes(() => useAudioStore.getState().expression.pedalMode),
  (play) =>
    void savePlay(play).catch((err: unknown) =>
      console.error('Keyflow: could not save the time played', err),
    ),
)

/** What plays now: where and over what, and whether its end is rated. Null while nothing does. */
let now: { place: string; start: number | null; rated: boolean; timer: number } | null = null

const songPlays = () => !useGrooveStore.getState().playing && useSongStore.getState().playing

/** Help on the keys shows: never in the lab, and in Song only with its key confirmed (P14-T8). */
const helped = () =>
  shownWheels() > 0 &&
  routeNow() !== 'lab' &&
  (!songPlays() || useSongKeyStore.getState().confirmed !== null)

function begin(place: string, start: number | null, view: Route) {
  const g = useGrooveStore.getState()
  const song = songPlays()
  const stage = !song && g.lick !== null ? useLickStore.getState().ladder?.stage : undefined
  // read now: the modes clear these as a run stops, some before this hears of it
  const { exercise } = useTakesStore.getState()
  const what = song
    ? null
    : g.solo && exercise
      ? exerciseItem(exercise)
      : g.lick !== null
        ? chosenItem()
        : runItem()
  if (stage !== 'listen')
    log.begin(
      { view, groove: song ? 'song' : g.grooveId, what, dark: !helped() },
      performance.now(),
      Date.now(),
    )
  const rated =
    !song && (g.solo || stage === 'memory' || (g.prog !== null && g.step === 'time' && !g.hear))
  now = {
    place,
    start,
    rated,
    timer: window.setInterval(() => {
      if (helped()) log.lit()
      if (!rated) log.bank(performance.now())
    }, SAVE_EVERY_MS),
  }
}

/** Ends or begins a play when what plays, or the view it's in, changed, or it started again. */
function sync() {
  const g = useGrooveStore.getState()
  const over = g.playing ? g.grooveId : songPlays() ? 'song' : null
  // Record over a playing groove restarts it with no stop between them
  const start = g.playing ? groove.startedAt() : null
  const view = routeNow()
  // the app plays through the input bus: a replay is known only once its groove or song plays
  const { replaying, hearing } = useTakesStore.getState()
  const demo = replaying !== null || hearing || useLibraryStore.getState().hearing
  const place = over && view && VIEWS.includes(view) && !demo ? `${view} ${over}` : null
  // a run's rating comes at its end, whatever view it ends in: it stays one play
  const same = now?.place === place || (now?.rated && g.playing && !demo)
  if (now && now.start === start && same) {
    if (helped()) log.lit()
    return
  }
  if (now) {
    window.clearInterval(now.timer)
    if (now.rated && groove.endedByItself()) log.drop()
    else log.end(performance.now())
    now = null
  }
  if (place && view) begin(place, start, view)
}

useGrooveStore.subscribe(sync)
useSongStore.subscribe(sync)
useTakesStore.subscribe(sync)
useLibraryStore.subscribe(sync)
window.addEventListener('hashchange', sync) // after route.ts's own, imported above

export const plays = {
  /** Every input event, after the audio engine's (main.tsx). */
  handle: log.handle,
}

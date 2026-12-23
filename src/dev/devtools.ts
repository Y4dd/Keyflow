// Dev-only: loaded only when __KEYFLOW_DEV_TOOLS__ is true (dev server, Playwright build).
// The production build doesn't contain this module; CI checks for "__keyflow" in dist.

import { create } from 'zustand'
import { inputBus, type InputListener } from '../input/bus.ts'
import { fixtureToSimEvents, parseFixture } from '../input/sim/fixture.ts'
import { createSimPlayer } from '../input/sim/player.ts'
import { chord, sequence, type SimEvent } from '../input/sim/script.ts'
import { audio } from '../state/audio.ts'
import { calibration } from '../state/calibration.ts'
import { compRun } from '../state/comprun.ts'
import { apply, type ApplyEnd } from '../state/apply.ts'
import { answer } from '../state/answer.ts'
import { licks } from '../state/licks.ts'
import type { Opens } from '../practice/today.ts'
import { useMatchStore } from '../state/match.ts'
import { takes } from '../state/takes.ts'
import { drills } from '../state/drills.ts'
import { drillOf, type Drill, type DrillOptions } from '../practice/drills.ts'
import type { AttemptResult, Item, ReviewLog } from '../practice/items.ts'
import { dumpAll, loadItem, loadReviewLogs } from '../storage/db.ts'
import type { Dump } from '../storage/backup.ts'
import type { Grade } from 'ts-fsrs'
import { groove, shownGroove, shownHarmony, shownWheels } from '../state/groove.ts'
import type { BrushSetId, KitSetId } from '../grooves/groove.ts'
import { flushSettings } from '../state/settings.ts'
import { tierOf, type Tier } from '../music/highlight.ts'
import { ZONE_STRIP } from '../ui/canvas/keyboard.ts'
import { idleFill, keyPoint, keyRects, tagY } from '../ui/canvas/keys.ts'
import { useViewStore } from '../state/view.ts'
import type { ExpressionTargets } from '../audio/expression.ts'
import type { CueSound } from '../audio/tone/engine.ts'
import { song, useSongStore } from '../state/song.ts'
import { useSongTempoStore } from '../state/songTempo.ts'
import { chordSuggestions } from '../state/songChords.ts'
import { songChordModel, useSongChordModelStore } from '../state/songChordModel.ts'
import type { BarSuggestion } from '../analysis/chords.ts'
import { songHarmony } from '../state/songChart.ts'
import type { LatencyReadout } from '../audio/latency.ts'
import type { ZoneId } from '../audio/zones.ts'
import type { BandMixId, Channel } from '../audio/mixer.ts'
import { ROLES, type SoundAudit, type SoundId } from './soundTarget.ts'
import type { GrooveRenderSpec, RenderResult, RenderSpec } from './render.ts'

export const simPlayer = createSimPlayer(
  {
    now: () => performance.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  },
  inputBus.emit,
)

export interface KeyflowDevApi {
  /**
   * Emits sim events onto the input bus; see SimEvent. Their `at` counts from `start`
   * (performance ms; default now). Resolves after the last one.
   */
  inject(events: SimEvent[], start?: number): Promise<void>
  /** Replays a fixture object (parsed JSON from tests/fixtures/) through the MIDI parser. */
  replay(fixture: unknown): Promise<void>
  /** Cancels pending sim events and releases what the sim holds. */
  stop(): void
  /** Makes a view (its route) or the 'shell' throw as it draws, until a reload. */
  breakDraw(at: string): void
  heldNotes(): number[]
  /** Hears every input event, replayed takes included (P1-T7); returns an unsubscribe. */
  subscribe(listener: InputListener): () => void
  chord: typeof chord
  sequence: typeof sequence
  audio: {
    /** Notes the engine holds, both zones together; 0 before audio starts. */
    heldCount(): number
    /** Notes each zone holds (split keyboard, src/audio/zones.ts). */
    heldByZone(): Record<ZoneId, number>
    /** The audio context's clock, s, or null before audio starts. */
    currentTime(): number | null
    latency(): LatencyReadout | null
    /** What the pedal and bends are doing now (src/audio/expression.ts); null before audio. */
    expression(): ExpressionTargets | null
    /** Pitch classes the main sound's bends count steps of; null in semitones or before audio. */
    bendScale(): readonly number[] | null
    /** Each mixer channel's bus gain once its ramp is done (P1-T6); null before audio. */
    mixGains(): Record<Channel, number> | null
    /** Notes an ear prompt holds now (P4-T4), or one prompt sound's (P4-T10); 0 before audio. */
    cueHeld(sound?: CueSound): number
  }
  /** The Song view's media element (P5-T1), or null before a song loads. */
  song(): {
    time: number
    rate: number
    preservesPitch: boolean
    paused: boolean
    /** A seek not yet finished: `time` already reads its target. */
    seeking: boolean
    duration: number
    sampleRate: number | null
    loop: { start: number; end: number } | null
    /** The beat grid in use (P5-T4), null until the song is read. */
    grid: { bpm: number; offset: number } | null
  } | null
  /** The song's chord suggestions per bar (P9-T1) on the grid in use; null until they're read. */
  chords(): BarSuggestion[] | null
  /** The chord model (P9-T4): ask for it, as the user does, and read where it is. */
  chordModel: { request(): void; status(): 'idle' | 'loading' | 'done' | 'error' }
  /** Opens a drill for an item ID (P2-T3), timed from now; returns it (an ear phrase's cue, P4-T3). */
  drill(item: string, opts?: DrillOptions): Drill
  /** Stored items (P2-T1): rate an attempt (schedules and saves it), read an item and its log. */
  items: {
    record(id: string, rating: Grade, attempt: AttemptResult, now?: number): Promise<Item>
    get(id: string): Promise<Item | undefined>
    logs(id: string): Promise<ReviewLog[]>
  }
  groove: {
    /** Groove ticks at the audio clock now (negative in the count-in); null when stopped. */
    ticks(): number | null
    /** Notes the groove's bass and chords hold (or one part's); 0 before audio or the first play. */
    heldCount(part?: 'bass' | 'chords'): number
    /**
     * A comping run's (P3-T11), a soloing exercise's (P4-T2) or a lick pass's (P6-T4) transport
     * start, or a song take's first downbeat (P5-T6), performance ms, while one plays, else null.
     */
    runOrigin(): number | null
    /**
     * Answer the groove's calls (P12-T2) while its run plays, else null: each call's notes, their
     * onsets and its gap, in beats from the run's first bar (after the count-in).
     */
    answerCalls(): { notes: number[]; at: number[]; gap: [number, number] }[] | null
    /** The chord stabs a bar of the groove plays: none while a rhythm pattern is set (P3-T5). */
    chordHits(): number
    /** The bass notes a bar of the groove plays: none with two hands (P3-T7). */
    bassNotes(): number
    /** The kit the player last chose, `<set> <kit>` (P7-T5); null before the first play. */
    kit(): string | null
    /** The audio-clock time (s) the last play's transport started at; null before one. */
    startedAt(): number | null
    /** The chords part's notes struck lately, across plays (Hear it's ids start `hear:`, P12-T4). */
    chordLog(): readonly { id: string; tick: number; note: number }[]
  }
  /** Renders a preset offline and measures it (src/dev/render.ts). Loads Tone.js. */
  render(spec: RenderSpec): Promise<RenderResult>
  /**
   * Renders a groove (or Jam's chart, P7-T10) offline; its peak, each bar's, its dropouts and the
   * pitch in each window asked for (src/dev/render.ts).
   */
  renderGroove(spec: GrooveRenderSpec): Promise<{
    peak: number
    bars: number[]
    dropouts: number
    pitches: (number | null)[]
    onsets: (number | null)[]
  }>
  /**
   * The sound audit (P7-T4, src/dev/audit.ts): every built-in sound, the kits and the grooves, for
   * a kit set (P7-T5's audition).
   */
  soundAudit(
    presets?: readonly SoundId[],
    kitSet?: KitSetId,
    brushes?: BrushSetId,
    bandMix?: BandMixId,
  ): Promise<SoundAudit>
  /** The running tap test's clicks (performance ms, audio-clock s), or null (P0-T8). */
  calibrationClicks(): { perf: number[]; context: number[] } | null
  /** Match this sound's round (P6-T7): what it asks and its target, which the page never shows. */
  matchRound(): { asks: readonly string[]; target: Record<string, number> } | null
  /** Opens a Today block's mode (P7-T3); resolves with how it ended. */
  apply(opens: Opens): Promise<ApplyEnd>
  /** Every row of every table, as stored (P2-T8). */
  dump(): Promise<Dump>
  /** Writes pending settings to IndexedDB now, so a test can reload (P0-T9). */
  flushSettings(): Promise<void>
  /**
   * A key of the canvas keyboard: a point on it in client px (to click), its highlight tier now
   * (P1-T4; null when unmarked), and whether it's drawn lit (its pixel there isn't the unheld
   * colour for that tier, so a key the canvas hasn't redrawn for the shown chord reads lit too).
   * `tag` is the colour at its tag's middle (P4-T7). Null if the note isn't on the keyboard.
   */
  pianoKey(
    note: number,
  ): { x: number; y: number; lit: boolean; tier: Tier | null; tag: number[] } | null
}

function pianoKey(note: number) {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.piano-canvas')
  const rect = canvas?.getBoundingClientRect()
  const key = rect && keyRects(rect.width, rect.height, ZONE_STRIP).find((k) => k.note === note)
  if (!canvas || !rect || !key) return null
  const p = keyPoint(key)
  const dpr = canvas.width / rect.width
  const at = (x: number, y: number) =>
    canvas.getContext('2d')!.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data
  const pixel = at(p.x, p.y)
  // As the canvas: the groove's highlighting shows only in Jam (P2-T16), the song chart's in Song
  // from its first downbeat (P5-T6)
  const over = /^#\/?song$/.test(location.hash) ? songHarmony() : null
  const jam = /^#\/?jam$/.test(location.hash) || over !== null
  const wheels = jam ? shownWheels() : 0
  const tier = tierOf(note, over ?? shownHarmony(), wheels)
  const idle = idleFill(key.black, tier, useViewStore.getState().look, wheels)
  return {
    x: rect.left + p.x,
    y: rect.top + p.y,
    lit: idle.some((c, i) => c !== pixel[i]),
    tier,
    tag: [...at(key.x + key.w / 2, tagY(key)).slice(0, 3)],
  }
}

/** The screen Break.tsx makes throw, a view's route or 'shell'; it stays broken until a reload. */
export const useBreakStore = create<{ at: string | null }>(() => ({ at: null }))

declare global {
  interface Window {
    __keyflow?: KeyflowDevApi
  }
}

export function installDevTools() {
  window.__keyflow = {
    inject: (events, start) => simPlayer.play(events, start),
    replay: (fixture) => simPlayer.play(fixtureToSimEvents(parseFixture(fixture))),
    stop: () => simPlayer.stop(),
    breakDraw: (at) => useBreakStore.setState({ at }),
    heldNotes: () => simPlayer.heldNotes(),
    subscribe: inputBus.subscribe,
    chord,
    sequence,
    audio: {
      heldCount: () => {
        const e = audio.engine()
        return e ? e.heldCount('main') + e.heldCount('left') : 0
      },
      heldByZone: () => {
        const e = audio.engine()
        return { main: e?.heldCount('main') ?? 0, left: e?.heldCount('left') ?? 0 }
      },
      currentTime: () => audio.engine()?.currentTime() ?? null,
      latency: () => audio.engine()?.latency() ?? null,
      expression: () => audio.engine()?.expression() ?? null,
      bendScale: () => audio.engine()?.bendScale() ?? null,
      mixGains: () => audio.engine()?.mixGains() ?? null,
      cueHeld: (sound) => audio.engine()?.heldCount(sound ? `cue:${sound}` : 'cue') ?? 0,
    },
    song: () => {
      const el = song.media()
      const { duration, buffer } = useSongStore.getState()
      return el
        ? {
            time: el.currentTime,
            rate: el.playbackRate,
            preservesPitch: el.preservesPitch,
            paused: el.paused,
            seeking: el.seeking,
            duration,
            sampleRate: buffer?.sampleRate ?? null,
            loop: useSongStore.getState().loop,
            grid: useSongTempoStore.getState().grid,
          }
        : null
    },
    chords: chordSuggestions,
    chordModel: {
      request: songChordModel.request,
      status: () => useSongChordModelStore.getState().status,
    },
    drill: (item, opts) => {
      const d = drillOf(item, opts)
      drills.start(d)
      return d
    },
    items: {
      // on demand, like render: the scheduler loads its model when the module is first imported
      record: (id, rating, attempt, now) =>
        import('../state/items.ts').then((m) =>
          m.recordAttempt(id, rating, attempt, now === undefined ? undefined : new Date(now)),
        ),
      get: loadItem,
      logs: loadReviewLogs,
    },
    groove: {
      ticks: () => audio.engine()?.groove().ticks() ?? null,
      heldCount: (part) => audio.engine()?.groove().heldCount(part) ?? 0,
      runOrigin: () => compRun.origin() ?? takes.origin() ?? licks.origin(),
      answerCalls: () => answer.calls(),
      chordHits: () => shownGroove().chords.hits.length,
      bassNotes: () => shownGroove().bass.notes.length,
      kit: () => audio.engine()?.groove().kit() ?? null,
      startedAt: () => groove.startedAt(),
      chordLog: () => audio.engine()?.groove().chordLog() ?? [],
    },
    // Imported on demand: importing Tone creates the AudioContext, which must wait for a click.
    render: (spec) => import('./render.ts').then((m) => m.renderPreset(spec)),
    renderGroove: (spec) => import('./render.ts').then((m) => m.renderGroove(spec)),
    soundAudit: (presets, kitSet, brushes, bandMix) =>
      import('./audit.ts').then((m) =>
        m.soundAudit(
          presets && ROLES.filter((r) => presets.includes(r.id)),
          kitSet,
          brushes,
          bandMix,
        ),
      ),
    calibrationClicks: () => calibration.clicks(),
    matchRound: () => {
      const r = useMatchStore.getState().round
      return r && { asks: r.context.asks, target: r.target }
    },
    apply: (opens) => new Promise((ended) => apply.open(opens, { onEnd: ended, practice: true })), // as Today does
    dump: dumpAll,
    flushSettings,
    pianoKey,
  }
}

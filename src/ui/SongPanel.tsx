import { useEffect, useRef, useState } from 'react'
import { loopFrom, setEdge, snap, type Loop } from '../analysis/loop.ts'
import { beatTimes } from '../analysis/tempo.ts'
import { isFreeEnter } from '../input/computer/keyboard.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { useShellStore } from '../state/route.ts'
import { SPEEDS, song, songTitle, useSongStore } from '../state/song.ts'
import { chartLens } from '../state/songChart.ts'
import { useSongKeyStore } from '../state/songKey.ts'
import { useSongTempoStore } from '../state/songTempo.ts'
import '../state/songMemory.ts' // a song's key, grid, loop and chart come back with its file
import { takes, useTakesStore } from '../state/takes.ts'
import { drawWaveform, timeAt } from './canvas/waveform.ts'
import { RecordIcon } from './GroovePanel.tsx'
import { HelpTip } from './HelpTip.tsx'
import { SongKey } from './SongKey.tsx'
import { SongChart, SongChartNow } from './SongChart.tsx'
import { SongTempo } from './SongTempo.tsx'

// The Song view (P5-T1): a song the user owns, loaded from a file picker or dropped anywhere on the
// view, its waveform with a playhead, Play, and a speed that keeps the pitch. One card and no tab,
// like Learn: the top bar names it. P5-T3's key line (SongKey) and P5-T4's tempo line (SongTempo)
// sit under the waveform, and the waveform canvas is where P5-T2's loop and P5-T4's grid draw.

/** How far, CSS px, a press moves before it's a loop drag rather than a click. */
const DRAG_PX = 4
/** A loop end within this of a beat (P5-T4's grid) snaps to it, CSS px. */
const SNAP_PX = 8

/** The waveform's keys, which the screen otherwise shows nowhere (the P5-T7 audit). */
const WAVE_KEYS =
  'Enter plays and pauses the song. A click moves the playhead there; with the waveform focused, ← and → step 5 s, Home and End go to the ends, [ and ] set the loop’s ends at the playhead, and Delete clears the loop.'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** The waveform and the time readout, redrawn in an animation frame when the playhead or size moved. */
function Waveform() {
  const { peaks, duration, name } = useSongStore()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  /** A press on the waveform: where it started and is now, CSS px. Read by the frame, not React. */
  const drag = useRef<{ from: number; to: number } | null>(null)
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    let drawn = ''
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick)
      const { width, height } = canvas.getBoundingClientRect()
      const time = song.time()
      const d = drag.current
      const dragged = d && Math.abs(d.to - d.from) >= DRAG_PX
      // a drag shows its loop as it goes; otherwise the stored one
      const loop: Loop | null = dragged
        ? {
            start: timeAt(Math.min(d.from, d.to), duration, width),
            end: timeAt(Math.max(d.from, d.to), duration, width),
          }
        : useSongStore.getState().loop
      // shortcut: the grid comes from the decoded buffer (no encoder lead-in, tested) and the playhead
      // from the media element's clock, assumed to match (too jittery to test); if P5-T4's MP3 check
      // finds a fixed lag, offset the playhead per format.
      const { grid } = useSongTempoStore.getState()
      const lens = chartLens.current
      const key = `${width}x${height}@${time}:${loop?.start}-${loop?.end}|${grid?.bpm}/${grid?.offset}|${lens?.strip.start}/${lens?.bar.start}`
      if (!ctx || key === drawn) return
      drawn = key
      const dpr = window.devicePixelRatio || 1
      if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr)
      if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawWaveform(ctx, width, height, peaks, duration, time, loop, grid, lens)
      timeRef.current!.textContent = `${clock(time)} / ${clock(duration)}`
      canvas.setAttribute('aria-valuenow', String(Math.round(time)))
      canvas.setAttribute('aria-valuetext', clock(time))
    })
    return () => cancelAnimationFrame(frame)
  }, [peaks, duration])

  return (
    <>
      <div className="song-head">
        <p className="song-name">{songTitle(name)}</p>
        <SongChartNow />
        <span className="muted song-time" ref={timeRef} />
      </div>
      <canvas
        ref={canvasRef}
        className="song-wave"
        data-testid="song-wave"
        // A slider over the song: a click plays from there, a drag loops that part (P5-T2); the
        // arrow keys step 5 s, [ and ] set the loop's ends at the playhead, Delete clears it.
        role="slider"
        tabIndex={0}
        aria-label={`Play ${songTitle(name)} from`}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left
          drag.current = { from: x, to: x }
        }}
        onPointerMove={(e) => {
          if (drag.current)
            drag.current.to = e.clientX - e.currentTarget.getBoundingClientRect().left
        }}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          if (!d) return
          const { width } = e.currentTarget.getBoundingClientRect()
          const { grid } = useSongTempoStore.getState()
          const beats = grid ? beatTimes(grid, duration) : []
          const at = (x: number) =>
            snap(timeAt(x, duration, width), beats, (SNAP_PX / width) * duration)
          // a press too short for a loop (under 4 px, or 0.5 s) is a click: play from there
          const loop =
            Math.abs(d.to - d.from) < DRAG_PX ? null : loopFrom(at(d.from), at(d.to), duration)
          if (loop) song.setLoop(loop)
          else song.seek(timeAt(d.from, duration, width))
        }}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const edge = { BracketLeft: 'start', BracketRight: 'end' } as const
          if (e.code in edge) {
            e.preventDefault()
            const { loop } = useSongStore.getState()
            const next = setEdge(loop, edge[e.code as keyof typeof edge], song.time(), duration)
            if (next) song.setLoop(next) // too short to loop: nothing changes
            return
          }
          if (e.key === 'Delete') return song.setLoop(null)
          const to = {
            ArrowLeft: song.time() - 5,
            ArrowRight: song.time() + 5,
            Home: 0,
            End: duration,
          }[e.key]
          if (to === undefined) return
          e.preventDefault()
          song.seek(Math.min(Math.max(to, 0), duration))
        }}
      />
    </>
  )
}

/**
 * Record over the song (P5-T6), on from where it is, or round the loop from its start (P14-T8),
 * saved as a take in Jam's Takes; Save take, Pause, a seek or a speed change ends it.
 * With sound off, the press turns it on as it records (any press starts sound, so a dimmed Record
 * was only ever one press short). A key not yet confirmed is said in the key line's words; a ready
 * song always has a grid (the estimate always gives one).
 */
function SongRecord() {
  const recording = useTakesStore((s) => s.recording)
  const replaying = useTakesStore((s) => s.replaying !== null)
  // no sound to turn on: Record would play the song with no synth to hear
  const soundless = useAudioStore((s) => s.status === 'unsupported' || s.status === 'failed')
  // a groove's take (from Jam) isn't this button's to save: it ends when the groove stops
  const playing = useSongStore((s) => s.playing)
  const key = useSongKeyStore((s) => s.confirmed)
  const grid = useSongTempoStore((s) => s.grid)
  const why = !key
    ? 'Confirm the key first: the take is read in it.'
    : 'Plays the song, round the loop if there is one, and records what you play until Save take, as a take in Jam’s Takes.'
  return (
    <button
      type="button"
      className="transport-record"
      data-on={recording}
      data-testid="song-record"
      disabled={recording ? !playing : soundless || !key || !grid || replaying}
      title={recording ? 'Saves the take: see it in Jam’s Takes.' : why}
      onClick={
        recording
          ? song.pause
          : () => {
              void audio.start()
              void takes.recordSong()
            }
      }
    >
      <RecordIcon />
      {recording ? 'Save take' : 'Record'}
    </button>
  )
}

export function SongPanel() {
  const { status, name, playing, rate, loop } = useSongStore()
  const [over, setOver] = useState(false)
  const pick = useRef<HTMLInputElement>(null)
  const playRef = useRef<HTMLButtonElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)

  // A load swaps the buttons; keep keyboard focus on the next step rather than dropping it to the page.
  useEffect(() => {
    if (document.activeElement !== document.body) return
    if (status === 'ready') playRef.current?.focus()
    else if (status === 'error') chooseRef.current?.focus()
  }, [status])

  // A file dropped anywhere on the view loads; the browser would otherwise open it and leave the app.
  useEffect(() => {
    let depth = 0
    // only files: a dragged link or text keeps its usual behaviour
    const files = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
    const enter = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      if (depth++ === 0) setOver(true)
    }
    const leave = (e: DragEvent) => {
      if (!files(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setOver(false)
    }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      depth = 0
      setOver(false)
      const file = e.dataTransfer?.files[0]
      if (file) void song.load(file)
    }
    const over = (e: DragEvent) => files(e) && e.preventDefault()
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [])

  // Enter plays and pauses, as in Jam (P14-T8), but not while a sound is being tuned in the drawer
  useEffect(() => {
    const onEnter = (e: KeyboardEvent) => {
      if (!isFreeEnter(e) || useShellStore.getState().drawer !== null) return
      e.preventDefault()
      song.toggle()
    }
    window.addEventListener('keydown', onEnter)
    return () => window.removeEventListener('keydown', onEnter)
  }, [])

  const choose = (
    <button
      ref={chooseRef}
      type="button"
      className={status === 'ready' ? undefined : 'primary'}
      onClick={() => pick.current!.click()}
    >
      {status === 'ready' ? 'Another song' : 'Choose a song file'}
    </button>
  )

  return (
    <section
      className="card song"
      aria-labelledby="song-tab"
      data-testid="song"
      data-status={status}
      data-over={over || undefined}
      // a pointer lets go of the button it pressed, so Enter stays Play's (P14-T8)
      onClickCapture={(e) => {
        if (e.detail > 0) (e.target as Element).closest<HTMLElement>('button, summary')?.blur()
      }}
    >
      <h2 className="visually-hidden" id="song-tab">
        Song
      </h2>
      <input
        ref={pick}
        type="file"
        accept="audio/*"
        hidden
        data-testid="song-file"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          if (file) void song.load(file)
          e.currentTarget.value = '' // the same file again still loads
        }}
      />
      {status === 'ready' ? (
        <>
          <Waveform />
          <SongKey />
          <SongTempo />
          <div className="song-controls">
            <button
              ref={playRef}
              type="button"
              className="primary song-play"
              aria-keyshortcuts="Enter"
              onClick={song.toggle}
            >
              {playing ? 'Pause' : 'Play'}
              <kbd aria-hidden="true">Enter</kbd>
            </button>
            <SongRecord />
            <div className="chips" role="radiogroup" aria-labelledby="song-speed-label">
              <span className="chips-label" id="song-speed-label">
                Speed
              </span>
              {SPEEDS.map((s) => (
                <label key={s} className="chip">
                  <input
                    type="radio"
                    name="song-speed"
                    checked={rate === s}
                    onChange={() => song.setRate(s)}
                  />
                  {Math.round(s * 100)}%
                </label>
              ))}
            </div>
            {loop ? (
              <div className="song-loop" data-testid="song-loop">
                <span>
                  Loop {clock(loop.start)}–{clock(loop.end)}
                </span>
                {/* "Clear" beside the span, so a loop past 10:00 keeps the row one line while
                    recording at 1280 (P5-T8); its name stays whole.
                    shortcut: about 10px to spare there; a loop past 100:00 wraps it, so measure
                    again if a control joins this row */}
                <button type="button" aria-label="Clear loop" onClick={() => song.setLoop(null)}>
                  Clear
                </button>
              </div>
            ) : (
              // the keys' "?" only here: while a loop shows, the row has no room for it (P5-T8)
              <span className="tipped">
                <span className="muted" data-testid="song-loop">
                  Drag the waveform to loop
                </span>
                <HelpTip about="the waveform’s keys" text={WAVE_KEYS} />
              </span>
            )}
            <SongChart />
            {choose}
          </div>
        </>
      ) : (
        <div className="song-drop">
          <p className="song-name">
            {over
              ? 'Drop it to load it'
              : status === 'loading'
                ? `Reading ${songTitle(name)}…`
                : 'Drop a song you own here'}
          </p>
          <p className="muted" aria-live="polite">
            {status === 'error'
              ? `${name} couldn’t be read as audio. Try an MP3 or WAV file.`
              : 'An MP3, WAV, M4A or OGG file. It stays on this computer. Open the same file again and its key, tempo, loop and chords come back.'}
          </p>
          {choose}
        </div>
      )}
    </section>
  )
}

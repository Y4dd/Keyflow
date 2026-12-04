import { useEffect, useRef, useState } from 'react'
import { SPEEDS, song, useSongStore } from '../state/song.ts'
import { drawWaveform, timeAt } from './canvas/waveform.ts'
import { SongKey } from './SongKey.tsx'

// The Song view (P5-T1): a song the user owns, loaded from a file picker or dropped anywhere on the
// view, its waveform with a playhead, Play, and a speed that keeps the pitch. One card and no tab,
// like Learn: the top bar names it. P5-T3's key line (SongKey) sits under the waveform, and the
// waveform canvas is where P5-T2's loop and P5-T4's grid draw.

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** The waveform and the time readout, redrawn in an animation frame when the playhead or size moved. */
function Waveform() {
  const { peaks, duration, name } = useSongStore()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    let drawn = ''
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick)
      const { width, height } = canvas.getBoundingClientRect()
      const time = song.time()
      const key = `${width}x${height}@${time}`
      if (!ctx || key === drawn) return
      drawn = key
      const dpr = window.devicePixelRatio || 1
      if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr)
      if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawWaveform(ctx, width, height, peaks, duration, time)
      timeRef.current!.textContent = `${clock(time)} / ${clock(duration)}`
      canvas.setAttribute('aria-valuenow', String(Math.round(time)))
      canvas.setAttribute('aria-valuetext', clock(time))
    })
    return () => cancelAnimationFrame(frame)
  }, [peaks, duration])

  return (
    <>
      <div className="song-head">
        <p className="song-name">{name}</p>
        <span className="muted song-time" ref={timeRef} />
      </div>
      <canvas
        ref={canvasRef}
        className="song-wave"
        data-testid="song-wave"
        // a slider over the song: a click plays from there, the arrow keys step 5 s
        role="slider"
        tabIndex={0}
        aria-label={`Play ${name} from`}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          song.seek(timeAt(e.clientX - r.left, duration, r.width))
        }}
        onKeyDown={(e) => {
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

export function SongPanel() {
  const { status, name, playing, rate } = useSongStore()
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

  const choose = (
    <button
      ref={chooseRef}
      type="button"
      className={status === 'ready' ? undefined : 'primary'}
      onClick={() => pick.current!.click()}
    >
      {status === 'ready' ? 'Choose another song' : 'Choose a song file'}
    </button>
  )

  return (
    <section
      className="card song"
      aria-labelledby="song-tab"
      data-testid="song"
      data-status={status}
      data-over={over || undefined}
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
          <div className="song-controls">
            <button ref={playRef} type="button" className="primary song-play" onClick={song.toggle}>
              {playing ? 'Pause' : 'Play'}
            </button>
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
            {choose}
          </div>
        </>
      ) : (
        <div className="song-drop">
          <p className="song-name">
            {over
              ? 'Drop it to load it'
              : status === 'loading'
                ? `Reading ${name}…`
                : 'Drop a song you own here'}
          </p>
          <p className="muted" aria-live="polite">
            {status === 'error'
              ? `${name} couldn’t be read as audio. Try an MP3 or WAV file.`
              : 'An MP3, WAV, M4A or OGG file. It stays on this computer: nothing is uploaded or saved.'}
          </p>
          {choose}
        </div>
      )}
    </section>
  )
}

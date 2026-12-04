import { useEffect, useRef } from 'react'
import { spansOf, type ChordSpan } from '../analysis/comping.ts'
import { harmonyAt, PPQ, type Groove } from '../grooves/groove.ts'
import { laneAt, laneBlocks, laneEnd } from '../grooves/lane.ts'
import { chordSymbol, noteNames } from '../music/spelling.ts'
import { playTick, shownGroove, useGrooveStore } from '../state/groove.ts'

/** The lane's reach: beats shown before the playhead and in all. */
const BEHIND = 2
const WIDTH = 16

/** A Roman numeral as the screen writes it: bVII9 → ♭VII9. */
const numeral = (rn: string) => rn.replace(/^b/, '♭').replace(/^#/, '♯')

interface Loop {
  at: string
  groove: Groove
  spans: ChordSpan[]
  symbols: string[]
}

function loopOf(): Loop {
  const { grooveId, tonic, scale } = useGrooveStore.getState()
  const groove = shownGroove()
  const names = noteNames(groove.key, scale)
  const length = groove.progression.reduce((sum, s) => sum + s.beats, 0) * PPQ
  const spans = spansOf(groove.progression, groove.key.tonic, length)
  const symbols = spans.map((s) => chordSymbol(harmonyAt(groove, s.start, scale), names))
  return { at: `${grooveId} ${tonic} ${scale}`, groove, spans, symbols }
}

/**
 * Comp's chord-along view (P3-T1): the chord now at prompt size with its numeral, the next and
 * the beats to go before it, and a lane of the chords scrolling past a playhead in time with the
 * groove (on the beat, not half a beat ahead like the keyboard's suggested voicing, which is
 * ready before the change). One animation frame a frame while playing draws the lane; the text
 * is written to the DOM only when it changes, never through React, and only the chord is
 * announced.
 * shortcut: it follows the groove's own progression; P3-T11 feeds it a `prog:` item's.
 */
export function ChordAlong() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nowRef = useRef<HTMLSpanElement>(null)
  const rnRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<HTMLSpanElement>(null)
  const beatsRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const style = getComputedStyle(canvas)
    const token = (name: string) => style.getPropertyValue(`--${name}`).trim()
    const [card, raised, line, bone, muted, well] = [
      'card',
      'card-raised',
      'line',
      'bone',
      'bone-muted',
      'well',
    ].map(token)
    const font = (size: number, weight = 700) => `${weight} ${size}px ${token('text')}`
    let size = { width: 0, height: 0 }
    let frame = 0
    let run = loopOf()
    let text = ''
    const write = (el: HTMLElement | null, value: string) => {
      if (el && el.textContent !== value) el.textContent = value
    }

    const draw = () => {
      frame = 0
      const s = useGrooveStore.getState()
      if (run.at !== `${s.grooveId} ${s.tonic} ${s.scale}`) run = loopOf()
      const tick = playTick() ?? 0
      const lane = laneAt(run.spans, tick, s.loop)

      const now = lane.now === null ? '' : run.symbols[lane.now]!
      const next = lane.next === null ? '' : run.symbols[lane.next]!
      const changed = `${now} ${next} ${lane.beats}`
      if (changed !== text) {
        text = changed
        write(nowRef.current, lane.now === null ? 'Count-in' : now)
        nowRef.current!.toggleAttribute('data-quiet', lane.now === null)
        write(rnRef.current, lane.now === null ? '' : numeral(run.groove.progression[lane.now]!.rn))
        write(nextRef.current, next)
        write(
          beatsRef.current,
          lane.next === null ? '' : `in ${lane.beats} ${lane.beats === 1 ? 'beat' : 'beats'}`,
        )
      }

      // The lane: a beat is width / WIDTH px; the playhead stands BEHIND beats in.
      const { width, height } = size
      const beat = width / WIDTH
      const x = (t: number) => ((t - tick) / PPQ + BEHIND) * beat
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = well
      ctx.fillRect(0, 0, width, height)
      ctx.textBaseline = 'middle'
      const from = tick - BEHIND * PPQ
      const to = from + WIDTH * PPQ
      if (tick < 0) {
        ctx.font = font(16, 600)
        ctx.fillStyle = muted
        ctx.fillText('Count-in', Math.max(x(from), 0) + 12, height / 2)
      }
      for (const b of laneBlocks(run.spans, from, Math.min(to, laneEnd(run.spans, tick, s.loop)))) {
        const current = lane.now === b.index && b.start <= tick && tick < b.end
        const [left, right] = [x(b.start), x(b.end)]
        ctx.fillStyle = current ? raised : card
        ctx.fillRect(left + 1, 0, right - left - 2, height)
        // Beat marks along the foot, a longer one on each bar.
        ctx.fillStyle = line
        for (let t = b.start + PPQ; t < b.end; t += PPQ) {
          const bar = (t - b.start) % (4 * PPQ) === 0
          ctx.fillRect(x(t) - 0.5, height - (bar ? 20 : 10), 1, bar ? 20 : 10)
        }
        // The chord sounding is named just past the playhead, in bone, so it never sits in the dimmed
        // past; one already played keeps its name in view as it slides out to the left.
        const label = (current ? x(tick) : Math.max(left, 0)) + 16
        ctx.font = font(28)
        ctx.fillStyle = current ? bone : muted
        // squeezed to its block, and left out where it would be a sliver
        if (right - label > 48)
          ctx.fillText(run.symbols[b.index]!, label, height / 2 - 4, right - label - 8)
      }
      // Behind the playhead is played: dimmed toward the well.
      ctx.globalAlpha = 0.55
      ctx.fillStyle = well
      ctx.fillRect(0, 0, x(tick), height)
      ctx.globalAlpha = 1
      ctx.fillStyle = bone
      ctx.fillRect(x(tick) - 1, 0, 2, height)

      if (s.playing) frame = requestAnimationFrame(draw)
    }
    const redraw = () => {
      if (frame === 0) frame = requestAnimationFrame(draw)
    }

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      size = { width, height }
      redraw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const unsubscribe = useGrooveStore.subscribe(redraw)
    void document.fonts.ready.then(redraw) // the symbols in the bundled face, not a fallback
    return () => {
      unsubscribe()
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <section className="chord-along" aria-label="Chord along" data-testid="chord-along">
      <div className="along-head">
        <p className="along-now" aria-live="polite" aria-atomic="true">
          <span ref={nowRef} className="along-chord" data-testid="along-now" />
          <span ref={rnRef} className="along-rn" data-testid="along-rn" />
        </p>
        <p className="along-next">
          <span className="along-label">Next</span>
          <span ref={nextRef} className="along-next-chord" data-testid="along-next" />
          <span ref={beatsRef} className="along-beats" data-testid="along-beats" />
        </p>
      </div>
      <div className="along-lane">
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
    </section>
  )
}

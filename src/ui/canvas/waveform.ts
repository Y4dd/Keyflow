// The Song view's waveform (P5-T1): one bar per peak slice, the part already played in bone and
// the rest in line, and a bone playhead. The A/B loop (P5-T2) is a lighter band with bone-muted
// edges, its unplayed bars bone-muted too; never yellow, which means the next step. Time maps to x
// linearly across the whole width, so the loop and a beat grid (P5-T4) draw with the same `xAt` and
// read clicks with `timeAt`. The caller reads the playhead each frame and redraws; colours are the theme's.
// While the chart editor is open (P9-T2) a lens marks the bars its strip shows: a bone-muted rule
// along the top and bottom edges, and a thicker one under the selected bar.

import type { Loop } from '../../analysis/loop.ts'
import { beatAt, beatTimes, type BeatGrid } from '../../analysis/tempo.ts'
import { BEATS_PER_BAR } from '../../grooves/groove.ts'
import { css, palette } from './palette.ts'

/** x (CSS px) of a time in a song `duration` s long drawn `width` px wide. */
export const xAt = (time: number, duration: number, width: number): number =>
  duration > 0 ? (Math.min(Math.max(time, 0), duration) / duration) * width : 0

/** The time at x, clamped to the song. */
export const timeAt = (x: number, duration: number, width: number): number =>
  width > 0 ? Math.min(Math.max(x / width, 0), 1) * duration : 0

/** The loop band: bone this strong over the well. */
export const BAND_ALPHA = 0.12
/** A grid mark off the bars: bone-muted this strong, 3:1 or more on the well and on the band. Over
 *  a bar the mark is cut into it in the well colour instead, so it shows on any bar (P5-T12). */
export const GRID_ALPHA = 0.6
/** The playhead, the strongest mark: bone, this wide (a grid mark is 1px), with a 1px well keyline
 *  each side, so it stands clear of bone bars too. */
export const PLAYHEAD_WIDTH = 2
/** The chart editor's lens: its rules this thick, CSS px, and the selected bar's under it. */
export const LENS_RULE = 2
export const LENS_BAR = 4

/** Grid marks closer than this, CSS px, are thinned to bars, then every 2nd, 4th… bar. */
const GRID_GAP = 6
/** Every this many bars a bar line runs full height; the bars between are edge ticks, so a long song doesn't read as a barcode. */
const PHRASE_BARS = 4

/**
 * A grid mark's height at beat `n` (0 is the grid's first beat 1), CSS px, shown every `every`
 * beats: every 4th bar a line full height, the other bars a 16px tick, a beat an 8px one; 0 when
 * thinned away. Ticks sit at the top and bottom edges. Thinned past bars, a full line comes every
 * 4th mark, so a long song's lines stay as far apart as a short one's.
 */
export function markHeight(n: number, every: number, height: number): number {
  if (n % every) return 0
  if (n % Math.max(BEATS_PER_BAR * PHRASE_BARS, every * PHRASE_BARS) === 0) return height
  return n % BEATS_PER_BAR === 0 ? 16 : 8
}

/** Draws `peaks` (min, max pairs from src/analysis/waveform.ts), the beat grid, the loop and the playhead. */
export function drawWaveform(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  peaks: Float32Array,
  duration: number,
  time: number,
  loop: Loop | null,
  grid: BeatGrid | null,
  lens: { strip: Loop; bar: Loop } | null = null,
): void {
  ctx.clearRect(0, 0, width, height)
  if (loop) {
    const a = xAt(loop.start, duration, width)
    const b = xAt(loop.end, duration, width)
    ctx.fillStyle = css(palette.bone, BAND_ALPHA)
    ctx.fillRect(a, 0, b - a, height)
    ctx.fillStyle = css(palette['bone-muted'])
    ctx.fillRect(a, 0, 2, height)
    ctx.fillRect(b - 2, 0, 2, height)
  }
  const bars = peaks.length / 2
  // scaled to the loudest swing, so a quiet master still shows its shape
  let loudest = 0.05
  for (const v of peaks) loudest = Math.max(loudest, Math.abs(v))
  const mid = height / 2
  const scale = (mid * 0.9) / loudest
  const head = xAt(time, duration, width)
  const step = width / bars
  for (let b = 0; b < bars; b++) {
    const x = b * step
    const top = mid - peaks[b * 2 + 1] * scale
    const bottom = mid - peaks[b * 2] * scale
    const inLoop =
      loop !== null && x >= xAt(loop.start, duration, width) && x < xAt(loop.end, duration, width)
    ctx.fillStyle = css(x < head ? palette.bone : inLoop ? palette['bone-muted'] : palette.line)
    // at least a hairline, so silence still shows where the song runs
    ctx.fillRect(x, top, Math.max(1, step - 1), Math.max(1, bottom - top))
  }
  // the beat grid (P5-T4), over the bars so a loud master can't hide it: every 4th bar a line full
  // height, the other bars and the beats ticks at each edge; light off the bars, cut dark into them
  const mark = (x: number, y0: number, y1: number) => {
    ctx.fillStyle = css(palette['bone-muted'], GRID_ALPHA)
    ctx.fillRect(x, y0, 1, y1 - y0)
    // every slice touching this pixel column (under 1px each when the song has more than the width)
    let hi = -Infinity
    let lo = Infinity
    const last = Math.min(bars - 1, Math.ceil((x + 1) / step) - 1)
    for (let b = Math.max(0, Math.floor(x / step)); b <= last; b++) {
      hi = Math.max(hi, peaks[b * 2 + 1]!)
      lo = Math.min(lo, peaks[b * 2]!)
    }
    if (hi < lo) return
    const barTop = mid - hi * scale
    const top = Math.max(y0, barTop)
    const bottom = Math.min(y1, Math.max(mid - lo * scale, barTop + 1))
    if (bottom <= top) return
    ctx.fillStyle = css(palette.well)
    ctx.fillRect(x, top, 1, bottom - top)
  }
  if (grid && duration > 0 && bars > 0) {
    const beatPx = (60 / grid.bpm / duration) * width
    let every = 1
    while (every * beatPx < GRID_GAP) every *= every === 1 ? BEATS_PER_BAR : 2
    for (const t of beatTimes(grid, duration)) {
      const h = markHeight(Math.round(beatAt(grid, t)), every, height)
      if (!h) continue
      const x = Math.round(xAt(t, duration, width))
      if (h === height) mark(x, 0, height)
      else {
        mark(x, 0, h)
        mark(x, height - h, height)
      }
    }
  }
  if (lens) {
    const [a, b] = [xAt(lens.strip.start, duration, width), xAt(lens.strip.end, duration, width)]
    const [c, d] = [xAt(lens.bar.start, duration, width), xAt(lens.bar.end, duration, width)]
    ctx.fillStyle = css(palette['bone-muted'])
    ctx.fillRect(a, 0, b - a, LENS_RULE)
    ctx.fillRect(a, height - LENS_RULE, b - a, LENS_RULE)
    ctx.fillRect(c, height - LENS_BAR, Math.max(2, d - c), LENS_BAR)
  }
  const at = Math.min(head, width - PLAYHEAD_WIDTH)
  ctx.fillStyle = css(palette.well)
  ctx.fillRect(at - 1, 0, PLAYHEAD_WIDTH + 2, height)
  ctx.fillStyle = css(palette.bone)
  ctx.fillRect(at, 0, PLAYHEAD_WIDTH, height)
}

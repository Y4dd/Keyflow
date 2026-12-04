// The Song view's waveform (P5-T1): one bar per peak slice, the part already played in bone and
// the rest in line, and a bone playhead. Time maps to x linearly across the whole width, so a loop
// region (P5-T2) and a beat grid (P5-T4) draw over it with the same `xAt` and read clicks with
// `timeAt`. The caller reads the playhead each frame and redraws; colours are the theme's.

import { css, palette } from './palette.ts'

/** x (CSS px) of a time in a song `duration` s long drawn `width` px wide. */
export const xAt = (time: number, duration: number, width: number): number =>
  duration > 0 ? (Math.min(Math.max(time, 0), duration) / duration) * width : 0

/** The time at x, clamped to the song. */
export const timeAt = (x: number, duration: number, width: number): number =>
  width > 0 ? Math.min(Math.max(x / width, 0), 1) * duration : 0

/** Draws `peaks` (min, max pairs from src/analysis/waveform.ts) and the playhead at `time`. */
export function drawWaveform(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  peaks: Float32Array,
  duration: number,
  time: number,
): void {
  ctx.clearRect(0, 0, width, height)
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
    ctx.fillStyle = css(x < head ? palette.bone : palette.line)
    // at least a hairline, so silence still shows where the song runs
    ctx.fillRect(x, top, Math.max(1, step - 1), Math.max(1, bottom - top))
  }
  ctx.fillStyle = css(palette.bone)
  ctx.fillRect(Math.min(head, width - 2), 0, 2, height)
}

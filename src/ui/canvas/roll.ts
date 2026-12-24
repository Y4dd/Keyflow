// The piano roll for a take (P1-T7): the keys you pressed as bars over the groove's chord
// timeline, a strip of chord symbols along the top. No notation: chord symbols and note names
// only. Notes are marked by shape as well as tone (P2-T18), by what the take's stats count (the
// flags from noteMarks): a chord tone on beat 1 or 3 is a bone bar in a ring, another scale tone
// a solid bone-muted bar, a note outside the scale a hollow outline (dimmed, never red). Bar lines
// and beats 1 and 3 sit behind the notes, the longest rest is shaded, and the suggestion's
// evidence is drawn in dashed bone.
// Rows are the scale's notes plus any outside note played (P2-T25), squeezed to whatever height
// the canvas is given: the roll never scrolls.
// The caller reads state each frame and calls this only when something changed. Colours are
// the theme's (src/index.css).
//
// shortcut: the whole take fits the width, so a long take gets thin notes, and there's no
// playhead during replay (the keyboard lights the replayed keys); add scrolling and a playhead
// if takes run long.

import { heard, type Evidence, type NoteMark, type TakeStats } from '../../analysis/stats.ts'
import { msAt, tickAt, type Take, type TakeNote } from '../../analysis/take.ts'
import type { Chart } from '../../grooves/chart.ts'
import { BEATS_PER_BAR, harmonyAt, PPQ, stepIndexAt } from '../../grooves/groove.ts'
import { BAR_TICKS } from '../../grooves/schedule.ts'
import { scalePcs, type ScaleId } from '../../music/harmony.ts'
import { chordSymbol, numeralText } from '../../music/spelling.ts'
import { css, palette } from './palette.ts'

/** The chord strip's height and the left gutter for octave names, CSS px. */
const ROLL_STRIP = 24
export const ROLL_GUTTER = 34

/** Semitones the roll spans at least (an octave), so a few notes don't fill it. */
const MIN_ROWS = 13
/** Rows this tall or more get every name in the gutter; thinner ones only roots and Cs (P2-T25). */
const NAMED_ROW_PX = 10

const LABEL_FONT = '600 13px system-ui, sans-serif'
const SMALL_FONT = '600 11px system-ui, sans-serif'
const ROW_FONT = '600 12px system-ui, sans-serif'

/** The span shown, low to high inclusive: the pitches played and a semitone each side, MIN_ROWS at least. */
export function pitchRange(pitches: readonly number[]): [number, number] {
  if (pitches.length === 0) return [60, 60 + MIN_ROWS - 1]
  let lo = Math.min(...pitches) - 1
  let hi = Math.max(...pitches) + 1
  const short = MIN_ROWS - (hi - lo + 1)
  if (short > 0) {
    lo -= Math.floor(short / 2)
    hi += Math.ceil(short / 2)
  }
  const shift = lo < 0 ? -lo : hi > 127 ? 127 - hi : 0
  return [Math.max(0, lo + shift), Math.min(127, hi + shift)]
}

/**
 * The roll's rows, low to high (P2-T25): one per scale note across pitchRange, reaching out to a
 * scale note each side, plus a row for each pitch played or asked for (`extra`, the blue note's
 * ghost) outside the scale. About half the chromatic rows, so any take fits the room it's given.
 */
export function rollRows(
  played: readonly number[],
  scale: readonly number[],
  extra: readonly number[] = [],
): number[] {
  const own = new Set([...played, ...extra])
  const shown = (n: number) => own.has(n) || scale.includes(n % 12)
  let [lo, hi] = pitchRange(played)
  while (lo > 0 && !shown(lo)) lo--
  while (hi < 127 && !shown(hi)) hi++
  const rows: number[] = []
  for (let n = lo; n <= hi; n++) if (shown(n)) rows.push(n)
  return rows
}

/**
 * A take's rows as drawRoll draws them: its scale, its notes and the suggestion's ghost.
 * shortcut: one scale's rows, the groove's own for a take over each chord's scale (P10-T6), whose
 * notes' marks still count each chord's; give the rows each chord's scale if a jazz take reads wrong.
 */
export const takeRows = (take: Take, marks: readonly NoteMark[], ev: Evidence | null) =>
  rollRows(
    marks.map((m) => m.note.note),
    scalePcs(take.scale, take.tonic),
    ev?.kind === 'ghost' ? [ev.note] : [],
  )

/** "D4", spelled by the key: C♭ belongs to the octave above its key, B♯ to the one below. */
export function noteLabel(n: number, names: readonly string[]) {
  const s = names[n % 12]!
  return `${s}${Math.floor(n / 12) - 1 + (s === 'C♭' ? 1 : s === 'B♯' ? -1 : 0)}`
}

/** One progression step across [start, end) groove ticks. */
export interface ChordSpan {
  start: number
  end: number
  /** Index into the groove's progression. */
  step: number
}

/** The chords over groove ticks [from, to), from tick 0 (the count-in has no chord of its own). */
export function chordSpans(groove: Chart, from: number, to: number): ChordSpan[] {
  const starts: number[] = []
  let total = 0
  for (const s of groove.progression) {
    starts.push(total)
    total += s.beats * PPQ
  }
  const spans: ChordSpan[] = []
  for (let t = Math.max(0, from); t < to;) {
    const step = stepIndexAt(groove, t)
    const end = Math.min(
      to,
      t - (t % total) + starts[step]! + groove.progression[step]!.beats * PPQ,
    )
    spans.push({ start: t, end, step })
    t = end
  }
  return spans
}

/** Which stat is hovered or focused: its notes stay lit, the rest fade. */
export type RollFocus = 'inScale' | 'strong' | 'rest' | null

export interface RollView {
  width: number
  height: number
  take: Take
  /** The take's groove in the take's key, or its song's chart (P5-T6); null: no chord strip. */
  groove: Chart | null
  scale: ScaleId
  /** noteMarks of the take: one per note, the flags the stats count. */
  marks: readonly NoteMark[]
  stats: TakeStats
  evidence: Evidence | null
  focus: RollFocus
  /** Note names by pitch class, spelled by the scale and key (noteNames). */
  names: readonly string[]
  /** Bars chosen to save as a lick (P6-T5), framed over the notes; 0 is the first after the count-in. */
  cut?: { from: number; bars: number } | null
}

/** The bar (0 = the first after the count-in) under `px` across a roll `width` wide. */
export function barAtX(take: Take, width: number, px: number): number {
  const ms = ((px - ROLL_GUTTER) / (width - ROLL_GUTTER)) * Math.max(take.lengthMs, 1)
  return Math.floor(tickAt(take, ms) / BAR_TICKS)
}

/** Whether a stat counts this note, so it stays lit while that stat is in focus. */
function counted(focus: RollFocus, m: NoteMark) {
  switch (focus) {
    case null:
      return true
    case 'inScale':
      return m.inScale
    case 'strong':
      return m.strong
    case 'rest':
      return false
  }
}

export function drawRoll(ctx: CanvasRenderingContext2D, v: RollView) {
  const [WELL, CARD, CARD_RAISED, RULE, LINE, BONE, BONE_MUTED] = (
    ['well', 'card', 'card-raised', 'rule', 'line', 'bone', 'bone-muted'] as const
  ).map((t) => css(palette[t]))
  const { width, height, take, stats, focus } = v
  const notes = v.marks.map((m) => m.note)
  const ev = v.evidence
  const scale = scalePcs(take.scale, take.tonic)
  const rows = takeRows(take, v.marks, ev)
  // Row index from the top, by pitch; a pitch without a row isn't drawn.
  const rowOf = new Map(rows.map((n, i) => [n, rows.length - 1 - i]))
  const has = (note: number) => rowOf.has(note)
  const rowH = (height - ROLL_STRIP) / rows.length
  const span = Math.max(take.lengthMs, 1)
  const x = (ms: number) => ROLL_GUTTER + (ms / span) * (width - ROLL_GUTTER)
  // Notes, the rest and the ghost sit where they were heard, so they line up with the beat lines.
  const xHeard = (ms: number) => x(heard(take, ms))
  const xOfTick = (tick: number) => x(msAt(take, tick))
  const y = (note: number) => ROLL_STRIP + rowOf.get(note)! * rowH
  const bodyH = height - ROLL_STRIP
  const root = (n: number) => n % 12 === take.tonic % 12

  ctx.fillStyle = WELL
  ctx.fillRect(0, 0, width, height)
  // Scale rows on `card` with a hairline of well between them, so rows count at a glance (P3-T10:
  // on `bin` they were faint from the stand); a row for an outside note stays well, as dim as its
  // hollow note.
  ctx.fillStyle = CARD
  const gap = rowH >= 6 ? 1 : 0
  for (const n of rows)
    if (scale.includes(n % 12)) ctx.fillRect(ROLL_GUTTER, y(n), width, rowH - gap)

  // The longest rest, shaded down the whole roll; brighter while its stat is in focus.
  if (stats.longestRest && stats.longestRestMs! > 0) {
    const left = xHeard(stats.longestRest.start)
    const w = xHeard(stats.longestRest.end) - left
    ctx.fillStyle = CARD_RAISED
    ctx.globalAlpha = focus === 'rest' ? 1 : 0.7
    ctx.fillRect(left, ROLL_STRIP, w, bodyH)
    ctx.globalAlpha = 1
    ctx.fillStyle = focus === 'rest' ? BONE_MUTED : RULE
    ctx.fillRect(Math.round(left), ROLL_STRIP, 1, bodyH)
    ctx.fillRect(Math.round(left + w) - 1, ROLL_STRIP, 1, bodyH)
  }

  // Beats 1 and 3 behind the notes, bar lines stronger; none in the count-in, and beat 3 only
  // where the beats are far enough apart to read.
  const startTick = Math.max(0, tickAt(take, 0)) // a song take starts where it was in the song
  const endTick = tickAt(take, take.lengthMs)
  const beatPx = xOfTick(PPQ) - xOfTick(0)
  const first = Math.ceil(startTick / PPQ / 2) * 2 // beats 1 and 3: even beats
  for (let beat = first; beat * PPQ <= endTick; beat += 2) {
    const bar = beat % BEATS_PER_BAR === 0
    if (!bar && beatPx < 6) continue
    ctx.fillStyle = bar ? LINE : RULE
    ctx.globalAlpha = bar ? 0.8 : 1
    ctx.fillRect(Math.round(xOfTick(beat * PPQ)), ROLL_STRIP, 1, bodyH)
  }
  ctx.globalAlpha = 1

  // The chord strip, and a line where each chord starts.
  ctx.textBaseline = 'middle'
  if (take.countIn) {
    ctx.fillStyle = BONE_MUTED
    ctx.font = SMALL_FONT
    fitText(ctx, 'Count-in', x(0) + 6, ROLL_STRIP / 2, xOfTick(0) - x(0) - 8)
  }
  const chart = v.groove
  if (chart)
    chordSpans(chart, startTick, endTick).forEach((c, i) => {
      if (!chart.progression[c.step]!.rn) return // a song's opening bars, no chord written (P14-T8)
      const left = xOfTick(c.start)
      const right = xOfTick(c.end)
      ctx.fillStyle = i % 2 ? CARD_RAISED : CARD
      ctx.fillRect(left, 0, right - left, ROLL_STRIP)
      ctx.fillStyle = BONE
      ctx.font = LABEL_FONT
      const h = harmonyAt(chart, c.start, v.scale)
      const symbol = chordSymbol(h, v.names)
      fitText(ctx, symbol, left + 6, ROLL_STRIP / 2, right - left - 8)
      // its numeral after it, muted, where both fit (P8-T5)
      const rn = numeralText(h.rn)
      const after = ctx.measureText(`${symbol} `).width
      if (after + ctx.measureText(rn).width <= right - left - 8) {
        ctx.fillStyle = BONE_MUTED
        ctx.fillText(rn, left + 6 + after, ROLL_STRIP / 2)
      }
    })

  // A hairline under each root, so the scale's octaves read without counting rows.
  ctx.fillStyle = LINE
  ctx.globalAlpha = 0.6
  for (const n of rows)
    if (root(n)) ctx.fillRect(ROLL_GUTTER, Math.round(y(n) + rowH) - 1, width - ROLL_GUTTER, 1)
  ctx.globalAlpha = 1

  // The gutter, spelled by the key: every row while rows are NAMED_ROW_PX or more, else the lowest
  // and highest notes played (the take's range, which no stat shows), then roots, then Cs, each
  // only where it doesn't crowd one before it. Those carry their octave; played rows are bone.
  const played = new Set(notes.map((n) => n.note))
  const ends = new Set([stats.lowest, stats.highest].filter((n) => n !== null))
  const octave = (n: number) => ends.has(n) || root(n) || n % 12 === 0
  const labels =
    rowH >= NAMED_ROW_PX
      ? rows
      : [
          ...ends,
          ...rows.filter((n) => root(n) && !ends.has(n)),
          ...rows.filter((n) => !root(n) && n % 12 === 0 && !ends.has(n)),
        ]
  const taken: number[] = []
  ctx.font = rowH >= 12 ? ROW_FONT : SMALL_FONT
  for (const n of labels) {
    if (!has(n)) continue
    const mid = y(n) + rowH / 2
    if (rowH < NAMED_ROW_PX && taken.some((t) => Math.abs(t - mid) < 11)) continue
    taken.push(mid)
    ctx.fillStyle = played.has(n) ? BONE : BONE_MUTED
    ctx.fillText(octave(n) ? noteLabel(n, v.names) : v.names[n % 12]!, 4, mid)
  }

  // The suggestion's evidence, under the notes: the busiest bar bracketed under the strip.
  ctx.setLineDash([4, 3])
  ctx.strokeStyle = BONE
  ctx.lineWidth = 1.5
  if (ev?.kind === 'bar') {
    const left = xOfTick(ev.startTick)
    const right = xOfTick(ev.startTick + BAR_TICKS)
    ctx.strokeRect(left + 1, ROLL_STRIP + 1, right - left - 2, bodyH - 2)
  }

  // Notes, by shape as well as tone; velocity isn't drawn, so a soft chord tone never looks like
  // a lesser note.
  const box = (n: TakeNote) => {
    const left = xHeard(n.start)
    return [left, y(n.note) + 1, Math.max(4, xHeard(n.end) - left), Math.max(2, rowH - 2)] as const
  }
  ctx.setLineDash([])
  for (const m of v.marks) {
    const n = m.note
    if (!has(n.note)) continue
    const [bx, by, bw, bh] = box(n)
    ctx.globalAlpha = counted(focus, m) ? 1 : 0.18
    ctx.beginPath()
    if (m.chordTone) {
      // A chord tone on 1 or 3 (a tag landed): a bone bar in a ring with a gap.
      ctx.roundRect(bx, by, bw, bh, 2)
      ctx.fillStyle = BONE
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(bx - 3, by - 3, bw + 6, bh + 6, 4)
      ctx.strokeStyle = BONE
      ctx.lineWidth = 1.5
      ctx.stroke()
    } else if (m.inScale) {
      ctx.roundRect(bx, by, bw, bh, 2)
      ctx.fillStyle = BONE_MUTED
      ctx.fill()
    } else {
      // Outside the scale: a 2px hollow outline inside the bar's box, dimmed; 8px wide at least,
      // so a short note keeps its hole.
      ctx.roundRect(bx + 1, by + 1, Math.max(8, bw) - 2, bh - 2, 2)
      ctx.strokeStyle = LINE
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1

  // Over the notes: rings round the notes the suggestion counts, and the blue note's ghost.
  ctx.setLineDash([4, 3])
  ctx.strokeStyle = BONE
  ctx.lineWidth = 1.5
  if (ev?.kind === 'notes')
    for (const n of ev.notes) {
      if (!has(n.note)) continue
      const [bx, by, bw, bh] = box(n)
      ctx.beginPath()
      ctx.roundRect(bx - 3, by - 3, bw + 6, bh + 6, 4)
      ctx.stroke()
    }
  if (ev?.kind === 'ghost' && has(ev.note)) {
    const left = xHeard(ev.at) - 6
    ctx.beginPath()
    ctx.roundRect(left, y(ev.note) + 1, 12, Math.max(2, rowH - 2), 2)
    ctx.stroke()
  }
  ctx.setLineDash([])

  // The bars chosen to save as a lick: a light bone wash and a solid bone frame (no yellow: the
  // next step is Save lick's button).
  if (v.cut) {
    const left = xOfTick(v.cut.from * BAR_TICKS)
    const right = Math.min(width, xOfTick((v.cut.from + v.cut.bars) * BAR_TICKS))
    ctx.fillStyle = BONE
    ctx.globalAlpha = 0.1
    ctx.fillRect(left, ROLL_STRIP, right - left, bodyH)
    ctx.globalAlpha = 1
    ctx.strokeStyle = BONE
    ctx.lineWidth = 2
    ctx.strokeRect(left + 1, ROLL_STRIP + 1, right - left - 2, bodyH - 2)
  }
}

/** Draws text if it fits in `room` px. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, room: number) {
  if (ctx.measureText(text).width <= room) ctx.fillText(text, x, y)
}

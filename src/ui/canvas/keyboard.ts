// Draws the 61-key keyboard: held keys lit by velocity in the colour of the sound playing them, a
// strip naming each zone's sound in its colour, a line at the split point, and jam mode's
// highlighting in the chosen look (keys.ts: idleFill and marksOf): Tags (a tag on each chord tone
// holding its name, in its degree's colour, P4-T7) or Spotlight (brightness alone), other keys
// dimmed toward the well
// (never red), and note names at training wheels 3. A drill hint (P2-T4) marks its own keys as
// chord tones with its labels instead (Spotlight dims the rest as at training wheels 1), and hint
// step 2's half-step ruler (P3-T8) counts 1…n at the names' height on the keys above its anchor.
// Colours are the theme's (docs/design/theme.md). Called from an animation frame, never per note.

import { Note } from 'tonal'
import { getPreset } from '../../audio/presets/index.ts'
import type { PresetId } from '../../audio/presets/types.ts'
import { zoneOf, type KeyboardLayout, type ZoneSound } from '../../audio/zones.ts'
import type { Degree } from '../../music/degrees.ts'
import type { HarmonyAt } from '../../music/harmony.ts'
import { tierOf, type Wheels } from '../../music/highlight.ts'
import {
  heldFill,
  HIGH_NOTE,
  idleFill,
  LOW_NOTE,
  keyColor,
  lum,
  marksOf,
  nameWidth,
  nameY,
  type KeyRect,
  type Look,
  type Mark,
  type Rgb,
} from './keys.ts'
import { css, DEGREE_TOKEN, palette, SOUND_TOKEN } from './palette.ts'

/** Height of the zone strip above the keys, CSS px. */
export const ZONE_STRIP = 20

/** Each sound's colour (--funk, --wobble, --keys and the rest in src/index.css). */
export const soundColor = (id: PresetId): Rgb => palette[SOUND_TOKEN[id]]
const LABEL_FONT = '600 12px system-ui, sans-serif'

export interface KeyboardView {
  width: number
  height: number
  keys: readonly KeyRect[]
  /** Held note → velocity (0..1). */
  held: ReadonlyMap<number, number>
  layout: KeyboardLayout
  /** Computer-key letters by note; empty when they're hidden. */
  letters: ReadonlyMap<number, string>
  /**
   * What to highlight: the shown harmony, the level, note names and the chord tones' degrees by
   * pitch class, and the look.
   */
  jam: {
    harmony: HarmonyAt
    wheels: Wheels
    names: readonly string[]
    degrees: ReadonlyMap<number, Degree>
    look: Look
  }
  /**
   * Keys to mark and their labels (a drill hint's, or the library's "E♭\n♭3": a second line is
   * drawn above the first), in place of the jam highlighting; or null.
   */
  hint: ReadonlyMap<number, Mark> | null
  /** Hint step 2's half-step ruler: counts 1…n on the keys above `from`; or null. */
  ruler: { from: number; n: number } | null
  /** Chord tones just played in Jam, by note: their numeral, shown for a bar (P12-T7). */
  played: ReadonlyMap<number, string>
}

function zoneLabel({ presetId, octave }: ZoneSound) {
  const name = getPreset(presetId).name
  return octave === 0 ? name : `${name} ${octave > 0 ? '+' : '−'}${Math.abs(octave)} oct`
}

/**
 * The x where the split falls: the left edge of the main sound's lowest key, or for a black key
 * its centre (the line between the white keys either side, so the white below stays left).
 */
function splitX(view: KeyboardView): number {
  const { splitNote } = view.layout
  if (splitNote <= LOW_NOTE) return 0
  if (splitNote > HIGH_NOTE) return view.width
  const k = view.keys.find((key) => key.note === splitNote)
  return k ? (k.black ? k.x + k.w / 2 : k.x) : 0
}

export function drawKeyboard(ctx: CanvasRenderingContext2D, view: KeyboardView) {
  const { width, height, keys, held, layout, letters, jam, hint, ruler, played } = view
  const [BIN, BONE, LETTER, KRAFT] = [
    palette.bin,
    palette.bone,
    palette['key-letter'],
    palette.kraft,
  ].map((c) => css(c))
  const OUTLINE = css(palette.bin, 0.5)
  /** A mark's colour: dark tags on white keys, light ones on black keys; scale dashes softer. */
  const markColor = (black: boolean, chord: boolean): string =>
    chord ? (black ? BONE : BIN) : black ? KRAFT : LETTER
  ctx.clearRect(0, 0, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Zone strip: the left sound below the split point, the main sound from it up.
  const x = layout.split ? splitX(view) : 0
  ctx.font = '700 11px system-ui, sans-serif'
  const zone = (from: number, to: number, sound: ZoneSound) => {
    if (to - from < 1) return
    ctx.fillStyle = css(soundColor(sound.presetId))
    ctx.fillRect(from, 0, to - from, ZONE_STRIP - 2)
    ctx.fillStyle = BIN
    const label = zoneLabel(sound).toUpperCase()
    ctx.fillText(label, (from + to) / 2, ZONE_STRIP - 5, Math.max(0, to - from - 4))
  }
  if (layout.split) zone(0, x, layout.left)
  zone(x, width, layout.main)

  // Letters and octave names only where they fit; on a phone-width keyboard they smear.
  const labels = (keys.find((k) => !k.black)?.w ?? 0) >= 14
  const named = hint !== null || jam.wheels === 3
  ctx.font = LABEL_FONT // set again only after a note name
  for (const k of keys) {
    const velocity = held.get(k.note)
    const sound = soundColor(layout[zoneOf(layout, k.note)].presetId)
    const tier = hint
      ? hint.has(k.note)
        ? 'chord'
        : null
      : tierOf(k.note, jam.harmony, jam.wheels)
    const lit = velocity !== undefined
    const fill = lit
      ? heldFill(keyColor(k.black), sound, velocity)
      : idleFill(k.black, tier, jam.look, hint ? 1 : jam.wheels)
    ctx.fillStyle = css(fill)
    ctx.fillRect(k.x, k.y, k.w, k.h)
    if (!k.black) {
      ctx.strokeStyle = OUTLINE
      ctx.strokeRect(k.x + 0.5, k.y + 0.5, k.w - 1, k.h - 1)
    }
    const chord = tier === 'chord'
    const marked = chord || tier === 'scale'
    // A chord tone's tag takes its degree's colour, a sticker with dark text; on a white key a
    // `bin` ring keeps its edge off the ivory. Without a degree (an anchor) it stays as it was.
    const degree = !chord
      ? undefined
      : hint
        ? hint.get(k.note)!.degree
        : jam.degrees.get(k.note % 12)
    // A held key's fill covers its marks.
    if (marked && !lit) {
      ctx.fillStyle = degree ? css(palette[DEGREE_TOKEN[degree]]) : markColor(k.black, chord)
      ctx.strokeStyle = BIN
      ctx.lineWidth = 1.5
      for (const r of marksOf(k, jam.look, chord, named)) {
        ctx.beginPath()
        ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2)
        ctx.fill()
        if (degree && !k.black) ctx.stroke()
      }
      ctx.lineWidth = 1
    }
    if (!labels) continue
    const light = lum(fill) >= 120 // dark text on light fills
    if (marked && named) {
      // Chord tones' names bold. Inside a tag, the name takes the tag's opposite colour.
      const inTag = jam.look === 'tags' && chord && !lit
      ctx.font =
        chord && !k.black
          ? '700 13px system-ui, sans-serif'
          : `${chord ? 700 : 600} 12px system-ui, sans-serif`
      ctx.fillStyle = inTag ? (k.black || degree ? BIN : BONE) : light ? BIN : BONE
      const [text, over] = (hint ? hint.get(k.note)!.label : jam.names[k.note % 12]!).split('\n')
      const y = nameY(k, jam.look)
      ctx.fillText(text!, k.x + k.w / 2, y, nameWidth(k))
      if (over) {
        // above the tag, on the key's own fill
        ctx.fillStyle = light ? BIN : BONE
        ctx.fillText(over, k.x + k.w / 2, y - (jam.look === 'tags' ? 22 : 16), nameWidth(k))
      }
      ctx.font = LABEL_FONT
    }
    // A chord tone just played (P12-T7): its numeral above its name, the name drawn too if the
    // help level hides it, so the numeral never stands alone (it would read as a chord)
    const numeral = played.get(k.note)
    if (numeral) {
      const y = nameY(k, jam.look)
      ctx.font = '700 12px system-ui, sans-serif'
      ctx.fillStyle = light ? BIN : BONE
      if (!(marked && named)) ctx.fillText(jam.names[k.note % 12]!, k.x + k.w / 2, y, nameWidth(k))
      ctx.fillText(numeral, k.x + k.w / 2, y - (jam.look === 'tags' ? 22 : 16), nameWidth(k))
      ctx.font = LABEL_FONT
    }
    // The brown letter on idle ivory; bin on other light fills (dimmed and lit keys).
    ctx.fillStyle = !light ? BONE : !lit && lum(fill) > 200 ? LETTER : BIN
    // A ruler count sits at the names' height, in a row with the anchor's tag, above the letter;
    // squeezed to the key, so "12" stays on a black one.
    // shortcut: under the 14px labels gate (phone widths) the ruler's counts aren't drawn; give
    // them a smaller font there if drills ever run that narrow.
    const count = ruler ? k.note - ruler.from : 0
    if (count > 0 && count <= ruler!.n)
      ctx.fillText(String(count), k.x + k.w / 2, nameY(k, jam.look), nameWidth(k))
    // A hint's or Learn's label takes the key's text (two lines in Learn); a letter would stack on it.
    const letter = hint?.has(k.note) ? undefined : letters.get(k.note)
    if (letter) ctx.fillText(letter, k.x + k.w / 2, k.y + k.h - (k.black ? 4 : 18))
    if (!k.black && k.note % 12 === 0)
      ctx.fillText(Note.fromMidiSharps(k.note), k.x + k.w / 2, k.y + k.h - 5)
  }

  if (layout.split && x > 0 && x < width) {
    ctx.fillStyle = BIN // dark, so it shows on the light keys
    ctx.fillRect(x - 1, 0, 2, height)
  }
}

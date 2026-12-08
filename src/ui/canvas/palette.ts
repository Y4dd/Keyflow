// The canvases' colours, read from the theme's tokens in src/index.css (P3-T10), so the keyboard,
// the roll and the lane follow the theme instead of holding copies of it. The defaults are the
// theme's :root values (P3-T15), which unit tests and a page without the tokens draw with. Call
// loadPalette() once at startup, before the first draw.

import type { BackingPresetId, PresetId } from '../../audio/presets/types.ts'
import type { Degree } from '../../music/degrees.ts'
import type { Rgb } from './keys.ts'

export const THEME = {
  bin: [20, 14, 11],
  well: [11, 8, 6],
  card: [34, 26, 21],
  'card-raised': [44, 34, 28],
  rule: [56, 44, 36],
  line: [138, 116, 98],
  kraft: [200, 162, 113],
  bone: [241, 232, 218],
  'bone-muted': [191, 176, 156],
  'key-white': [228, 218, 203],
  'key-letter': [107, 90, 76],
  funk: [255, 123, 46],
  wobble: [255, 127, 174],
  keys: [124, 196, 242],
  round: [162, 139, 255],
  tines: [63, 207, 192],
  lab: [210, 124, 255],
  velvet: [232, 100, 184],
  rubber: [0, 156, 192],
  pluck: [168, 216, 24],
  organ: [52, 164, 124],
  upright: [188, 132, 4],
  mellow: [128, 148, 184],
  grand: [140, 196, 172],
  'deg-r': [251, 169, 82],
  'deg-3': [253, 149, 220],
  'deg-5': [115, 237, 250],
  'deg-7': [210, 246, 107],
  'deg-9': [104, 143, 232],
  'deg-ext': [204, 177, 160],
} satisfies Record<string, Rgb>

export type Token = keyof typeof THEME

/** The live palette: the drawing code reads it at each draw. */
export const palette: Record<Token, Rgb> = { ...THEME }

/** Each degree's tag colour (P4-T7). */
export const DEGREE_TOKEN: Record<Degree, Token> = {
  R: 'deg-r',
  '3': 'deg-3',
  '5': 'deg-5',
  '7': 'deg-7',
  '9': 'deg-9',
  ext: 'deg-ext',
}

/** Each sound's token (One Colour Per Sound). */
export const SOUND_TOKEN: Record<PresetId | BackingPresetId, Token> = {
  'funk-lead': 'funk',
  'wobble-bass': 'wobble',
  'ep-keys': 'keys',
  'round-bass': 'round',
  'warm-tines': 'tines',
  'lab-synth': 'lab',
  'velvet-lead': 'velvet',
  'rubber-bass': 'rubber',
  'funk-pluck': 'pluck',
  'drawbar-organ': 'organ',
  'upright-bass': 'upright',
  'mellow-ep': 'mellow',
  'comp-grand': 'grand',
}

export const css = ([r, g, b]: Rgb, alpha = 1): string =>
  alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`

/** `#rrggbb` to Rgb; null for anything else. */
export function parseHex(value: string): Rgb | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim())
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : null
}

/** Reads every token from `el`'s computed style; one that isn't a 6-digit hex keeps its value. */
export function loadPalette(el: Element = document.documentElement) {
  const style = getComputedStyle(el)
  for (const token of Object.keys(THEME) as Token[]) {
    const rgb = parseHex(style.getPropertyValue(`--${token}`))
    if (rgb) palette[token] = rgb
  }
}

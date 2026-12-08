import { describe, expect, it } from 'vitest'
import css from '../../index.css?raw'
import type { Rgb } from './keys.ts'
import { parseHex, SOUND_TOKEN, THEME } from './palette.ts'

describe('palette', () => {
  it('parses 6-digit hex only, so a token in another form keeps its default', () => {
    expect(parseHex(' #1C1512 ')).toEqual([28, 21, 18])
    expect(parseHex('rgb(1, 2, 3)')).toBeNull()
    expect(parseHex('#abc')).toBeNull()
  })
})

// P4-T7: each set of degree colours in index.css (:root's and each `data-degrees` block).

const sets = [...css.matchAll(/(:root(?:\[data-degrees='(\w+)'\])?) \{([^}]*)\}/g)]
  .map(([, , name, body]) => ({
    name: name ?? 'root',
    colours: [...body!.matchAll(/--deg-([\w]+): (#[0-9a-f]{6})/g)].map(([, d, hex]) => ({
      d: d!,
      rgb: parseHex(hex!)!,
    })),
  }))
  .filter((s) => s.colours.length > 0)

const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}
/** OKLab, so distances and hues follow what the eye sees. */
function oklab([r, g, b]: Rgb): [number, number, number] {
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const distance = (p: Rgb, q: Rgb) => {
  const [a, b] = [oklab(p), oklab(q)]
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

describe('degree colours', () => {
  it('has :root and the audition’s sets, each with six colours, :root the canvas default', () => {
    expect(sets.map((s) => s.name)).toEqual(['root', 'guide', 'chalk']) // ['root'] once picked
    for (const s of sets)
      expect(
        s.colours.map((c) => c.d),
        s.name,
      ).toEqual(['r', '3', '5', '7', '9', 'ext'])
    for (const { d, rgb } of sets[0]!.colours)
      expect(THEME[`deg-${d}` as keyof typeof THEME]).toEqual(rgb)
  })

  it('reads as stickers: bin text on each, each apart from the others and from every sound', () => {
    for (const s of sets)
      s.colours.forEach(({ d, rgb }, i) => {
        const at = `${s.name} ${d}`
        expect(contrast(rgb, THEME.bin), at).toBeGreaterThanOrEqual(4.5)
        expect(contrast(rgb, THEME.card), at).toBeGreaterThanOrEqual(3) // on a black key
        for (const sound of Object.values(SOUND_TOKEN))
          expect(distance(rgb, THEME[sound]), `${at} vs ${sound}`).toBeGreaterThan(0.05)
        for (const other of s.colours.slice(i + 1))
          expect(distance(rgb, other.rgb), `${at} vs ${other.d}`).toBeGreaterThan(0.07)
      })
  })

  it('has no red (the No Red rule)', () => {
    for (const s of sets)
      for (const { d, rgb } of s.colours) {
        const [, a, b] = oklab(rgb)
        const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
        // red runs from crimson (about 355) round to vermilion (45); pink and orange aren't
        expect(Math.hypot(a, b) < 0.06 || (hue > 45 && hue < 355), `${s.name} ${d}`).toBe(true)
      }
  })
})

// The P7-T8 audit's measure, CIE76 ΔE in CIELAB: what it found too near (11 to 18) is held apart.
function cielab(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(lin) as [number, number, number]
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const deltaE = (p: Rgb, q: Rgb) => {
  const [a, b] = [cielab(p), cielab(q)]
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

describe('sound colours', () => {
  it('match index.css', () => {
    for (const token of new Set(Object.values(SOUND_TOKEN)))
      expect(parseHex(new RegExp(`--${token}: (#[0-9a-f]{6})`).exec(css)![1]!), token).toEqual(
        THEME[token],
      )
  })

  it('stand apart from each other, the tags, now, done, kraft and bone (P7-T8 audit)', () => {
    const sounds = [...new Set(Object.values(SOUND_TOKEN))]
    const others = [
      ...sounds,
      ...(['now', 'done', 'kraft', 'bone'] as const),
      ...sets[0]!.colours.map(({ d }) => `deg-${d}`),
    ]
    const rgb = (t: string) =>
      (THEME as Record<string, Rgb>)[t] ??
      parseHex(new RegExp(`--${t}: (#[0-9a-f]{6})`).exec(css)![1]!)!
    for (const s of sounds)
      for (const o of others)
        if (o !== s) expect(deltaE(rgb(s), rgb(o)), `${s} vs ${o}`).toBeGreaterThan(17)
  })

  it('are light enough that a slider in their colour keeps its dark track', () => {
    // seen in Chromium: a darker accent-color (the upright's first two bronzes, luminance 0.15 and
    // 0.22) turned the unfilled part of the Mix panel's track white
    for (const s of new Set(Object.values(SOUND_TOKEN)))
      expect(luminance(THEME[s]), s).toBeGreaterThan(0.25)
  })
})

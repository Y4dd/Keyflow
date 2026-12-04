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

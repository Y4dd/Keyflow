import { expect, test, type Page } from '@playwright/test'

// Lab Synth by offline render (P6-T1): what its manual check listened for that a render with its
// knobs fixed can measure. Glide slides only legato notes; a pluck dies while held and a pad swells
// and fades after release; the wobble keeps its count per beat, with or without a groove; Through
// drive differs from Clean. How each sounds stays with the ear (docs/manual-tests/P6-T1.md). A
// render can't change a knob mid-note: Tone.Offline runs every callback before it renders, so a
// knob set as a plain property would hold its last value throughout.

// src/dev/render.ts's shapes, the parts used here (it imports Tone, which this loader can't read)
interface RenderSpec {
  preset: 'lab-synth'
  knobs: Record<string, number>
  notes: { note: number; velocity: number; on: number; off: number }[]
  duration: number
  bpm?: number
  lfoRestartAt?: number
  master: 'noLimiter'
  windows: [number, number][]
  pitchRange?: [number, number]
}
interface RenderResult {
  peak: number
  windows: { rmsDb: number; hf: number }[]
  pitches: (number | null)[]
}
type DevWindow = Window & { __keyflow?: { render(spec: RenderSpec): Promise<RenderResult> } }

async function open(page: Page) {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}
const render = (page: Page, spec: Omit<RenderSpec, 'preset' | 'master'>) =>
  page.evaluate((s) => (window as DevWindow).__keyflow!.render(s), {
    ...spec,
    preset: 'lab-synth' as const,
    master: 'noLimiter' as const,
  })
const note = (n: number, on: number, off: number) => ({ note: n, velocity: 0.8, on, off })

test('glide slides legato notes and jumps detached ones', async ({ page }) => {
  await open(page)
  // C3 (130.8 Hz) to G3 (196 Hz), the second pressed at 0.5 s, 200 ms of glide
  const pitches = async (legato: boolean) =>
    (
      await render(page, {
        knobs: { glide: 0.2, cutoff: 3000 },
        notes: [note(48, 0.05, legato ? 0.55 : 0.45), note(55, 0.5, 1.2)],
        duration: 1.3,
        windows: [
          [0.53, 0.58],
          [0.58, 0.63],
          [0.95, 1.1],
        ],
        pitchRange: [120, 230],
      })
    ).pitches.map((p) => p!)
  const [early, later, settled] = await pitches(true)
  expect(early).toBeGreaterThan(135) // on its way: past C3, short of G3
  expect(later).toBeGreaterThan(early!)
  expect(later).toBeLessThan(190)
  expect(settled).toBeCloseTo(196, 0)
  for (const p of await pitches(false)) expect(p).toBeCloseTo(196, 0) // at G3 at once
})

test('a pluck dies while held; a pad swells in and fades after release', async ({ page }) => {
  await open(page)
  const levels = async (knobs: Record<string, number>, windows: [number, number][]) =>
    (
      await render(page, {
        knobs: { cutoff: 2500, ...knobs },
        notes: [note(48, 0.05, 1.5)],
        duration: 2.7,
        windows,
      })
    ).windows.map((w) => w.rmsDb)
  // the lab's challenge settings (src/audio/presets/lab.ts)
  const [start, held] = await levels({ attack: 0.005, decay: 0.2, sustain: 0 }, [
    [0.06, 0.1],
    [0.9, 1.2],
  ])
  expect(start).toBeGreaterThan(-45)
  expect(held).toBeLessThan(start! - 40)
  const [swell, full, fading, gone] = await levels({ attack: 0.8, sustain: 0.8, release: 1.5 }, [
    [0.05, 0.15],
    [1.1, 1.4],
    [1.8, 2.0],
    [2.4, 2.6],
  ])
  expect(full).toBeGreaterThan(swell! + 12)
  expect(fading).toBeGreaterThan(-60) // still sounding after the key is up
  expect(fading).toBeLessThan(full! - 6)
  expect(gone).toBeLessThan(fading! - 12)
})

/** The strongest rate, Hz, at which a level envelope sampled at `rate` swings, from 1 to 15 Hz. */
function swingHz(env: number[], rate: number) {
  const mean = env.reduce((a, b) => a + b) / env.length
  let best = [0, 0]
  for (let hz = 1; hz <= 15; hz += 0.01) {
    let [re, im] = [0, 0]
    env.forEach((v, i) => {
      re += (v - mean) * Math.cos((2 * Math.PI * hz * i) / rate)
      im += (v - mean) * Math.sin((2 * Math.PI * hz * i) / rate)
    })
    if (Math.hypot(re, im) > best[1]!) best = [hz, Math.hypot(re, im)]
  }
  return best[0]!
}

test('the wobble swings 2, 3 or 4 times a beat at the tempo, with or without a groove', async ({
  page,
}) => {
  await open(page)
  const frames = Array.from(
    { length: 560 },
    (_, i) => [0.2 + i * 0.005, 0.205 + i * 0.005] as [number, number],
  )
  // 100 BPM: a beat is 0.6 s. lfoRestartAt is a groove starting; without it, none plays.
  for (const groove of [undefined, 0.05])
    for (const [rate, perBeat] of [
      [1, 2],
      [2, 3],
      [3, 4],
    ] as const) {
      const r = await render(page, {
        knobs: { wobble: 0.8, wobbleRate: rate, cutoff: 2000 },
        notes: [note(36, 0.05, 3.2)],
        duration: 3.3,
        bpm: 100,
        lfoRestartAt: groove,
        windows: frames,
      })
      const env = r.windows.map((w) => 10 ** (w.rmsDb / 20)) // -Infinity reads 0
      const want = (100 / 60) * perBeat
      expect(Math.abs(swingHz(env, 200) / want - 1), `${perBeat} a beat`).toBeLessThan(0.015)
    }
})

// A groove start restarts the cycle on its beat (restartLfo), so the wobble locks to the drums:
// a start half a cycle later shifts it half a cycle, a whole cycle later not at all.
test('a groove start restarts the wobble on its beat', async ({ page }) => {
  await open(page)
  const frames = Array.from(
    { length: 200 },
    (_, i) => [1 + i * 0.005, 1.005 + i * 0.005] as [number, number],
  )
  // 8ths at 100 BPM: 0.3 s a cycle
  const env = async (start: number) =>
    (
      await render(page, {
        knobs: { wobble: 0.8, wobbleRate: 1, cutoff: 2000 },
        notes: [note(36, 0.05, 2.2)],
        duration: 2.3,
        bpm: 100,
        lfoRestartAt: start,
        windows: frames,
      })
    ).windows.map((w) => 10 ** (w.rmsDb / 20))
  const gap = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i]!)))
  const base = await env(0.2)
  const spread = Math.max(...base) - Math.min(...base)
  expect(spread).toBeGreaterThan(0)
  expect(gap(base, await env(0.5))).toBeLessThan(spread / 10) // a whole cycle on
  expect(gap(base, await env(0.35))).toBeGreaterThan(spread / 4) // half a cycle on
})

test('full drive keeps sounding, and Through drive differs from Clean', async ({ page }) => {
  await open(page)
  const sub = async (knobs: Record<string, number>) =>
    (
      await render(page, {
        knobs: { sub: 1, ...knobs },
        notes: [note(36, 0.05, 1)],
        duration: 1.2,
        windows: [[0.3, 0.9]],
      })
    ).windows[0]!
  const clean = await sub({ drive: 1, subPath: 0 })
  const through = await sub({ drive: 1, subPath: 1 })
  expect(clean.rmsDb).toBeGreaterThan(-30)
  expect(through.rmsDb).toBeGreaterThan(-30)
  // measurably apart (hf: the sample-to-sample difference over the level); hum or buzz is the ear's
  expect(Math.abs(through.hf / clean.hf - 1)).toBeGreaterThan(0.1)
})

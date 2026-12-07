import { expect, test, type Page } from '@playwright/test'
import { expectValuesBesideSliders, expectViewFitsEverywhere } from './fit.ts'
import { sound } from './sound.ts'

// The sound lab (P6-T1): opened from the sound drawer, it takes the keys for Lab Synth and gives
// them back; each step's challenge passes on a note played with its knobs set, through the sim
// source. Which settings pass each part is unit-tested (src/audio/presets/lab.test.ts).

// src/dev/render.ts's shapes, the parts used here (it imports Tone, which this loader can't read)
interface RenderSpec {
  preset: string
  knobs: Record<string, number>
  notes: { note: number; velocity: number; on: number; off: number }[]
  duration: number
  master: 'noLimiter'
  windows?: [number, number][]
}
interface RenderResult {
  peak: number
  /** hf: brightness, the RMS of the sample-to-sample difference over the signal's RMS. */
  windows: { hf: number }[]
}
type Note = { kind: 'noteOn' | 'noteOff'; note: number }
interface DevApi {
  inject(events: Note[]): Promise<void>
  audio: { currentTime(): number | null; heldCount(): number }
  render(spec: RenderSpec): Promise<RenderResult>
}
type DevWindow = Window & { __keyflow?: DevApi }

const lab = (page: Page) => page.getByTestId('lab')
const part = (page: Page) => lab(page).locator('.lab-parts')
const mainPill = (page: Page) => page.locator('.zone-button').filter({ hasText: 'Main:' })
const inject = (page: Page, events: Note[]) =>
  page.evaluate((e) => (window as DevWindow).__keyflow!.inject(e), events)
const tap = (page: Page, note = 48) =>
  inject(page, [
    { kind: 'noteOn', note },
    { kind: 'noteOff', note },
  ])
/** A slider by its label, set to a position out of the knobs' 1000 steps. */
const slide = (page: Page, label: string, position: number) =>
  lab(page).getByRole('slider', { name: label }).fill(String(position))
const step = (page: Page, title: string) =>
  lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel(title).check()

async function openLab(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await expect(mainPill(page)).toContainText('Funk Lead')
  // the drawer's pill click also starts sound
  const drawer = await sound(page, 'Main sound')
  await drawer.getByRole('link', { name: 'Build your own in the Sound lab' }).click()
  await expect(page).toHaveURL(/#\/lab$/)
  await expect(drawer).toBeHidden()
  await page.waitForFunction(() => ((window as DevWindow).__keyflow!.audio.currentTime() ?? 0) > 0)
  await expect(mainPill(page)).toContainText('Lab Synth')
}

test('the lab takes the keys for Lab Synth over the whole keyboard and gives them back', async ({
  page,
}) => {
  await openLab(page)
  await expect(page.locator('.zone-button').filter({ hasText: 'Left:' })).toHaveCount(0)
  await page.goto('/#/jam')
  await expect(mainPill(page)).toContainText('Funk Lead')
  await expect(page.locator('.zone-button').filter({ hasText: 'Left:' })).toBeVisible()
})

test('a tab reloaded in the lab still gives the keys back after', async ({ page }) => {
  await openLab(page)
  await page.waitForTimeout(600) // past the settings' 300 ms save
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await expect(mainPill(page)).toContainText('Lab Synth')
  await page.goto('/#/jam')
  await expect(mainPill(page)).toContainText('Funk Lead')
  await expect(page.locator('.zone-button').filter({ hasText: 'Left:' })).toBeVisible()
})

test('a part passes on a note played with its knobs set, not before', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openLab(page)
  // Waveforms: a note on Sine, then Saw, then Square, each changed with a note held
  await expect(part(page)).toHaveAttribute('data-part', '0')
  await expect(lab(page).getByRole('button', { name: /^Next: Filter/ })).not.toHaveClass(/primary/)
  await tap(page)
  await expect(part(page)).toHaveAttribute('data-part', '1')
  await tap(page) // still Sine: the Saw part waits
  await expect(part(page)).toHaveAttribute('data-part', '1')
  await inject(page, [{ kind: 'noteOn', note: 48 }])
  await lab(page).getByLabel('Saw').check() // the wave changes under a held note
  await inject(page, [{ kind: 'noteOff', note: 48 }])
  await tap(page)
  await lab(page).getByLabel('Square').check()
  await tap(page)
  await expect(part(page)).toHaveAttribute('data-part', '3')
  await expect(lab(page).getByRole('button', { name: /^Next: Filter/ })).toHaveClass(/primary/)
  await expect(lab(page).getByLabel(/^Waveforms/)).toBeChecked()
  await expect(lab(page).locator('.lab-steps .lab-done')).toHaveCount(1)

  // Filter: below 300 Hz (80 Hz × 100^0.25 ≈ 253 Hz)
  await lab(page)
    .getByRole('button', { name: /^Next: Filter/ })
    .click()
  await expect(lab(page).getByRole('heading', { name: 'Filter' })).toBeVisible()
  await expect(part(page)).toHaveAttribute('data-part', '0')
  await tap(page) // its start is 500 Hz
  await expect(part(page)).toHaveAttribute('data-part', '0')
  await slide(page, 'Cutoff', 250)
  await expect(lab(page).locator('.knob', { hasText: 'Cutoff' }).locator('output')).toHaveText(
    '253 Hz',
  )
  await tap(page)
  await expect(part(page)).toHaveAttribute('data-part', '1')

  // Glide: only a legato note passes (0.12 s of 0.4 s is position 300)
  await step(page, 'Glide')
  await slide(page, 'Glide time', 300)
  await tap(page)
  await expect(part(page)).toHaveAttribute('data-part', '0')
  await inject(page, [
    { kind: 'noteOn', note: 48 },
    { kind: 'noteOn', note: 52 },
    { kind: 'noteOff', note: 48 },
    { kind: 'noteOff', note: 52 },
  ])
  await expect(part(page)).toHaveAttribute('data-part', '1')

  // Detune and unison: a unison count changed under a held note
  await step(page, 'Detune and unison')
  await inject(page, [{ kind: 'noteOn', note: 48 }])
  await lab(page).getByLabel('5', { exact: true }).check()
  await slide(page, 'Detune', 700)
  await inject(page, [{ kind: 'noteOff', note: 48 }])
  await tap(page)
  await expect(part(page)).toHaveAttribute('data-part', '1')
  expect(errors).toEqual([])
})

// P6-T1's and P6-T2's held-note steps, the half that needs no ears: every knob moved, and a saved
// sound loaded, under a held note leave it held, raise no error, and letting go frees it. Whether
// a change clicks is the manual check's (an offline render can't change a knob mid-note).
test('knobs moved and a sound loaded under a held note keep it held, then letting go frees it', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openLab(page)
  await step(page, 'Your sound')
  const held = () => page.evaluate(() => (window as DevWindow).__keyflow!.audio.heldCount())
  const save = async (name: string) => {
    await lab(page).getByLabel('Name your sound').fill(name)
    await lab(page).getByRole('button', { name: 'Save' }).click()
    await expect(lab(page).getByRole('button', { name: 'Saved' })).toBeDisabled()
  }
  await save('Plain')
  await inject(page, [{ kind: 'noteOn', note: 48 }])
  await expect.poll(held).toBe(1)
  for (const wave of ['Sine', 'Square', 'Saw']) await lab(page).getByLabel(wave).check()
  for (const [label, from, to] of [
    ['Cutoff', 1000, 0],
    ['Resonance', 0, 1000],
    ['Detune', 0, 1000],
    ['Wobble', 0, 1000],
    ['Drive', 0, 1000],
    ['Sub', 0, 1000],
  ] as const)
    for (let p = from; p !== to + Math.sign(to - from) * 250; p += Math.sign(to - from) * 250)
      await slide(page, label, p)
  for (const voices of ['3', '5', '7', '1'])
    await lab(page).getByLabel(voices, { exact: true }).check()
  for (const path of ['Through drive', 'Clean']) await lab(page).getByLabel(path).check()
  expect(await held()).toBe(1)
  await inject(page, [{ kind: 'noteOff', note: 48 }])
  await expect.poll(held).toBe(0)

  // another sound loaded under a held note (P6-T2's step 3)
  await save('Grit')
  await inject(page, [{ kind: 'noteOn', note: 40 }])
  await expect.poll(held).toBe(1)
  await lab(page).getByLabel('Load').selectOption({ label: 'Plain' })
  await expect(lab(page).getByLabel('Name your sound')).toHaveValue('Plain')
  expect(await held()).toBe(1)
  await inject(page, [{ kind: 'noteOff', note: 40 }])
  await expect.poll(held).toBe(0)
  expect(errors).toEqual([])
})

test('the last step ends in Jam with the sound built', async ({ page }) => {
  await openLab(page)
  await step(page, 'Detune and unison')
  await lab(page).getByRole('button', { name: 'Jam with this sound' }).click()
  await expect(page).toHaveURL(/#\/jam$/)
  await expect(mainPill(page)).toContainText('Lab Synth')
  // the split comes back as it was
  await expect(page.locator('.zone-button').filter({ hasText: 'Left:' })).toBeVisible()
})

test('every step fits the view without scrolling, each value beside its slider', async ({
  page,
}) => {
  await openLab(page)
  for (const title of [
    'Waveforms',
    'Filter',
    'Envelopes',
    'Glide',
    'Wobble',
    'Drive and sub',
    'Detune and unison',
  ]) {
    await step(page, title)
    await expectViewFitsEverywhere(page, `on ${title}`)
    await expectValuesBesideSliders(page, `on ${title}`)
  }
})

// Offline renders: levels nobody can hear in CI.
test('Lab Synth stays under full scale at its hottest and sounds at its plainest', async ({
  page,
}) => {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const render = (knobs: Record<string, number>) =>
    page.evaluate((spec) => (window as DevWindow).__keyflow!.render(spec), {
      preset: 'lab-synth',
      knobs,
      notes: [
        { note: 36, velocity: 1, on: 0.05, off: 0.8 },
        { note: 84, velocity: 1, on: 0.9, off: 1.6 },
      ],
      duration: 2,
      master: 'noLimiter',
    } satisfies RenderSpec)
  const plain = await render({})
  expect(plain.peak).toBeGreaterThan(0.05)
  const hottest = await render({
    resonance: 1,
    cutoff: 300,
    voices: 3,
    detune: 1,
    drive: 1,
    sub: 1,
    subPath: 1,
    wobble: 1,
    filterEnv: 1,
  })
  expect(hottest.peak).toBeGreaterThan(0.05)
  expect(hottest.peak).toBeLessThan(1)
  // undetuned unison voices start in phase: one louder note, never cancelled to a whisper
  const one = await render({ voices: 0, detune: 0 })
  for (const voices of [1, 2, 3]) {
    const stacked = await render({ voices, detune: 0 })
    expect(stacked.peak, `voices ${voices}`).toBeGreaterThan(one.peak * 0.9)
  }
  const sines = await render({ wave: 0, voices: 3, detune: 0 })
  expect(sines.peak).toBeGreaterThan(0.05)
})

// P6-T2's filter envelope: off, a note is as bright at its end as its start; on, it opens the
// cutoff at the note's start and closes back to it over Filter decay.
test('Filter env opens the cutoff as a note starts, and is off by default', async ({ page }) => {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const brightness = async (filterEnv: number) => {
    const r = await page.evaluate((spec) => (window as DevWindow).__keyflow!.render(spec), {
      preset: 'lab-synth',
      knobs: { cutoff: 300, filterEnv, filterDecay: 0.15 },
      notes: [{ note: 48, velocity: 1, on: 0.05, off: 1.4 }],
      duration: 1.6,
      master: 'noLimiter',
      windows: [
        [0.06, 0.1],
        [1, 1.3],
      ],
    } satisfies RenderSpec)
    return r.windows.map((w) => w.hf)
  }
  const [offStart, offEnd] = await brightness(0)
  expect(offStart! / offEnd!).toBeGreaterThan(0.8)
  expect(offStart! / offEnd!).toBeLessThan(1.25)
  const [onStart, onEnd] = await brightness(1)
  expect(onStart).toBeGreaterThan(offStart! * 1.5)
  expect(onEnd! / offEnd!).toBeGreaterThan(0.8)
  expect(onEnd! / offEnd!).toBeLessThan(1.25)
})

import { expect, test, type Page } from '@playwright/test'
import { expectViewFits, FIT_SIZES } from './fit.ts'

// Jam's own chart (P7-T10): typed or built from the chord buttons, it plays as Jam's groove, in a
// chord style over a groove's drums and bass or alone, and the keys, the chord readout and the
// renders follow it. Its event list is unit-tested as data (src/grooves/chart.test.ts). Muted.

interface DevApi {
  groove: {
    ticks(): number | null
    heldCount(part?: 'bass' | 'chords'): number
    kit(): string | null
  }
  pianoKey(note: number): { tier: string | null } | null
  flushSettings(): Promise<void>
  inject(events: Record<string, unknown>[]): Promise<void>
  renderGroove(spec: {
    groove: string
    bars: number
    mixer?: unknown
    pitchWindows?: [number, number][]
    pitchRange?: [number, number]
  }): Promise<{ peak: number; dropouts: number; pitches: (number | null)[] }>
}
type DevWindow = Window & { __keyflow?: DevApi }

const BAR = 4 * 192
const ticks = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.groove.ticks())
const held = (page: Page) =>
  page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount())
const tier = (page: Page, note: number) =>
  page.evaluate((n) => (window as DevWindow).__keyflow!.pianoKey(n)?.tier ?? null, note)
type Render = Parameters<DevApi['renderGroove']>[0]
const render = (page: Page, spec: Render) =>
  page.evaluate((s) => (window as DevWindow).__keyflow!.renderGroove(s), spec)

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const transport = (page: Page) => page.getByTestId('groove')
const panel = (page: Page) => page.getByTestId('jam-chart')
const field = (page: Page) => panel(page).getByRole('textbox', { name: 'Your chart' })
const line = (page: Page) => panel(page).locator('#jam-chart-line')

async function startSound(page: Page) {
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

async function chooseChart(page: Page) {
  await transport(page)
    .getByRole('combobox', { name: /^Groove/ })
    .selectOption('Your chart')
  await expect(panel(page)).toBeVisible()
}

test('a chart typed and built from the buttons plays, the keys and the readout following it', async ({
  page,
}) => {
  await open(page)
  await chooseChart(page)

  // a bar that doesn't read is named, and the chart can't play
  await field(page).fill('| Dm7 | Xq |')
  await expect(line(page)).toHaveText('Bar 2: Not a chord or numeral: Xq.')
  await startSound(page)
  const play = transport(page).getByRole('button', { name: 'Play' })
  await expect(play).toBeDisabled()
  // the top line names the blocker, not Play, and Play isn't the yellow step (P7-T11)
  const top = page.getByTestId('jam-line')
  await expect(top).toHaveText('Fix bar 2 to play.')
  await expect(play).not.toHaveClass(/primary/)
  await field(page).fill('| Hm7 |')
  await expect(top).toHaveText('Fix bar 1 to play.')
  await field(page).fill('')
  await expect(top).toHaveText('Type a chord to play.')
  await expect(play).toBeDisabled()

  // a button adds a bar of the key's chord
  await field(page).fill('| Dm7 |')
  await panel(page).getByRole('button', { name: 'Add a bar of G7, V7' }).click()
  await expect(field(page)).toHaveValue('| Dm7 | G7 |')
  await expect(line(page)).toHaveText('2 bars in C major, then again from the top.')
  await expect(top).toHaveText(/^Press Play, then solo in C major pentatonic/)
  await expect(play).toHaveClass(/primary/)
  // its key offers both modes, a secondary dominant is a button too
  await expect(
    transport(page)
      .getByRole('combobox', { name: /^Key/ })
      .getByRole('option', { name: 'C minor' }),
  ).toHaveCount(1)
  await expect(panel(page).getByRole('button', { name: 'Add a bar of A7, VI7' })).toBeVisible()
  // the row named as Learn names it (P7-T13)
  await expect(panel(page).getByRole('group', { name: 'Add a bar' })).toContainText('Their own V7s')

  // stopped, the keys show the first chord: D is a chord tone, B isn't
  await expect.poll(() => tier(page, 62)).toBe('chord')
  await expect.poll(() => tier(page, 71)).not.toBe('chord')

  await transport(page).getByRole('button', { name: 'Play' }).click()
  const chord = page.getByTestId('groove-chord')
  await expect(chord).toHaveText('Dm7', { timeout: 5000 })
  await expect(chord).toHaveText('G7', { timeout: 8000 })
  // in bar 2, B is G7's 3rd
  await expect.poll(() => tier(page, 71)).toBe('chord')
  await transport(page).getByRole('button', { name: 'Stop' }).click()
  expect(await held(page)).toBe(0)

  // kept in the settings
  await panel(page).getByRole('combobox', { name: 'Style' }).selectOption('Pad')
  await page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await page.reload()
  await page.getByRole('radio', { name: 'Chart' }).check()
  await expect(field(page)).toHaveValue('| Dm7 | G7 |')
  await expect(panel(page).getByRole('combobox', { name: 'Style' })).toHaveValue('pad')
})

test('a style or backing change while it plays starts it again, with no chord left hanging', async ({
  page,
}) => {
  await open(page)
  await chooseChart(page)
  await field(page).fill('| Dm7 | G7 |')
  await panel(page).getByRole('combobox', { name: 'Style' }).selectOption('Pad')
  await startSound(page)
  await transport(page).getByRole('button', { name: 'Play' }).click()
  // past the half bar, where the next bar's pad is already scheduled
  await expect.poll(() => ticks(page), { timeout: 8000 }).toBeGreaterThan(BAR / 2 + 96)
  await expect.poll(() => held(page)).toBeGreaterThan(2)
  await panel(page).getByRole('combobox', { name: 'Style' }).selectOption('Arpeggio up, 16ths')
  await panel(page).getByRole('combobox', { name: 'Drums and bass' }).selectOption({
    label: 'Off: the chords alone',
  })
  // from the top again (its count-in), and an arpeggio alone holds a note or two, never the old pad
  await expect.poll(() => ticks(page)).toBeLessThan(0)
  const seen: number[] = []
  for (let i = 0; i < 12; i++) {
    seen.push(await held(page))
    await page.waitForTimeout(250)
  }
  expect(Math.max(...seen), `held ${seen.join(' ')}`).toBeLessThanOrEqual(2)
  expect(Math.max(...seen)).toBeGreaterThan(0)
  await transport(page).getByRole('button', { name: 'Stop' }).click()
  expect(await held(page)).toBe(0)
})

test('renders the chart in its style, chord by chord, with the drums and bass on or off', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await open(page)
  await chooseChart(page)
  await field(page).fill('| Dm7 | G7 |')
  const style = panel(page).getByRole('combobox', { name: 'Style' })
  const backing = panel(page).getByRole('combobox', { name: 'Drums and bass' })
  await backing.selectOption({ label: 'Off: the chords alone' })
  // 96 BPM: a bar is 2.5 s, a 16th 0.156 s; the pitch class in a window of each bar, as it starts
  const pcs = async (to: number) => {
    const r = await render(page, {
      groove: 'chart',
      bars: 2,
      pitchWindows: [
        [0.02, to],
        [2.52, 2.5 + to],
      ],
      pitchRange: [150, 450],
    })
    expect(r.dropouts).toBe(0)
    const pc = r.pitches.map((hz) =>
      hz === null ? null : Math.round(69 + 12 * Math.log2(hz / 440)) % 12,
    )
    return `${pc.join(' ')} (${r.pitches.map((hz) => hz?.toFixed(1)).join(' ')} Hz)`
  }
  // broken (soul): the chord's root alone for two 16ths, D4 then G3
  await style.selectOption('Broken (soul)')
  expect(await pcs(0.3)).toMatch(/^2 7 /)
  // an arpeggio up starts on the voicing's lowest note, the 3rd, for a 16th: F4 then B3
  await style.selectOption('Arpeggio up, 16ths')
  expect(await pcs(0.14)).toMatch(/^5 11 /)

  // the chords muted: silent alone, the groove's drums and bass with the backing on
  const mixer = {
    channels: {
      drums: { db: 0, muted: false },
      bass: { db: 0, muted: false },
      chords: { db: 0, muted: true },
      you: { db: 0, muted: false },
    },
    youPlayBass: false,
  }
  expect((await render(page, { groove: 'chart', bars: 1, mixer })).peak).toBeLessThan(0.001)
  await backing.selectOption({ label: 'Soul groove' })
  expect((await render(page, { groove: 'chart', bars: 1, mixer })).peak).toBeGreaterThan(0.05)
})

// P10-T3: a jazz backing plays the brushes kit and the upright bass and comping grand, and stops
// with nothing held. The sound audit holds them to the target. P12-T5's Brushes audition switches
// the kit while it plays; P12-T6's Room switches the band mix.
test('a jazz backing plays the brushes and its own sounds', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await chooseChart(page)
  await panel(page).getByRole('combobox', { name: 'Drums and bass' }).selectOption({
    label: 'Brushes ballad',
  })
  // the Mix sliders take the backing's own sounds' colours (One Colour Per Sound)
  await page.getByRole('radio', { name: 'Mix', exact: true }).check()
  const mix = page.getByTestId('mix')
  await expect(mix.locator('[data-sound="upright-bass"]')).toContainText('Bass')
  await expect(mix.locator('[data-sound="comp-grand"]')).toContainText('Chords')
  const kit = () => page.evaluate(() => (window as DevWindow).__keyflow!.groove.kit())
  await transport(page).getByRole('button', { name: 'Play' }).click()
  // the grand's chords sound once its files are in (slow on a loaded run)
  const chords = () =>
    page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount('chords'))
  await expect.poll(chords, { timeout: 15_000 }).toBeGreaterThan(0)
  expect(await kit()).toBe('brushes felt')
  // shortcut: P12-T5's audition; goes with the brush voicings not picked
  await page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  await transport(page).getByRole('combobox', { name: 'Brushes' }).selectOption({ label: 'Dark' })
  await expect.poll(kit).toBe('brushes dark')
  await expect.poll(chords, { timeout: 15_000 }).toBeGreaterThan(0) // plays on
  // shortcut: P12-T6's audition; the room changes, the kit stays and the grand plays on
  await transport(page).getByRole('combobox', { name: 'Room' }).selectOption({ label: 'Warm room' })
  await expect.poll(chords, { timeout: 15_000 }).toBeGreaterThan(0)
  expect(await kit()).toBe('brushes dark')
  await transport(page)
    .getByRole('button', { name: /^(Play|Stop)$/ })
    .click()
  await expect.poll(() => held(page)).toBe(0)
})

// P10-T4: the jazz comp over a jazz groove's brushes and walking bass; its rhythm is unit-tested
test('the chart comps in the jazz style over Medium swing, and stops with nothing held', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await open(page)
  await chooseChart(page)
  await field(page).fill('| Dm7 | G7 | Cmaj7 | Cmaj7 |')
  await panel(page).getByRole('combobox', { name: 'Style' }).selectOption('Jazz comp')
  await panel(page).getByRole('combobox', { name: 'Drums and bass' }).selectOption({
    label: 'Medium swing',
  })
  await startSound(page)
  await transport(page).getByRole('button', { name: 'Play' }).click()
  const chords = () =>
    page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount('chords'))
  await expect.poll(chords, { timeout: 15_000 }).toBeGreaterThan(0)
  expect(await page.evaluate(() => (window as DevWindow).__keyflow!.groove.kit())).toMatch(
    /brushes/,
  )
  await transport(page).getByRole('button', { name: 'Stop' }).click()
  await expect.poll(() => held(page)).toBe(0)
})

test('a jazz chord is a button too, and the panel still fits in a long-spelled key', async ({
  page,
}) => {
  await open(page)
  await chooseChart(page)
  await transport(page).getByRole('combobox', { name: /^Key/ }).selectOption('C minor')
  await field(page).fill('| Dm7b5 |')
  await panel(page).getByRole('button', { name: 'Add a bar of G7♭9, V7♭9' }).click()
  await expect(field(page)).toHaveValue('| Dm7b5 | G7b9 |')
  await expect(line(page)).toHaveText('2 bars in C minor, then again from the top.')
  await expect(panel(page).getByRole('group', { name: 'Add a bar' })).toContainText('Jazz chords')
  // the widest row: F♯ major's sharps
  await transport(page).getByRole('combobox', { name: /^Key/ }).selectOption('F♯ major')
  await expect(panel(page).getByRole('button', { name: /^Add a bar of F♯maj7♯11/ })).toBeVisible()
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectViewFits(page, `with the chart in F♯ major at ${size.width}×${size.height}`)
  }
})

test('the Chart panel fits the view', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: 'Chart' }).check()
  await expect(panel(page)).toBeVisible()
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectViewFits(page, `with the chart at ${size.width}×${size.height}`)
  }
})

test('a take over the chart is scored against it, and replays only over the same chart', async ({
  page,
}) => {
  await open(page)
  await chooseChart(page)
  await field(page).fill('| Dm7 | G7 |')
  await startSound(page)
  await page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  await transport(page).getByLabel('Count-in', { exact: true }).uncheck()
  await transport(page).getByRole('button', { name: 'Record', exact: true }).click()
  await page.waitForFunction(() => ((window as DevWindow).__keyflow!.groove.ticks() ?? -1) > 192)
  // D, E and A: all in C major pentatonic
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 62, velocity: 1, at: 0 },
      { kind: 'noteOff', note: 62, at: 200 },
      { kind: 'noteOn', note: 64, velocity: 1, at: 400 },
      { kind: 'noteOff', note: 64, at: 600 },
      { kind: 'noteOn', note: 69, velocity: 1, at: 800 },
      { kind: 'noteOff', note: 69, at: 1000 },
    ]),
  )
  await transport(page).getByRole('button', { name: 'Save take' }).click()
  const takes = page.getByTestId('takes')
  await expect(page.getByTestId('take-stats')).toContainText('In the scale100%')
  await expect(takes).toContainText('Your chart')
  const replay = takes.getByRole('button', { name: 'Replay', exact: true })
  await expect(replay).toBeEnabled()

  // another chart: the take can't replay over it
  await page.getByRole('radio', { name: 'Chart' }).check()
  await field(page).fill('| Dm7 | G7 | C |')
  await page.getByRole('radio', { name: 'Takes', exact: true }).check()
  await expect(replay).toBeDisabled()
  await expect(replay).toHaveAccessibleDescription(/^Your chart has changed since/)
})

// Critique round 4: the replay's key was saved as the chart's own, and a reload kept it
test('a reload mid-replay keeps the chart’s own key, and what you changed meanwhile', async ({
  page,
}) => {
  await open(page)
  await chooseChart(page)
  await field(page).fill('| Dm7 | G7 |')
  await startSound(page)
  // a take in C major, then the chart moves to A minor
  await transport(page).getByRole('button', { name: 'Record', exact: true }).click()
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 64, velocity: 0.6, at: 0 },
      { kind: 'noteOff', note: 64, at: 500 },
    ]),
  )
  await page.waitForTimeout(8000) // it has to be replaying still at the end
  await transport(page).getByRole('button', { name: 'Save take' }).click()
  const key = transport(page).getByRole('combobox', { name: /^Key/ })
  await key.selectOption({ label: 'A minor' })
  const flush = () => page.evaluate(() => (window as DevWindow).__keyflow!.flushSettings())
  await flush()

  await page.getByTestId('takes').getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(key.locator('option:checked')).toHaveText('C major')
  await page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  const help = page.getByRole('combobox', { name: 'Help on the keys' })
  await help.selectOption({ label: 'Off' })
  await flush()
  await expect(key.locator('option:checked')).toHaveText('C major') // replaying still
  await page.reload()

  await page.getByRole('radio', { name: 'Chart' }).check()
  await expect(line(page)).toContainText('2 bars in A minor')
  await page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  await expect(help.locator('option:checked')).toHaveText('Off')
})

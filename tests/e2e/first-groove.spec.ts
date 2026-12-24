import { expect, test, type Page } from '@playwright/test'

// The first groove after a load is timed right (P13-T13). Firefox holds the audio clock still while
// a task runs, so the first groove, which builds its sounds, used to be mapped 46 to 118 ms late:
// notes on the beat read early. These time the beat apart from the app, off the browser's own
// clocks: read between short tasks for a second, the least difference is the true one. Every other
// spec times its notes from the app's own origin, so it can't see this. The last tests press before
// sound runs, held back here for as long as a slow load takes: the press plays once it can, once, and
// as well timed. Browsers are muted.

/** How far the app's beat may be from the true one, ms. */
const WITHIN = 15
const BPM = 140 // the vamp's fastest
const BEAT = 60_000 / BPM

interface DevApi {
  inject(events: unknown[], start?: number): Promise<void>
  subscribe(fn: (e: { kind: string; time: number }) => void): () => void
  dump(): Promise<{ takes: { events: { kind: string; at: number }[] }[] }>
  groove: { runOrigin(): number | null; startedAt(): number | null }
}
type ClockWindow = Window & {
  __keyflow?: DevApi
  /** The app's own context, the first one made. */
  context?: AudioContext
  /** What each gain node costs to make, ms: a slower machine's build. */
  slow?: number
  /** The least of a second's readings: performance time less audio time, ms. */
  apart?(): Promise<number>
  heard?: number[]
  /** Lets sound run, where `open` holds it back. */
  letRun?(): void
}

async function open(page: Page, view: string, hold = false) {
  await page.addInitScript((hold) => {
    const w = window as ClockWindow
    const gate = new Promise<void>((ok) => (w.letRun = ok))
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options)
        w.context ??= this
        // a context made after a press may run without being asked to
        if (hold) void super.suspend()
      }
      override async resume() {
        if (hold) await gate
        return super.resume()
      }
    }
    const createGain = BaseAudioContext.prototype.createGain
    BaseAudioContext.prototype.createGain = function () {
      const from = performance.now()
      while (performance.now() - from < (w.slow ?? 0));
      return createGain.call(this)
    }
    w.apart = async () => {
      let least = Infinity
      for (const end = performance.now() + 1000; performance.now() < end;) {
        await new Promise((r) => setTimeout(r, 3))
        const t = w.context!.getOutputTimestamp()
        if (!(t.contextTime! > 0 && t.performanceTime! > 0)) continue // as readClock does
        least = Math.min(least, t.performanceTime! - t.contextTime! * 1000)
      }
      return least
    }
  }, hold)
  await page.goto(`/#/${view}`)
  await page.waitForFunction(() => (window as ClockWindow).__keyflow !== undefined)
}

/** Starts sound and gives it a second, less than anyone takes to set a run up: the app's readings. */
async function startSound(page: Page) {
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.waitForFunction(() => (window as ClockWindow).context!.currentTime > 1)
}

/** Where the app put the run's start, and where it truly is, both performance ms. */
const origins = (page: Page) =>
  page.evaluate(async () => {
    const w = window as ClockWindow
    const { groove } = w.__keyflow!
    const app = groove.runOrigin()!
    return { app, real: groove.startedAt()! * 1000 + (await w.apart!()) }
  })

const running = (page: Page) =>
  page.waitForFunction(() => (window as ClockWindow).__keyflow!.groove.runOrigin() !== null)

test('Comp: chords on the beat of the first groove after a load score clean', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, 'comp')
  await startSound(page)
  const card = page.getByTestId('groove')
  await card.getByLabel('Tempo').fill(String(BPM))
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await page.getByRole('radio', { name: 'In time', exact: true }).check()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  await page.keyboard.press('Enter')
  await running(page)
  const { app, real } = await origins(page)
  expect(Math.abs(app - real)).toBeLessThan(WITHIN)

  await page.evaluate(
    ([real, beat]) => {
      const events = Array.from({ length: 8 }, (_, bar) =>
        (bar % 2 ? [59, 65, 67, 74] : [60, 65, 69, 74]).flatMap((note) => [
          { kind: 'noteOn', note, velocity: 0.6, at: (4 + 4 * bar) * beat! },
          { kind: 'noteOff', note, at: (8 + 4 * bar) * beat! - 60 },
        ]),
      ).flat()
      void (window as ClockWindow).__keyflow!.inject(events, real)
    },
    [real, BEAT],
  )
  await expect(page.getByTestId('along-result')).toHaveText(/^All 8 changes clean\./, {
    timeout: 25_000,
  })
})

test('a solo run and a take’s replay, each the first groove of its load, keep the beat', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const takes = page.getByTestId('takes')
  await open(page, 'jam')
  await startSound(page)
  await page.getByTestId('groove').getByLabel('Tempo').fill(String(BPM))
  await takes.getByRole('combobox', { name: 'Exercise' }).selectOption({ label: 'Space' })
  await page.getByRole('button', { name: 'Record', exact: true }).first().click()
  await running(page)
  const solo = await origins(page)
  expect(Math.abs(solo.app - solo.real)).toBeLessThan(WITHIN)

  // one note on bar 1's beat 1, then stopped: the take is kept, the run isn't rated
  await page.evaluate(
    ([real, at]) =>
      (window as ClockWindow).__keyflow!.inject(
        [
          { kind: 'noteOn', note: 62, velocity: 0.6, at },
          { kind: 'noteOff', note: 62, at: at! + 100 },
        ],
        real,
      ),
    [solo.real, 4 * BEAT],
  )
  await page.keyboard.press('Enter')
  const stored = () =>
    page.evaluate(async () => (await (window as ClockWindow).__keyflow!.dump()).takes[0]?.events[0])
  await expect.poll(stored).toMatchObject({ kind: 'noteOn' })
  const { at } = (await stored())!
  expect(Math.abs(at - 4 * BEAT)).toBeLessThan(WITHIN)

  await page.reload()
  await page.waitForFunction(() => (window as ClockWindow).__keyflow !== undefined)
  await startSound(page)
  await page.evaluate(() => {
    const w = window as ClockWindow
    w.heard = []
    w.__keyflow!.subscribe((e) => e.kind === 'noteOn' && w.heard!.push(e.time))
  })
  await takes.getByRole('button', { name: 'Replay', exact: true }).click()
  const start = await page.evaluate(async () => {
    const w = window as ClockWindow
    return w.__keyflow!.groove.startedAt()! * 1000 + (await w.apart!())
  })
  await expect.poll(() => page.evaluate(() => (window as ClockWindow).heard![0])).toBeDefined()
  const heard = await page.evaluate(() => (window as ClockWindow).heard![0]!)
  expect(Math.abs(heard - start - at)).toBeLessThan(WITHIN)
})

test('a groove whose sounds take long to build still starts ahead of the clock', async ({
  page,
}) => {
  await open(page, 'jam')
  await startSound(page)
  // Play's own handler builds and starts it. A start already past would play the first beats late.
  const ahead = await page.evaluate(async () => {
    const w = window as ClockWindow
    w.slow = 0.2
    document.querySelector<HTMLElement>('[data-testid=groove] .transport-play')!.click()
    const done = performance.now()
    w.slow = 0
    return w.__keyflow!.groove.startedAt()! * 1000 + (await w.apart!()) - done
  })
  expect(ahead).toBeGreaterThan(0)
})

test('a run started as sound comes back from a pause forgets the clocks from before it', async ({
  page,
}) => {
  await open(page, 'jam')
  await startSound(page)
  await page
    .getByTestId('takes')
    .getByRole('combobox', { name: 'Exercise' })
    .selectOption({ label: 'Space' })
  // The audio clock stands still over the pause, so a reading from before it is 1.5 s out. None is
  // kept yet when Record is pressed: only the one taken as the build starts holds through it.
  await page.evaluate(async () => {
    const w = window as ClockWindow
    const status = () => document.querySelector<HTMLElement>('[data-testid=audio-status]')!.dataset
    const until = async (is: string) => {
      while (status().status !== is) await new Promise((r) => setTimeout(r, 1))
    }
    await w.context!.suspend()
    await until('suspended')
    await new Promise((r) => setTimeout(r, 1500))
    void w.context!.resume()
    await until('running')
    w.slow = 0.1
    const record = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Record')
    record!.click()
    w.slow = 0
  })
  await running(page)
  const { app, real } = await origins(page)
  expect(Math.abs(app - real)).toBeLessThan(2 * WITHIN) // one reading, so less sure
})

const status = (page: Page) => page.getByTestId('audio-status')
const starts = (page: Page) =>
  page.evaluate(() => (window as ClockWindow).__keyflow!.groove.startedAt())
const letRun = async (page: Page) => {
  await page.evaluate(() => (window as ClockWindow).letRun!())
  await expect(status(page)).toHaveAttribute('data-status', 'running')
}

/** After a press made while sound was starting: it waits, then plays once, on the true beat. */
async function playsOnce(page: Page) {
  await expect(status(page)).toHaveAttribute('data-status', 'starting')
  await page.waitForTimeout(500) // longer than a press used to wait for sound
  expect(await starts(page)).toBeNull()
  await letRun(page)
  await expect.poll(() => starts(page)).not.toBeNull()
  const first = await starts(page)
  if (await page.evaluate(() => (window as ClockWindow).__keyflow!.groove.runOrigin() !== null)) {
    const { app, real } = await origins(page)
    expect(Math.abs(app - real)).toBeLessThan(WITHIN)
  } else await page.waitForTimeout(1000)
  expect(await starts(page)).toBe(first)
  await expect(page.getByRole('button', { name: 'Stop' }).first()).toBeVisible()
}

/** Jam's Licks panel, sound off, on the lick's `step`; choosing it starts sound, held back. */
async function openLicks(page: Page, step: string) {
  await open(page, 'comp', true)
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  await page.getByRole('radio', { name: 'Licks' }).check()
  const panel = page.getByTestId('licks')
  await panel.getByRole('radio', { name: step }).check()
  return panel
}
const STEPS = { Listen: /^Listen/, 'From memory': /^Play from memory/, Jam: /^Jam/ }

for (const [step, name] of Object.entries(STEPS))
  test(`a lick’s step pressed before sound runs plays once it does: ${step}`, async ({ page }) => {
    const button = (await openLicks(page, step)).getByRole('button', { name })
    await button.click()
    await button.click() // nothing seems to happen, so again
    await playsOnce(page)
  })

for (const [what, view, choose] of [
  ['the groove', 'jam', null],
  ['a scored run', 'comp', { name: 'Chords', label: 'Dorian funk vamp' }],
  ['an exercise’s example', 'jam', { name: 'Exercise', label: 'Space' }],
  ['Answer the groove', 'jam', { name: 'Exercise', label: 'Answer the groove' }],
] as const)
  test(`Enter as sound starts plays once it runs: ${what}`, async ({ page }) => {
    await open(page, view, true)
    if (choose)
      await page
        .getByRole('combobox', { name: choose.name, exact: true })
        .selectOption({ label: choose.label })
    // what waits for sound shows it, so no press there is lost
    for (const name of ['Play', 'Record', /^Start Space/, /^Hear (it|one)/])
      for (const b of await page.getByRole('button', { name }).all()) await expect(b).toBeDisabled()
    if (what === 'the groove') await page.getByRole('button', { name: 'Start audio' }).click()
    else {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Enter') // starts sound, and only that
    }
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter') // nothing seems to happen, so again
    await playsOnce(page)
  })

for (const [what, act] of [
  ['another step', (p) => p.getByRole('radio', { name: 'Slow' }).check()],
  ['another lick', (p) => p.getByRole('combobox', { name: 'Lick' }).selectOption({ index: 1 })],
  ['another key', (p) => p.getByRole('combobox', { name: /^Key/ }).selectOption({ index: 5 })],
  ['another panel', (p) => p.getByRole('radio', { name: 'Takes' }).check()],
  ['another view', (p) => p.getByRole('link', { name: 'Comp', exact: true }).click()],
  ['the browser’s Back', (p) => p.goBack()],
  ['Enter for the sound alone', null],
] as [string, ((p: Page) => Promise<unknown>) | null][])
  test(`a press waiting for sound gives way: ${what}`, async ({ page }) => {
    if (act) {
      const panel = await openLicks(page, 'Listen')
      await panel.getByRole('button', { name: STEPS.Listen }).click()
      await act(page)
    } else {
      await open(page, 'jam', true)
      await page.keyboard.press('Enter')
    }
    await letRun(page)
    await page.waitForTimeout(1500)
    expect(await starts(page)).toBeNull()
  })

test('Learn’s Hear it, pressed before sound runs, sounds every note', async ({ page }) => {
  await open(page, 'learn', true)
  await page.evaluate(() => {
    const w = window as ClockWindow
    w.heard = []
    w.__keyflow!.subscribe((e) => e.kind === 'noteOn' && w.heard!.push(e.time))
  })
  const heard = () => page.evaluate(() => (window as ClockWindow).heard!.length)
  await page.getByRole('button', { name: 'Hear it', exact: true }).click()
  await expect(status(page)).toHaveAttribute('data-status', 'starting')
  await page.waitForTimeout(600)
  expect(await heard()).toBe(0)
  await letRun(page)
  await expect.poll(heard).toBeGreaterThan(2)
})

test('Match a sound, heard before sound runs, isn’t counted until it sounds', async ({ page }) => {
  await open(page, 'lab', true)
  // by script, which is no gesture: the press on Hear the sound is the one that starts it
  await page
    .getByRole('radio', { name: 'Match a sound' })
    .evaluate((e) => (e as HTMLElement).click())
  await page.getByRole('button', { name: 'Hear the sound' }).click()
  await expect(status(page)).toHaveAttribute('data-status', 'starting')
  // turning a knob to it is no other choice: the sound still comes
  await page.getByTestId('match').getByRole('radio').last().check()
  await page.waitForTimeout(600)
  await expect(page.getByRole('button', { name: 'Check' })).toBeDisabled()
  await letRun(page)
  await expect(page.getByRole('button', { name: 'Check' })).toBeEnabled()
})

test('sound that can’t start leaves Try again, and nothing playing', async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class {
      constructor() {
        throw new Error('no audio device')
      }
    } as unknown as typeof AudioContext
  })
  await page.goto('/#/jam')
  await page.getByRole('radio', { name: 'Licks' }).check()
  await page.getByTestId('licks').getByRole('button', { name: STEPS.Listen }).click()
  await expect(status(page)).toHaveAttribute('data-status', 'failed')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0)
})

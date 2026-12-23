import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, FIT_SIZES } from './fit.ts'

// Views and navigation (P2-T12): one keyboard in the shell across Jam, Practice, Learn and Setup,
// a groove that keeps playing across them, the first-visit walk-through, a one-off drill that
// closes when you leave Practice, and a session that pauses instead (P2-T19). The default
// viewport is 1280×720.
interface DevApi {
  drill(item: string): void
  inject(events: Record<string, unknown>[]): Promise<void>
  groove: { ticks(): number | null }
}
type DevWindow = Window & { __keyflow?: DevApi; __sameCanvas?: Element }

const ready = (page: Page) =>
  page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
async function go(page: Page, view: string) {
  const link = page.locator('.topbar').getByRole('link', { name: view, exact: true })
  await link.click()
  await expect(link).toHaveAttribute('aria-current', 'page')
}
const canvas = (page: Page) => page.locator('canvas.piano-canvas')
const ticks = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.groove.ticks())

test('a clicked tab lets go of Enter, which is then the view’s step; one opened by key keeps focus', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await ready(page)
  const tab = page.locator('.topbar').getByRole('link', { name: 'Practice', exact: true })
  await tab.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeVisible()
  await expect(tab).toBeFocused()
  await go(page, 'Jam')
  await go(page, 'Practice')
  await expect(tab).not.toBeFocused()
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('drill-prompt')).toBeVisible()
})

test('every view keeps the one keyboard on screen, and a playing groove plays on', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await ready(page)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.evaluate(() => {
    ;(window as DevWindow).__sameCanvas = document.querySelector('canvas.piano-canvas')!
  })
  const groove = page.getByTestId('groove')
  await expect(groove).toBeInViewport({ ratio: 1 })
  await groove.getByRole('button', { name: 'Play' }).click()
  // The top bar's Stop groove shows outside Jam only: Jam's transport has its own Stop (P2-T17).
  await expect(groove.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)

  for (const view of ['Practice', 'Learn', 'Setup', 'Jam']) {
    await go(page, view)
    await expect(
      page.locator('.topbar').getByRole('link', { name: view, exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(canvas(page)).toBeInViewport({ ratio: 1 })
    expect(
      await page.evaluate(
        () => (window as DevWindow).__sameCanvas === document.querySelector('canvas.piano-canvas'),
      ),
    ).toBe(true)
    const before = (await ticks(page))!
    await expect.poll(() => ticks(page)).toBeGreaterThan(before)
  }
  await expect(page.getByTestId('groove')).toBeInViewport({ ratio: 1 })

  await go(page, 'Practice')
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeInViewport()
  await page.getByRole('button', { name: 'Stop groove' }).click()
  await expect(page.getByRole('button', { name: 'Stop groove' })).toHaveCount(0)
  expect(await ticks(page)).toBeNull()
})

test('first visit: Keyboard, Sound, then Practice, as on the next visit', async ({ page }) => {
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Keyflow' })
  await expect(welcome).toBeVisible()
  await expect(page).toHaveURL(/#\/welcome$/)
  await expect(welcome.getByRole('region', { name: 'Keyboard' })).toBeVisible()
  // No MIDI device in CI: Next moves on without one.
  await welcome.getByRole('button', { name: 'Next' }).click()
  await expect(welcome.locator('#sound')).toBeVisible()
  // The pointerdown on Next has already started sound (attachAudioUnlock), so Start audio is gone.
  await expect(welcome.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await expect(welcome.getByRole('button', { name: 'Go to Practice' })).toHaveClass('primary')
  await welcome.getByRole('button', { name: 'Go to Practice' }).click()
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(welcome).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeInViewport()

  // Sound has run here now, so an empty hash opens Practice from then on (P13-T8).
  await page.waitForTimeout(400) // the settings save is debounced 300 ms
  await page.goto('/')
  await expect(page).toHaveURL(/#\/practice$/)
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeInViewport()
  // a mistyped link loaded afresh (not a hash change) still opens Jam
  await page.goto('about:blank')
  await page.goto('/#/nope')
  await expect(page).toHaveURL(/#\/jam$/)
})

test('leaving Practice closes a one-off drill', async ({ page }) => {
  await page.goto('/#/practice')
  await ready(page)
  await page.evaluate(() => (window as DevWindow).__keyflow!.drill('geo:F#'))
  await expect(page.getByTestId('drill-prompt')).toHaveText('The note F♯')
  await go(page, 'Jam')
  await go(page, 'Practice')
  await expect(page.getByTestId('drill-prompt')).toHaveCount(0)
})

test('a session pauses while Practice is hidden and resumes where it was', async ({ page }) => {
  await page.goto('/#/practice')
  await ready(page)
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('drill-prompt')).toHaveText('The note C')
  await go(page, 'Jam')
  // the answer, played in Jam, doesn't answer the hidden drill
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 60, velocity: 0.8 },
      { kind: 'noteOff', note: 60, at: 50 },
    ]),
  )
  await go(page, 'Learn')
  await go(page, 'Practice')
  await expect(page.getByTestId('drill-prompt')).toHaveText('The note C')
  await expect(page.getByTestId('session-count')).toHaveText('Session: 1 of 3')
  await expect(page.getByTestId('drill-result')).not.toContainText('Right')
})

test('time away isn’t counted, and a beat left mid-way moves on once on return', async ({
  page,
}) => {
  const start = Date.parse('2026-12-01T10:00:00Z')
  await page.clock.install({ time: start })
  await page.goto('/#/practice')
  await ready(page)
  const tap = (note: number) =>
    page.evaluate(
      (note) =>
        (window as DevWindow).__keyflow!.inject([
          { kind: 'noteOn', note, velocity: 0.8 },
          { kind: 'noteOff', note },
        ]),
      note,
    )
  await page.getByRole('button', { name: 'Start today’s session' }).click()
  await expect(page.getByTestId('drill-prompt')).toHaveText('The note C')
  await go(page, 'Learn')
  // from here only runFor moves time: an installed clock flows with the wall clock, so a slow view
  // switch under load let the beat after the answer run out before the test left Practice. Paused
  // while Practice is hidden, so the jump is time away, as the runFor after it is.
  await page.clock.pauseAt(start + 60_000)
  await page.clock.runFor(30_000)
  await go(page, 'Practice')
  await tap(60)
  await expect(page.getByTestId('drill-result')).toContainText(/Right, in [0-4]\.\d s/)
  // left during the beat: on return it waits a fresh beat, then moves on exactly once
  await go(page, 'Jam')
  await page.clock.runFor(5000)
  await go(page, 'Practice')
  await expect(page.getByTestId('session-count')).toHaveText('Session: 1 of 3')
  await page.clock.runFor(1100)
  await expect(page.getByTestId('session-count')).toHaveText('Session: 2 of 3')
  await page.clock.runFor(3000)
  await expect(page.getByTestId('session-count')).toHaveText('Session: 2 of 3')
})

// The dock (P2-T16): the sound drawer fits without scrolling inside itself and closes on Escape,
// a view switch or a press outside it; Jam's highlighting shows only in Jam; zoomed in, the page
// scrolls so the keys can be reached.
const drawer = (page: Page) => page.getByRole('region', { name: 'Main sound' })
const mainPill = (page: Page) => page.locator('.zone-button').filter({ hasText: 'Main:' })

for (const [width, height] of [
  [1280, 720],
  [1536, 730],
] as const) {
  test(`at ${width}×${height} in Jam the sound drawer shows Done and every knob of every sound`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/jam')
    await ready(page)
    await mainPill(page).click()
    for (const sound of [
      'Funk Lead',
      'Velvet Lead',
      'Wobble Bass',
      'Round Bass',
      'Rubber Bass',
      'EP Keys',
      'Warm Tines',
      'Funk Pluck',
      'Soul Organ',
    ]) {
      await drawer(page).getByLabel(new RegExp(sound)).check()
      await expect(drawer(page).getByRole('button', { name: 'Done' })).toBeInViewport({
        ratio: 1,
      })
      await expect(drawer(page).getByRole('combobox', { name: /^Octave/ })).toBeInViewport({
        ratio: 1,
      })
      const knobs = drawer(page).locator('.knob')
      expect(await knobs.count()).toBeGreaterThan(0)
      for (const knob of await knobs.all()) {
        await expect(knob.locator('input').first()).toBeInViewport({ ratio: 1 })
      }
      // Nothing hides below the drawer's own fold.
      await expectTextFont(page)
      expect(await drawer(page).evaluate((d) => d.scrollHeight <= d.clientHeight), sound).toBe(true)
    }
  })
}

test('the sound drawer closes on Escape, a view switch, a press outside the dock, and Done', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await ready(page)
  // Opened from the keyboard, focus goes back to the pill that opened it (P2-T28).
  await mainPill(page).focus()
  await page.keyboard.press('Enter')
  await expect(drawer(page)).toBeVisible()
  await drawer(page)
    .getByRole('combobox', { name: /^Octave/ })
    .focus()
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toHaveCount(0)
  await expect(mainPill(page)).toBeFocused()
  // Opened by a click it doesn't, so a pill never keeps the Enter that plays the groove (P2-T38).
  await mainPill(page).click()
  await drawer(page).getByRole('button', { name: 'Done' }).click()
  await expect(mainPill(page)).not.toBeFocused()

  await mainPill(page).click()
  await go(page, 'Practice')
  await expect(drawer(page)).toHaveCount(0)

  await mainPill(page).click()
  await expect(drawer(page)).toBeVisible()
  // The drawer may cover the whole view, so press in the top bar's gutter.
  await page.locator('.topbar').click({ position: { x: 5, y: 5 } })
  await expect(drawer(page)).toHaveCount(0)

  await mainPill(page).click()
  await drawer(page).getByRole('button', { name: 'Done' }).click()
  await expect(drawer(page)).toHaveCount(0)
})

/**
 * The canvas keyboard's pixels as a hash (see highlight.spec), read two frames on, so a redraw
 * scheduled by the last change has landed.
 */
const image = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const c = document.querySelector<HTMLCanvasElement>('canvas.piano-canvas')!
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let a = 0
    let b = 0
    for (let i = 0; i < d.length; i++) {
      a = (a * 31 + d[i]!) | 0
      b = (b * 17 + d[i]! + i) | 0
    }
    return a + ':' + b
  })

test("Jam's highlighting shows only in Jam", async ({ page }) => {
  await page.goto('/#/jam')
  await ready(page)
  // Behind Groove options (P2-T17); opened without a pointer, which would start sound.
  await page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
  const help = page.getByRole('combobox', { name: 'Help on the keys' })
  await expect(help).toHaveValue(/./)
  const tags = await image(page) // the default, Tags with names
  await help.selectOption({ label: 'Off' })
  await expect.poll(() => image(page)).not.toBe(tags)
  const plain = await image(page)
  await help.selectOption({ label: 'Tags with names' })
  await expect.poll(() => image(page)).not.toBe(plain)

  // Practice's start screen draws the keys plain, as Jam does with Help on the keys off.
  await go(page, 'Practice')
  await expect.poll(() => image(page)).toBe(plain)
  await go(page, 'Jam')
  await expect.poll(() => image(page)).not.toBe(plain)
})

test('zoomed to 200% (640×360) the page scrolls so the keyboard can be reached', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/#/jam')
  await ready(page)
  await canvas(page).scrollIntoViewIfNeeded()
  await expect(canvas(page)).toBeInViewport()
  // The view isn't squeezed into a sliver above the dock: it takes its own height.
  await expectTextFont(page)
  expect(await page.locator('main.view').evaluate((v) => v.scrollHeight <= v.clientHeight)).toBe(
    true,
  )
})

// The frame (P2-T24, DESIGN.md Layout): a top bar of 49px at most (with the setup sticker), a
// 36px readout whose controls sit inside it, and a dock of 127px plus the keys in Jam and 77px
// plus the keys elsewhere, at both sizes.
for (const size of FIT_SIZES) {
  test(`at ${size.width}×${size.height} the top bar and the dock keep their budget`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    for (const [view, chrome] of [
      ['jam', 127],
      ['comp', 127],
      ['practice', 77],
      ['learn', 77],
    ] as const) {
      await page.goto(`/#/${view}`)
      await ready(page)
      await expect(page.getByRole('button', { name: 'Start audio' })).toBeVisible()
      const m = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
        const r = box('.readout')
        const outside = [...document.querySelectorAll('.readout button, .readout .hint')]
          .filter((e) => e.getClientRects().length > 0) // not a hidden one, as the second name's "?"
          .map((e) => e.getBoundingClientRect())
          .filter((b) => b.top < r.top - 0.5 || b.bottom > r.bottom + 0.5)
        return {
          top: box('.topbar').height,
          readout: r.height,
          dock: box('footer.dock').height,
          outside: outside.length,
          // P2-T29 (D7): the readout starts at the cards' 24px, the keys keep their width
          left: r.left,
          keys: box('canvas.piano-canvas').width,
        }
      })
      expect(m.left, view).toBe(24)
      expect(m.keys, view).toBe(size.width - 48)
      expect(m.top, view).toBeLessThanOrEqual(49)
      expect(m.readout, view).toBe(36)
      expect(m.dock, view).toBeCloseTo(chrome + 220, 0)
      expect(m.outside, view).toBe(0)
    }
  })
}

// Opened from the keyboard, the drawer takes focus so Tab walks its controls next (P2-T28); a click
// leaves focus where it was, so Space keeps its bend job.
test('the sound drawer takes focus when opened from the keyboard', async ({ page }) => {
  await page.goto('/#/jam')
  await ready(page)
  await mainPill(page).focus()
  await page.keyboard.press('Enter')
  await expect(drawer(page).getByRole('button', { name: 'Done' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(mainPill(page)).toBeFocused()
  // Enter held on the pill: its repeats land on Done, which must not take them as a press
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(drawer(page).getByRole('button', { name: 'Done' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(mainPill(page)).toBeFocused()
  await mainPill(page).click()
  await expect(drawer(page)).toBeVisible()
  await expect(drawer(page).getByRole('button', { name: 'Done' })).not.toBeFocused()
})

// The Pedal pill and its drawer (P2-T38, review D2): the pill's dot follows the pedal by shape
// (dashed, ring, filled), written in the readout's frame; one drawer over the keys at a time.
test('the Pedal pill follows the pedal and opens the pedal drawer, one drawer at a time', async ({
  page,
}) => {
  await page.goto('/#/jam')
  await ready(page)
  const dock = page.locator('footer.dock')
  const pill = page.locator('.pedal-button')
  const pedalDrawer = page.getByRole('region', { name: 'Pedal', exact: true })
  await expect(pill).toHaveText(/^Pedal: Sustain/)
  await expect(dock).toHaveAttribute('data-pedal', 'unused')
  const inject = (down: boolean) =>
    page.evaluate(
      (down) => (window as DevWindow).__keyflow!.inject([{ kind: 'pedal', down }]),
      down,
    )
  await inject(true)
  await expect(dock).toHaveAttribute('data-pedal', 'down')
  await expect(pill.getByTestId('pedal')).toHaveText('down')
  await inject(false)
  await expect(dock).toHaveAttribute('data-pedal', 'up')
  const ring = await pill.locator('.pedal-dot').evaluate((d) => getComputedStyle(d).borderStyle)
  expect(ring).toBe('solid')

  // The pill opens its drawer; a zone's pill swaps it for that zone's, and back.
  await pill.click()
  await expect(pedalDrawer).toBeVisible()
  await expect(pill).toHaveAttribute('aria-expanded', 'true')
  await pedalDrawer.getByLabel('Bend', { exact: true }).check()
  await expect(pill).toHaveText(/^Pedal: Bend/)
  await mainPill(page).click()
  await expect(pedalDrawer).toHaveCount(0)
  await expect(drawer(page)).toBeVisible()
  await pill.click()
  await expect(drawer(page)).toHaveCount(0)
  // Groove options gives way to it, as to the sound drawer, however it opens: here from the
  // keyboard, with no press outside the options.
  // Opening a <details> fires `toggle` a task later; its handler closes any drawer, so wait for it
  // or it can land after the Enter below and close the drawer that opens.
  await page.locator('.groove-options').evaluate(
    (d) =>
      new Promise<void>((done) => {
        d.addEventListener('toggle', () => done(), { once: true })
        ;(d as HTMLDetailsElement).open = true
      }),
  )
  await pill.focus()
  await page.keyboard.press('Enter')
  await expect(pedalDrawer).toBeVisible()
  await expect(page.locator('.groove-options')).not.toHaveAttribute('open')

  // Opened from the keyboard, Escape closes it with focus back on the pill.
  await pedalDrawer.getByLabel('Sustain').focus()
  await page.keyboard.press('Escape')
  await expect(pedalDrawer).toHaveCount(0)
  await expect(pill).toBeFocused()
  // From the keyboard it takes focus on Done.
  await page.keyboard.press('Enter')
  await expect(pedalDrawer.getByRole('button', { name: 'Done with Pedal' })).toBeFocused()
})

test('setting the split by a key stops when its drawer closes', async ({ page }) => {
  await page.goto('/#/jam')
  await ready(page)
  await mainPill(page).click()
  await drawer(page).getByRole('button', { name: 'Set by a key' }).click()
  await expect(drawer(page).getByText('Press the lowest key for the main sound.')).toBeVisible()
  await page.keyboard.press('Escape')
  await mainPill(page).click()
  await expect(drawer(page).getByRole('button', { name: 'Set by a key' })).toBeVisible()
  // A key pressed now plays instead of moving the split.
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 52 },
      { kind: 'noteOff', note: 52 },
    ]),
  )
  await expect(drawer(page).getByLabel('Split point')).toHaveValue('55')
})

// The groove's chord can't play before sound does, so Start audio gets its room (review 8.1).
test('the groove chord box gives way to Start audio', async ({ page }) => {
  await page.goto('/#/jam')
  await ready(page)
  await expect(page.locator('.readout').getByRole('button', { name: 'Start audio' })).toBeVisible()
  await expect(page.locator('.groove-chord')).toBeHidden()
  await page.locator('.readout').getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await expect(page.locator('.groove-chord')).toBeAttached()
  await expect(page.locator('.groove-chord')).not.toHaveCSS('display', 'none')
})

// Nothing in the line over the keys moves when Start audio goes (P2-T39): the Pedal pill's left
// edge is the same before and after, and so is the zone pills' row.
for (const size of FIT_SIZES) {
  test(`at ${size.width}×${size.height} the Pedal pill holds its place when Start audio goes`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await page.goto('/#/jam')
    await ready(page)
    const left = () =>
      page.evaluate(() => ({
        pill: document.querySelector('.pedal-button')!.getBoundingClientRect().left,
        zones: document.querySelector('.zone-buttons')!.getBoundingClientRect().left,
      }))
    await expectTextFont(page) // measured in the bundled face, not a fallback that swaps in later
    const before = await left()
    await page.locator('.readout').getByRole('button', { name: 'Start audio' }).click()
    await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
    await expect(page.locator('.groove-chord')).not.toHaveCSS('display', 'none')
    expect(await left()).toEqual(before)
  })
}

// The longest Pedal pill fits Jam's readout beside the groove chord's box and both zone pills, and
// the pedal drawer with its longest blurb fits without scrolling (P2-T38).
for (const size of FIT_SIZES) {
  test(`at ${size.width}×${size.height} the longest Pedal pill and the pedal drawer fit Jam`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await page.goto('/#/jam')
    await ready(page)
    await page.locator('.readout').getByRole('button', { name: 'Start audio' }).click()
    // the groove chord's box shows only once Start audio has gone
    await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
    await expect(page.locator('.zone-buttons .zone-button')).toHaveCount(2) // split is on by default
    await page.locator('.pedal-button').click()
    const pedalDrawer = page.getByRole('region', { name: 'Pedal', exact: true })
    await pedalDrawer.getByLabel('Glide-hold').check()
    await pedalDrawer
      .getByRole('radiogroup', { name: 'Bend amount' })
      .getByLabel('Next scale tone')
      .check()
    await expectTextFont(page)
    expect(await pedalDrawer.evaluate((d) => d.scrollHeight <= d.clientHeight)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(page.locator('.pedal-button')).toContainText('Pedal: Glide-hold')
    const r = await page.locator('.readout').evaluate((r) => ({
      over: r.scrollWidth - r.clientWidth,
      chord: r.querySelector('.groove-chord')!.getBoundingClientRect().width,
    }))
    expect(r.chord, 'the groove chord box shows').toBeGreaterThan(0)
    expect(r.over, 'the readout overflows sideways').toBeLessThanOrEqual(0)
  })
}

// a tab left open across a deploy asks for files that are gone
test('a view whose file doesn’t load says so, and a reload gets it', async ({ page }) => {
  const chunks = /\/assets\/(LearnPanel|ProgressPanel)-[^/]*\.js$/
  await page.route(chunks, (route) => route.abort())
  const line = page.getByTestId('load-failed')
  await page.goto('/#/practice')
  await expect(line).toContainText(
    'The progress charts didn’t load. Check your connection, then reload the page.',
  )
  // the rest of Practice still works
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeVisible()
  await go(page, 'Learn')
  await expect(line).toBeVisible()
  await expect(page.getByTestId('learn')).toHaveCount(0)

  await page.unroute(chunks)
  await line.getByRole('button', { name: 'Reload' }).click()
  await expect(page.getByTestId('learn')).toBeVisible()
  await expect(line).toHaveCount(0)
})

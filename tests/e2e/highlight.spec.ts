import { expect, test, type Page } from '@playwright/test'
import { pedalDrawer } from './sound.ts'

// Jam-mode highlighting (P1-T4). The tier of each key is unit-tested (src/music/highlight.ts);
// here: the canvas draws what the controls choose in every look, and follows the chord while a
// groove plays.
// `lit` is false when a key's pixel is the unheld fill for its tier (dimmed for "other"), so
// it also proves the canvas redrew for the tier shown. Browsers are muted.

type Tier = 'chord' | 'scale' | 'other' | null
interface DevApi {
  pianoKey(note: number): { x: number; y: number; lit: boolean; tier: Tier; tag: number[] } | null
  groove: { ticks(): number | null }
  audio: { bendScale(): number[] | null }
  inject(
    events: ({ kind: 'noteOn' | 'noteOff'; note: number } | { kind: 'pedal'; down: boolean })[],
  ): Promise<void>
}
type DevWindow = Window & { __keyflow?: DevApi }

const D = 62
const E = 64
const F = 65
const G = 67
const B_FLAT = 70
const B = 71
const PPQ = 192

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const key = (page: Page, note: number) =>
  page.evaluate((n) => (window as DevWindow).__keyflow!.pianoKey(n)!, note)
const card = (page: Page) => page.getByTestId('groove')
// Scale, Help on the keys, Loop and Count-in sit behind Groove options (P2-T17). Opened without a
// pointer: a click on the page would start sound (attachAudioUnlock); a later press elsewhere closes it.
const options = (page: Page) =>
  page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))
const LOOKS = ['Tags', 'Spotlight']
// "Help on the keys" (P2-T12) sets the training-wheels level and the look in one menu.
async function help(page: Page, label: string) {
  await options(page)
  await card(page).getByRole('combobox', { name: 'Help on the keys' }).selectOption({ label })
}
const lookIs = (page: Page, look: string) => help(page, `${look} with names`)
const WHEELS: Record<string, (look: string) => string> = {
  Names: (look) => `${look} with names`,
  'No names': (look) => look,
  'Chord tones': () => 'Chord tones only',
  Off: () => 'Off',
}
const wheels = (page: Page, level: string, look = 'Tags') => help(page, WHEELS[level]!(look))

/**
 * The canvas keyboard's pixels as a hash, to compare two drawings. Read with getImageData, not
 * toDataURL: on CI's Chromium a toDataURL right after a redraw kept returning the previous drawing
 * (5 s of polling, then the right one), while getImageData always saw the new one.
 */
const image = (page: Page) =>
  page.evaluate(() => {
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

/** Waits until the key shows `tier`, drawn (not lit by a stale fill). */
const shows = (page: Page, note: number, tier: Tier) =>
  expect.poll(() => key(page, note)).toMatchObject({ tier, lit: false })

// Both looks (P1-T4b) draw each level, and follow the chord while a groove plays.
for (const look of LOOKS) {
  test(`${look}: stopped, the keyboard shows the groove's first chord at every training-wheels level`, async ({
    page,
  }) => {
    await open(page)
    await lookIs(page, look)
    // The vamp opens in D minor on i7 (Dm7: D F A C) with minor pentatonic (D F G A C).
    await shows(page, D, 'chord')
    await shows(page, G, 'scale')
    await shows(page, E, 'other')
    const withNames = await image(page)

    // Names and No names differ only in the note names, so the drawings must differ.
    await wheels(page, 'No names', look)
    await shows(page, E, 'other')
    await expect.poll(() => image(page)).not.toBe(withNames)
    await wheels(page, 'Chord tones', look)
    await shows(page, D, 'chord')
    await shows(page, G, null)
    await shows(page, E, null)
    await wheels(page, 'Off', look)
    await shows(page, D, null)
    await wheels(page, 'Names', look)
    await shows(page, E, 'other')
    await expect.poll(() => image(page)).toBe(withNames)
  })

  test(`${look}: the scale menu offers only the groove’s scales and resets with the groove; the key moves the chord`, async ({
    page,
  }) => {
    await open(page)
    await lookIs(page, look)
    const scale = card(page).getByRole('combobox', { name: 'Scale' })
    await expect(scale.locator('option')).toHaveText(['Minor pentatonic', 'Dorian', 'Blues'])
    await scale.selectOption({ label: 'Dorian' })
    await shows(page, E, 'scale') // Dorian adds E and B

    await card(page)
      .getByRole('combobox', { name: 'Groove' })
      .selectOption({ label: 'Soul groove' })
    await expect(scale).toHaveValue('major pentatonic')
    await expect(scale.locator('option')).toHaveText(['Major pentatonic', 'Major'])
    // Soul groove: E♭ major, Imaj7 = E♭maj7 (E♭ G B♭ D); E is outside it and the scale.
    await shows(page, D, 'chord')
    await shows(page, E, 'other')

    await card(page).getByRole('combobox', { name: /^Key/ }).selectOption({ label: 'F major' })
    // Fmaj7: F A C E.
    await shows(page, F, 'chord')
    await shows(page, E, 'chord')
  })

  test(`${look}: while a groove plays, the next chord shows before it sounds`, async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Start audio' }).click()
    await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
    await lookIs(page, look) // after Start audio: the first click anywhere turns sound on
    await options(page)
    await card(page).getByLabel('Count-in', { exact: true }).uncheck()
    await card(page).getByRole('button', { name: 'Play' }).click()

    // B is outside i7 (Dm7) and minor pentatonic, and the third of IV7 (G7), which starts at
    // beat 8. Watch every frame for the first one where B is drawn as a chord tone.
    const at = await page.evaluate(
      () =>
        new Promise<number | null>((resolve) => {
          const api = (window as DevWindow).__keyflow!
          const check = () => {
            const k = api.pianoKey(71)!
            const ticks = api.groove.ticks()
            if (k.tier === 'chord' && !k.lit) resolve(ticks)
            else requestAnimationFrame(check)
          }
          check()
        }),
    )
    expect(at).not.toBeNull()
    // rounded: the clock's float read 1439.9999999999995 for 1440 in CI (2026-12-23)
    expect(Math.round(at!)).toBeGreaterThanOrEqual(8 * PPQ - PPQ / 2)
    expect(at!).toBeLessThan(8 * PPQ)
    await shows(page, B, 'chord')

    await card(page).getByRole('button', { name: 'Stop' }).click()
    // Stopped: back to the first chord.
    await shows(page, B, 'other')
  })
}

// P10-T6: on a groove whose changes move, the scale tier and the bend's "Next scale tone" follow
// each chord, at its change (a bend held keeps its scale until it's back), until one is picked.
test('on Minor walk the scale follows each chord, and the bend’s with it, until one is picked', async ({
  page,
}) => {
  await open(page)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  // the funk groove keeps its one scale, so no "?" beside Scale (P10-T10)
  await expect(card(page).getByRole('button', { name: 'About Scale' })).toHaveCount(0)
  await card(page).getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Minor walk' })
  await options(page)
  const scale = card(page).getByRole('combobox', { name: 'Scale' })
  await expect(scale.locator('option')).toHaveText([
    'Each chord’s scale',
    'Minor pentatonic',
    'Dorian',
    'Blues',
  ])
  // P10-T10: a "?" beside Scale says what Each chord's scale does
  await expect(card(page).getByRole('button', { name: 'About Scale' })).toHaveAccessibleDescription(
    'With Each chord’s scale picked, the keys’ scale changes with each chord, as the Groove line names it.',
  )
  // Stopped on Dø7 (D F A♭ C) in C minor: C natural minor, so B♭ is a scale tone and B♮ isn't.
  await shows(page, B_FLAT, 'scale')
  await shows(page, B, 'other')
  await (
    await pedalDrawer(page)
  )
    .getByRole('radiogroup', { name: 'Pedal', exact: true })
    .getByLabel(/Bend/)
    .check() // Next scale tone, the default amount
  await options(page) // the drawer closed it
  await card(page).getByLabel('Count-in', { exact: true }).uncheck()
  await card(page).getByRole('button', { name: 'Play' }).click()

  /** The tiers of B♭ and B♮ and the bend's scale, read mid-bar (clear of the keys' half-beat
   *  preview) in each of the groove bars asked for. */
  const read = (bars: number[]) =>
    page.evaluate(
      (bars) =>
        new Promise<Record<number, unknown>>((resolve) => {
          const api = (window as DevWindow).__keyflow!
          const seen: Record<number, unknown> = {}
          const check = () => {
            const t = api.groove.ticks()
            const bar = t === null ? -1 : Math.floor(t / 768)
            const into = t === null ? 0 : t % 768
            if (bars.includes(bar) && !(bar in seen) && into > 192 && into < 576)
              seen[bar] = [api.pianoKey(70)!.tier, api.pianoKey(71)!.tier, api.audio.bendScale()]
            if (bars.every((b) => b in seen)) resolve(seen)
            else requestAnimationFrame(check)
          }
          check()
        }),
      bars,
    )
  expect(await read([1, 2])).toEqual({
    // G7♭9: phrygian dominant (G A♭ B C D E♭ F), so B♭ is out and B♮ the chord's 3rd
    1: ['other', 'chord', [7, 8, 11, 0, 2, 3, 5]],
    // Cm7 (B♭ its 7th) over C natural minor again: B♮ is out
    2: ['chord', 'other', [0, 2, 3, 5, 7, 8, 10]],
  })

  // Bent up under Cm7 and held into the next pass's G7♭9: the bend keeps C natural minor, and
  // takes phrygian dominant as it comes back.
  const inject = (events: Parameters<DevApi['inject']>[0]) =>
    page.evaluate(async (e) => {
      const api = (window as DevWindow).__keyflow!
      await api.inject(e)
      return api.audio.bendScale()
    }, events)
  await inject([
    { kind: 'noteOn', note: 72 },
    { kind: 'pedal', down: true },
  ])
  expect(await read([5])).toEqual({ 5: ['other', 'chord', [0, 2, 3, 5, 7, 8, 10]] })
  expect(
    await inject([
      { kind: 'pedal', down: false },
      { kind: 'noteOff', note: 72 },
    ]),
  ).toEqual([7, 8, 11, 0, 2, 3, 5])

  await options(page) // Play closed it
  await scale.selectOption({ label: 'Minor pentatonic' })
  // the next Cm7 keeps the one scale picked
  expect(await read([6])).toEqual({ 6: ['chord', 'other', [0, 3, 5, 7, 10]] })
  await card(page).getByRole('button', { name: 'Stop' }).click()
})

test('the computer-key letters can be hidden, and only they leave the drawing', async ({
  page,
}) => {
  await open(page)
  // Sound on first: the first click anywhere starts it, and the page around the keys settles.
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await wheels(page, 'Off')
  await shows(page, E, null) // E was dimmed: now redrawn without highlighting
  await page.getByRole('link', { name: 'Setup', exact: true }).click() // the letters are a setting
  const toggle = page.getByLabel('Computer-key letters without a keyboard')
  // Two drawings in a row that match: nothing else is still changing the canvas.
  let withLetters = ''
  await expect.poll(async () => withLetters === (withLetters = await image(page))).toBe(true)
  await toggle.uncheck()
  await expect.poll(() => image(page)).not.toBe(withLetters)
  await toggle.check()
  await expect.poll(() => image(page)).toBe(withLetters)
})

/**
 * Headless browsers refuse Web MIDI, so this stands in for it before the app's scripts run: one
 * keyboard, granted, and `window.unplugKeyboard()` to take it away. (setup.spec.ts has the
 * same stand-in without the unplug.)
 */
async function fakeKeyboard(page: Page) {
  await page.addInitScript(() => {
    const input = {
      id: 'fake-1',
      name: 'Digital Keyboard-1',
      manufacturer: null,
      state: 'connected',
      onmidimessage: null,
      open: () => Promise.resolve(),
    }
    const access = {
      inputs: new Map([[input.id, input]]),
      onstatechange: null as ((e: unknown) => void) | null,
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: () => Promise.resolve(access) })
    const query = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = ((d: PermissionDescriptor) =>
      d.name === ('midi' as PermissionName)
        ? Promise.resolve({ state: 'granted' })
        : query(d)) as typeof navigator.permissions.query
    Object.assign(window, {
      unplugKeyboard() {
        input.state = 'disconnected'
        access.inputs.delete(input.id)
        access.onstatechange?.({})
      },
    })
  })
}

test('the computer-key letters show only while no MIDI keyboard is connected (D6)', async ({
  page,
}) => {
  await fakeKeyboard(page)
  await page.goto('/#/setup')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const toggle = page.getByLabel('Computer-key letters without a keyboard')
  await expect(toggle).toBeChecked() // the setting is on; the keyboard hides them
  await expect(page.getByRole('heading', { name: 'Keyboard connected' })).toBeVisible()
  let connected = ''
  await expect.poll(async () => connected === (connected = await image(page))).toBe(true)
  // Unplugged: the letters come back, at once.
  await page.evaluate(() => (window as unknown as { unplugKeyboard(): void }).unplugKeyboard())
  await expect.poll(() => image(page)).not.toBe(connected)
  // Turned off, the drawing is the one the connected keyboard had: only the letters differed.
  await toggle.uncheck()
  await expect.poll(() => image(page)).toBe(connected)
})

// P4-T7: each chord tone's tag wears its degree's colour, from the theme's tokens.
test('chord tones’ tags are coloured by degree', async ({ page }) => {
  await open(page)
  await wheels(page, 'No names')
  const tokens = () =>
    page.evaluate(() => {
      const s = getComputedStyle(document.documentElement)
      return Object.fromEntries(
        ['r', '3', '5', '7', '9', 'ext'].map((d) => {
          const hex = s.getPropertyValue(`--deg-${d}`).trim()
          return [d, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))]
        }),
      )
    })
  // One read of every key, so a redraw (or a canvas resize clearing it) can't land between keys.
  const tags = () =>
    page.evaluate(() => {
      const api = (window as DevWindow).__keyflow!
      const out: number[][] = []
      for (let n = 48; n < 72; n++) {
        const k = api.pianoKey(n)!
        if (k.tier === 'chord') out.push(k.tag)
      }
      return out
    })
  const neon = await tokens()
  // polled as a whole: the keys redraw in the frame after the help level changes
  await expect
    .poll(async () => {
      const seen = await tags()
      const colours = Object.values(neon).map(String)
      return (
        seen.length >= 6 && // two octaves of a chord
        seen.every((t) => colours.includes(String(t))) &&
        seen.some((t) => String(t) === String(neon.r)) && // the root
        new Set(seen.map(String)).size >= 3 // R, 3 and 5 at least
      )
    })
    .toBe(true)
  await expect(card(page).locator('.degree-key [data-degree]')).toHaveCount(6)
})

// P12-T7: a chord tone you play shows its degree (1, ♭3) by its name for a bar, as feedback after
// the try; one you haven't played, or a note outside the chord, shows none.
test('a played chord tone shows its degree for a bar; an unplayed one does not', async ({
  page,
}) => {
  await open(page)
  const canvas = page.locator('canvas.piano-canvas')
  await expect(canvas).toHaveAttribute('data-played', '')
  // stopped, the vamp shows its first chord, Dm7: D is its root, F its 3rd, E no chord tone
  await page.evaluate(
    ([d, f, e]) =>
      (window as DevWindow).__keyflow!.inject(
        [d, f, e].flatMap((note) => [
          { kind: 'noteOn' as const, note },
          { kind: 'noteOff' as const, note },
        ]),
      ),
    [D, F, E],
  )
  await expect(canvas).toHaveAttribute('data-played', `${D}:1 ${F}:♭3`)
  // A, the 5th, wasn't played: no numeral; and after a bar they go
  await expect(canvas).toHaveAttribute('data-played', '', { timeout: 10_000 })
})

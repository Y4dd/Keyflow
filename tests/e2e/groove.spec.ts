import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, expectViewFits, FIT_SIZES } from './fit.ts'
import { formBars } from '../../src/grooves/groove.ts'
import { GROOVES } from '../../src/grooves/library.ts'

// The groove player (P1-T2). Its event list is unit-tested as data (src/grooves/schedule.test.ts);
// here: the transport runs and counts in, the controls reach it while it plays, and no groove
// note is left sounding by Stop, a key change or the end of a pass. Browsers are muted.

interface DevApi {
  groove: { ticks(): number | null; heldCount(): number; kit(): string | null }
  render(spec: unknown): Promise<{ windows: { rmsDb: number; hf: number }[] }>
  renderGroove(spec: {
    groove: string
    bars: number
    from?: number
    kit?: string
    with?: Record<string, unknown>
    onsetWindows?: [number, number][]
    channels?: number
    mixer?: unknown
    bandMix?: string
  }): Promise<{ peak: number; dropouts: number; onsets: (number | null)[]; sidesRmsDb: number[] }>
}
type DevWindow = Window & { __keyflow?: DevApi }

const BAR = 4 * 192

async function open(page: Page) {
  await page.goto('/#/jam')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const ticks = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.groove.ticks())
const held = (page: Page) =>
  page.evaluate(() => (window as DevWindow).__keyflow!.groove.heldCount())
const card = (page: Page) => page.getByTestId('groove')
// Scale, Help on the keys, Loop and Count-in sit behind Groove options (P2-T17). Opened without a
// pointer: a click on the page would start sound (attachAudioUnlock); a later press elsewhere closes it.
const options = (page: Page) =>
  page.locator('.groove-options').evaluate((d) => ((d as HTMLDetailsElement).open = true))

async function startSound(page: Page) {
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
}

test('plays after a count-in, follows key and tempo changes, and Stop leaves nothing sounding', async ({
  page,
}) => {
  await open(page)
  const play = card(page).getByRole('button', { name: 'Play' })
  await expect(play).toBeDisabled()
  await expect(page.getByTestId('jam-line')).toHaveText(/^Start audio to solo in/)
  await startSound(page)

  await play.click()
  const stop = card(page).getByRole('button', { name: 'Stop' })
  await expect(stop).toHaveAttribute('data-on', 'true')
  // The count-in bar is groove bar −1; the groove proper starts at tick 0.
  const first = await ticks(page)
  expect(first).not.toBeNull()
  expect(first!).toBeLessThan(0)
  expect(first!).toBeGreaterThanOrEqual(-BAR)
  await expect.poll(() => ticks(page), { timeout: 5000 }).toBeGreaterThan(BAR / 2)

  // Bass and chords sound once the groove is going (the vamp's bass starts on beat 1).
  await expect.poll(() => held(page), { timeout: 5000 }).toBeGreaterThan(0)

  // Key and tempo change while it plays; it keeps running.
  await card(page).getByRole('combobox', { name: /^Key/ }).selectOption({ label: 'F minor' })
  await card(page).getByLabel('Tempo').fill('140')
  await expect(card(page).getByText('140 BPM')).toBeVisible()
  const before = (await ticks(page))!
  await expect.poll(() => ticks(page)).toBeGreaterThan(before + BAR / 4)

  await stop.click()
  await expect(card(page).getByRole('button', { name: 'Play' })).toHaveAttribute('data-on', 'false')
  expect(await ticks(page)).toBeNull()
  expect(await held(page)).toBe(0)
  // Nothing scheduled before the stop starts a note afterwards.
  await page.waitForTimeout(300)
  expect(await held(page)).toBe(0)

  // Play right after Stop starts cleanly from the top again.
  await card(page).getByRole('button', { name: 'Play' }).click()
  await card(page).getByRole('button', { name: 'Stop' }).click()
  await card(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => ticks(page), { timeout: 5000 }).toBeGreaterThan(0)
  await card(page).getByRole('button', { name: 'Stop' }).click()
  expect(await held(page)).toBe(0)
})

test('with Loop off it plays its bars once and stops by itself', async ({ page }) => {
  await open(page)
  await startSound(page)
  await options(page)
  await card(page).getByLabel('Loop', { exact: true }).uncheck()
  await card(page).getByLabel('Count-in', { exact: true }).uncheck()
  await card(page).getByLabel('Tempo').fill('140') // 4 bars ≈ 6.9 s
  await card(page).getByRole('button', { name: 'Play' }).click()
  expect((await ticks(page))!).toBeGreaterThanOrEqual(0)
  await expect(card(page).getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 12_000 })
  expect(await ticks(page)).toBeNull()
  expect(await held(page)).toBe(0)
})

// A membrane or metal drum hit and an FM keys note each start new oscillators, driven by signals that
// run for good. Left connected to the ended ones, those cost Firefox more audio time with every
// hit, until the audio clock fell behind real time (src/audio/tone/oscillatorLeak.ts).
test('a playing groove lets go of its ended oscillators', async ({ page }) => {
  type Counted = Window & { driven: number }
  await page.addInitScript(() => {
    const w = window as unknown as Counted
    w.driven = 0 // connections into params now
    const { connect, disconnect } = AudioNode.prototype
    AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
      if (to[0] instanceof AudioParam) w.driven++
      return Reflect.apply(connect, this, to)
    } as typeof connect
    AudioNode.prototype.disconnect = function (this: AudioNode, ...from: unknown[]) {
      if (from[0] instanceof AudioParam) w.driven--
      return Reflect.apply(disconnect, this, from)
    } as typeof disconnect
  })
  const driven = () => page.evaluate(() => (window as unknown as Counted).driven)
  await open(page)
  await startSound(page)
  await card(page).getByLabel('Tempo').fill('140')
  await card(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => ticks(page), { timeout: 15_000 }).toBeGreaterThan(BAR)
  const early = await driven()
  expect(early).toBeGreaterThan(0)
  await expect.poll(() => ticks(page), { timeout: 20_000 }).toBeGreaterThan(5 * BAR)
  // four bars leaked about 1500; what's sounding at the moment differs by a few dozen
  expect(Math.abs((await driven()) - early)).toBeLessThan(150)
})

// The jargon side job: Loop and Count-in each have a "?", saying first why a scored run holds them.
test('Loop and Count-in say what they do, and why a scored run holds them', async ({ page }) => {
  await open(page)
  await options(page)
  const loop = card(page).getByRole('button', { name: 'About Loop' })
  const countIn = card(page).getByRole('button', { name: 'About Count-in' })
  await expect(loop).toHaveAccessibleDescription(/^On, the groove repeats until you stop it/)
  await expect(countIn).toHaveAccessibleDescription(
    'A bar of four clicks before the groove starts.',
  )
  await page.goto('/#/comp')
  await page.getByRole('combobox', { name: 'Chords' }).selectOption({ label: 'Dorian funk vamp' })
  await options(page)
  await expect(card(page).getByLabel('Loop', { exact: true })).toBeDisabled()
  await expect(loop).toHaveAccessibleDescription(/^A run plays once, counted in. On,/)
  await expect(countIn).toHaveAccessibleDescription(/^A run plays once, counted in. A bar/)
})

// P2-T29: Enter takes Jam's yellow step (D1), and while the groove plays the readout names its
// chord and the next, written once per chord change (D2).
// P8-T5: the readout's fixed box holds the longest pair the grooves play, numerals and all, in a
// key spelled with sharps too.
test('the groove chord box holds the longest chord pair with its numerals', async ({ page }) => {
  await open(page)
  await expectTextFont(page)
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const over = await page.locator('.groove-chord').evaluate((p) => {
      const set = (id: string, t: string) =>
        (p.querySelector(`[data-testid="${id}"]`)!.textContent = t)
      const ids = ['groove-chord', 'groove-chord-rn', 'groove-chord-next', 'groove-chord-next-rn']
      const pairs = [
        ['D♭maj7', '♭VImaj7', 'E♭9', '♭VII9'], // Neo-soul drift in F minor
        ['C♯maj7', '♭VImaj7', 'D♯9', '♭VII9'], // the same in A♯ minor, spelled with sharps
        ['G♭maj7', 'IVmaj7', 'Fm7', 'iii7'], // Slow jam in D♭
      ]
      return pairs.map((pair) => {
        pair.forEach((t, i) => set(ids[i]!, t))
        const r = document.createRange()
        r.selectNodeContents(p)
        return Math.ceil(r.getBoundingClientRect().width) - p.clientWidth
      })
    })
    expect(
      Math.max(...over),
      `the groove chord box overflows at ${size.width}`,
    ).toBeLessThanOrEqual(0)
  }
})

test('Enter plays and stops, and the readout names the groove chord once per chord', async ({
  page,
}) => {
  await open(page)
  const play = card(page).locator('.transport-play')
  const chord = page.locator('.groove-chord')
  // With sound off the press only starts sound; Play is then the yellow step.
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await expect(play).toHaveAttribute('data-on', 'false')
  await expect(play).toHaveClass(/primary/)
  await expect(chord.locator('.groove-chord-label')).toBeHidden()

  // The soul groove changes chord every bar; at its top tempo a bar is about 2.2 s.
  await card(page).getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Soul groove' })
  await card(page).getByLabel('Tempo').fill('109')
  await chord.evaluate((el) => {
    const w = window as Window & { chords?: string[] }
    w.chords = []
    new MutationObserver(() => {
      const text = (id: string) => el.querySelector(`[data-testid="${id}"]`)!.textContent
      const chords = [
        'groove-chord',
        'groove-chord-rn',
        'groove-chord-next',
        'groove-chord-next-rn',
      ]
      w.chords!.push(chords.map(text).join(' '))
    }).observe(el, { subtree: true, childList: true, characterData: true })
  })
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'true')
  await expect(play).not.toHaveClass(/primary/)
  await expect(chord.locator('.groove-chord-label')).toBeVisible()
  // Each chord is written once (both names and their numerals in one frame, P8-T5), in order,
  // wrapping round.
  const log = () =>
    page.evaluate(() =>
      (window as Window & { chords?: string[] }).chords!.filter((c) => c.trim() !== ''),
    )
  await expect.poll(async () => (await log()).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3)
  const seen = await log()
  const order = ['E♭maj7 Imaj7 Cm7 vi7', 'Cm7 vi7 Fm7 ii7', 'Fm7 ii7 B♭7 V7', 'B♭7 V7 E♭maj7 Imaj7']
  const first = order.indexOf(seen[0]!)
  expect(first).toBe(0)
  expect(seen).toEqual(seen.map((_, i) => order[(first + i) % 4]))

  await page.keyboard.press('Enter')
  await expect(play).toHaveAttribute('data-on', 'false')
  await expect(chord.locator('.groove-chord-label')).toBeHidden()
  await expect(page.getByTestId('groove-chord')).toHaveText('')
  await expect(page.getByTestId('groove-chord-rn')).toHaveText('')
  expect(await held(page)).toBe(0)
})

// Offline renders: the synced wobble runs at the tempo's 8ths or 16ths. Rendered through the
// same voice with the same start, a synced LFO and a free one at the same rate match window
// for window; another rate doesn't.
test('Wobble sync ties the wobble rate to the tempo', async ({ page }) => {
  await open(page)
  const windows: [number, number][] = Array.from({ length: 12 }, (_, i) => [
    0.2 + i * 0.07,
    0.25 + i * 0.07,
  ])
  const hf = (knobs: Record<string, number>, bpm: number, lfoRestartAt?: number) =>
    page
      .evaluate((spec) => (window as DevWindow).__keyflow!.render(spec), {
        preset: 'wobble-bass',
        knobs,
        bpm,
        lfoRestartAt,
        notes: [{ note: 36, velocity: 1, on: 0.05, off: 1.2 }],
        duration: 1.3,
        master: false,
        windows,
      })
      .then((r) => r.windows.map((w) => w.hf))

  const free4 = await hf({ lfoSync: 0, lfoRate: 4 }, 120)
  const eighthsAt120 = await hf({ lfoSync: 1 }, 120) // 2 a beat at 2 beats/s: 4 Hz
  const sixteenthsAt60 = await hf({ lfoSync: 2 }, 60) // 4 a beat at 1 beat/s: 4 Hz
  const sixteenthsAt120 = await hf({ lfoSync: 2 }, 120) // 8 Hz
  const gap = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i]!)))
  const spread = Math.max(...free4) - Math.min(...free4)
  expect(spread).toBeGreaterThan(0.01) // the wobble is there to compare
  expect(gap(free4, eighthsAt120)).toBeLessThan(spread / 10)
  expect(gap(free4, sixteenthsAt60)).toBeLessThan(spread / 10)
  expect(gap(free4, sixteenthsAt120)).toBeGreaterThan(spread / 4)

  // A groove start restarts the cycle: half a cycle (0.125 s at 4 Hz) off the free-running
  // phase, and the same phase whichever cycle it restarts on. Windows from 0.7 s are after both.
  const late = (w: number[]) => w.slice(8)
  const restartA = await hf({ lfoSync: 1 }, 120, 0.425)
  const restartB = await hf({ lfoSync: 1 }, 120, 0.675)
  expect(gap(late(restartA), late(restartB))).toBeLessThan(spread / 10)
  expect(gap(late(restartA), late(eighthsAt120))).toBeGreaterThan(spread / 4)
})

// P1-T3: each shipped groove plays from the menu at its own key and tempo, and switching while
// one plays restarts cleanly with nothing left sounding afterwards.
test('every groove in the menu plays at its own key and tempo', async ({ page }) => {
  await open(page)
  await startSound(page)
  await options(page)
  await card(page).getByLabel('Count-in', { exact: true }).uncheck()
  await card(page).getByRole('button', { name: 'Play' }).click()
  const menu = card(page).getByRole('combobox', { name: 'Groove' })
  for (const [name, key, bpm] of [
    ['Soul groove', 'E♭ major', 84],
    ['Slow jam', 'D♭ major', 70],
    ['Neo-soul drift', 'F minor', 80],
    ['Electro-funk vamp', 'D minor', 108],
  ] as const) {
    await expect.poll(() => ticks(page), { timeout: 8000 }).toBeGreaterThan(BAR)
    await menu.selectOption({ label: name })
    await expect.poll(() => ticks(page)).toBeLessThan(BAR / 2)
    await expect(menu.locator('option:checked')).toHaveText(name)
    await expect(
      card(page).getByRole('combobox', { name: /^Key/ }).locator('option:checked'),
    ).toHaveText(key)
    await expect(card(page).getByText(`${bpm} BPM`)).toBeVisible()
    // Restarted from the top, and its bass and chords sound.
    await expect.poll(() => ticks(page), { timeout: 5000 }).toBeGreaterThan(BAR / 4)
    await expect.poll(() => held(page), { timeout: 5000 }).toBeGreaterThan(0)
  }
  await card(page).getByRole('button', { name: 'Stop' }).click()
  expect(await held(page)).toBe(0)
  await page.waitForTimeout(300)
  expect(await held(page)).toBe(0)
})

// P1-T3b: every groove with its Round Bass stays in the master's linear range (the safety clip bends
// above 0.9), so nothing in it is heard through clipping. Offline renders of each arrangement's halves.
// And no dropouts: Firefox's limiter kept cutting 6 ms of silence into every groove (heard as
// ticks in time) until its input channel count was fixed (src/audio/tone/master.ts). Both sides,
// in the default band mix (P12-T6: its spread makes them differ).
for (const g of GROOVES)
  test(`${g.name} renders clear of the safety clip, with no dropouts`, async ({ page }) => {
    test.setTimeout(120_000) // the machine kit's FM hats (P7-T5) about double a groove's render
    await open(page)
    for (let from = 0; from < formBars(g); from += g.bars) {
      const { peak, dropouts } = await page.evaluate(
        (spec) => (window as DevWindow).__keyflow!.renderGroove(spec),
        { groove: g.id, bars: g.bars, from, channels: 2 },
      )
      const bars = `bars ${from + 1} to ${from + g.bars}`
      test.info().annotations.push({ type: `${bars} peak`, description: peak.toFixed(3) })
      expect(peak, bars).toBeGreaterThan(0.1)
      expect(peak, bars).toBeLessThan(0.9)
      expect(dropouts, bars).toBe(0)
    }
  })

// P10-T2: with swung 8ths the "and" of each beat lands on the beat's last triplet, two thirds of the
// way through it, where swung 16ths leave it halfway. A rim alone at 120 BPM, offline: one render
// on the beats finds where each starts, another on the "and"s measures how far after it lands.
test('swung 8ths land the "and" on the triplet grid in an offline render', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  const beat = 0.5
  const render = (rim: number[], swingUnit: 8 | 16, onsetWindows: [number, number][]) =>
    page.evaluate((spec) => (window as DevWindow).__keyflow!.renderGroove(spec), {
      groove: 'electro-funk-vamp',
      bars: 2,
      with: {
        tempo: 120,
        swing: 1,
        swingUnit,
        drums: { rim },
        bass: { steps: 16, register: 36, notes: [] },
        chords: { steps: 16, voicing: [0], register: 55, hits: [] },
      },
      onsetWindows,
    })
  // from beat 2: an offline render drops the hit at time 0
  const beats = Array.from({ length: 7 }, (_, k): [number, number] => [
    (k + 1) * beat,
    (k + 2) * beat,
  ])
  const { onsets: on } = await render([1, 0, 0, 0], 8, beats)
  expect(on.every((t) => t !== null)).toBe(true)
  const after = on.map((t): [number, number] => [t! + 0.05, t! + beat - 0.02])
  for (const [unit, at] of [
    [8, (2 / 3) * beat],
    [16, beat / 2],
  ] as const) {
    const { onsets: and } = await render([0, 0, 1, 0], unit, after)
    and.forEach((t, k) => expect(t! - on[k]!, `${unit}ths, beat ${k + 2}`).toBeCloseTo(at, 2))
  }
})

// P7-T5: each kit plays a groove clear of the safety clip; Groove options picks the kit while it
// plays, and picking another groove goes back to that groove's own.
test('every kit renders clear of the clip, and Drums picks one while it plays', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await open(page)
  for (const kit of ['funk', 'machine', 'soul']) {
    const { peak, dropouts } = await page.evaluate(
      (spec) => (window as DevWindow).__keyflow!.renderGroove(spec),
      { groove: 'electro-funk-vamp', bars: 2, kit },
    )
    expect(peak, kit).toBeGreaterThan(0.1)
    expect(peak, kit).toBeLessThan(0.9)
    expect(dropouts, kit).toBe(0)
  }
  await startSound(page)
  await options(page)
  const drums = card(page).getByRole('combobox', { name: 'Drums' })
  await expect(drums).toHaveValue('')
  await expect(drums.locator('option').first()).toHaveText('Groove’s own (Electro machine)')
  const kit = () => page.evaluate(() => (window as DevWindow).__keyflow!.groove.kit())
  await card(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => ticks(page), { timeout: 5000 }).toBeGreaterThan(0)
  expect(await kit()).toBe('machine')
  await options(page) // the press on Play closed them
  await drums.selectOption({ label: 'Live soul' })
  // it switches while playing, and plays on
  expect(await kit()).toBe('soul')
  const at = (await ticks(page))!
  await expect.poll(() => ticks(page), { timeout: 5000 }).toBeGreaterThan(at + BAR / 4)
  await card(page).getByRole('combobox', { name: 'Groove' }).selectOption({ label: 'Soul groove' })
  await options(page)
  await expect(drums).toHaveValue('')
  await expect(drums.locator('option').first()).toHaveText('Groove’s own (Tight funk)')
  await expect.poll(kit).toBe('funk')
  await card(page).getByRole('button', { name: 'Stop' }).click()
  await expect.poll(() => held(page)).toBe(0)
})

// P2-T17: the transport keeps one row at 1280 px, idle, playing and recording, and Takes or Mix
// shows its first row with no scroll; the set-once Groove options close on Escape.
const oneRow = (page: Page) =>
  card(page).evaluate(
    (t) =>
      t.getBoundingClientRect().height <=
      Math.max(...[...t.children].map((c) => c.getBoundingClientRect().height)) + 1,
  )
for (const [width, height] of [
  [1280, 720],
  [1536, 730],
] as const) {
  test(`at ${width}×${height} the transport is one row and Takes and Mix need no scroll`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    expect(await oneRow(page)).toBe(true)
    await startSound(page)
    await card(page).getByRole('button', { name: 'Play' }).click()
    expect(await oneRow(page)).toBe(true)
    await card(page).getByRole('button', { name: 'Record', exact: true }).click()
    await expect(card(page).getByRole('button', { name: 'Save take' })).toBeVisible()
    expect(await oneRow(page)).toBe(true)
    await card(page).getByRole('button', { name: 'Save take' }).click()

    const view = page.locator('main.view')
    await expect(page.getByTestId('takes').getByText(/^No takes yet/)).toBeInViewport({ ratio: 1 })
    await expectViewFits(page, 'with no takes')
    // P2-T25: Jam's line is the top bar's middle, and the chips keep their place between panels.
    await expect(page.locator('.topbar').getByTestId('jam-line')).toBeVisible()
    // Right edge and top: the checked chip's bolder label changes the width by a fraction.
    const chips = () =>
      page.locator('.jam-chips').evaluate((c) => {
        const r = c.getBoundingClientRect()
        return [Math.round(r.right), Math.round(r.top)]
      })
    const atTakes = await chips()
    await page.getByRole('radio', { name: 'Mix', exact: true }).check()
    expect(await chips()).toEqual(atTakes)
    await expect(page.getByTestId('mix').getByRole('slider').first()).toBeInViewport({ ratio: 1 })
    expect(await view.evaluate((v) => v.scrollTop)).toBe(0)
    await expectViewFits(page, 'with Mix')

    const options = card(page).locator('.groove-options')
    await options.getByText('Groove options').click()
    await expect(options.getByRole('combobox', { name: 'Scale' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(options).not.toHaveAttribute('open')
    // A sound drawer opened from the keyboard (no press outside) still takes their place.
    await options.getByText('Groove options').click()
    await page.getByRole('button', { name: /^Main:/ }).press('Enter')
    await expect(page.getByRole('region', { name: 'Main sound' })).toBeVisible()
    await expect(options).not.toHaveAttribute('open')
  })
}

// P12-T9: a Today block's dark keys add Show the keys to the transport, which still keeps one row
for (const [width, height] of [
  [1280, 720],
  [1536, 730],
] as const) {
  test(`at ${width}×${height} a Today block's transport, with Show the keys, is one row`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    await page.evaluate(
      () =>
        void (
          window as unknown as { __keyflow: { apply(o: unknown): Promise<string> } }
        ).__keyflow.apply({
          route: 'jam',
          grooveId: 'electro-funk-vamp',
          tonic: 2,
          scale: 'minor pentatonic',
          exercise: 'three',
          lick: null,
        }),
    )
    const peek = card(page).getByRole('button', { name: 'Show the keys' })
    await expect(peek).toBeVisible()
    expect(await oneRow(page)).toBe(true)
    await startSound(page)
    await card(page).getByRole('button', { name: 'Record', exact: true }).click()
    await expect(card(page).getByRole('button', { name: 'Save take' })).toBeVisible()
    await peek.click()
    expect(await oneRow(page)).toBe(true)
    await card(page).getByRole('button', { name: 'Save take' }).click()
  })
}

// P12-T6: the band mix reaches the buses: Today's leaves a jazz backing's chords centred, Warm room
// spreads them right. shortcut: goes with the band mixes not picked (check the pick's spread).
test('a band mix spreads the chords, and Today’s leaves them centred', async ({ page }) => {
  await open(page)
  const on = { db: 0, muted: false }
  const off = { db: 0, muted: true }
  const mixer = { channels: { drums: off, bass: off, chords: on, you: on }, youPlayBass: false }
  const sides = (bandMix: string) =>
    page.evaluate(
      (spec) => (window as DevWindow).__keyflow!.renderGroove(spec).then((r) => r.sidesRmsDb),
      { groove: 'medium-swing', bars: 2, channels: 2, mixer, bandMix },
    )
  const [l0, r0] = await sides('today')
  expect(Math.abs(r0! - l0!)).toBeLessThan(0.1)
  const [l1, r1] = await sides('warm')
  expect(r1! - l1!).toBeGreaterThan(3)
})

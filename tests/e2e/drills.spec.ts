import { expect, test, type Page } from '@playwright/test'

// Drill types (P2-T3), each end to end through the simulated source: open a drill by item ID,
// play a wrong answer, then the right one. Then grading and the hint ladder (P2-T4): a stalled
// answer's hints, the rating shown and saved. The judging, ratings and hint delays are
// unit-tested (src/practice/drills.test.ts, grading.test.ts). No sound is needed: drills listen
// to the input bus.

type SimEvent = Record<string, unknown> & { kind: string; at?: number }
interface DevApi {
  inject(events: SimEvent[]): Promise<void>
  drill(item: string, opts?: { build?: boolean; bpm?: number }): void
  pianoKey(note: number): { tag: number[] } | null
  items: { logs(id: string): Promise<{ rating: number; hintLevel: number; ms: number | null }[]> }
  audio: { cueHeld(): number }
}
type DevWindow = Window & { __keyflow?: DevApi }

async function open(page: Page) {
  await page.goto('/#/practice')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const drill = (page: Page, item: string, opts?: { build?: boolean; bpm?: number }) =>
  page.evaluate(([item, opts]) => (window as DevWindow).__keyflow!.drill(item, opts), [
    item,
    opts,
  ] as const)

/** Presses the notes together (or `gap` ms apart), then lets them go. */
const play = (page: Page, notes: number[], gap = 0) =>
  page.evaluate(
    (events) => (window as DevWindow).__keyflow!.inject(events),
    [
      ...notes.map((note, i) => ({ kind: 'noteOn', note, velocity: 0.8, at: i * gap })),
      ...notes.map((note) => ({ kind: 'noteOff', note, at: notes.length * gap + 100 })),
    ],
  )

test.beforeEach(async ({ page }) => open(page))

const prompt = (page: Page) => page.getByTestId('drill-prompt')
const act = (page: Page) => page.locator('.drill-act')
const result = (page: Page) => page.getByTestId('drill-result')

test('find the note', async ({ page }) => {
  await drill(page, 'geo:F#')
  await expect(prompt(page)).toHaveText('The note F♯')
  await play(page, [67])
  await expect(result(page)).toHaveText('That’s G. Find F♯.')
  await play(page, [78])
  await expect(result(page)).toContainText('Right')
})

test('play the chord, in the asked inversion', async ({ page }) => {
  await drill(page, 'chord:F:m7:inv1')
  await expect(prompt(page)).toHaveText('Fm7, 1st inversion')
  await play(page, [53, 56, 60, 63])
  await expect(act(page)).toHaveText('Put A♭ at the bottom.')
  await expect(page.getByTestId('drill-played')).toHaveText('You played the right notes.')
  await play(page, [56, 60, 63, 65])
  await expect(result(page)).toContainText('Right,')
})

// P8-T4: a triad over a bass, graded on the bass and the triad's tones
test('play a triad over a bass: F/G', async ({ page }) => {
  await drill(page, 'chord:F:maj:over2')
  await expect(prompt(page)).toHaveText('F/G')
  await expect(page.getByText('F major in your right hand, over G in your left.')).toBeVisible()
  await play(page, [53, 57, 60, 67]) // G on top
  await expect(act(page)).toHaveText('Put G at the bottom.')
  await play(page, [43, 65, 69, 72])
  await expect(result(page)).toContainText('Right,')
})

// P10-T5: the jazz shapes, every quality each is drilled on, graded through the simulated source
test('play a shell, and rootless A and B', async ({ page }) => {
  await drill(page, 'chord:D:m7:shell')
  await expect(prompt(page)).toHaveText('Dm7 shell')
  await play(page, [50, 53, 57, 60]) // close position: its 5th, A, is one too many
  await expect(act(page)).toHaveText('Leave out A.')
  await play(page, [50, 53, 60])
  await expect(result(page)).toContainText('Right,')
  // on D: each shape's keys, low to high
  const shapes: [string, number[]][] = [
    ['chord:D:7:shell', [50, 54, 60]],
    ['chord:D:maj7:shell', [50, 61, 66]], // root, 7th, 3rd
    ['chord:D:m7b5:shell', [50, 53, 60]],
    ['chord:D:m9:rootA', [53, 57, 60, 64]],
    ['chord:D:m9:rootB', [60, 64, 65, 69]],
    ['chord:D:9:rootA', [54, 57, 60, 64]],
    ['chord:D:9:rootB', [60, 64, 66, 69]],
    ['chord:D:maj9:rootA', [54, 57, 61, 64]],
    ['chord:D:maj9:rootB', [61, 64, 66, 69]],
    ['chord:D:m7b5:rootA', [53, 56, 60, 64]],
    ['chord:D:m7b5:rootB', [60, 64, 65, 68]],
    ['chord:D:7b9:rootA', [54, 57, 60, 63]],
    ['chord:D:7b9:rootB', [60, 63, 66, 69]],
  ]
  for (const [item, notes] of shapes) {
    await drill(page, item)
    await play(page, notes)
    await expect(result(page), item).toContainText('Right,')
  }
  // rootless A's keys from the 7th are B, not A
  await drill(page, 'chord:D:m9:rootA')
  await expect(prompt(page)).toHaveText('Dm9, rootless A')
  await play(page, [60, 64, 65, 69])
  await expect(act(page)).toHaveText('Put F at the bottom.')
})

test('play the scale, in time', async ({ page }) => {
  await drill(page, 'scale:A:minPent:asc1', { bpm: 240 })
  await expect(prompt(page)).toHaveText('A minor pentatonic, up one octave, at 240 BPM')
  const run = [57, 60, 62, 64, 67, 69]
  await play(page, run, 500)
  await expect(result(page)).toHaveText('Right notes at 120 BPM. Again at 240 BPM.')
  await play(page, run, 250)
  await expect(result(page)).toContainText('Right,')
})

test('chord in key', async ({ page }) => {
  await drill(page, 'rn:G:major:vi')
  await expect(prompt(page)).toHaveText('The vi chord in G')
  await play(page, [55, 59, 62])
  // no action, which would answer the riddle: what was played is the line
  await expect(act(page)).toHaveText('You played G major.')
  await expect(result(page)).not.toHaveAttribute('data-fix')
  await play(page, [52, 55, 59])
  await expect(result(page)).toContainText(': E minor')
})

test('build it, from the formula', async ({ page }) => {
  await drill(page, 'chord:D:min:any', { build: true })
  await expect(prompt(page)).toHaveText('Build D minor from its formula')
  await expect(page.getByText('Minor: 3 and 7 keys up from the root')).toBeVisible()
  await play(page, [62, 66, 69])
  await expect(act(page)).toHaveText('Middle note one key down: F♯ → F.')
  await play(page, [62, 65, 69])
  await expect(result(page)).toContainText('Right,')
})

const cueHeld = (page: Page) =>
  page.evaluate(() => (window as DevWindow).__keyflow!.audio.cueHeld())

const logs = (page: Page, item: string) =>
  page.evaluate((item) => (window as DevWindow).__keyflow!.items.logs(item), item)

/** Presses the notes and lets them go at once, with no timers (for a fake clock). */
const tap = (page: Page, notes: number[]) =>
  page.evaluate(
    (events) => (window as DevWindow).__keyflow!.inject(events),
    [
      ...notes.map((note) => ({ kind: 'noteOn', note, velocity: 0.8 })),
      ...notes.map((note) => ({ kind: 'noteOff', note })),
    ],
  )

test('a stalled answer climbs the hint ladder, then is asked again unaided', async ({ page }) => {
  await page.clock.install()
  await open(page)
  const hint = page.getByTestId('drill-hint')
  await drill(page, 'chord:D:min:root')
  await expect(hint).toHaveText('')
  // a miss marks its key (P4-T18)…
  await tap(page, [62, 66, 69])
  await expect(result(page)).toHaveAttribute('data-fix', '65')
  // the first hint waits for the item's card to load, so step the clock until it shows
  await expect(async () => {
    await page.clock.runFor(1000)
    await expect(hint).toContainText('Start from D.', { timeout: 100 })
  }).toPass()
  await expect(result(page)).not.toHaveAttribute('data-fix') // …until a hint step takes its place
  await page.clock.runFor(6000)
  await expect(hint).toContainText('From D: 3 and 7 keys up.')
  await page.clock.runFor(6000)
  await expect(hint).toHaveAttribute('data-level', '3')
  await expect(hint).toContainText('This is D minor.')
  await tap(page, [62, 65, 69])
  await expect(result(page)).toHaveText('Right. Now once more, on your own.')
  await expect(hint).toHaveText('')
  await tap(page, [50, 53, 57])
  await expect(result(page)).toContainText('Right,')
  // the miss's why still comes after the unaided answer
  await expect(page.getByTestId('drill-why')).toContainText('D major… D minor.')
  await expect
    .poll(() => logs(page, 'chord:D:min:root'))
    .toMatchObject([{ rating: 1, hintLevel: 3 }])
})

test('a quick answer is graded and saved; a skip after trying counts as Again', async ({
  page,
}) => {
  await drill(page, 'geo:Eb')
  await play(page, [63])
  await expect(result(page)).toContainText('Right,')
  await expect.poll(async () => (await logs(page, 'geo:Eb'))[0]?.rating).toBeGreaterThanOrEqual(3) // Good or Easy, not shown
  await expect.poll(async () => (await logs(page, 'geo:Eb')).length).toBe(1)
  expect((await logs(page, 'geo:Eb'))[0]).toMatchObject({ hintLevel: 0 })

  await drill(page, 'geo:Ab')
  await play(page, [60])
  await page.getByRole('button', { name: 'Back to Learn' }).click()
  await expect.poll(() => logs(page, 'geo:Ab')).toMatchObject([{ rating: 1, ms: null }])
  expect(await logs(page, 'geo:Eb')).toHaveLength(1) // the finished drill isn't logged again
})

// P4-T16: a miss says why in one line, with one fix
// P4-T18: one action first, its key marked, what was played under it; the why after the answer,
// while the two chords sound in turn
test('a miss leads with one action on the keys; the why comes after the answer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  // the drill first: on the start screen Enter also starts a session, whose first drill took
  // this one's place when the session built late. In a drill it only starts sound
  await drill(page, 'chord:D:maj:root')
  await page.keyboard.press('Enter') // sound on, for the two chords after
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  // the line under the action follows each try, even when the action stays the same
  await play(page, [60, 64, 67])
  await expect(act(page)).toHaveText('Start from D.')
  await expect(page.getByTestId('drill-played')).toHaveText('You played C major.')
  await play(page, [60, 63, 67])
  await expect(page.getByTestId('drill-played')).toHaveText('You played C minor.')
  await play(page, [62, 65, 69])
  await expect(act(page)).toHaveText('Middle note one key up: F → F♯.')
  await expect(page.getByTestId('drill-played')).toHaveText('You played D minor.')
  await expect(result(page)).toHaveAttribute('data-fix', '66')
  // the action is the drill's biggest line under the prompt, and the two lines sit over the keys
  const size = (sel: string) =>
    page.locator(sel).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(await size('.drill-act')).toBeGreaterThan(await size('.drill-played'))
  expect(await size('.drill-act')).toBeGreaterThan(await size('.drill-hint'))
  const box = (await result(page).boundingBox())!
  const keys = (await page.locator('canvas').first().boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(1280)
  expect(box.y + box.height).toBeLessThanOrEqual(keys.y)
  expect(box.height).toBeLessThanOrEqual(80)
  // right, still held: the two chords wait for the keys to come up, so they don't clash with them
  const press = (kind: string, notes: number[]) =>
    page.evaluate(
      (events) => (window as DevWindow).__keyflow!.inject(events),
      notes.map((note) => ({ kind, note, velocity: 0.8 })),
    )
  await press('noteOn', [62, 66, 69])
  await expect(result(page)).toContainText('Right,')
  await page.waitForTimeout(500)
  expect(await cueHeld(page)).toBe(0)
  await press('noteOff', [62, 66, 69])
  await expect(page.getByTestId('piano-credit')).toBeVisible() // the piano plays: its credit shows
  await expect(page.getByTestId('drill-why')).toHaveText(
    'D minor… D major. Major and minor share the root and top note. Only the middle note (the 3rd) moves: 4 keys up from the root for major, 3 for minor.',
  )
  await expect(result(page)).not.toHaveAttribute('data-fix')
  await expect(result(page)).toBeVisible()
  // the chords sound on the prompt piano, and moving on stops them at once
  await expect.poll(() => cueHeld(page), { timeout: 5000 }).toBeGreaterThan(0)
  await page.keyboard.press('Enter')
  await expect.poll(() => cueHeld(page), { timeout: 500 }).toBe(0)
  // the marked key is help like a hint's: Hard at best, though no hint step was shown
  await expect
    .poll(() => logs(page, 'chord:D:maj:root'))
    .toMatchObject([{ hintLevel: 0, rating: 2 }])
})

// P4-T22: while the why's chords sound, each one's keys are marked, the 3rd in both
test('the why marks each chord’s keys as it sounds, and Next clears them', async ({ page }) => {
  // the drill first: on the start screen Enter also starts a session, whose first drill took
  // this one's place when the session built late. In a drill it only starts sound
  await drill(page, 'chord:D:maj:root')
  await page.keyboard.press('Enter') // sound on, for the two chords
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const tag = () => page.evaluate(() => (window as DevWindow).__keyflow!.pianoKey(62)!.tag)
  const bare = await tag()
  // every marking the why shows, in order: the heard one lasts only while its chord sounds
  await page.evaluate(() => {
    const seen: string[] = ((window as DevWindow & { __whyKeys?: string[] }).__whyKeys = [])
    new MutationObserver(() => {
      const keys = document.querySelector('[data-testid="drill-why"]')?.getAttribute('data-keys')
      if (keys && keys !== seen.at(-1)) seen.push(keys)
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  await play(page, [62, 65, 69])
  await play(page, [62, 66, 69])
  await expect(page.getByTestId('drill-why')).toContainText('D minor… D major.')
  // the one played, then the one asked, each with its degrees: the 3rd moved one key
  await expect
    .poll(() => page.evaluate(() => (window as DevWindow & { __whyKeys?: string[] }).__whyKeys), {
      timeout: 10_000,
    })
    .toEqual(['62:R 65:3 69:5', '62:R 66:3 69:5'])
  await expect.poll(tag).not.toEqual(bare) // drawn on the canvas
  await page.keyboard.press('Enter')
  await expect.poll(tag).toEqual(bare)
})

// P4-T21: a marked key caps the rating at Hard, but only a slow answer is told to be quicker
test('the speed line shows only when the answer was slow', async ({ page }) => {
  await drill(page, 'chord:D:maj:root')
  await play(page, [62, 65, 69])
  await expect(act(page)).toHaveText('Middle note one key up: F → F♯.')
  await play(page, [62, 66, 69])
  await expect(result(page)).toContainText('Right,')
  await expect(result(page)).not.toContainText('Aim for')
  // sound is off here: the chords can't play, so the asked one's keys show at once (P4-T22)
  await expect(page.getByTestId('drill-why')).toHaveAttribute('data-keys', '62:R 66:3 69:5')
  await expect.poll(() => logs(page, 'chord:D:maj:root')).toMatchObject([{ rating: 2 }])

  await drill(page, 'chord:E:maj:root')
  await page.waitForTimeout(3300) // over a triad's 3 s target, before the first hint
  await play(page, [64, 68, 71])
  await expect(result(page)).toContainText('Aim for under 3.0 s.')
})

// P4-T17: the contrast drill, major then minor on the same root, one key moved
test('major, then make it minor: one key moved', async ({ page }) => {
  await drill(page, 'chord:D:min:contrast')
  await expect(prompt(page)).toHaveText('D major, then make it minor')
  await play(page, [62, 65, 69])
  await expect(result(page)).toHaveText('First D major, then make it minor.')
  const key = (kind: string, note: number, at: number) => ({ kind, note, velocity: 0.8, at })
  await page.evaluate(
    (events) => (window as DevWindow).__keyflow!.inject(events),
    [key('noteOn', 62, 0), key('noteOn', 66, 0), key('noteOn', 69, 0)],
  )
  await expect(result(page)).toHaveText('Now make it minor: move one key.')
  await page.evaluate(
    (events) => (window as DevWindow).__keyflow!.inject(events),
    [key('noteOff', 66, 0), key('noteOn', 65, 100)],
  )
  await expect(result(page)).toContainText('Right,')
})

// The readout spells as the drill does (P2-T28): E major held in an E minor drill has G♯, not
// the groove's A♭.
test('the readout spells held notes by the open drill', async ({ page }) => {
  await drill(page, 'chord:E:min:root')
  await page.evaluate(() =>
    (window as DevWindow).__keyflow!.inject([
      { kind: 'noteOn', note: 64, velocity: 0.8 },
      { kind: 'noteOn', note: 68, velocity: 0.8 },
      { kind: 'noteOn', note: 71, velocity: 0.8 },
    ]),
  )
  await expect(page.getByTestId('held-notes')).toHaveText('E4 G♯4 B4')
})

// One line for every prompt a session asks (the P4-T9 audit: ear prompts took two, so the stage's
// height changed between drill kinds): the ear games, a chord, and the longest, a scale in time.
test('every kind of prompt holds one line at 1280 and 1536', async ({ page }) => {
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1536, height: 730 },
  ]) {
    await page.setViewportSize(size)
    for (const [item, opts, text] of [
      ['ear:phrase:home', {}, 'Play back the phrase you hear'],
      ['ear:chord:min', {}, 'Play a chord of the kind you hear'],
      ['ear:key:minor', {}, 'Find home in this groove'],
      ['chord:C:maj7:root', { build: true }, 'Build Cmaj7 from its formula'],
      ['scale:Eb:minPent:asc1', { bpm: 70 }, 'E♭ minor pentatonic, up one octave, at 70 BPM'],
    ] as const) {
      await drill(page, item, opts)
      await expect(prompt(page)).toHaveText(text) // this drill's, drawn
      const lines = await prompt(page).evaluate(
        (p) => p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight),
      )
      expect(Math.round(lines), `${item} at ${size.width}`).toBe(1)
    }
  }
})

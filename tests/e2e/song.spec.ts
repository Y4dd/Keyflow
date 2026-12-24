import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectTextFont, expectViewFitsEverywhere, FIT_SIZES } from './fit.ts'
import { wavOf } from './wav.ts'

// The Song view (P5-T1): a local file loads by the picker or a drop, decodes for the waveform,
// and plays through a media element that keeps the pitch when slowed. The fixtures are a 1 s,
// 440 Hz tone made with ffmpeg (tests/fixtures/audio/). How the slowed pitch sounds is the
// manual check (docs/manual-tests/P5-T1.md).

interface SongInfo {
  time: number
  rate: number
  preservesPitch: boolean
  paused: boolean
  seeking: boolean
  duration: number
  sampleRate: number | null
  loop: { start: number; end: number } | null
  grid: { bpm: number; offset: number } | null
}
type DevWindow = Window & { __keyflow?: { song(): SongInfo | null } }

const FIXTURES = 'tests/fixtures/audio'
const info = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.song())
// The playhead once its seek has finished: Chromium's element can stall for good when it plays
// after seeks that overlapped (5, 0, then 5 s within a frame, as fast keys under load gave).
const seekedTo = (page: Page) =>
  expect.poll(async () => {
    const s = (await info(page))!
    return s.seeking ? 'seeking' : s.time
  })

async function open(page: Page) {
  await page.goto('/#/song')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
}

const load = (page: Page, file: string) =>
  page.getByTestId('song-file').setInputFiles(`${FIXTURES}/${file}`)

// Which formats decode, browser by browser (P5's open question). WAV, MP3 and Ogg Vorbis decode in
// both engines everywhere tested; M4A (AAC) depends on the build's codecs, so it may show the error.
for (const format of ['wav', 'mp3', 'ogg', 'm4a'] as const) {
  test(`a ${format.toUpperCase()} file decodes, or says it can't`, async ({ page }, testInfo) => {
    await open(page)
    await load(page, `tone.${format}`)
    const song = page.getByTestId('song')
    await expect(song).toHaveAttribute('data-status', /ready|error/)
    const status = await song.getAttribute('data-status')
    testInfo.annotations.push({ type: 'decodes', description: `${format}: ${status}` })
    console.log(`[formats] ${testInfo.project.name} ${format}: ${status}`)
    if (format !== 'm4a') expect(status).toBe('ready')
    if (status === 'ready') {
      const s = (await info(page))!
      expect(s.duration).toBeGreaterThan(0.9)
      expect(s.duration).toBeLessThan(1.2)
      expect(s.sampleRate).toBe(44100)
    } else await expect(song).toContainText('couldn’t be read as audio')
  })
}

// A compressed file's encoder delay (P5-T4, for the beat grid): a click written at 1.000 s
// (tests/fixtures/audio/click.*, made by ffmpeg) decodes at 1.000 s in every format, decoded the
// way song.load decodes. The media element's clock can't be read that finely here (its currentTime
// jitters by up to 30 ms run to run, a WAV too), so playback's side is P5-T4's manual check.
for (const format of ['wav', 'mp3', 'ogg', 'm4a'] as const) {
  test(`a ${format.toUpperCase()} click decodes where it was written`, async ({ page }) => {
    await open(page)
    const bytes = readFileSync(`${FIXTURES}/click.${format}`).toString('base64')
    const at = await page.evaluate(async (b64) => {
      const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer
      try {
        const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data)
        return buffer.getChannelData(0).findIndex((v) => Math.abs(v) > 0.05) / 44100
      } catch {
        return null // AAC depends on the build's codecs, as in the formats test
      }
    }, bytes)
    if (format !== 'm4a') expect(at).not.toBeNull()
    if (at !== null) expect(Math.abs(at - 1)).toBeLessThan(0.002)
  })
}

test('a song plays, slows without changing pitch, seeks, and stops when you leave', async ({
  page,
}) => {
  await open(page)
  await expect(page.getByTestId('song')).toContainText('Drop a song you own here')
  await expect(page.getByTestId('song')).toContainText(
    'Open the same file again and its key, tempo, loop and chords come back.',
  )
  await load(page, 'tone.mp3')
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await expect(page.locator('.song-name')).toHaveText('tone') // shown without its extension
  await expect(page.getByTestId('song')).toContainText('0:00 / 0:01')

  await page.getByRole('radio', { name: '50%' }).check()
  let s = (await info(page))!
  expect(s.rate).toBe(0.5)
  expect(s.preservesPitch).toBe(true)

  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect.poll(async () => (await info(page))!.time).toBeGreaterThan(0.1)
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()

  // a click on the waveform's last quarter plays from there
  const wave = page.getByTestId('song-wave')
  const box = (await wave.boundingBox())!
  await wave.click({ position: { x: box.width * 0.75, y: box.height / 2 } })
  s = (await info(page))!
  expect(s.time).toBeGreaterThan(0.7)
  expect(s.time).toBeLessThan(0.8)

  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await info(page))!.paused).toBe(false)
  await page.locator('.topbar').getByRole('link', { name: 'Jam', exact: true }).click()
  await expect.poll(async () => (await info(page))!.paused).toBe(true)
  // back again, the song is still loaded
  await page.locator('.topbar').getByRole('link', { name: 'Song', exact: true }).click()
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  // the waveform is a slider for the keyboard too
  await wave.focus()
  await page.keyboard.press('Home')
  expect((await info(page))!.time).toBe(0)
  await page.keyboard.press('ArrowRight')
  expect((await info(page))!.time).toBeGreaterThan(0.9) // 5 s on, clamped to the 1 s song
  // another song keeps the speed
  await load(page, 'tone.ogg')
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  expect((await info(page))!.rate).toBe(0.5)
  await expectViewFitsEverywhere(page, 'with a song loaded')
})

test('a dropped file loads, and a file that isn’t audio says so', async ({ page }) => {
  await open(page)
  await expectViewFitsEverywhere(page, 'before a song')
  await load(page, 'tone.wav')
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await page.getByTestId('song-file').setInputFiles({
    name: 'notes.mp3',
    mimeType: 'audio/mpeg',
    buffer: Buffer.from('not a song'),
  })
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'error')
  await expect(page.getByTestId('song')).toContainText('notes.mp3 couldn’t be read as audio')

  // dropped anywhere on the view (here, on the top bar), so the browser doesn't open it
  const bytes = readFileSync(`${FIXTURES}/tone.ogg`).toString('base64')
  const drop = await page.evaluateHandle((b64) => {
    const dt = new DataTransfer()
    const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    dt.items.add(new File([data], 'dropped.ogg', { type: 'audio/ogg' }))
    return dt
  }, bytes)
  await page.dispatchEvent('.topbar', 'dragenter', { dataTransfer: drop })
  // a real drop comes only after a cancelled dragover; uncancelled, the browser opens the file
  const cancelled = await page.evaluate((dt) => {
    const e = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })
    document.querySelector('.topbar')!.dispatchEvent(e)
    return e.defaultPrevented
  }, drop)
  expect(cancelled).toBe(true)
  await expect(page.getByTestId('song')).toContainText('Drop it to load it')
  await page.dispatchEvent('.topbar', 'drop', { dataTransfer: drop })
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await expect(page.locator('.song-name')).toHaveText('dropped')
  expect(page.url()).toContain('#/song')
})

// The key finder (P5-T3): a synthetic Am–Dm–E–Am (two seconds a chord) goes through the real
// worker and FFT; the user confirms a guess or picks another key. The maths is in key.test.ts.
function chordsWav(chords: number[][], rate = 22050, seconds = 2): Buffer {
  const samples = new Float32Array(chords.length * seconds * rate)
  for (let i = 0; i < samples.length; i++) {
    const notes = chords[Math.floor(i / (seconds * rate))]!
    let v = 0
    for (const m of notes) {
      const hz = 440 * 2 ** ((m - 69) / 12)
      for (let h = 1; h <= 3; h++) v += Math.sin((2 * Math.PI * hz * h * i) / rate) / h
    }
    samples[i] = v / notes.length / 2
  }
  return wavOf(samples, rate)
}

test('the key finder offers likely keys, and the user confirms one or picks another', async ({
  page,
}) => {
  await open(page)
  const am = [57, 60, 64]
  await page.getByTestId('song-file').setInputFiles({
    name: 'am.wav',
    mimeType: 'audio/wav',
    buffer: chordsWav([am, [62, 65, 69], [64, 68, 71], am]),
  })
  const key = page.getByTestId('song-key')
  await expect(key).toHaveAttribute('data-status', 'done')
  // the best fit first, nothing chosen until the user does
  const chips = key.getByRole('radio')
  await expect(chips).toHaveCount(3)
  await expect(chips.first()).not.toBeChecked()
  await expect(key.locator('.chip').first()).toHaveText('A minor')
  await key.locator('.chip').first().click()
  await expect(chips.first()).toBeChecked()
  await expect(key).toContainText('Solo in A minor pentatonic.')
  // a key outside the guesses gets a chip of its own
  await key.getByLabel('Another key').selectOption({ label: 'E♭ major' })
  await expect(key.getByRole('radio', { name: 'E♭ major' })).toBeChecked()
  await expect(chips).toHaveCount(4)
  // a computer key pressed with the menu focused plays nothing; blurred, W plays C♯4 (W, as no
  // key's name starts with it, so the menu doesn't jump) (P5-T3's step 2)
  const held = () => page.evaluate(() => (window as JamWindow).__keyflow!.pianoKey(61)!.lit)
  const menu = key.getByLabel('Another key')
  await menu.focus()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(200)
  expect(await held()).toBe(false)
  await page.keyboard.up('KeyW')
  await menu.blur()
  await page.keyboard.down('KeyW')
  await expect.poll(held).toBe(true)
  await page.keyboard.up('KeyW')
  await expectViewFitsEverywhere(page, 'with a key found')
  // a second song starts over: the first one's pick doesn't carry across
  await page.getByTestId('song-file').setInputFiles(`${FIXTURES}/tone.wav`)
  await expect(key).toHaveAttribute('data-status', 'done')
  await expect(key.getByRole('radio', { name: 'E♭ major' })).toHaveCount(0)
  await expect(key.locator('input:checked')).toHaveCount(0)
})

// The A/B loop (P5-T2): dragged on the waveform, or set with [ and ] at the playhead.
test('a drag on the waveform loops that part, and play stays inside it', async ({ page }) => {
  await open(page)
  await load(page, 'tone6.ogg') // a 6 s tone
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await expect(page.getByTestId('song-loop')).toHaveText('Drag the waveform to loop')

  // drag from a quarter to a half: about 1.5 s to 3 s
  const wave = page.getByTestId('song-wave')
  const box = (await wave.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.5, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.35, y, { steps: 3 })
  await page.mouse.move(box.x + box.width * 0.25, y, { steps: 3 })
  await page.mouse.up()
  const { loop } = (await info(page))!
  expect(loop!.start).toBeCloseTo(1.5, 1)
  expect(loop!.end).toBeCloseTo(3, 1)
  await expect.poll(async () => (await info(page))!.time).toBeCloseTo(loop!.start, 2) // moved in
  await expect(page.getByTestId('song-loop')).toContainText('Loop 0:01–0:03')

  // played, the time drops back to the start at least once and never runs far past the end
  await page.getByRole('button', { name: 'Play' }).click()
  const seen = await page.evaluate(async () => {
    const times: number[] = []
    const end = performance.now() + 3500
    while (performance.now() < end) {
      times.push((window as DevWindow).__keyflow!.song()!.time)
      await new Promise((r) => setTimeout(r, 20))
    }
    return times
  })
  await page.getByRole('button', { name: 'Pause' }).click()
  const wraps = seen.filter((t, i) => i > 0 && t < seen[i - 1] - 0.5).length
  expect(wraps).toBeGreaterThan(0)
  expect(Math.max(...seen)).toBeLessThan(loop!.end + 0.25)
  expect(Math.min(...seen)).toBeGreaterThan(loop!.start - 0.05)

  // a click past the loop comes back to its start; with Clear loop, a click plays from there
  await wave.click({ position: { x: box.width * 0.75, y: box.height / 2 } })
  await expect.poll(async () => (await info(page))!.time).toBeCloseTo(loop!.start, 2)
  await page.getByRole('button', { name: 'Clear loop' }).click()
  expect((await info(page))!.loop).toBeNull()
  await wave.click({ position: { x: box.width * 0.75, y: box.height / 2 } })
  await expect.poll(async () => (await info(page))!.time).toBeCloseTo(4.5, 1)

  // the keys: ] at the playhead ends a loop from the song's start, [ starts one, Delete clears;
  // a loop's end at the playhead sends it back to the start, as reaching the end does
  await wave.focus()
  await page.keyboard.press('Home')
  await seekedTo(page).toBe(0)
  await page.keyboard.press('ArrowRight') // 5 s
  await seekedTo(page).toBe(5) // Firefox seeks a moment later
  await page.keyboard.press(']')
  expect((await info(page))!.loop).toEqual({ start: 0, end: 5 })
  await seekedTo(page).toBe(0) // back to its start
  await page.keyboard.press('Delete')
  expect((await info(page))!.loop).toBeNull()
  await page.keyboard.press('ArrowRight') // 5 s
  await seekedTo(page).toBe(5)
  await page.keyboard.press('[')
  expect((await info(page))!.loop).toEqual({ start: 5, end: 6 })
  // a loop to the song's end restarts from it, and keeps playing
  await page.getByRole('button', { name: 'Play' }).click()
  const tail = await page.evaluate(async () => {
    const times: number[] = []
    const end = performance.now() + 2500
    while (performance.now() < end) {
      times.push((window as DevWindow).__keyflow!.song()!.time)
      await new Promise((r) => setTimeout(r, 20))
    }
    return times
  })
  expect(tail.filter((t, i) => i > 0 && t < tail[i - 1] - 0.5).length).toBeGreaterThan(0)
  expect((await info(page))!.paused).toBe(false)
  await page.getByRole('button', { name: 'Pause' }).click()
  await wave.focus()
  await page.keyboard.press('Delete')
  expect((await info(page))!.loop).toBeNull()
  await expectViewFitsEverywhere(page, 'with a loop')
})

// The tempo and beat grid (P5-T4): a 100 BPM click track from 0.4 s goes through the real
// estimate; the user types and taps a tempo and lines the grid up, and a loop snaps to its beats.
// The maths is in tempo.test.ts.
function clicksWav(bpm: number, first: number, seconds: number, rate = 22050): Buffer {
  const samples = new Float32Array(seconds * rate)
  for (let b = 0; first + (b * 60) / bpm < seconds; b++) {
    const start = Math.round((first + (b * 60) / bpm) * rate)
    for (let i = 0; i < 0.02 * rate && start + i < samples.length; i++)
      samples[start + i] =
        0.8 * Math.exp(-i / (0.004 * rate)) * Math.sin((2 * Math.PI * 1000 * i) / rate)
  }
  return wavOf(samples, rate)
}

test('the tempo is heard, typed or tapped, the grid lined up, and a loop snaps to it', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 12),
  })
  const tempo = page.getByTestId('song-tempo')
  const field = tempo.getByRole('spinbutton', { name: 'Tempo' })
  await expect(field).toHaveValue('100.0')
  const heard = (await info(page))!.grid!
  // within a hop (5 ms) and a half of a click's start
  expect(Math.abs(heard.offset - 0.4)).toBeLessThan(0.0125)

  // a loop dragged to a few px off two beats snaps onto them (P5-T2's 8 px reach)
  const wave = page.getByTestId('song-wave')
  const box = (await wave.boundingBox())!
  const y = box.y + box.height / 2
  const beatX = (n: number) => box.x + ((heard.offset + (n * 60) / heard.bpm) / 12) * box.width
  await page.mouse.move(beatX(6) + 4, y)
  await page.mouse.down()
  await page.mouse.move(beatX(9), y, { steps: 3 })
  await page.mouse.move(beatX(12) - 4, y, { steps: 3 })
  await page.mouse.up()
  const { loop } = (await info(page))!
  for (const t of [loop!.start, loop!.end]) {
    const beats = ((t - heard.offset) * heard.bpm) / 60
    expect(Math.abs(beats - Math.round(beats)), `${t} s is on a beat`).toBeLessThan(1e-6)
  }

  // the first line about it offers it as a guess, until it's changed (P14-T9)
  const ask = 'A guess: play the song and tap along to check it.'
  await expect(tempo).toContainText(ask)
  await expectViewFitsEverywhere(page, 'with the tempo as a guess')
  // typed: the beat found again there, so back at the song's own tempo it's on the clicks; the
  // nudges move the grid 10 ms and beat 1 a beat
  await field.fill('100')
  const again = (await info(page))!.grid!
  expect(again.bpm).toBe(100)
  expect(Math.abs(again.offset - 0.4)).toBeLessThan(0.0125)
  await field.fill('96')
  await field.press('Enter')
  await expect(tempo).not.toContainText(ask)
  const typed = (await info(page))!.grid!
  expect(typed.bpm).toBe(96)
  // the fine corrections stay folded until asked for (the P5-T7 audit)
  const align = tempo.getByRole('button', { name: 'Line up the grid' })
  await expect(align).toHaveAttribute('aria-expanded', 'false')
  await expect(tempo.getByRole('button', { name: 'Grid 10 ms earlier' })).toHaveCount(0)
  await align.click()
  await expect(align).toHaveAttribute('aria-expanded', 'true')
  await expect(tempo.getByRole('button', { name: 'Double' })).toHaveCount(0) // one set at a time
  // the toggle sits at the row's end, but Tab goes from it to what it revealed
  await align.focus()
  await page.keyboard.press('Tab')
  await expect(tempo.getByRole('button', { name: 'Grid 10 ms earlier' })).toBeFocused()
  await tempo.getByRole('button', { name: 'Grid 10 ms earlier' }).click()
  // within its bar of 2.5 s
  const inBar = (t: number) => ((t % 2.5) + 2.5) % 2.5
  expect(inBar((await info(page))!.grid!.offset)).toBeCloseTo(inBar(typed.offset - 0.01), 6)
  await tempo.getByRole('button', { name: 'Beat 1 a beat later' }).click()
  expect(inBar((await info(page))!.grid!.offset)).toBeCloseTo(
    inBar(typed.offset - 0.01 + 60 / 96),
    6,
  )
  await tempo.getByRole('button', { name: 'Back to 100.0' }).click()
  expect((await info(page))!.grid).toEqual(heard)
  await expect(tempo.getByRole('button', { name: /^Back to/ })).toHaveCount(0)
  // an octave off is one press
  await align.click()
  await tempo.getByRole('button', { name: 'Double' }).click()
  await expect(field).toHaveValue('200.0')
  await tempo.getByRole('button', { name: 'Half' }).click()
  await expect(field).toHaveValue('100.0')
  // Back to, from the keyboard, leaves focus on the tempo
  await align.click()
  await tempo.getByRole('button', { name: 'Grid 10 ms later' }).click()
  await tempo.getByRole('button', { name: 'Back to 100.0' }).focus()
  await page.keyboard.press('Enter')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('100.0')
  await field.blur()

  await align.click()
  // tapped: four taps about half a second apart set the tempo their median gap gives. Timed in the
  // page as each lands: under load a click arrives 100 ms or more late, so the wait between them
  // isn't the gap the app hears
  const tap = tempo.getByRole('button', { name: 'Tap' })
  await tap.evaluate((el) => {
    const at: number[] = ((window as Window & { __taps?: number[] }).__taps = [])
    el.addEventListener('pointerdown', () => at.push(performance.now()), { capture: true })
  })
  for (let i = 0; i < 4; i++) {
    if (i) await page.waitForTimeout(500)
    await tap.click()
  }
  await expect(tempo).not.toContainText('Keep tapping')
  const taps = await page.evaluate(() => (window as Window & { __taps?: number[] }).__taps!)
  const gaps = taps.slice(1).map((t, i) => t - taps[i]!)
  const median = [...gaps].sort((a, b) => a - b)[1]!
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(490)
  // near the hand's tempo, where the song fits best
  const tapped = (await info(page))!.grid!.bpm
  expect(Math.abs(tapped - 60000 / median)).toBeLessThan((0.035 * 60000) / median)
  await expect(field).toHaveValue(tapped.toFixed(1)) // the field shows it (P5-T4's step 2)
  await expectViewFitsEverywhere(page, 'with the tempo line')
  await align.click()
  await expectViewFitsEverywhere(page, 'with the grid’s fixes and Back to')
})

// P14-T9: a riff of dotted eighths at 96 BPM reads as 128, its beats out of place. Tapping along
// puts the tempo and every beat right, and the same file opens on that grid again.
test('a tempo heard wrong is put right by tapping along, and remembered', async ({ page }) => {
  const [bpm, first, seconds, rate] = [96, 0.37, 40, 22050]
  const samples = new Float32Array(seconds * rate)
  const hit = (sixteenth: number, level: number, hz: number) => {
    const start = Math.round((first + (sixteenth * 15) / bpm) * rate)
    for (let i = 0; i < 0.12 * rate && start + i < samples.length; i++)
      samples[start + i]! +=
        level * Math.exp(-i / (0.03 * rate)) * Math.sin((2 * Math.PI * hz * i) / rate)
  }
  for (let bar = 0; first + (bar * 240) / bpm < seconds; bar++) {
    for (const s of [0, 3, 6]) hit(bar * 16 + s, 0.5, 60)
    hit(bar * 16 + 10, 0.35, 60)
    for (const s of [0, 3, 6, 9, 12]) hit(bar * 16 + s, 0.25, 330)
    for (const s of [4, 12]) hit(bar * 16 + s, 0.25, 1500)
  }
  const file = { name: 'riff.wav', mimeType: 'audio/wav', buffer: wavOf(samples, rate) }
  await open(page)
  await page.getByTestId('song-file').setInputFiles(file)
  const tempo = page.getByTestId('song-tempo')
  await expect(tempo).toContainText('A guess: play the song and tap along to check it.')
  expect(Math.abs((await info(page))!.grid!.bpm - bpm)).toBeGreaterThan(20)

  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await info(page))!.time).toBeGreaterThan(0.2)
  // eight taps on the beat, by the song's own clock
  await page.evaluate(
    async ([beat, start]) => {
      const tap = [...document.querySelectorAll('.song-tempo button')].find(
        (b) => b.textContent === 'Tap',
      )!
      const time = () => (window as DevWindow).__keyflow!.song()!.time
      let next = Math.ceil((time() - start!) / beat!) + 1
      for (let i = 0; i < 8; i++, next++) {
        while (time() < start! + next * beat!) await new Promise((r) => setTimeout(r, 2))
        tap.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      }
    },
    [60 / bpm, first],
  )
  await page.getByRole('button', { name: 'Pause' }).click()
  const grid = (await info(page))!.grid!
  expect(Math.abs(grid.bpm - bpm)).toBeLessThan(0.1)
  for (const beat of [0, 30, 60]) {
    const at = ((first + (beat * 60) / bpm - grid.offset) * grid.bpm) / 60
    expect(Math.abs(at - Math.round(at)) * (60 / bpm), `beat ${beat}`).toBeLessThan(0.02)
  }
  await expect(tempo).not.toContainText('A guess')
  await expect.poll(async () => (await storedSongs(page))[0]?.grid).toEqual(grid)

  await page.reload()
  await open(page)
  await page.getByTestId('song-file').setInputFiles(file)
  await expect.poll(async () => (await info(page))?.grid).toEqual(grid)
})

// The chord chart (P5-T5): typed bar by bar, read in the confirmed key from the grid's first bar
// line, and the bar and chord at the playhead shown beside it. The parsing is in chart.test.ts.
test('a chord chart is read in the confirmed key, bar by bar from the grid', async ({ page }) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 12),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  const chart = page.getByTestId('song-chart')
  const field = chart.getByRole('textbox', { name: 'Chords' })
  const now = page.getByTestId('song-chart-now')
  // the panel opens from the Chords pill over the key and tempo lines; Escape closes it
  const pill = chart.locator('summary')
  await pill.click()
  await expect(chart).toContainText('a | between bars')

  // a symbol waits for the key; a bar that doesn't read is named
  await field.fill('| C | Hm7 |')
  await expect(chart).toContainText('Close this and confirm the key first')
  await field.press('Escape')
  await expect(field).toBeHidden()
  await expect(pill).toBeFocused()
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  // a press outside closes it too
  await pill.click()
  await page.locator('.song-head .song-name').click()
  await expect(field).toBeHidden()
  await pill.click()
  await expect(chart).toContainText('Bar 2: Not a chord or numeral: Hm7.')
  // five chords in one bar are named too (P5-T5's manual step 2, automated)
  await field.fill('| C | F | C Dm Em F G |')
  await expect(chart).toContainText('Bar 3: At most 4 chords a bar.')

  // symbols and numerals together; three bars of a five-bar song repeat
  await field.fill('| C Am | F | ii7 V7 |')
  await expect(chart).toContainText(
    '3 bars from the grid’s first bar line, then again from the top.',
  )
  await expectViewFitsEverywhere(page, 'with the chord panel open')
  await field.press('Escape')
  // before the first downbeat (0.4 s) there's no bar; at 5 s, beat 7.7, it's bar 2's F
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('Home')
  await expect(now).toHaveText('')
  await page.keyboard.press('ArrowRight')
  await expect(now).toHaveText('Bar 2 · F IV → Dm7 ii7')
  // a key change moves the numerals, not the symbols: in F, ii7 is Gm7
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'F major' })
  await expect(now).toHaveText('Bar 2 · F I → Gm7 ii7')
  await expectViewFitsEverywhere(page, 'with a chord chart')
})

// Jam over the song (P5-T6): the keys show the chart's chords from the grid's first downbeat, Record
// plays one pass and saves a take on the song's clock, its stats read the chart, and Replay plays
// it back over the song. The clock maths is in take.test.ts; whether a note on the beat sits on the
// line by ear is the manual check (docs/manual-tests/P5-T6.md). Browsers are muted.
type Tier = 'chord' | 'scale' | 'other' | null
type Heard = { kind: string; note?: number; time: number }
type JamWindow = Window & {
  __keyflow?: {
    pianoKey(note: number): { tier: Tier; lit: boolean; tag: number[] } | null
    inject(events: object[], start?: number): Promise<void>
    subscribe(listener: (e: Heard) => void): () => void
    groove: { runOrigin(): number | null }
    audio: { heldCount(): number }
  }
  __heard?: Heard[]
}
const tierOf = (page: Page, note: number) =>
  page.evaluate((n) => (window as JamWindow).__keyflow!.pianoKey(n)!.tier, note)

test('the keys follow the song’s chart, and a take over it records, reads the chart and replays', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 8),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  const record = page.getByTestId('song-record')
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  // no key yet: nothing to read a take in
  await expect(record).toBeDisabled()
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await chart.getByRole('textbox', { name: 'Chords' }).fill('| C | F |')
  await chart.getByRole('combobox', { name: 'Help on the keys' }).selectOption({ label: 'Tags' })
  await expectViewFitsEverywhere(page, 'with the chord panel and its help')
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')

  // before the first downbeat the key's own scale (P14-T8), F outside it; at 5 s (beat 7.7, bar 2)
  // F's tones over C major pentatonic: F a chord tone, E a scale tone, B neither
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('Home')
  await expect.poll(() => tierOf(page, 65)).toBe('other')
  await page.keyboard.press('ArrowRight')
  for (const [note, tier] of [
    [65, 'chord'],
    [64, 'scale'],
    [71, 'other'],
  ] as const)
    await expect.poll(() => tierOf(page, note)).toBe(tier)
  // The chord changes on bar 2's downbeat (2.8 s; a beat is 0.6 s), the readout agreeing, and
  // nothing stays drawn from C: E and G wear C's chord-tone tags, then the plain tag of D, a scale
  // tone under both chords, read from the canvas's pixels: a twentieth of a beat each side, then
  // while it plays across (P5-T6's manual step 1, automated)
  const now = page.getByTestId('song-chart-now')
  const tag = (note: number) =>
    page.evaluate((n) => (window as JamWindow).__keyflow!.pianoKey(n)!.tag, note)
  const box = (await wave.boundingBox())!
  const at = (t: number) => wave.click({ position: { x: (box.width * t) / 8, y: box.height / 2 } })
  await at(2.77)
  await expect(now).toHaveText('Bar 1 · C I → F IV')
  for (const note of [64, 67]) await expect.poll(() => tag(note)).not.toEqual(await tag(62))
  await at(2.83)
  await expect(now).toHaveText('Bar 2 · F IV → C I')
  for (const note of [64, 67]) await expect.poll(() => tag(note)).toEqual(await tag(62))
  await at(2.6)
  for (const note of [64, 67]) await expect.poll(() => tag(note)).not.toEqual(await tag(62))
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await info(page))!.time).toBeGreaterThan(2.9)
  await page.getByRole('button', { name: 'Pause' }).click()
  expect((await info(page))!.time).toBeLessThan(5) // still in bar 2 (to 5.2 s)
  await expect(now).toHaveText('Bar 2 · F IV → C I')
  for (const note of [64, 67]) await expect.poll(() => tag(note)).toEqual(await tag(62))
  // Help off clears them
  await chart.locator('summary').click()
  await chart.getByRole('combobox', { name: 'Help on the keys' }).selectOption({ label: 'Off' })
  await expect.poll(() => tierOf(page, 65)).toBeNull()
  await chart.getByRole('combobox', { name: 'Help on the keys' }).selectOption({ label: 'Tags' })
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')
  await expectViewFitsEverywhere(page, 'with Record')

  // a seek ends a take: nothing played, so nothing is saved
  await page.keyboard.press('Home')
  await record.click()
  await expect(record).toHaveText('Save take')
  await wave.focus()
  await page.keyboard.press('ArrowRight')
  await expect(record).toHaveText('Record')
  expect((await info(page))!.paused).toBe(true)
  const note = page.getByTestId('song-note')
  await expect(note).toBeEmpty()

  // F on bar 2's downbeat, B off the beat after it, C on bar 3's (the chart's C again), timed from
  // the take's own first downbeat
  await page.keyboard.press('Home')
  await seekedTo(page).toBe(0)
  await record.click()
  await expect(record).toHaveText('Save take')
  await page.evaluate(async () => {
    const api = (window as JamWindow).__keyflow!
    const zero = api.groove.runOrigin()!
    const beat = 600
    await api.inject(
      [
        { kind: 'noteOn', note: 65, velocity: 0.8, at: 4 * beat },
        { kind: 'noteOff', note: 65, at: 4 * beat + 200 },
        { kind: 'noteOn', note: 71, velocity: 0.8, at: 4.5 * beat },
        { kind: 'noteOff', note: 71, at: 4.5 * beat + 200 },
        { kind: 'noteOn', note: 60, velocity: 0.8, at: 8 * beat },
        { kind: 'noteOff', note: 60, at: 8 * beat + 200 },
      ],
      zero,
    )
  })
  await record.click()
  await expect(record).toHaveText('Record')
  expect((await info(page))!.paused).toBe(true)

  // the top line says where it went (P13-T11): Jam's Takes, where it's read against the chart
  await expect(note).toHaveText('Your take is in Jam’s Takes.')
  expect(await note.evaluate((p) => p.scrollWidth <= p.clientWidth)).toBe(true)
  await expectViewFitsEverywhere(page, 'with the take’s line')
  await note.getByRole('link', { name: 'Jam’s Takes' }).click()
  await expect(page).toHaveURL(/#\/jam$/)
  const takes = page.getByTestId('takes')
  await expect(page.getByRole('combobox', { name: 'Take', exact: true })).toContainText(
    'Song: clicks · C major · 100 BPM',
  )
  await expect(takes.locator('.take-pick optgroup')).toHaveAttribute('label', 'Free takes')
  const roll = takes.locator('.roll-canvas')
  await expect(roll).toHaveAttribute('data-strong', '2')
  await expect(roll).toHaveAttribute('data-chord-tones', '2')
  await expect(roll).toHaveAttribute('data-out', '2') // F and B: C major pentatonic has neither
  await expect(roll).toHaveAccessibleName(/ over Song: clicks, .*2 of 2 on beats 1 and 3/)

  // Replay goes to Song and plays the take over the song from where it started, then stops
  await page.evaluate(() => {
    const w = window as JamWindow
    w.__heard = []
    w.__keyflow!.subscribe((e) => w.__heard!.push({ ...e }))
  })
  await takes.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page).toHaveURL(/#\/song$/)
  await expect.poll(async () => (await info(page))!.paused).toBe(false)
  await expect.poll(async () => (await info(page))!.paused, { timeout: 10_000 }).toBe(true)
  const heard = await page.evaluate(() => (window as JamWindow).__heard!)
  expect(heard.map((e) => `${e.kind} ${e.note}`)).toEqual([
    'noteOn 65',
    'noteOff 65',
    'noteOn 71',
    'noteOff 71',
    'noteOn 60',
    'noteOff 60',
  ])
  // the song ended about where the take did: bar 3's C was played, then Save take
  expect((await info(page))!.time).toBeGreaterThan(5.2)
  expect(await page.evaluate(() => (window as JamWindow).__keyflow!.audio.heldCount())).toBe(0)
})

/** Drags a loop across the waveform, from `a` to `b` s in a song `seconds` long. */
async function dragLoop(page: Page, a: number, b: number, seconds: number) {
  const box = (await page.getByTestId('song-wave').boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + (box.width * a) / seconds, y)
  await page.mouse.down()
  await page.mouse.move(box.x + (box.width * b) / seconds, y, { steps: 5 })
  await page.mouse.up()
}

// P14-T8: a key is enough to play over the song. The keys show its pentatonic as its home chord
// would, a chart may start later than bar 1, and Enter plays and pauses wherever a click left the
// focus, except in a field.
test('a key lights the keys, a chart may open empty, and Enter plays the song', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 12),
  })
  const tempo = page.getByTestId('song-tempo').getByRole('spinbutton')
  await expect(tempo).toHaveValue('100.0')
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  const paused = async () => (await info(page))!.paused
  const key = page.getByTestId('song-key')
  await expect(key).toHaveAttribute('data-status', /done|error/)
  await expect.poll(() => tierOf(page, 60)).toBeNull() // no key yet

  // from the menu, which lets go of the focus as it changes, then again by its chip: C E G the home
  // chord, D and A the scale, F and B neither
  const menu = key.getByLabel('Another key')
  await menu.focus()
  await menu.selectOption({ label: 'C major' })
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(false)
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(true)
  await key.locator('.chip', { hasText: 'C major' }).click()
  await expect(key).toContainText('Solo in C major pentatonic.')
  const tiers = (notes: number[]) => Promise.all(notes.map((n) => tierOf(page, n)))
  const home = ['chord', 'scale', 'chord', 'other', 'chord', 'scale', 'other']
  await expect.poll(() => tiers([60, 62, 64, 65, 67, 69, 71])).toEqual(home)
  await expect(page.getByTestId('song-chart-now')).toHaveText('') // no chord is claimed

  // Enter with the chip focused, twice; then after a loop drag, a speed, and a button clicked
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(false)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect.poll(() => tiers([60, 65])).toEqual(['chord', 'other'])
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(true)
  await dragLoop(page, 2.8, 5.2, 12)
  await expect(page.getByTestId('song-loop')).toContainText('Loop')
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(false)
  // inside it (Chromium cuts a seek's time to the µs)
  expect((await info(page))!.time).toBeGreaterThan((await info(page))!.loop!.start - 0.001)
  await page.getByRole('radiogroup', { name: 'Speed' }).locator('.chip').nth(2).click()
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(true)
  await page.getByRole('button', { name: 'Tap', exact: true }).click()
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(false)
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect.poll(paused).toBe(true)
  // reached by Tab, a button keeps its own Enter, and so does the Tempo field
  await page.getByRole('button', { name: 'Clear loop' }).focus()
  await page.keyboard.press('Enter')
  expect((await info(page))!.loop).toBeNull()
  await tempo.click()
  await page.keyboard.press('Enter')
  expect(await paused()).toBe(true)

  // a chart from bar 3 (5.2 s): the key's scale before it, then its chord, then its top again
  const chart = page.getByTestId('song-chart')
  const field = chart.getByRole('textbox', { name: 'Chords' })
  const now = page.getByTestId('song-chart-now')
  await chart.locator('summary').click()
  await field.fill('| | | F |')
  await expect(chart).toContainText('3 bars from the grid’s first bar line')
  await expectViewFitsEverywhere(page, 'with a chart that opens empty')
  // Enter in the bar's field writes a bar; from the panel's button it plays; Escape closes it
  await field.press('Enter')
  expect(await paused()).toBe(true)
  await page.locator('.song-time').click({ position: { x: 1, y: 1 } })
  await expect(field).toBeHidden()
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('Home')
  await seekedTo(page).toBe(0)
  await page.keyboard.press('ArrowRight') // 5 s, bar 2
  await seekedTo(page).toBe(5)
  await expect(now).toHaveText('Bar 2 → F IV')
  await expect.poll(() => tiers([60, 65])).toEqual(['chord', 'other'])
  await page.keyboard.press('Enter') // across the bar line
  await expect(now).toHaveText('Bar 3 · F IV')
  await expect.poll(() => tiers([65, 64])).toEqual(['chord', 'scale'])
  await page.keyboard.press('Enter')
  await expect.poll(paused).toBe(true)
})

// P14-T8: Record goes round the loop until Save take. A note on beat 3 of every round is stored
// there whatever the player loses at each wrap, is read against the loop's chord, and on Replay
// lands there again in every round, though its wraps are never the recording's.
test('a take goes round the loop, and replays in time in every round', async ({ page }) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 8),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await chart.getByRole('textbox', { name: 'Chords' }).fill('| | F | G |')
  await page.keyboard.press('Escape')
  await dragLoop(page, 2.8, 5.2, 8) // bar 2
  const { loop, grid } = (await info(page))!
  expect(loop!.end - loop!.start).toBeCloseTo(2.4, 1)
  const three = grid!.offset + 6 * 0.6 // beat 3 of bar 2, song s

  // from the loop's start, wherever the playhead was
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await info(page))!.time).toBeGreaterThan(loop!.start + 0.4)
  const record = page.getByTestId('song-record')
  await record.click()
  await expect(record).toHaveText('Save take')
  await page.evaluate(async (beatThree) => {
    const api = (window as JamWindow & DevWindow).__keyflow!
    let last = -Infinity
    for (let round = 0; round < 3; round++) {
      // the round is heard once its first downbeat has moved on with it
      while ((api.groove.runOrigin() ?? -Infinity) < last + 1000)
        await new Promise((r) => setTimeout(r, 5))
      last = api.groove.runOrigin()!
      const at = (beatThree - api.song()!.grid!.offset) * 1000
      await api.inject(
        [
          { kind: 'noteOn', note: 65, velocity: 0.8, at },
          // the first held over the loop's seam, 1.2 s after it
          { kind: 'noteOff', note: 65, at: at + (round === 0 ? 1500 : 200) },
        ],
        last,
      )
    }
  }, three)
  await expect(record).toHaveText('Save take') // still going
  await record.click()
  await expect(record).toHaveText('Record')

  // stored: its loop, and a note on beat 3 of three rounds of exactly the loop's length
  const stored = await page.evaluate(
    () =>
      new Promise<{ events: { kind: string; at: number }[]; song: Record<string, unknown> }>(
        (resolve, reject) => {
          const req = indexedDB.open('keyflow')
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const all = req.result.transaction('takes').objectStore('takes').getAll()
            all.onsuccess = () => {
              req.result.close()
              resolve(all.result.at(-1))
            }
            all.onerror = () => reject(all.error)
          }
        },
      ),
  )
  expect(stored.song.loop).toEqual(loop)
  const length = (loop!.end - loop!.start) * 1000
  const first = (three - (stored.song.at as number)) * 1000
  const presses = stored.events.filter((e) => e.kind === 'noteOn').map((e) => e.at)
  expect(presses).toHaveLength(3)
  presses.forEach((at, n) => expect(Math.abs(at - (first + n * length))).toBeLessThan(10))

  await page.getByTestId('song-note').getByRole('link', { name: 'Jam’s Takes' }).click()
  const roll = page.locator('.roll-canvas')
  await expect(roll).toHaveAttribute('data-strong', '3')
  await expect(roll).toHaveAttribute('data-chord-tones', '3') // F over F in every round

  // replayed: where the song is when each note is due, by the song's own clock
  await page.evaluate(() => {
    const w = window as JamWindow & DevWindow & { __at?: number[]; __held?: number[] }
    w.__at = []
    w.__held = []
    let on = 0
    w.__keyflow!.subscribe((e) => {
      if (e.kind === 'noteOn') on = e.time
      if (e.kind === 'noteOff') w.__held!.push(e.time - on)
      if (e.kind === 'noteOn')
        w.__at!.push(w.__keyflow!.song()!.time - (performance.now() - e.time) / 1000)
    })
  })
  await page.getByTestId('takes').getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page).toHaveURL(/#\/song$/)
  await expect.poll(async () => (await info(page))!.paused).toBe(false)
  await expect.poll(async () => (await info(page))!.paused, { timeout: 15_000 }).toBe(true)
  const at = await page.evaluate(() => (window as Window & { __at?: number[] }).__at!)
  expect(at).toHaveLength(3)
  // within the clock's own error as it starts (takes.ts), and not adding up: a wrap loses 60 to
  // 110 ms, so left in they'd put the third round at least 120 ms off
  for (const t of at) expect(Math.abs(t - three)).toBeLessThan(0.1)
  // the first note still held over the seam
  const [held] = await page.evaluate(() => (window as Window & { __held?: number[] }).__held!)
  expect(held).toBeGreaterThan(1300)
  expect(held).toBeLessThan(1800)
  expect((await info(page))!.loop).toEqual(loop)
})

// A loop to the song's end stops the element before it goes round: not the take (P14-T8).
test('a take goes round a loop that ends with the song', async ({ page }) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 6),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue(/\d/)
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  await page.getByTestId('song-wave').focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight') // 5 s
  await seekedTo(page).toBe(5)
  await page.keyboard.press('[')
  expect((await info(page))!.loop).toEqual({ start: 5, end: 6 })
  const record = page.getByTestId('song-record')
  await record.click()
  await expect(record).toHaveText('Save take')
  const wraps = await page.evaluate(async () => {
    const api = (window as DevWindow).__keyflow!
    let last = 0
    let wraps = 0
    const end = performance.now() + 4500
    while (performance.now() < end) {
      const { time } = api.song()!
      if (time < last - 0.5) wraps++
      last = time
      await new Promise((r) => setTimeout(r, 20))
    }
    return wraps
  })
  expect(wraps).toBeGreaterThan(1)
  await expect(record).toHaveText('Save take')
  await page.keyboard.press('Enter') // pauses, so it's saved: nothing played, so no take
  await expect(record).toHaveText('Record')
  expect((await info(page))!.paused).toBe(true)
})

// Slash chords (P8-T1): a chart's F/G lights its bass G as a chord tone, the readout writes the
// bass, and F over G played through the simulated source is named F/G.
test('a chart’s slash chord lights its bass, and F over G is named F/G', async ({ page }) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 8),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await chart.getByRole('textbox', { name: 'Chords' }).fill('| C/E | F/G |')
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')
  // at 5 s, bar 2: F/G, its bass G a chord tone beside F's own, E only in the scale
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('song-chart-now')).toHaveText('Bar 2 · F/G IV/5 → C/E I/3')
  for (const [note, tier] of [
    [67, 'chord'],
    [65, 'chord'],
    [64, 'scale'],
  ] as const)
    await expect.poll(() => tierOf(page, note)).toBe(tier)
  await page.evaluate(
    (e) => (window as JamWindow).__keyflow!.inject(e),
    [55, 65, 69, 72].map((note) => ({ kind: 'noteOn', note })),
  )
  await expect(page.getByTestId('chord-name')).toHaveText('F/G · IV') // in the song’s key, not Jam’s
  await page.evaluate(
    (e) => (window as JamWindow).__keyflow!.inject(e),
    [55, 65, 69, 72].map((note) => ({ kind: 'noteOff', note })),
  )
})

// P5-T12: the chart readout is big over the waveform's centre, readable from the stand: the chord
// now centred on the waveform just above it, the bar and the next chord either side and smaller,
// none of it running into the name or the time, and the view still fits, at both sizes.
test('the chart readout stands big over the waveform’s centre', async ({ page }) => {
  await open(page)
  // the head row's placing leaves the drop area's heading centred
  const centreOf = (s: string) =>
    page.locator(s).evaluate((e) => {
      const b = e.getBoundingClientRect()
      return b.left + b.width / 2
    })
  expect(
    Math.abs((await centreOf('.song-drop .song-name')) - (await centreOf('.song-drop'))),
  ).toBeLessThanOrEqual(2)
  await page.getByTestId('song-file').setInputFiles({
    name: 'a song with a rather long name for its row.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 32),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  const field = chart.getByRole('textbox', { name: 'Chords' })
  await field.fill(
    '| Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | Am7 | Bm7b5 | Em7 |',
  )
  await field.press('Escape')
  // 25 s is bar 11 (a bar is 2.4 s from 0.4 s): the widest readout this chart has
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  const now = page.getByTestId('song-chart-now')
  await expect(now).toHaveText('Bar 11 · Bm7♭5 viiø7 → Em7 iii7')
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectTextFont(page)
    const m = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      const size = (s: string) => parseFloat(getComputedStyle(document.querySelector(s)!).fontSize)
      return {
        wave: box('.song-wave').toJSON() as DOMRect,
        chord: box('.chart-chord').toJSON() as DOMRect,
        bar: box('.chart-bar').toJSON() as DOMRect,
        next: box('.chart-next').toJSON() as DOMRect,
        name: box('.song-name').toJSON() as DOMRect,
        time: box('.song-time').toJSON() as DOMRect,
        sizes: [size('.chart-chord'), size('.chart-bar'), size('.chart-next')],
      }
    })
    const at = `at ${size.width}`
    const [chord, bar, next] = m.sizes as [number, number, number]
    expect(chord, `the chord now is big ${at}`).toBeGreaterThanOrEqual(32)
    expect(Math.max(bar, next), `the bar and the next chord are smaller ${at}`).toBeLessThanOrEqual(
      chord * 0.6,
    )
    const centre = (b: DOMRect) => b.left + b.width / 2
    expect(
      Math.abs(centre(m.chord) - centre(m.wave)),
      `centred on the waveform ${at}`,
    ).toBeLessThanOrEqual(2)
    expect(m.chord.bottom, `just over the waveform ${at}`).toBeLessThanOrEqual(m.wave.top)
    expect(m.wave.top - m.chord.bottom, at).toBeLessThanOrEqual(16)
    expect(m.bar.right, `the bar before the chord ${at}`).toBeLessThanOrEqual(m.chord.left)
    expect(m.next.left, `the next chord after it ${at}`).toBeGreaterThanOrEqual(m.chord.right)
    expect(m.name.right, `the name clear of the bar ${at}`).toBeLessThanOrEqual(m.bar.left)
    expect(m.next.right, `the next chord clear of the time ${at}`).toBeLessThanOrEqual(m.time.left)
  }
  await expectViewFitsEverywhere(page, 'with the chart readout')
})

// P5-T8 (from P5-T7's audit): the controls row stays one line in its widest state, recording a loop
// past 10:00, and the Tempo field wears the house input look, not the browser's.
test('the controls row holds one line while recording a long loop, and Tempo is a house field', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'Late Night Groove (extended mix).wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 640, 8000), // 10:40
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  await expect(page.getByRole('combobox', { name: 'Another key' })).toBeVisible()
  const tempo = page.getByTestId('song-tempo').getByRole('spinbutton', { name: 'Tempo' })
  const look = await tempo.evaluate((el) => {
    const s = getComputedStyle(el)
    const select = getComputedStyle(document.querySelector('.song-key select')!)
    return {
      size: s.fontSize,
      same: ['fontSize', 'backgroundColor', 'borderTopColor', 'borderTopLeftRadius', 'color'].every(
        (p) => s[p as 'fontSize'] === select[p as 'fontSize'],
      ),
    }
  })
  expect(parseFloat(look.size)).toBeGreaterThanOrEqual(14)
  expect(look.same, 'the Tempo field looks like the key menu').toBe(true)

  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await page.getByRole('combobox', { name: 'Another key' }).selectOption({ label: 'C major' })
  // a loop 10:00–10:20, set at the playhead
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('End')
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('BracketLeft')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('BracketRight')
  await expect(page.getByTestId('song-loop')).toContainText('Loop 10:00–10:20')
  const record = page.getByTestId('song-record')
  const oneLine = () =>
    page.locator('.song-controls').evaluate((row) => {
      // by centres: the row centres its children, so a 40px chip and a 44px button share a line
      const mids = [...row.children].map((c) => {
        const b = c.getBoundingClientRect()
        return b.top + b.height / 2
      })
      return Math.round(Math.max(...mids) - Math.min(...mids))
    })
  const width = () => record.evaluate((b) => b.getBoundingClientRect().width)
  const idle = await width()
  await record.click()
  await expect(record).toHaveText('Save take')
  expect(await width(), 'Record and Save take take the same room').toBeCloseTo(idle, 0)
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    await expectTextFont(page)
    expect(await oneLine(), `the row wraps at ${size.width}`).toBeLessThanOrEqual(2)
  }
  await expectViewFitsEverywhere(page, 'recording a loop past 10:00')
  await record.click()
  await expect(record).toHaveText('Record')
})

// The P5-T7 audit's Record and loop fixes: Record with sound off turns it on as it records, the
// key line says the take needs the key, and the waveform's keys are told in a "?" that opens
// upward, clear of the dock.
test('Record turns sound on, the key line says why it waits, and the waveform keys have a tip', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('song-file').setInputFiles({
    name: 'clicks.wav',
    mimeType: 'audio/wav',
    buffer: clicksWav(100, 0.4, 8),
  })
  await expect(page.getByTestId('song-tempo').getByRole('spinbutton')).toHaveValue('100.0')
  const key = page.getByTestId('song-key')
  await expect(key).toHaveAttribute('data-status', /done|error/)
  await expect(key).toContainText('to record over the song')
  const record = page.getByTestId('song-record')
  await expect(record).toBeDisabled()
  await key.getByLabel('Another key').selectOption({ label: 'C major' })
  await expect(key).toContainText('Solo in C major pentatonic.')
  const status = page.getByTestId('audio-status')
  await expect(status).not.toHaveAttribute('data-status', 'running')
  await expect(record).toBeEnabled()
  await record.click()
  await expect(record).toHaveText('Save take')
  await expect(status).toHaveAttribute('data-status', 'running')
  await record.click()
  await expect(record).toHaveText('Record')

  // with the "?" and no loop, the controls row is still one line everywhere
  for (const size of FIT_SIZES) {
    await page.setViewportSize(size)
    const spread = await page.locator('.song-controls').evaluate((row) => {
      const mids = [...row.children].map((c) => {
        const b = c.getBoundingClientRect()
        return b.top + b.height / 2
      })
      return Math.round(Math.max(...mids) - Math.min(...mids))
    })
    expect(spread, `the row wraps at ${size.width}`).toBeLessThanOrEqual(2)
  }
  await page.setViewportSize(FIT_SIZES[0])
  const tip = page.getByRole('button', { name: 'About the waveform’s keys' })
  await tip.hover()
  const sentence = page.getByRole('tooltip').filter({ hasText: 'Delete clears the loop' })
  await expect(sentence).toBeVisible()
  const [s, t] = await Promise.all([sentence.boundingBox(), tip.boundingBox()])
  expect(s!.y + s!.height, 'the sentence opens upward').toBeLessThanOrEqual(t!.y)
})

// Song memory (the backlog's, from P5-T5): a song's confirmed key, corrected grid, loop and chart
// are stored under its file's name and length, never its audio, and come back when the same file
// is loaded after a reload. Another file starts over.
const storedSongs = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const req = indexedDB.open('keyflow')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const all = req.result.transaction('songs').objectStore('songs').getAll()
          all.onsuccess = () => {
            req.result.close()
            resolve(all.result)
          }
          all.onerror = () => reject(all.error)
        }
      }),
  )

test('a song’s key, grid, loop and chart come back with its file after a reload', async ({
  page,
}) => {
  const file = { name: 'clicks.wav', mimeType: 'audio/wav', buffer: clicksWav(100, 0.4, 12) }
  await open(page)
  await page.getByTestId('song-file').setInputFiles(file)
  const tempo = page.getByTestId('song-tempo').getByRole('spinbutton', { name: 'Tempo' })
  await expect(tempo).toHaveValue('100.0')
  const key = page.getByTestId('song-key')
  await expect(key).toHaveAttribute('data-status', /done|error/)

  await key.getByLabel('Another key').selectOption({ label: 'F major' })
  // the app's own grid isn't stored: the song is read again on opening (P9-T5)
  await expect
    .poll(async () => (await storedSongs(page))[0]?.key)
    .toEqual({ tonic: 5, mode: 'major' })
  expect((await storedSongs(page))[0]!.grid).toBeNull()
  await tempo.fill('96')
  await tempo.press('Enter')
  await page.getByTestId('song-tempo').getByRole('button', { name: 'Line up the grid' }).click()
  await page.getByTestId('song-tempo').getByRole('button', { name: 'Grid 10 ms earlier' }).click()
  const wave = page.getByTestId('song-wave')
  await wave.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight') // 5 s
  await expect.poll(async () => (await info(page))!.time).toBe(5)
  await page.keyboard.press(']')
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await chart.getByRole('textbox', { name: 'Chords' }).fill('| F | ii7 V7 |')
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')
  const before = (await info(page))!
  expect(before.loop).not.toBeNull()

  // stored as metadata only: these five fields, no audio
  await expect.poll(async () => (await storedSongs(page))[0]?.chart).toBe('| F | ii7 V7 |')
  const [row] = await storedSongs(page)
  expect(Object.keys(row!).sort()).toEqual(['chart', 'grid', 'id', 'key', 'loop'])
  expect(row).toMatchObject({ id: `clicks.wav:${file.buffer.length}`, key: { tonic: 5 } })

  await page.reload()
  await open(page)
  await page.getByTestId('song-file').setInputFiles(file)
  await expect(key.getByRole('radio', { name: 'F major' })).toBeChecked()
  await expect(tempo).toHaveValue('96.0')
  await expect.poll(async () => (await info(page))!.grid).toEqual(before.grid)
  expect((await info(page))!.loop).toEqual(before.loop)
  await chart.locator('summary').click()
  await expect(chart.getByRole('textbox', { name: 'Chords' })).toHaveValue('| F | ii7 V7 |')
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')

  // another file starts over, and the first one's memory stays
  await load(page, 'tone.wav')
  await expect(key).toHaveAttribute('data-status', 'done')
  await expect(key.locator('input:checked')).toHaveCount(0)
  expect((await info(page))!.loop).toBeNull()
  // an edit on it saves under its own id, after any stray save of the switch would have landed:
  // the first song's row is still exactly as it was saved, the restore and the switch wrote nothing
  await key.getByLabel('Another key').selectOption({ label: 'G major' })
  await expect
    .poll(async () => (await storedSongs(page)).find((r) => String(r.id).startsWith('tone.wav:')))
    .toMatchObject({ key: { tonic: 7 }, chart: '', loop: null })
  expect((await storedSongs(page)).find((r) => r.id === row!.id)).toEqual(row)
})

import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'

// The Song view (P5-T1): a local file loads by the picker or a drop, decodes for the waveform,
// and plays through a media element that keeps the pitch when slowed. The fixtures are a 1 s,
// 440 Hz tone made with ffmpeg (tests/fixtures/audio/). How the slowed pitch sounds is the
// manual check (docs/manual-tests/P5-T1.md).

interface SongInfo {
  time: number
  rate: number
  preservesPitch: boolean
  paused: boolean
  duration: number
  sampleRate: number | null
}
type DevWindow = Window & { __keyflow?: { song(): SongInfo | null } }

const FIXTURES = 'tests/fixtures/audio'
const info = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.song())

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

test('a song plays, slows without changing pitch, seeks, and stops when you leave', async ({
  page,
}) => {
  await open(page)
  await expect(page.getByTestId('song')).toContainText('Drop a song you own here')
  await load(page, 'tone.mp3')
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await expect(page.getByTestId('song')).toContainText('tone.mp3')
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
  await expect(page.getByTestId('song')).toContainText('tone.ogg')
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
  await expect(page.getByTestId('song')).toContainText('Drop it to load it')
  await page.dispatchEvent('.topbar', 'drop', { dataTransfer: drop })
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  await expect(page.getByTestId('song')).toContainText('dropped.ogg')
  expect(page.url()).toContain('#/song')
})

// The key finder (P5-T3): a synthetic Am–Dm–E–Am (two seconds a chord) goes through the real
// worker and FFT; the user confirms a guess or picks another key. The maths is in key.test.ts.
function chordsWav(chords: number[][], rate = 22050, seconds = 2): Buffer {
  const n = chords.length * seconds * rate
  const wav = Buffer.alloc(44 + n * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + n * 2, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20) // PCM
  wav.writeUInt16LE(1, 22) // mono
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const notes = chords[Math.floor(i / (seconds * rate))]!
    let v = 0
    for (const m of notes) {
      const hz = 440 * 2 ** ((m - 69) / 12)
      for (let h = 1; h <= 3; h++) v += Math.sin((2 * Math.PI * hz * h * i) / rate) / h
    }
    wav.writeInt16LE(Math.round((v / notes.length / 2) * 32767), 44 + i * 2)
  }
  return wav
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
  await expect(key).toContainText('Playing in A minor.')
  // a key outside the guesses gets a chip of its own
  await key.getByLabel('Another key').selectOption({ label: 'E♭ major' })
  await expect(key.getByRole('radio', { name: 'E♭ major' })).toBeChecked()
  await expect(chips).toHaveCount(4)
  await expectViewFitsEverywhere(page, 'with a key found')
  // a second song starts over: the first one's pick doesn't carry across
  await page.getByTestId('song-file').setInputFiles(`${FIXTURES}/tone.wav`)
  await expect(key).toHaveAttribute('data-status', 'done')
  await expect(key.getByRole('radio', { name: 'E♭ major' })).toHaveCount(0)
  await expect(key.locator('input:checked')).toHaveCount(0)
})

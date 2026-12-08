import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { accuracyLine, chordAccuracy, type Candidate } from './chordAccuracy.ts'
import { wavOf } from './wav.ts'

// The user's own songs through the Song view (P5-T3, T4, T5's manual steps on real recordings):
// the key found, the worker done, the tempo heard, the grid on the first downbeat and the typed
// chart bar by bar. LOCAL ONLY: the songs and their list stay in `local/songs` (gitignored), or
// the folder KEYFLOW_SONGS names; nothing from them is committed or uploaded, and without a
// songs.json there the real-song tests skip, so CI runs only the synthetic song.
//
// songs.json: [{ "file": "funk.mp3", "key": "F minor", "bpm": 104,
//                "chords": "| Fm7 | Bb7 | Ebmaj7 | Cm7 |", "firstBeat": 0.42, "lastBeat": 241.9,
//                "variations": [{ "time": "1:05", "chord": "Bb9" }] }]
// firstBeat (s to the first downbeat) is optional, but without it bars are timed from the app's
// own grid, so the chart check proves only the bar count: give it before this spec stands in for
// P5-T4's or P5-T5's step. The chart check is to the bar (a seek mid-bar), not the beat.
// lastBeat (s to a downbeat near the end, optional, with firstBeat) reports how far the grid has
// drifted off the music by then (P9-T5), never asserted.
// variations (optional) are the user's notes: a timed one ({ time "m:ss", chord }) is reported
// beside the chord the chart shows there, never asserted; any other entry (a section) is ignored.
// The chord suggestions (P9-T1) print one accuracy line per song (chordAccuracy.ts has the rule),
// numbers only: the chart and the chords stay out of the log.
// Browsers are muted.

interface SongCase {
  file: string
  key: string
  bpm: number
  chords: string
  firstBeat?: number
  lastBeat?: number
  variations?: { time?: string; chord?: string }[]
  /** A synthetic song's top-1 chord hit rate, asserted. */
  top1?: number
  /** A synthetic song's bar 1 is found by the app, with no Beat 1 press (P9-T5). */
  bar1?: boolean
  /** A synthetic song's beats of clicks before its first chord. */
  pickup?: number
  /** A synthetic song's first click, s: 0.4 unless given. */
  start?: number
}
interface SongInfo {
  duration: number
  grid: { bpm: number; offset: number } | null
}
interface BarChords {
  start: number
  segments: { beat: number; chords: Candidate[] }[]
}
type DevWindow = Window & {
  __keyflow?: {
    song(): SongInfo | null
    chords(): BarChords[] | null
    chordModel: { request(): void; status(): string }
  }
}
type Input = string | { name: string; mimeType: string; buffer: Buffer }

const info = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.song()!)
/** "Bb major" as the app writes it: "B♭ major". */
const pretty = (s: string) => s.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯')
/** A chord's root, flats and sharps in ASCII: "E♭maj7" and "Ebmaj7" both read "Eb". */
const root = (chord: string) =>
  /^[A-G][b#♭♯]?/.exec(chord)?.[0].replace('♭', 'b').replace('♯', '#') ?? null

/** Clicks the waveform at `t` s. */
async function seek(page: Page, t: number) {
  const wave = page.getByTestId('song-wave')
  const box = (await wave.boundingBox())!
  await wave.click({ position: { x: (box.width * t) / (await info(page)).duration, y: 4 } })
}

/**
 * Loads a song and checks it against what the user knows of it, softly, so one miss doesn't hide
 * the rest; returns what's worth reporting (which chip, half or double, Beat 1 presses).
 */
async function checkSong(page: Page, c: SongCase, input: Input): Promise<string[]> {
  const notes: string[] = []
  await page.goto('/#/song')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByTestId('song-file').setInputFiles(input)
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready', {
    timeout: 60_000,
  })

  // P5-T3: the worker finishes (the manual check allowed about 10 s for a 5-minute song) and the
  // key is among its chips; then it's confirmed, as the user would
  const started = Date.now()
  const key = page.getByTestId('song-key')
  // the page answers while it listens: Play and Pause work
  if ((await key.getAttribute('data-status')) !== 'done') {
    await page.getByRole('button', { name: 'Play' }).click()
    await page.getByRole('button', { name: 'Pause' }).click()
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
  }
  await expect(key).toHaveAttribute('data-status', 'done', { timeout: 30_000 })
  const took = (Date.now() - started) / 1000
  notes.push(`key heard in ${took.toFixed(1)} s`)
  expect.soft(took, 'the key heard within about 10 s').toBeLessThan(12)
  const chips = await key.locator('.chip').allTextContents()
  const want = pretty(c.key)
  const at = chips.indexOf(want)
  notes.push(`key chips ${chips.join(', ')}: ${at < 0 ? 'missing' : `chip ${at + 1}`}`)
  expect.soft(at, `${want} among the key chips ${chips.join(', ')}`).toBeGreaterThanOrEqual(0)
  if (at >= 0) await key.locator('.chip').nth(at).click()
  else await key.getByLabel('Another key').selectOption({ label: want })

  // the chords read, and with them bar 1 placed (P9-T5): the grid as the user meets it
  await page.waitForFunction(() => (window as DevWindow).__keyflow!.chords() !== null, null, {
    timeout: 60_000,
  })
  notes.push(`chords heard in ${((Date.now() - started) / 1000).toFixed(1)} s`)

  // P5-T4: the tempo within 2%, or half or double, fixed in one press as the user would
  const tempo = page.getByTestId('song-tempo')
  const heard = (await info(page)).grid
  expect.soft(heard, 'a tempo heard').not.toBeNull()
  if (!heard) return notes
  const off = (x: number) => Math.abs(x - 1)
  const ratio = heard.bpm / c.bpm
  notes.push(`tempo heard ${heard.bpm.toFixed(1)} for ${c.bpm}`)
  if (off(ratio * 2) < 0.02 || off(ratio / 2) < 0.02) {
    notes.push(ratio < 1 ? 'half: Double fixed it' : 'double: Half fixed it')
    await tempo.getByRole('button', { name: ratio < 1 ? 'Double' : 'Half' }).click()
  } else expect.soft(off(ratio), `tempo ${heard.bpm} within 2% of ${c.bpm}`).toBeLessThan(0.02)

  // the grid's first bar line within 30 ms of the first downbeat, give or take whole beats, which
  // Beat 1 moves (as the user would)
  let grid = (await info(page)).grid!
  const beat = 60 / grid.bpm
  if (c.firstBeat !== undefined) {
    const beats = (grid.offset - c.firstBeat) / beat
    const drift = (beats - Math.round(beats)) * beat
    notes.push(`grid ${(drift * 1000).toFixed(0)} ms from the first downbeat`)
    expect.soft(Math.abs(drift), 'the grid within 30 ms of firstBeat').toBeLessThan(0.03)
    const presses = ((Math.round(beats) % 4) + 4) % 4 // later moves Beat 1 a beat later
    // bar 1 is the song's first bar, not one a whole bar later (P9-T7)
    if (c.bar1) expect.soft(Math.abs(Math.round(beats)), 'bar 1 found with no Beat 1 press').toBe(0)
    if (c.lastBeat !== undefined) {
      const late = (grid.offset - c.lastBeat) / beat
      const drift = (late - Math.round(late)) * beat
      notes.push(`grid ${(drift * 1000).toFixed(0)} ms from the downbeat at lastBeat`)
    }
    if (presses) {
      notes.push(`Beat 1 needed ${presses === 3 ? '1 press later' : `${presses} earlier`}`)
      await tempo.getByRole('button', { name: 'Line up the grid' }).click()
      const name = presses === 3 ? 'Beat 1 a beat later' : 'Beat 1 a beat earlier'
      for (let i = 0; i < (presses === 3 ? 1 : presses); i++)
        await tempo.getByRole('button', { name }).click()
      await tempo.getByRole('button', { name: 'Line up the grid' }).click()
      grid = (await info(page)).grid!
    }
  }

  // P9-T1: the chord suggestions on the grid in use, scored against the chart
  const barLength = (4 * 60) / grid.bpm
  const duration = (await info(page)).duration
  // the same line for the in-house suggestions, then the chord model's (P9-T4)
  for (const who of ['chords', 'model chords']) {
    if (who === 'model chords') {
      await page.evaluate(() => (window as DevWindow).__keyflow!.chordModel.request())
      await expect
        .poll(() => page.evaluate(() => (window as DevWindow).__keyflow!.chordModel.status()), {
          timeout: 120_000,
        })
        .toBe('done')
    }
    const suggested = await page.evaluate(() => (window as DevWindow).__keyflow!.chords()!)
    const suggestAt = (t: number) => {
      const index = Math.floor((t - grid.offset) / barLength)
      const b = suggested[index]
      // the beat from the same base as the bar, so rounding can't put it at -1
      const beat = Math.max(0, Math.floor((t - grid.offset) / (barLength / 4)) - 4 * index)
      return b?.segments.findLast((s) => s.beat <= beat)?.chords ?? []
    }
    const scored = chordAccuracy(
      c.chords,
      { bpm: grid.bpm, start: grid.offset, duration, align: c.firstBeat === undefined },
      suggestAt,
    )
    console.log(`[songs] ${who} ${c.file}: ${accuracyLine(scored)}`)
    if (c.top1 !== undefined && who === 'chords')
      expect.soft(scored.top1, `chords: ${accuracyLine(scored)}`).toBeGreaterThanOrEqual(c.top1)
  }

  // P5-T5: the chart, typed bar by bar, reads the right bar at the first, a middle and the last
  // full bar, timed from the song's own tempo (and first downbeat, if given): a grid that drifts
  // from the music reads the wrong bar by the end. Then the chord, where named by symbol.
  const chart = page.getByTestId('song-chart')
  await chart.locator('summary').click()
  await chart.getByRole('textbox', { name: 'Chords' }).fill(c.chords)
  await expect.soft(chart).toContainText('from the grid’s first bar line')
  await chart.getByRole('textbox', { name: 'Chords' }).press('Escape')
  const bars = c.chords.split('|').map((b) => b.trim())
  const typed = bars.slice(bars[0] === '' ? 1 : 0, bars.at(-1) === '' ? -1 : undefined)
  const bar = (4 * 60) / c.bpm
  // the app counts its first bar from the first downbeat folded into the song's first bar
  const start = c.firstBeat === undefined ? grid.offset : c.firstBeat % bar
  const last = Math.floor(((await info(page)).duration - start) / bar) - 1
  const now = page.getByTestId('song-chart-now')
  // the chord, then its numeral (P8-T5)
  const shownChord = async () => (await now.textContent())?.split(' · ')[1]?.split(' ')[0] ?? ''
  for (const n of [...new Set([0, Math.floor(last / 2), last])]) {
    await seek(page, start + (n + 0.5) * bar)
    await expect.soft(now, `bar ${n + 1}`).toHaveText(new RegExp(`^Bar ${n + 1} · `))
    notes.push(`bar ${n + 1} reads "${await now.textContent()}"`)
    const chords = typed[n % typed.length]!.split(/\s+/)
    const chord = chords[0]!
    // one chord a bar only (a bar's chords split it, so mid-bar may be the second); not a
    // numeral, % or a held bar
    if (chords.length > 1 || root(chord) === null) continue
    const shown = await shownChord()
    expect.soft(root(shown), `bar ${n + 1} reads ${chord}`).toBe(root(chord))
  }
  // the user's timed notes, reported only: the chart is a loop, a song's variations aren't in it
  for (const v of c.variations ?? []) {
    const time = typeof v?.time === 'string' ? /^(\d+):(\d\d)$/.exec(v.time) : null
    if (!time || !v.chord) continue
    const t = Number(time[1]) * 60 + Number(time[2])
    if (!(t < (await info(page)).duration)) continue // not a time in this song
    await seek(page, t)
    // the readout follows the seek a frame later: wait for the bar the app's grid puts there
    const g = (await info(page)).grid!
    const n = Math.floor((t - g.offset) / ((4 * 60) / g.bpm)) + 1
    await expect(now)
      .toHaveText(new RegExp(`^Bar ${n} · `), { timeout: 2000 })
      .catch(() => {}) // reported either way
    notes.push(`at ${v.time} noted ${v.chord}, chart shows "${await now.textContent()}"`)
  }
  return notes
}

// A synthetic song for CI: Am Dm E Am at 100 BPM from 0.4 s (or `start`), twice, a click on every
// beat; a pickup's clicks come first and move the chords later.
function synthetic(pickup = 0, start = 0.4): Buffer {
  const rate = 22050
  const [bpm, bars] = [100, 8]
  const first = start + (pickup * 60) / bpm
  const bar = (4 * 60) / bpm
  const chords = [
    [57, 60, 64],
    [62, 65, 69],
    [64, 68, 71],
    [57, 60, 64],
  ]
  const samples = new Float32Array(Math.ceil((first + bars * bar + 1) * rate))
  for (let i = Math.round(first * rate); i < samples.length; i++) {
    const t = i / rate
    const notes = chords[Math.max(0, Math.floor((t - first) / bar)) % 4]!
    let v = 0
    for (const m of notes) v += Math.sin((2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * i) / rate)
    samples[i] = (0.25 * v) / notes.length
  }
  for (let b = -pickup; first + (b * 60) / bpm < samples.length / rate; b++) {
    const at = Math.round((first + (b * 60) / bpm) * rate)
    for (let i = 0; i < 0.02 * rate && at + i < samples.length; i++)
      samples[at + i]! +=
        0.6 * Math.exp(-i / (0.004 * rate)) * Math.sin((2 * Math.PI * 1000 * i) / rate)
  }
  return wavOf(samples, rate)
}

// The second as if it were at half what's heard (Half fixes it), its first downbeat a bar in.
for (const c of [
  {
    file: 'a.wav',
    key: 'A minor',
    bpm: 100,
    chords: '| Am | Dm | E | Am |',
    firstBeat: 0.4,
    top1: 1,
  },
  { file: 'b.wav', key: 'A minor', bpm: 50, chords: '| E Am | Am Dm |', firstBeat: 5.2 },
  // P9-T5: two beats of clicks before the first chord; bar 1 is where the chords start
  {
    file: 'c.wav',
    key: 'A minor',
    bpm: 100,
    chords: '| Am | Dm | E | Am |',
    firstBeat: 1.6,
    bar1: true,
    pickup: 2,
  },
  // P9-T7: on its first downbeat at 0:00, as a trimmed file is; bar 1 is the first bar, not the second
  {
    file: 'd.wav',
    key: 'A minor',
    bpm: 100,
    chords: '| Am | Dm | E | Am |',
    firstBeat: 0,
    bar1: true,
    start: 0,
  },
])
  test(`the song checks pass on synthetic ${c.file} at ${c.bpm} BPM`, async ({ page }, info) => {
    test.setTimeout(90_000)
    const buffer = synthetic(c.pickup, c.start)
    const notes = await checkSong(page, c, { name: c.file, mimeType: 'audio/wav', buffer })
    console.log(`[songs] synthetic ${c.file}: ${notes.join('; ')}`)
    expect(info.errors).toEqual([]) // the soft checks too
  })

const dir = process.env.KEYFLOW_SONGS ?? join(process.cwd(), 'local', 'songs')
const list = join(dir, 'songs.json')
const songs: SongCase[] = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : []
test.describe('your songs (local only)', () => {
  test.skip(songs.length === 0, 'no songs.json in local/songs or KEYFLOW_SONGS')
  for (const c of songs)
    test(c.file, async ({ page }, info) => {
      test.setTimeout(180_000)
      const notes = await checkSong(page, c, join(dir, c.file))
      for (const n of notes) info.annotations.push({ type: 'song', description: n })
      console.log(`[songs] ${info.project.name} ${c.file}: ${notes.join('; ')}`)
    })
  if (songs.length === 0) test('none listed', () => {})
})

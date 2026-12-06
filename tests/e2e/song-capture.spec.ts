import { expect, test, type Page } from '@playwright/test'
import { pitchHz, windowStats } from '../../src/dev/signal.ts'

// The Song view's sound, captured from its media element (P5-T1's manual step 2, automated): a
// 440 Hz tone slowed to 75% and 50% still sounds at 440 Hz. The element is the app's own `new
// Audio()`, found by wrapping the constructor before the page loads; its stream (captureStream,
// Firefox's mozCaptureStream) is read while it plays, so the browsers' muting doesn't matter. How
// the stretch sounds (smearing, warble) and a loop's seam stay with the ear: a live capture's gaps
// can't be told apart from the browser's own.

type W = Window & { __audios?: HTMLAudioElement[]; __keyflow?: unknown }

/** Plays the song from 0.5 s at `rate` and returns ~1.2 s of what it sounds, mono. */
function capture(page: Page) {
  return page.evaluate(async () => {
    const el = (window as W).__audios![0]!
    el.currentTime = 0.5
    const media = el as HTMLAudioElement & {
      captureStream?: () => MediaStream
      mozCaptureStream?: () => MediaStream
    }
    await el.play()
    const stream = media.captureStream ? media.captureStream() : media.mozCaptureStream!()
    // its track can come a moment after (Firefox)
    if (!stream.getAudioTracks().length)
      await new Promise((r) => stream.addEventListener('addtrack', r, { once: true }))
    const ctx = new AudioContext()
    // shortcut: ScriptProcessorNode is deprecated but in both engines; an AudioWorklet if it goes
    const tap = ctx.createScriptProcessor(4096, 1, 1)
    const samples: number[] = []
    tap.onaudioprocess = (e) => samples.push(...e.inputBuffer.getChannelData(0))
    ctx.createMediaStreamSource(stream).connect(tap)
    tap.connect(ctx.destination)
    await new Promise((r) => setTimeout(r, 1200))
    el.pause()
    await ctx.close()
    return { rate: ctx.sampleRate, samples }
  })
}

test('a song slowed to 75% and 50% keeps its pitch', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const Audio = window.Audio
    const made: HTMLAudioElement[] = ((window as W).__audios = [])
    window.Audio = function (src?: string) {
      const el = new Audio(src)
      made.push(el)
      return el
    } as unknown as typeof window.Audio
  })
  await page.goto('/#/song')
  await page.waitForFunction(() => (window as W).__keyflow !== undefined)
  await page.getByTestId('song-file').setInputFiles('tests/fixtures/audio/tone6.ogg')
  await expect(page.getByTestId('song')).toHaveAttribute('data-status', 'ready')
  for (const speed of ['100%', '75%', '50%']) {
    await page.getByRole('radio', { name: speed }).check()
    // a capture that missed the stream's start reads silent under load (Firefox): up to 3 tries
    let { rate, samples } = await capture(page)
    for (let i = 0; i < 2 && windowStats(samples, rate, 0.3, 0.9).rmsDb < -40; i++)
      ({ rate, samples } = await capture(page))
    expect(windowStats(samples, rate, 0.3, 0.9).rmsDb, `it sounds at ${speed}`).toBeGreaterThan(-40)
    // searched within an octave around it, so half the pitch (a slowed tape) finds nothing near 440
    const hz = pitchHz(samples, rate, 0.3, 0.9, 300, 560)
    expect(hz, `the pitch at ${speed}`).not.toBeNull()
    expect(Math.abs(hz! / 440 - 1), `${hz} Hz at ${speed}`).toBeLessThan(0.01)
  }
  expect(errors).toEqual([])
})

import { expect, test, type Page } from '@playwright/test'
import { pedalDrawer } from './sound.ts'

// A pedal tap moves a right answer on (P2-T19, P2-T33), with the pedal as the YPT-380 sends it:
// raw bytes through the real MIDI parser, CC64 on channels 1 to 3 with channel 3 always 0, and
// note-offs as velocity-0 note-ons. Audio is on, so the engine hears every event first, as on the
// real keyboard. The timings are a person's: a foot that lands before the last finger lifts, and
// a tap slower than a finger's.

interface DevApi {
  drill(item: string): void
  replay(fixture: unknown): Promise<void>
}
type DevWindow = Window & { __keyflow?: DevApi }
type Msg = { t: number; data: number[] }

const E_MINOR = [64, 67, 71]
const on = (t: number, n: number): Msg => ({ t, data: [0x90, n, 100] })
const off = (t: number, n: number): Msg => ({ t, data: [0x90, n, 0] })
const press = (t: number): Msg[] => [
  { t, data: [0xb0, 64, 127] },
  { t, data: [0xb1, 64, 127] },
  { t, data: [0xb2, 64, 0] }, // channel 3 says up even on a press
]
const lift = (t: number): Msg[] => [0xb0, 0xb1, 0xb2].map((s) => ({ t, data: [s, 64, 0] }))
const chord = (t: number, f: typeof on) => E_MINOR.map((n) => f(t, n))

function fixture(messages: Msg[]) {
  const sorted = [...messages].sort((a, b) => a.t - b.t)
  return {
    format: 'keyflow-midi-fixture',
    version: 1,
    description: 'Synthetic: YPT-380 pedal bursts around a drill answer (P2-T33)',
    devices: ['Digital Keyboard-1'],
    browser: 'synthetic',
    recordedAt: '2026-11-29',
    durationMs: sorted.at(-1)!.t,
    dropped: { clock: 0, activeSensing: 0, otherRealtime: 0 },
    messages: sorted,
  }
}

const CASES: { name: string; moves: boolean; messages: Msg[] }[] = [
  {
    name: 'a quick tap once every key is up',
    moves: true,
    messages: [...chord(0, on), ...chord(300, off), ...press(700), ...lift(900)],
  },
  {
    name: 'the foot lands before the last finger lifts',
    moves: true,
    messages: [
      ...chord(0, on),
      off(450, 64),
      off(480, 67),
      ...press(500),
      off(560, 71),
      ...lift(700),
    ],
  },
  {
    name: 'a slow tap (550 ms)',
    moves: true,
    messages: [...chord(0, on), ...chord(300, off), ...press(700), ...lift(1250)],
  },
  {
    name: 'a tap with the chord still held',
    moves: false,
    messages: [...chord(0, on), ...press(400), ...lift(600), ...chord(900, off)],
  },
  {
    name: 'a note played under a quick tap',
    moves: false,
    messages: [
      ...chord(0, on),
      ...chord(300, off),
      ...press(700),
      on(750, 60),
      off(850, 60),
      ...lift(950),
    ],
  },
  {
    name: 'the pedal already down while answering',
    moves: false,
    messages: [...press(0), ...chord(100, on), ...chord(400, off), ...lift(700)],
  },
  {
    name: 'a held pedal (900 ms)',
    moves: false,
    messages: [...chord(0, on), ...chord(300, off), ...press(600), ...lift(1500)],
  },
]

async function startAudio(page: Page, mode: 'Sustain' | 'Bend') {
  await page.goto('/#/setup')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await (
    await pedalDrawer(page)
  )
    .getByRole('radiogroup', { name: 'Pedal', exact: true })
    .getByLabel(new RegExp(mode))
    .check()
  await page.keyboard.press('Escape')
}
const hash = (page: Page) => page.evaluate(() => location.hash)

for (const mode of ['Sustain', 'Bend'] as const) {
  test(`${mode}: a tap moves a right answer on, and only a tap`, async ({ page }) => {
    await startAudio(page, mode)
    for (const c of CASES) {
      await page.evaluate(() => (location.hash = '#/practice'))
      // a one-off drill has no beat, so only the tap can move it on (Next goes back to Learn)
      await page.evaluate(() => (window as DevWindow).__keyflow!.drill('chord:E:min:root'))
      await expect(page.getByTestId('drill-prompt')).toBeVisible()
      await page.evaluate((f) => (window as DevWindow).__keyflow!.replay(f), fixture(c.messages))
      if (c.moves) expect.soft(await hash(page), c.name).toBe('#/learn')
      else {
        expect.soft(await hash(page), c.name).toBe('#/practice')
        await expect.soft(page.getByTestId('drill-result'), c.name).toContainText('Right')
      }
    }
  })
}

// In a session the beat races the tap: one tap moves on one drill, whichever comes first.
test('one tap moves on one drill, with the beat around it', async ({ page }) => {
  await page.clock.install()
  await startAudio(page, 'Sustain')
  await page.evaluate(() => (location.hash = '#/practice'))
  // Enter starts the session only once the start screen listens for it
  await expect(page.getByRole('button', { name: 'Start today’s session' })).toBeEnabled()
  await page.keyboard.press('Enter')
  const count = page.getByTestId('session-count')
  await expect(count).toHaveText('Session: 1 of 3')
  const replay = (messages: Msg[]) =>
    page.evaluate((f) => void (window as DevWindow).__keyflow!.replay(f), fixture(messages))

  // the tap ends before the beat would: one drill on, and the next waits for its answer
  await replay([on(0, 60), off(100, 60), ...press(650), ...lift(1150)])
  await page.clock.runFor(1200)
  await expect(count).toHaveText('Session: 2 of 3')
  await page.clock.runFor(3000)
  await expect(count).toHaveText('Session: 2 of 3')

  // the beat comes first, mid-tap: it moves on, and the lift on the next drill is nothing. D,
  // answered after the 3 s wait above, is slow for a new item, so it comes back (P11-T2): 4 now
  await replay([on(0, 62), off(100, 62), ...press(150), ...lift(900)])
  await page.clock.runFor(1200)
  await expect(count).toHaveText('Session: 3 of 4')
  await page.clock.runFor(3000)
  await expect(count).toHaveText('Session: 3 of 4')
})

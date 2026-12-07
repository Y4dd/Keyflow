import { expect, test, type Page } from '@playwright/test'
import { knobToPosition, positionToKnob } from '../../src/audio/curves.ts'
import { LAB_SYNTH } from '../../src/audio/presets/index.ts'
import type { LabKnob } from '../../src/audio/presets/types.ts'
import { CONTEXTS, KNOBS, makeRound } from '../../src/practice/match.ts'
import { expectValuesBesideSliders, expectViewFitsEverywhere } from './fit.ts'

// Match this sound (P6-T7): a round asks a knob, Check says which way to turn it, a match rates
// its `sound:` item, Show me puts the target on and asks it again, and leaving gives your knobs
// back. The rounds, the words and the ratings are unit-tested (src/practice/match.test.ts);
// here offline renders also hear that every target differs from where its knob starts.

// src/dev/render.ts's shapes, the parts used here (it imports Tone, which this loader can't read)
interface RenderSpec {
  preset: string
  knobs: Record<string, number>
  notes: { note: number; velocity: number; on: number; off: number }[]
  duration: number
  master: 'noLimiter'
  windows: [number, number][]
  pitchRange?: [number, number]
}
interface RenderResult {
  windows: { rmsDb: number; hf: number }[]
  pitches: (number | null)[]
}
interface DevApi {
  matchRound(): { asks: LabKnob[]; target: Record<string, number> } | null
  items: {
    record(id: string, rating: number, attempt: object, now?: number): Promise<unknown>
    get(id: string): Promise<{ card: { reps: number } } | undefined>
    logs(id: string): Promise<{ rating: number; hintLevel: number }[]>
  }
  render(spec: RenderSpec): Promise<RenderResult>
}
type DevWindow = Window & { __keyflow?: DevApi }

const lab = (page: Page) => page.getByTestId('lab')
const game = (page: Page) => page.getByTestId('match')
const round = (page: Page) => page.evaluate(() => (window as DevWindow).__keyflow!.matchRound())
const logs = (page: Page, id: string) =>
  page.evaluate((i) => (window as DevWindow).__keyflow!.items.logs(i), id)

async function openGame(page: Page) {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel('Match a sound').check()
  await expect(game(page)).toBeVisible()
}

/** Sets a knob in the game as a hand would: its slider's position, or its choice's chip. */
async function turn(page: Page, knob: LabKnob, value: number) {
  const s = LAB_SYNTH.knobs[knob]
  const row = game(page).locator('.knob', { hasText: s.label })
  if (s.choices) await row.getByLabel(s.choices[value]!, { exact: true }).check()
  else
    await game(page)
      .getByRole('slider', { name: s.label })
      .fill(String(Math.round(knobToPosition(value, s.min, s.max, s.curve) * 1000)))
}

test('a knob off the mark gets a direction, then matches and is rated Hard', async ({ page }) => {
  await openGame(page)
  await expect.poll(async () => (await round(page))?.asks).toEqual(['wave'])
  const r = (await round(page))!
  expect(r.asks).toEqual(['wave']) // the first knob the lab teaches
  const check = game(page).getByRole('button', { name: 'Check' })
  await expect(check).toBeDisabled() // hear it first
  await game(page).getByRole('button', { name: 'Hear the sound' }).click()
  await check.click()
  const line = game(page).locator('.match-line')
  await expect(line).not.toBeEmpty()
  const said = await line.textContent()
  // a direction, never the answer's name
  expect(said).not.toContain(LAB_SYNTH.knobs.wave.choices![r.target.wave!]!)
  await expect(game(page).getByRole('button', { name: 'Show me' })).toBeVisible()
  await turn(page, 'wave', r.target.wave!)
  await check.click()
  await expect(line).toHaveText('That’s it: yours matches.')
  await expect.poll(() => logs(page, 'sound:wave')).toMatchObject([{ rating: 2, hintLevel: 1 }])
  // the next knob in the lab's order
  await game(page).getByRole('button', { name: 'Next sound' }).click()
  await expect.poll(async () => (await round(page))?.asks).toEqual(['cutoff'])
})

test('right first time is Good or Easy; Show me is Again and asks it again', async ({ page }) => {
  await openGame(page)
  await expect.poll(() => round(page)).not.toBeNull()
  let r = (await round(page))!
  await game(page).getByRole('button', { name: 'Hear the sound' }).click()
  await turn(page, 'wave', r.target.wave!)
  await game(page).getByRole('button', { name: 'Check' }).click()
  await expect.poll(() => logs(page, 'sound:wave')).toMatchObject([{ rating: 3, hintLevel: 0 }])
  await game(page).getByRole('button', { name: 'Next sound' }).click()
  await expect.poll(async () => (await round(page))?.asks).toEqual(['cutoff'])
  r = (await round(page))!
  // a miss, then the answer
  await game(page).getByRole('button', { name: 'Hear the sound' }).click()
  await game(page).getByRole('button', { name: 'Check' }).click()
  await expect(game(page).locator('.match-line')).toHaveText(/^(Brighter|Darker): turn Cutoff/)
  await game(page).getByRole('button', { name: 'Show me' }).click()
  await expect(game(page).locator('.match-line')).toContainText('That’s the sound')
  await expect(game(page).locator('.knob', { hasText: 'Cutoff' }).locator('output')).toHaveText(
    r.target.cutoff! >= 1000
      ? `${(r.target.cutoff! / 1000).toFixed(1)} kHz`
      : `${Math.round(r.target.cutoff!)} Hz`,
  )
  await expect.poll(() => logs(page, 'sound:cutoff')).toMatchObject([{ rating: 1, hintLevel: 3 }])
  await game(page).getByRole('button', { name: 'Next sound' }).click()
  await expect.poll(async () => (await round(page))?.asks).toEqual(['cutoff'])
  await expectViewFitsEverywhere(page, 'with one knob')
})

test('two settled knobs come as a pair, and leaving gives your knobs back', async ({ page }) => {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  // cutoff and resonance settled weeks ago, so both are due
  const day = 86_400_000
  for (const id of ['sound:cutoff', 'sound:resonance'])
    for (let i = 0; i < 4; i++)
      await page.evaluate(
        ([id, at]) =>
          (window as DevWindow).__keyflow!.items.record(
            id,
            3,
            { ms: 5000, hintLevel: 0, wrongNotes: 0 },
            at,
          ),
        [id, Date.now() - (90 - i * 3) * day] as const,
      )
  // your own sound in the editor first
  await lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel('Your sound').check()
  await lab(page).getByRole('slider', { name: 'Drive' }).fill('700')
  const drive = await lab(page)
    .locator('.knob', { hasText: 'Drive' })
    .locator('output')
    .textContent()
  await lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel('Match a sound').check()
  await expect.poll(async () => (await round(page))?.asks).toEqual(['cutoff', 'resonance'])
  await expect(game(page).getByRole('slider')).toHaveCount(2)
  await expectViewFitsEverywhere(page, 'with two knobs')
  await expectValuesBesideSliders(page, 'with two knobs')
  // one right, one off: the off one's direction and the right one said
  const r = (await round(page))!
  await game(page).getByRole('button', { name: 'Hear the sound' }).click()
  await turn(page, 'cutoff', r.target.cutoff!)
  await game(page).getByRole('button', { name: 'Check' }).click()
  await expect(game(page).locator('.match-line')).toContainText('Cutoff is right.')
  await expect(game(page).locator('.match-line')).toContainText('Resonance')
  await lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel('Your sound').check()
  await expect(lab(page).locator('.knob', { hasText: 'Drive' }).locator('output')).toHaveText(
    drive!,
  )
})

// Offline renders, heard by nobody: every target of every round sounds different from where its
// knob would start (the nearest start, MATCH.startFrom's 0.3 of the slider, or each other choice).
test('every target is heard apart from its start', async ({ page }, info) => {
  test.setTimeout(240_000)
  test.skip(info.project.name !== 'chromium', 'the same renders; once is enough')
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const render = (knobs: Record<string, number>, phrase: (typeof CONTEXTS)[number]['phrase']) => {
    const end = Math.max(...phrase.map((n) => n.at + n.dur)) + 2.6
    const windows: [number, number][] = []
    for (let t = 0; t + 0.05 <= end; t += 0.05) windows.push([t, t + 0.05])
    return page.evaluate((spec) => (window as DevWindow).__keyflow!.render(spec), {
      preset: 'lab-synth',
      knobs,
      notes: phrase.map((n) => ({
        note: n.note,
        velocity: n.velocity,
        on: n.at + 0.05,
        off: n.at + n.dur + 0.05,
      })),
      duration: end,
      master: 'noLimiter',
      windows,
      pitchRange: [50, 600],
    } satisfies RenderSpec)
  }
  /** Some window louder or quieter by 1 dB, brighter or darker by 10%, or 3% off in pitch. */
  const apart = (a: RenderResult, b: RenderResult) =>
    a.windows.some((w, i) => {
      const v = b.windows[i]!
      if (w.rmsDb < -50 && v.rmsDb < -50) return false
      const p = a.pitches[i]
      const q = b.pitches[i]
      return (
        Math.abs(w.rmsDb - v.rmsDb) > 1 ||
        Math.abs(w.hf - v.hf) > 0.1 * Math.max(w.hf, v.hf) ||
        (p != null && q != null && Math.abs(p / q - 1) > 0.03)
      )
    })
  const unheard: string[] = []
  for (const c of CONTEXTS) {
    const base = makeRound(c, () => 0).target // the knobs the context fixes
    for (const knob of c.asks) {
      const s = LAB_SYNTH.knobs[knob]
      const targets = c.targets?.[knob] ?? KNOBS.find((k) => k.knob === knob)!.targets
      for (const t of targets) {
        // a pair's other knob at each of its own targets would multiply the renders: its first
        const target = { ...base, [knob]: t }
        const starts = s.choices
          ? s.choices.map((_, i) => i).filter((i) => i !== t)
          : [0.3, -0.3]
              .map((d) => knobToPosition(t, s.min, s.max, s.curve) + d)
              .filter((p) => p >= 0 && p <= 1)
              .map((p) => positionToKnob(p, s.min, s.max, s.curve))
        const heard = await render(target, c.phrase)
        for (const start of starts)
          if (!apart(heard, await render({ ...target, [knob]: start }, c.phrase)))
            unheard.push(`${c.id}: ${knob} ${t} vs ${start}`)
      }
    }
  }
  expect(unheard).toEqual([])
})

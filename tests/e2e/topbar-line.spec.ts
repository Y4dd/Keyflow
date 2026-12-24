import { expect, test } from '@playwright/test'
import { GROOVES } from '../../src/grooves/library.ts'
import type { ScaleId } from '../../src/music/harmony.ts'
import { PROGRESSIONS } from '../../src/music/progressions.ts'
import { keyName } from '../../src/music/spelling.ts'
import { jamLine, type LineState } from '../../src/ui/jamLine.ts'
import { expectTextFont } from './fit.ts'

// P5-T9 (from P5-T7's audit): Jam's and Comp's one line fits the top bar at 1280 in every wording,
// over every groove, key, solo scale, progression and exercise, measured in the line's own face in
// the room the five tabs and the setup sticker leave.

const SCALES: (ScaleId | 'each chord')[] = [
  'each chord',
  'minor pentatonic',
  'minor blues',
  'dorian',
  'major pentatonic',
  'major',
  'mixolydian',
]
const FLAGS = ['running', 'playing', 'recording', 'replaying', 'soloRun'] as const

// an exercise run's bars (EXERCISE.bars): exercises.ts can't be imported here, since it reaches
// @tonejs/midi, which Playwright's loader can't read, so the names come from Jam's Exercise menu
const BARS = 8

function everyLine(exerciseNames: string[]): string[] {
  const lines = new Set<string>()
  const runs = [undefined, ...PROGRESSIONS.map((p) => p.title)]
  const exercises = [undefined, ...exerciseNames]
  for (const groove of GROOVES)
    for (const mode of ['major', 'minor'] as const)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const scale of SCALES)
          for (let bits = 0; bits < 1 << FLAGS.length; bits++) {
            const flags = Object.fromEntries(
              FLAGS.map((f, i) => [f, (bits >> i) & 1 ? true : false]),
            )
            const base = {
              groove: groove.name,
              root: keyName({ tonic, mode }),
              mode,
              scale,
              bars: BARS,
            }
            for (const exercise of exercises)
              for (const example of [undefined, 'first', 'playing'])
                // Hear one (P14-T3)
                lines.add(
                  jamLine({ ...base, ...flags, route: 'jam', exercise, example } as LineState),
                )
            for (const run of runs)
              // Comp's waiting steps (P11-T3) by name, as src/practice/comprun.ts names them
              for (const step of [undefined, 'Roots', 'Shells', 'Full voicing'])
                for (const hear of [false, true])
                  // Hear it (P12-T4)
                  lines.add(
                    jamLine({ ...base, ...flags, route: 'comp', run, step, hear } as LineState),
                  )
          }
  return [...lines]
}

test('every wording of Jam’s and Comp’s line fits the top bar at 1280', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/#/jam')
  await expectTextFont(page)
  // with sound on the setup sticker shows (it hides while Start audio is Jam's step), leaving the
  // line its least room, which every wording is measured against
  await page.getByRole('button', { name: 'Start audio' }).click()
  await expect(page.getByTestId('audio-status')).toHaveAttribute('data-status', 'running')
  await expect(page.getByRole('link', { name: /^Setup: / })).toBeVisible()
  const names = await page
    .getByRole('combobox', { name: 'Exercise' })
    .locator('option')
    .allTextContents()
  expect(names.length).toBeGreaterThan(5)
  const lines = everyLine(
    names.filter((n) => n !== 'Free play').map((n) => n.replace(/ \(due\)$/, '')),
  )
  const { room, font, over } = await page.getByTestId('jam-line').evaluate((line, lines) => {
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = getComputedStyle(line).font
    const room = line.parentElement!.clientWidth
    return {
      room,
      font: ctx.font,
      over: lines
        .map((t) => [t, Math.ceil(ctx.measureText(t).width)] as const)
        .filter(([, w]) => w > room - 8) // 8px spare, so no line sits a rounding away from its ellipsis
        .sort((a, b) => b[1] - a[1]),
    }
  }, lines)
  expect(font).toContain('Source Sans 3') // measured in the line's own face
  // each offender with its width, so a failure on another platform's fonts says what to shorten
  expect(
    over.slice(0, 12).map(([t, w]) => `${w}px: ${t}`),
    `${over.length} of ${lines.length} lines over ${room - 8}px (${room}px less 8 spare)`,
  ).toEqual([])
})

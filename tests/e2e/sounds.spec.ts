import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { expectViewFitsEverywhere } from './fit.ts'
import { sound } from './sound.ts'

// Your sounds (P6-T2): Lab Synth's knobs saved by name in IndexedDB, loaded from the lab or the
// sound drawer, exported and imported as a file. The file's checks are unit-tested
// (src/audio/presets/user.test.ts).

type DevWindow = Window & { __keyflow?: unknown }

const lab = (page: Page) => page.getByTestId('lab')
const nameField = (page: Page) => lab(page).getByLabel('Name your sound')
const load = (page: Page) => lab(page).getByLabel('Load')
const cutoff = (page: Page) => lab(page).locator('.knob', { hasText: 'Cutoff' }).locator('output')

async function openEditor(page: Page) {
  await page.goto('/#/lab')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  await lab(page).getByRole('radiogroup', { name: 'Step' }).getByLabel('Your sound').check()
}

async function save(page: Page, name: string) {
  await nameField(page).fill(name)
  await lab(page)
    .getByRole('button', { name: /^(Save|Replace|Rename)$/ })
    .click()
  await expect(lab(page).getByRole('button', { name: 'Saved' })).toBeDisabled()
}

const importSound = (page: Page, json: string) =>
  lab(page)
    .getByLabel('Sound file to import')
    .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(json) })

test('a saved sound survives a reload and loads back onto the knobs', async ({ page }) => {
  await openEditor(page)
  // every knob shows, the filter envelope's too
  for (const label of ['Waveform', 'Cutoff', 'Filter env', 'Filter decay', 'Wobble', 'Sub path'])
    await expect(lab(page).locator('.knobs').getByText(label, { exact: true })).toBeVisible()
  // the columns use the steps' words, and Filter's "?" names the two knobs no step teaches (P6-T11)
  await expect(lab(page).getByRole('heading', { name: 'Envelopes', exact: true })).toBeVisible()
  await expect(lab(page).getByRole('heading', { name: 'Filter', exact: true })).toBeVisible()
  await expect(
    lab(page).getByRole('button', { name: 'About Filter env and Filter decay' }),
  ).toHaveAccessibleDescription(/^Filter env opens Cutoff/)
  await lab(page).getByRole('slider', { name: 'Cutoff' }).fill('300')
  // wobble, grit and sub too: every knob comes back (P6-T2's manual step 2, automated)
  for (const knob of ['Wobble', 'Drive', 'Sub', 'Filter env'])
    await lab(page).getByRole('slider', { name: knob }).fill('700')
  await lab(page).getByLabel('Through drive').check()
  const knobs = () =>
    lab(page).evaluate((k) => [
      ...[...k.querySelectorAll('.knobs output')].map((o) => o.textContent),
      ...[...k.querySelectorAll('.knobs input:checked')].map((i) => (i as HTMLInputElement).value),
    ])
  const all = await knobs()
  expect(all.length).toBeGreaterThan(15) // every knob read
  const saved = await cutoff(page).textContent()
  await save(page, 'Late Bus')
  await page.reload()
  await openEditor(page)
  // the steps reset the knobs on the first visit; the sound is kept
  await expect(cutoff(page)).not.toHaveText(saved!)
  await expect(load(page)).toHaveValue('')
  await load(page).selectOption({ label: 'Late Bus' })
  await expect(cutoff(page)).toHaveText(saved!)
  expect(await knobs()).toEqual(all)
  await expect(nameField(page)).toHaveValue('Late Bus')
  // a new name on the same knobs renames it
  await nameField(page).fill('Last Bus')
  await lab(page).getByRole('button', { name: 'Rename' }).click()
  await expect(load(page).locator('option')).toHaveText(['Last Bus'])
  // a knob moved: the same name replaces it
  await lab(page).getByRole('slider', { name: 'Cutoff' }).fill('500')
  await expect(lab(page).getByRole('button', { name: 'Replace' })).toBeEnabled()
  await save(page, 'last bus')
  await expect(load(page).locator('option')).toHaveText(['last bus'])
})

test('a sound exports to a file that imports back, and bad files say why', async ({ page }) => {
  await openEditor(page)
  await lab(page).getByRole('slider', { name: 'Filter env' }).fill('600')
  await save(page, 'Copper Steps')
  const download = page.waitForEvent('download')
  await lab(page).getByRole('button', { name: 'Export' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Copper Steps.keyflow-sound.json')
  const json = await readFile((await file.path())!, 'utf8')
  expect(JSON.parse(json)).toMatchObject({
    app: 'keyflow',
    kind: 'sound',
    format: 1,
    name: 'Copper Steps',
    preset: 'lab-synth',
    knobs: { filterEnv: 0.6 },
  })

  // the same sound back isn't a second copy: it's put on the knobs
  await lab(page).getByRole('slider', { name: 'Filter env' }).fill('0')
  await importSound(page, json)
  await expect(lab(page).locator('p.hint')).toHaveText('You already have this one: Copper Steps.')
  await expect(load(page).locator('option:checked')).toHaveText('Copper Steps')
  // another sound under a taken name gets a free one, and goes on the knobs
  const other = JSON.stringify({ ...JSON.parse(json), knobs: { filterEnv: 0.6, drive: 0.5 } })
  await lab(page).getByRole('slider', { name: 'Filter env' }).fill('0')
  await importSound(page, other)
  await expect(lab(page).locator('p.hint')).toHaveText('Imported Copper Steps 2.')
  await expect(load(page)).toHaveValue(/.+/)
  await expect(load(page).locator('option:checked')).toHaveText('Copper Steps 2')
  await expect(lab(page).locator('.knob', { hasText: 'Filter env' }).locator('output')).toHaveText(
    '60%',
  )

  for (const [bad, says] of [
    ['not json', 'That file isn’t a Keyflow sound, so nothing was imported.'],
    [
      JSON.stringify({ app: 'keyflow', version: 5, settings: {} }),
      'That’s a Keyflow backup: import it in Setup, under Your data.',
    ],
    [
      JSON.stringify({ ...JSON.parse(json), format: 2 }),
      'It’s from a newer Keyflow: reload the page, then import it again.',
    ],
  ] as const) {
    await importSound(page, bad)
    await expect(lab(page).locator('p.hint')).toHaveText(says)
  }
  await expect(load(page).locator('option:not([disabled])')).toHaveCount(2)
  await expectViewFitsEverywhere(page, 'with a message')
})

test('deleting a sound asks first', async ({ page }) => {
  await openEditor(page)
  await save(page, 'Gone Soon')
  await lab(page).getByRole('button', { name: 'Delete Gone Soon' }).click()
  await lab(page).getByRole('button', { name: 'Keep' }).click()
  await expect(load(page)).toBeVisible()
  await lab(page).getByRole('button', { name: 'Delete Gone Soon' }).click()
  await expectViewFitsEverywhere(page, 'asking to delete')
  await lab(page).getByRole('button', { name: 'Delete sound' }).click()
  await expect(load(page)).toBeHidden() // none left
  await expect(lab(page).getByRole('button', { name: 'Import' })).toBeFocused()
})

test('the drawer plays a saved sound and opens the editor on it', async ({ page }) => {
  await openEditor(page)
  await lab(page).getByRole('slider', { name: 'Cutoff' }).fill('200')
  const resonance = () =>
    lab(page).locator('.knob', { hasText: 'Resonance' }).locator('output').textContent()
  const knobsOf: Record<string, string | null> = {}
  // a long name and many sounds still fit
  for (const [i, name] of ['W'.repeat(40), 'Two', 'Three', 'Four', 'Five', 'Six'].entries()) {
    await lab(page)
      .getByRole('slider', { name: 'Resonance' })
      .fill(String(i * 100))
    await save(page, name)
    knobsOf[name] = await resonance()
  }
  await expectViewFitsEverywhere(page, 'with six sounds')
  // a fresh page in Jam: Lab Synth from the drawer, then a saved sound on it
  await page.goto('/#/jam')
  await page.reload()
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const drawer = await sound(page, 'Main sound')
  await drawer.getByLabel(/Lab Synth/).check()
  const pick = drawer.getByLabel('Your sounds')
  await pick.selectOption({ label: 'Two' })
  await expectViewFitsEverywhere(page, 'in the drawer')
  // the lab's first visit opens on the sound, not on a step's start
  await drawer.getByRole('link', { name: 'Shape it in the Sound lab' }).click()
  await expect(lab(page).getByRole('radio', { name: 'Your sound' })).toBeChecked()
  await expect(load(page).locator('option:checked')).toHaveText('Two')
  // with its knobs, from the drawer's pick after a reload (P6-T2's step 2)
  expect(await resonance()).toBe(knobsOf['Two'])
  expect(await resonance()).not.toBe(knobsOf['Six'])
})

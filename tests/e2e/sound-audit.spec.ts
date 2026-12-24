// The sound audit (P7-T4): renders every built-in sound, the kit and the grooves offline and holds
// them to the set's target (src/dev/soundTarget.ts). P7-T5 and P7-T6 rerun it as they rebuild.
// The numbers land in test-results/sound-audit.json; docs/design/sound-audit-2026-12.md reads them.
import { writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { SAFETY_KNEE } from '../../src/audio/curves.ts'
import { BAND_MIXES, DEFAULT_BAND_MIX, type BandMixId } from '../../src/audio/mixer.ts'
import { GREY_DB, KNOWN_MISSES, targetMisses, type SoundAudit } from '../../src/dev/soundTarget.ts'

interface DevWindow {
  __keyflow?: {
    soundAudit(presets?: string[], bandMix?: BandMixId): Promise<SoundAudit>
  }
}

/** Two passes of each arrangement (P14-T2): one audit took 9.5 min beside other sessions' renders. */
const LIMIT = 900_000

test('the sounds measure up to their target, but for the known misses', async ({
  page,
  browserName,
}) => {
  // shortcut: Chromium only, as the match renders: one engine's numbers are the record; add
  // Firefox if a target ever depends on the engine
  test.skip(browserName !== 'chromium', 'renders once')
  test.setTimeout(LIMIT)
  await page.goto('/')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const audit = await page.evaluate(() => (window as DevWindow).__keyflow!.soundAudit())
  writeFileSync('test-results/sound-audit.json', JSON.stringify(audit, null, 1))
  expectTarget(audit)
})

function expectTarget(audit: SoundAudit) {
  // every sound is heard and nothing clips; the grooves stay in the safety clip's straight part,
  // so their stems add (and the bass subtracts) exactly. (The grand's chord alone reaches the bend:
  // a finding, docs/design/sound-audit-2026-12.md.)
  for (const p of audit.presets) {
    expect(p.rmsDb, p.id).toBeGreaterThan(-40)
    expect(p.peak, p.id).toBeLessThan(1)
  }
  for (const k of audit.kit) expect(k.peak, k.voice).toBeGreaterThan(0.001)
  for (const g of audit.grooves) expect(g.mix.peak, g.id).toBeLessThan(SAFETY_KNEE)
  // a miss by more than GREY_DB is listed; a listed miss is at least within GREY_DB of missing
  const sure = targetMisses(audit, GREY_DB)
  const near = targetMisses(audit, -GREY_DB)
  expect(
    sure.filter((m) => !KNOWN_MISSES.includes(m)),
    'misses not in KNOWN_MISSES',
  ).toEqual([])
  expect(
    KNOWN_MISSES.filter((m) => !near.includes(m)),
    'fixed, delete from KNOWN_MISSES',
  ).toEqual([])
}

// P12-T6's audition: each candidate band mix meets the whole target, as the default does, so the
// pick is about the room and the spread. Today's, the control, is exempt: the jazz drums' levels
// moved with the shared room.
// shortcut: goes with the band mixes not picked.
for (const { id } of BAND_MIXES.filter((m) => m.id !== DEFAULT_BAND_MIX && m.id !== 'today'))
  test(`the ${id} band mix measures up to the target`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'renders once')
    test.setTimeout(LIMIT)
    await page.goto('/')
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    const audit = await page.evaluate(
      (mix) => (window as DevWindow).__keyflow!.soundAudit(undefined, mix),
      id,
    )
    expectTarget(audit)
  })

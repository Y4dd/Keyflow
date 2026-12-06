// The sound audit (P7-T4): renders every built-in sound, the kit and the grooves offline and holds
// them to the set's target (src/dev/soundTarget.ts). P7-T5 and P7-T6 rerun it as they rebuild.
// The numbers land in test-results/sound-audit.json; docs/design/sound-audit-2026-12.md reads them.
import { writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { SAFETY_KNEE } from '../../src/audio/curves.ts'
import { GREY_DB, KNOWN_MISSES, targetMisses, type SoundAudit } from '../../src/dev/soundTarget.ts'

interface DevWindow {
  __keyflow?: { soundAudit(): Promise<SoundAudit> }
}

test('the sound set measures up to its target, but for the known misses', async ({
  page,
  browserName,
}) => {
  // shortcut: Chromium only, as the match renders: one engine's numbers are the record; add
  // Firefox if a target ever depends on the engine
  test.skip(browserName !== 'chromium', 'renders once')
  test.setTimeout(300_000)
  await page.goto('/')
  await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
  const audit = await page.evaluate(() => (window as DevWindow).__keyflow!.soundAudit())
  writeFileSync('test-results/sound-audit.json', JSON.stringify(audit, null, 1))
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
    'fixed: delete from KNOWN_MISSES',
  ).toEqual([])
})

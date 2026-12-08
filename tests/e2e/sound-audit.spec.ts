// The sound audit (P7-T4): renders every built-in sound, the kit and the grooves offline and holds
// them to the set's target (src/dev/soundTarget.ts). P7-T5 and P7-T6 rerun it as they rebuild.
// The numbers land in test-results/sound-audit.json; docs/design/sound-audit-2026-12.md reads them.
import { writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { SAFETY_KNEE } from '../../src/audio/curves.ts'
import {
  DEFAULT_JAZZ_SET,
  JAZZ_SETS,
  SOUND_SETS,
  type JazzSetId,
  type SoundSetId,
} from '../../src/audio/presets/index.ts'
import { GREY_DB, KNOWN_MISSES, targetMisses, type SoundAudit } from '../../src/dev/soundTarget.ts'
import { DEFAULT_KIT_SET, KIT_SETS, type KitSetId } from '../../src/grooves/groove.ts'

interface DevWindow {
  __keyflow?: {
    soundAudit(
      presets?: string[],
      set?: SoundSetId,
      kitSet?: KitSetId,
      jazzSet?: JazzSetId,
    ): Promise<SoundAudit>
  }
}

// shortcut: one test per P7-T6 candidate set (any may ship), run in parallel: one test held all
// three at 7 minutes. Back to the one set once the pick is in.
for (const { id } of SOUND_SETS)
  test(`the ${id} sound set measures up to its target, but for the known misses`, async ({
    page,
    browserName,
  }) => {
    // shortcut: Chromium only, as the match renders: one engine's numbers are the record; add
    // Firefox if a target ever depends on the engine
    test.skip(browserName !== 'chromium', 'renders once')
    test.setTimeout(600_000)
    await page.goto('/')
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    const audit = await page.evaluate(
      (set) => (window as DevWindow).__keyflow!.soundAudit(undefined, set),
      id,
    )
    writeFileSync(
      `test-results/sound-audit${id === 'between' ? '' : `-${id}`}.json`,
      JSON.stringify(audit, null, 1),
    )
    expectTarget(audit, id)
  })

function expectTarget(audit: SoundAudit, set: string) {
  // every sound is heard and nothing clips; the grooves stay in the safety clip's straight part,
  // so their stems add (and the bass subtracts) exactly. (The grand's chord alone reaches the bend:
  // a finding, docs/design/sound-audit-2026-12.md.)
  for (const p of audit.presets) {
    expect(p.rmsDb, `${set} ${p.id}`).toBeGreaterThan(-40)
    expect(p.peak, `${set} ${p.id}`).toBeLessThan(1)
  }
  for (const k of audit.kit) expect(k.peak, k.voice).toBeGreaterThan(0.001)
  for (const g of audit.grooves) expect(g.mix.peak, `${set} ${g.id}`).toBeLessThan(SAFETY_KNEE)
  // a miss by more than GREY_DB is listed; a listed miss is at least within GREY_DB of missing
  const sure = targetMisses(audit, GREY_DB)
  const near = targetMisses(audit, -GREY_DB)
  expect(
    sure.filter((m) => !KNOWN_MISSES.includes(m)),
    `${set}: misses not in KNOWN_MISSES`,
  ).toEqual([])
  expect(
    KNOWN_MISSES.filter((m) => !near.includes(m)),
    `${set}: fixed, delete from KNOWN_MISSES`,
  ).toEqual([])
}

// P7-T5's audition: every candidate kit set meets the kits' targets, keeps each groove's drums at
// their level and each mix's tilt in range, so the pick is about character, not level.
// shortcut: goes with the kit sets not picked. Its sounds over the grooves (level, pumping) aren't
// run for these sets: the picked set's are, by the tests above, once it's the default.
for (const { id } of KIT_SETS.filter((k) => k.id !== DEFAULT_KIT_SET))
  test(`the ${id} kit set measures up to the kits' targets`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'renders once')
    test.setTimeout(600_000)
    await page.goto('/')
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    const audit = await page.evaluate(
      (kitSet) => (window as DevWindow).__keyflow!.soundAudit([], undefined, kitSet),
      id,
    )
    for (const g of audit.grooves) expect(g.mix.peak, g.id).toBeLessThan(SAFETY_KNEE)
    const kits = (m: string) =>
      m.startsWith('kit ') || m.endsWith('drums level') || m.endsWith(' tilt')
    expect(targetMisses(audit, GREY_DB).filter(kits)).toEqual([])
  })

// P10-T3's audition: every candidate jazz set's backing sounds and brushes meet their targets, the
// audition backing keeps its drums' level and tilt, so the pick is character, not level.
// shortcut: goes with the jazz sets not picked; the tests above run the default set's, and every
// other sound over the audition backing.
const JAZZ_SOUNDS = ['upright-bass', 'mellow-ep', 'comp-grand']
for (const { id } of JAZZ_SETS.filter((j) => j.id !== DEFAULT_JAZZ_SET))
  test(`the ${id} jazz set measures up to its target`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'renders once')
    test.setTimeout(600_000)
    await page.goto('/')
    await page.waitForFunction(() => (window as DevWindow).__keyflow !== undefined)
    const audit = await page.evaluate(
      ([presets, jazzSet]) =>
        (window as DevWindow).__keyflow!.soundAudit(presets, undefined, undefined, jazzSet),
      [JAZZ_SOUNDS, id] as const,
    )
    for (const p of audit.presets) expect(p.peak, p.id).toBeLessThan(1)
    for (const g of audit.grooves) expect(g.mix.peak, g.id).toBeLessThan(SAFETY_KNEE)
    const jazz = (m: string) =>
      JAZZ_SOUNDS.some((p) => m.startsWith(`${p} `)) ||
      m.startsWith('kit brushes') ||
      ['brushes-ballad ', 'medium-swing ', 'minor-walk '].some((id) => m.startsWith(id))
    expect(targetMisses(audit, GREY_DB).filter(jazz)).toEqual([])
  })

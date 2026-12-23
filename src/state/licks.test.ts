import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Closing the Licks panel gives the groove its tempo back. React closes it some time after Today
// has opened the next block's mode, so each order of the two is played here on purpose (P13-T10).
vi.mock('../storage/db.ts', () => ({
  loadItem: async () => undefined,
  loadItems: async () => [],
}))
let early = false // a press made before sound can play
let drops = 0
vi.mock('./audio.ts', () => ({
  audio: { engine: () => null, hold: () => early, drop: () => void drops++ },
  useAudioStore: { getState: () => ({ layout: { split: false } }), subscribe: () => () => {} },
}))
vi.mock('./takes.ts', () => ({
  useTakesStore: { getState: () => ({ recording: false, replaying: null }) },
}))
vi.mock('./mylicks.ts', async () => ({
  allLicks: () => LICKS,
  myLicks: { load: async () => {} },
}))
vi.stubGlobal('window', { clearTimeout })
const { LICKS } = await import('../grooves/licks.ts')
const { groove, useGrooveStore } = await import('./groove.ts')
const { licks, useLickStore } = await import('./licks.ts')
const { compRun } = await import('./comprun.ts')

const VAMP = 'electro-funk-vamp' // 108 BPM: a slow pass is at 76, where Comp's ramp starts too
const bpm = () => useGrooveStore.getState().bpm
/** Next's opening of the Comp block (apply.ts), then the ramp once its items are read (comprun.ts). */
const comp = () => groove.setGroove(VAMP)
const ramp = (from?: number) => groove.setRamp(true, from)

beforeEach(async () => {
  groove.setRamp(false)
  groove.setGroove(VAMP)
  licks.enter('pocket-pickup')
  await vi.waitFor(() => expect(useLickStore.getState().ladder).not.toBeNull())
  licks.go('slow')
  licks.play()
  expect(bpm()).toBe(76)
})
afterEach(() => licks.leave())

describe('leaving the Licks panel', () => {
  it('gives the groove its tempo back after a slow pass', () => {
    licks.leave()
    expect(bpm()).toBe(108)
  })

  for (const [kept, opens] of [
    [81, 81],
    [undefined, 76], // the pass's own tempo: only who set it tells them apart
  ] as const) {
    it(`leaves Comp’s ramp at ${opens} when the panel closes last`, () => {
      comp()
      ramp(kept)
      licks.leave()
      expect(bpm()).toBe(opens)
    })
    it(`and at ${opens} when it closes first`, () => {
      comp()
      licks.leave()
      ramp(kept)
      expect(bpm()).toBe(opens)
    })
  }

  it('leaves Comp’s ramp after a full-tempo pass too, in either order', () => {
    // the pass and Comp's groove are both at 108, so only the ramp says the tempo isn't Licks' now
    for (const last of [true, false]) {
      groove.setRamp(false)
      licks.enter('pocket-pickup')
      licks.go('full')
      licks.play()
      comp()
      if (!last) licks.leave()
      ramp(81)
      if (last) licks.leave()
      expect(bpm()).toBe(81)
    }
  })

  it('leaves a tempo set by hand since the pass', () => {
    groove.setBpm(90)
    licks.leave()
    expect(bpm()).toBe(90)
  })
})

describe('a press made before sound can play', () => {
  it('changes nothing until it can: a lick’s step', () => {
    licks.go('full')
    early = true
    const before = useGrooveStore.getState()
    licks.play()
    expect(useGrooveStore.getState()).toBe(before)
    early = false
    licks.play()
    expect(bpm()).toBe(108)
  })

  for (const [what, act] of [
    ['another step', () => licks.go('memory')],
    ['another lick', () => licks.choose('flat-seven-sigh')],
    ['leaving the panel', () => licks.leave()],
    ['a stop', () => licks.stop()],
    ['another key', () => groove.setTonic(9)],
    ['another groove', () => groove.setGroove('neo-soul-drift')], // which the lick fits
    ['a progression', () => groove.setProg('dorian-vamp')],
    ['another step of Comp’s', () => compRun.choose('shells')],
  ] as const)
    it(`is dropped by ${what}`, () => {
      drops = 0
      act()
      expect(drops).toBeGreaterThan(0)
    })

  it('waits through a change of tempo', () => {
    drops = 0
    groove.setBpm(90)
    expect(drops).toBe(0)
  })
})

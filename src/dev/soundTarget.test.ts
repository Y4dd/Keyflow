import { describe, expect, it } from 'vitest'
import { KNOWN_MISSES, ROLES, TARGET, targetMisses, type SoundAudit } from './soundTarget.ts'

/** Bands at the sound's RMS but for its presence band, set to the target's middle. */
const bands = (rms: number, presenceBand: number, presence: number) =>
  Array.from({ length: 9 }, (_, i) => (i === presenceBand ? rms + presence : rms - 10))

/** An audit that meets every target. */
function onTarget(): SoundAudit {
  return {
    presets: ROLES.map(({ id, role }) => ({
      id,
      role,
      rmsDb: TARGET.loudness[role],
      peak: 0.3,
      centroidHz: 500,
      bandsDb: bands(TARGET.loudness[role], role === 'bass' ? 4 : 5, TARGET.presence[role][0] + 2),
      shape: { attack: 0.005, heldDropDb: 3, release: TARGET.releaseRange[role][0] + 0.01 },
    })),
    kit: (['kick', 'snare', 'clap', 'hat', 'openHat', 'rim'] as const).map((voice) => ({
      kit: 'funk' as const,
      voice,
      rmsDb: -20,
      peak: 0.3,
      onsetPeak: 0.3,
      centroidHz: 500,
      bandsDb: bands(-20, 0, 0),
      decay: 0.1,
    })),
    grooves: [
      {
        id: 'g',
        stems: {} as SoundAudit['grooves'][number]['stems'],
        mix: { rmsDb: -20, peak: 0.5, centroidHz: 400, bandsDb: bands(-26, 6, 0) },
        lufs: -20,
      },
    ],
    over: ROLES.map(({ id, role }) => ({
      preset: id,
      groove: 'g',
      aboveDb: TARGET.above[role][0] + 1,
      buried: [],
      overLimiterDb: 1,
    })),
  }
}

describe('the sound set’s target (P7-T4)', () => {
  it('finds nothing to fix in a set on target', () => {
    expect(targetMisses(onTarget())).toEqual([])
  })

  it('holds each groove’s loudness to today’s (P12-T6)', () => {
    const a = onTarget()
    const g = a.grooves[0]!
    g.id = 'medium-swing'
    g.stems = { drums: { rmsDb: TARGET.drums.at['medium-swing'] } } as typeof g.stems
    const loud = (m: string) => m.endsWith('loudness')
    g.lufs = TARGET.lufs.at['medium-swing']! + 0.5
    expect(targetMisses(a).filter(loud)).toEqual([])
    g.lufs = TARGET.lufs.at['medium-swing']! - 2
    expect(targetMisses(a).filter(loud)).toEqual(['medium-swing loudness'])
  })

  it('lets a brushes groove be darker than a funk one (P12-T5)', () => {
    const a = onTarget()
    const mix = a.grooves[0]!.mix.bandsDb
    mix[6] = mix[1]! - (TARGET.tiltDb + 2) // 125 Hz band over the 4 kHz band
    expect(targetMisses(a)).toEqual(['g tilt'])
    a.grooves[0]!.id = 'medium-swing'
    a.grooves[0]!.stems = {
      drums: { rmsDb: TARGET.drums.at['medium-swing'] },
    } as (typeof a.grooves)[0]['stems']
    expect(targetMisses(a).filter((m) => m.endsWith('tilt'))).toEqual([])
    mix[6] = mix[1]! - (TARGET.brushesTiltDb + 1)
    expect(targetMisses(a).filter((m) => m.endsWith('tilt'))).toEqual(['medium-swing tilt'])
  })

  it('names each miss by sound and measure', () => {
    const a = onTarget()
    a.presets[0]!.rmsDb -= 4
    a.over.find((o) => o.preset === 'wobble-bass')!.overLimiterDb = TARGET.overLimiterDb + 1
    a.kit[1]!.rmsDb = -20 - TARGET.kitUnderKick.snare - 1
    a.grooves[0]!.mix.bandsDb[6] = -60
    expect(targetMisses(a)).toEqual([
      'funk-lead loudness',
      'g tilt',
      'kit funk snare',
      'wobble-bass pumps the limiter',
    ])
  })

  it('holds each groove’s drums at their level, each kit’s voices against its own kick (P7-T5)', () => {
    const a = onTarget()
    const drums = {
      rmsDb: TARGET.drums.at['soul-groove']! + 0.5,
      peak: 0.3,
      centroidHz: 500,
      bandsDb: [],
    }
    a.grooves[0] = {
      ...a.grooves[0]!,
      id: 'soul-groove',
      stems: { ...a.grooves[0]!.stems, drums },
      lufs: TARGET.lufs.at['soul-groove']!,
    }
    a.kit.push(...a.kit.map((k) => ({ ...k, kit: 'soul' as const, rmsDb: k.rmsDb - 30 })))
    expect(targetMisses(a)).toEqual([])
    a.grooves[0].stems.drums.rmsDb += TARGET.drums.spread
    expect(targetMisses(a)).toEqual(['soul-groove drums level'])
  })

  it('widens or narrows the level limits by its slack, never the times', () => {
    const a = onTarget()
    a.presets[0]!.rmsDb = TARGET.loudness.lead + TARGET.loudness.spread + 0.5
    a.presets[0]!.shape.attack = 1
    expect(targetMisses(a, 1)).toEqual(['funk-lead attack'])
    expect(targetMisses(a, 0)).toEqual(['funk-lead attack', 'funk-lead loudness'])
    expect(targetMisses(onTarget(), -5)).not.toEqual([])
  })

  it('lists today’s misses sorted and once each, so the render test can match them exactly', () => {
    expect([...new Set(KNOWN_MISSES)].sort()).toEqual(KNOWN_MISSES)
  })
})

import { describe, expect, it } from 'vitest'
import { defaultKnobs, LAB_SYNTH } from './index.ts'
import {
  A_BACKUP,
  cleanName,
  NAME_MAX,
  NEWER_SOUND,
  NOT_A_SOUND,
  parseSoundFile,
  parseUserSound,
  toSoundFile,
  uniqueName,
} from './user.ts'

const knobs = { ...defaultKnobs(LAB_SYNTH), wobble: 0.7, wobbleRate: 2, drive: 0.6, sub: 0.5 }

describe('sound files (P6-T2)', () => {
  it('round-trip: an exported sound imports as the same name and knobs', () => {
    const file = JSON.parse(JSON.stringify(toSoundFile({ name: 'Night Drive', knobs })))
    expect(parseSoundFile(file)).toEqual({ name: 'Night Drive', knobs })
  })

  it('read only Lab Synth’s knobs: clamped, choices rounded, missing ones at their default', () => {
    const file = toSoundFile({ name: 'x', knobs })
    const raw = {
      ...file,
      knobs: { cutoff: 99999, wobbleRate: 1.6, resonance: '1', drive: Infinity, evil: 5 },
    }
    const parsed = parseSoundFile(raw)
    if (typeof parsed === 'string') throw new Error(parsed)
    expect(parsed.knobs.cutoff).toBe(LAB_SYNTH.knobs.cutoff.max)
    expect(parsed.knobs.wobbleRate).toBe(2)
    expect(parsed.knobs.resonance).toBe(0) // a string isn't a number
    expect(parsed.knobs.drive).toBe(0)
    expect(parsed.knobs).not.toHaveProperty('evil')
    expect(Object.keys(parsed.knobs).sort()).toEqual(Object.keys(LAB_SYNTH.knobs).sort())
  })

  it('refuse what isn’t a sound, with a message saying why', () => {
    const good = toSoundFile({ name: 'x', knobs })
    expect(parseSoundFile(null)).toBe(NOT_A_SOUND)
    expect(parseSoundFile([])).toBe(NOT_A_SOUND)
    expect(parseSoundFile({ ...good, app: 'other' })).toBe(NOT_A_SOUND)
    expect(parseSoundFile({ ...good, preset: 'funk-lead' })).toBe(NOT_A_SOUND)
    expect(parseSoundFile({ ...good, name: '   ' })).toBe(NOT_A_SOUND)
    expect(parseSoundFile({ ...good, knobs: [1, 2] })).toBe(NOT_A_SOUND)
    expect(parseSoundFile({ ...good, format: 2 })).toBe(NEWER_SOUND)
    expect(parseSoundFile({ app: 'keyflow', version: 5, settings: {} })).toBe(A_BACKUP)
  })

  it('clean names: control characters and runs of spaces go, long ones are cut', () => {
    expect(cleanName('  Deep\n\tSub  ')).toBe('Deep Sub')
    expect(cleanName('a'.repeat(100))).toHaveLength(NAME_MAX)
    expect(cleanName('\u0007')).toBeNull()
    expect(cleanName(7)).toBeNull()
  })

  it('a taken name gets a number, still within the length', () => {
    expect(uniqueName('Lead', ['Bass'])).toBe('Lead')
    expect(uniqueName('Lead', ['lead', 'Lead 2'])).toBe('Lead 3')
    expect(uniqueName('b'.repeat(NAME_MAX), ['b'.repeat(NAME_MAX)])).toHaveLength(NAME_MAX)
  })

  it('stored rows: dates revived from a backup’s strings, bad rows refused', () => {
    const at = new Date('2026-12-05T20:00:00Z')
    const row = { id: 'a1', name: 'Pluck', knobs, savedAt: at.toISOString() }
    expect(parseUserSound(row)).toEqual({ ...row, savedAt: at })
    expect(parseUserSound({ ...row, savedAt: 'never' })).toBeNull()
    expect(parseUserSound({ ...row, id: '' })).toBeNull()
    expect(parseUserSound({ ...row, name: '' })).toBeNull()
  })
})

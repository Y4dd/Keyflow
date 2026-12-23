import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { TAKE_FORMAT, type Take } from '../analysis/take.ts'
import { defaultKnobs, LAB_SYNTH } from '../audio/presets/index.ts'
import { toSoundFile } from '../audio/presets/user.ts'
import { newItem, review } from '../practice/items.ts'
import {
  A_SOUND,
  DAMAGED_BACKUP,
  NEWER_BACKUP,
  NOT_A_BACKUP,
  parseBackup,
  toBackup,
  type Dump,
} from './backup.ts'

const now = new Date('2026-11-27T10:00:00Z')
const take: Take = {
  format: TAKE_FORMAT,
  createdAt: now.getTime(),
  grooveId: 'electro-funk-vamp',
  tonic: 9,
  bpm: 104,
  scale: 'minor pentatonic',
  countIn: true,
  lengthMs: 2000,
  events: [
    { kind: 'noteOn', note: 60, velocity: 0.5, at: 10 },
    { kind: 'noteOff', note: 60, at: 300 },
  ],
  offsetMs: null,
  offsetLeadMs: null,
  leadMs: 12,
}
const reviewed = review(
  newItem('chord:E:min:root', now, now),
  Rating.Good,
  { ms: 2100, hintLevel: 1, wrongNotes: 2 },
  now,
)
const locked = newItem('geo:F#', now) // unlocked: null
const songRow = {
  id: 'groove.wav:1234',
  key: { tonic: 5, mode: 'major' },
  grid: { bpm: 96, offset: 0.39 },
  loop: { start: 2, end: 6.5 },
  chart: '| F | ii7 V7 |',
} as const
const soundRow = {
  id: 'snd-1',
  name: 'Night Drive',
  knobs: defaultKnobs(LAB_SYNTH),
  savedAt: new Date('2026-12-05T20:00:00Z'),
}
const lickRow = {
  id: 'mine-mj4x2k0',
  name: 'Bar two climb',
  mode: 'minor',
  scale: 'minor pentatonic',
  over: [{ rn: 'i7', beats: 4 }],
  tags: [],
  notes: [
    { step: 0, length: 2, semis: 7 },
    { step: 4, length: 4, semis: 10 },
  ],
  createdAt: now.getTime(),
} as const
const playRow = {
  at: now.getTime(),
  view: 'jam',
  groove: 'electro-funk-vamp',
  what: null,
  seconds: 1260,
  dark: true,
}
const dump: Dump = {
  settings: { keyLetters: false, wheels: 0, look: 'nope' }, // an invalid setting falls back to its default
  takes: [{ ...take, id: 4 }],
  items: [reviewed.item, locked],
  reviewLogs: [{ ...reviewed.log, id: 7 }],
  songs: [songRow, { id: 'bare.wav:9', key: null, grid: null, loop: null, chart: '' }],
  sounds: [soundRow],
  licks: [lickRow, { ...lickRow, id: 'pocket-pickup' }], // a row that wouldn't import is left out
  plays: [playRow],
}
// What the file holds once written and read back: Dates become strings.
const file = () => JSON.parse(JSON.stringify(toBackup(dump, 4, now))) as Record<string, unknown>

describe('backup', () => {
  it('an export imports back to the same rows, Dates and all', () => {
    const backup = toBackup(dump, 4, now)
    expect(backup).toMatchObject({ app: 'keyflow', version: 4, exportedAt: now.toISOString() })
    expect(parseBackup(file(), 4)).toEqual({
      settings: { keyLetters: false, wheels: 0 },
      takes: [take],
      items: [reviewed.item, locked],
      reviewLogs: [reviewed.log],
      songs: dump.songs,
      sounds: [soundRow],
      licks: [lickRow],
      plays: [playRow],
    })
  })

  it('keeps which exercise each take ran, and takes from before they said (P13-T11)', () => {
    const takes = [{ ...take, exercise: 'space' }, { ...take, exercise: null }, take]
    const back = JSON.parse(JSON.stringify(toBackup({ ...dump, takes }, 7, now))) as unknown
    expect(parseBackup(back, 7)).toMatchObject({ takes })
    expect((parseBackup(back, 7) as { takes: object[] }).takes[2]).toEqual(take)
  })

  // ungraded play came into backups with version 7 (P13-T5)
  it('a file without plays imports, leaving the stored plays be', () => {
    const old: Record<string, unknown> = { ...file(), version: 6 }
    delete old.plays
    expect(parseBackup(old, 7)).toMatchObject({ licks: [lickRow], plays: null })
  })

  it('rejects damaged plays, or two that began at once', () => {
    const plays = (rows: unknown) => parseBackup({ ...file(), plays: rows }, 7)
    expect(plays([{ ...playRow, seconds: 'long' }])).toBe(DAMAGED_BACKUP)
    expect(plays([playRow, playRow])).toBe(DAMAGED_BACKUP)
    expect(plays({})).toBe(NOT_A_BACKUP)
  })

  // your licks came into backups with version 6 (P6-T5)
  it('a file without licks imports, leaving the stored licks be', () => {
    const old: Record<string, unknown> = { ...file(), version: 5 }
    delete old.licks
    expect(parseBackup(old, 6)).toMatchObject({ sounds: [soundRow], licks: null })
  })

  // your sounds came into backups with version 5 (P6-T2)
  it('a file without sounds imports, leaving the stored sounds be', () => {
    const old: Record<string, unknown> = { ...file(), version: 4 }
    delete old.sounds
    delete old.licks
    expect(parseBackup(old, 5)).toMatchObject({ songs: dump.songs, sounds: null })
  })

  it('a sound file given as a backup says where it goes', () => {
    expect(parseBackup(toSoundFile(soundRow), 5)).toBe(A_SOUND)
  })

  // song memory (metadata only) came into backups after version 4's first exports
  it.each([3, 4])('a version %i file without songs imports, leaving the stored songs be', (v) => {
    const old: Record<string, unknown> = { ...file(), version: v }
    delete old.songs
    delete old.sounds
    delete old.licks
    expect(parseBackup(old, 4)).toMatchObject({ items: [reviewed.item, locked], songs: null })
  })

  it('an export leaves out a song row that wouldn’t import', () => {
    const bad = { ...songRow, loop: { start: 3, end: 1 } }
    expect(toBackup({ ...dump, songs: [bad, songRow] }, 4, now).songs).toEqual([songRow])
  })

  it('an export leaves out a stored row that wouldn’t import', () => {
    const backup = toBackup({ ...dump, items: [...dump.items, { id: 'geo:F#', card: {} }] }, 4, now)
    expect(backup.items).toEqual([reviewed.item, locked])
  })

  it('a backup without a Help on the keys level, or a bad one, imports with the default', () => {
    const settings = (s: Record<string, unknown>) =>
      (parseBackup({ ...file(), settings: s }, 4) as { settings: unknown }).settings
    expect(settings({ keyLetters: false })).toEqual({ keyLetters: false })
    expect(settings({ keyLetters: false, wheels: 9 })).toEqual({ keyLetters: false })
  })

  it('rejects a file from a newer database', () => {
    expect(parseBackup({ ...file(), version: 5 }, 4)).toBe(NEWER_BACKUP)
  })

  const item = () => (file().items as Record<string, unknown>[])[0]!
  const log = () => (file().reviewLogs as Record<string, unknown>[])[0]!
  const song = (patch: object) => ({ ...file(), songs: [{ ...songRow, ...patch }] })
  it.each<[string, () => unknown, string]>([
    ['not an object', () => 'hello', NOT_A_BACKUP],
    ['another app', () => ({ ...file(), app: 'other' }), NOT_A_BACKUP],
    ['no version', () => ({ ...file(), version: '3' }), NOT_A_BACKUP],
    ['no items list', () => ({ ...file(), items: {} }), NOT_A_BACKUP],
    ['settings a list', () => ({ ...file(), settings: [] }), NOT_A_BACKUP],
    ['a bad take', () => ({ ...file(), takes: [{ ...take, scale: 'x' }] }), DAMAGED_BACKUP],
    ['a bad item ID', () => ({ ...file(), items: [{ ...item(), id: 'chord:E' }] }), DAMAGED_BACKUP],
    [
      'a bad due date',
      () => ({
        ...file(),
        items: [{ ...item(), card: { ...(item().card as object), dueAt: 'soon' } }],
      }),
      DAMAGED_BACKUP,
    ],
    [
      'a card state the scheduler rejects',
      () => ({
        ...file(),
        items: [{ ...item(), card: { ...(item().card as object), state: 99 } }],
      }),
      DAMAGED_BACKUP,
    ],
    [
      'negative reps',
      () => ({ ...file(), items: [{ ...item(), card: { ...(item().card as object), reps: -3 } }] }),
      DAMAGED_BACKUP,
    ],
    [
      'a card field missing',
      () => ({ ...file(), items: [{ ...item(), card: { dueAt: now.toISOString() } }] }),
      DAMAGED_BACKUP,
    ],
    [
      'a bad unlock date',
      () => ({ ...file(), items: [{ ...item(), unlocked: 5 }] }),
      DAMAGED_BACKUP,
    ],
    ['a duplicate item', () => ({ ...file(), items: [item(), item()] }), DAMAGED_BACKUP],
    ['a bad rating', () => ({ ...file(), reviewLogs: [{ ...log(), rating: 0 }] }), DAMAGED_BACKUP],
    ['negative ms', () => ({ ...file(), reviewLogs: [{ ...log(), ms: -1 }] }), DAMAGED_BACKUP],
    [
      'a fractional hint',
      () => ({ ...file(), reviewLogs: [{ ...log(), hintLevel: 0.5 }] }),
      DAMAGED_BACKUP,
    ],
    ['no revlog', () => ({ ...file(), reviewLogs: [{ ...log(), revlog: null }] }), DAMAGED_BACKUP],
    ['songs not a list', () => ({ ...file(), songs: {} }), NOT_A_BACKUP],
    ['a song key out of range', () => song({ key: { tonic: 12, mode: 'major' } }), DAMAGED_BACKUP],
    ['a song key’s mode', () => song({ key: { tonic: 2, mode: 'dorian' } }), DAMAGED_BACKUP],
    ['a zero tempo', () => song({ grid: { bpm: 0, offset: 0 } }), DAMAGED_BACKUP],
    ['a tempo past the field’s', () => song({ grid: { bpm: 1e20, offset: 0 } }), DAMAGED_BACKUP],
    ['a backwards loop', () => song({ loop: { start: 4, end: 2 } }), DAMAGED_BACKUP],
    ['a chart not text', () => song({ chart: 5 }), DAMAGED_BACKUP],
    ['a duplicate song', () => ({ ...file(), songs: [songRow, songRow] }), DAMAGED_BACKUP],
    ['sounds not a list', () => ({ ...file(), sounds: {} }), NOT_A_BACKUP],
    [
      'a sound without a name',
      () => ({ ...file(), sounds: [{ ...soundRow, name: '' }] }),
      DAMAGED_BACKUP,
    ],
    ['a duplicate sound', () => ({ ...file(), sounds: [soundRow, soundRow] }), DAMAGED_BACKUP],
    ['licks not a list', () => ({ ...file(), licks: {} }), NOT_A_BACKUP],
    [
      'a lick with notes overlapping',
      () => ({
        ...file(),
        licks: [{ ...lickRow, notes: [lickRow.notes[1], lickRow.notes[0]] }],
      }),
      DAMAGED_BACKUP,
    ],
    ['a duplicate lick', () => ({ ...file(), licks: [lickRow, lickRow] }), DAMAGED_BACKUP],
  ])('rejects %s', (_, raw, message) => {
    expect(parseBackup(raw(), 4)).toBe(message)
  })

  it('drops a field a song row doesn’t have, so only its metadata is ever written', () => {
    expect(parseBackup(song({ audio: 'data…' }), 4)).toMatchObject({ songs: [songRow] })
  })

  it('takes a log that never got the right answer (ms null)', () => {
    const data = parseBackup({ ...file(), reviewLogs: [{ ...log(), ms: null }] }, 4)
    expect(typeof data !== 'string' && data.reviewLogs[0]!.ms).toBeNull()
  })

  it('keeps a Today block’s later run told apart from a session’s repeat (P13-T6)', () => {
    const rows = [
      { ...log(), repeat: true, run: true },
      { ...log(), repeat: true },
    ]
    const data = parseBackup({ ...file(), reviewLogs: rows }, 4)
    expect(typeof data !== 'string' && data.reviewLogs.map((l) => l.run)).toEqual([true, undefined])
  })

  it('keeps a session repeat’s flag, and adds none to a rated log (P11-T2)', () => {
    const data = parseBackup({ ...file(), reviewLogs: [{ ...log(), repeat: true }, log()] }, 4)
    expect(typeof data !== 'string' && data.reviewLogs.map((l) => l.repeat)).toEqual([
      true,
      undefined,
    ])
    expect(typeof data !== 'string' && 'repeat' in data.reviewLogs[1]!).toBe(false)
  })
})

// Your sounds (P6-T2): a saved sound is a name and a Lab Synth patch, every one of its knobs. The
// sound file shares one: plain JSON, read back only through parseSoundFile, the trust boundary.
// Knob ids, ranges and choice indices are the file format, so a later knob only appends (an old
// file then reads its default).

import { LAB_SYNTH, readKnobs } from './index.ts'
import type { KnobValues } from './types.ts'

export const SOUND_APP = 'keyflow'
export const SOUND_KIND = 'sound'
export const SOUND_FORMAT = 1
/** Longest name kept; longer ones are cut. */
export const NAME_MAX = 40
/** Bigger files aren't read: a sound file is well under 1 KB. */
export const SOUND_FILE_MAX_BYTES = 64 * 1024

export interface UserSound {
  id: string
  name: string
  /** Every Lab Synth knob. */
  knobs: KnobValues
  savedAt: Date
}

export interface SoundFile {
  app: typeof SOUND_APP
  kind: typeof SOUND_KIND
  format: typeof SOUND_FORMAT
  name: string
  /** The preset the knobs belong to. Only Lab Synth's for now. */
  preset: typeof LAB_SYNTH.id
  knobs: KnobValues
}

export const NOT_A_SOUND = 'That file isn’t a Keyflow sound, so nothing was imported.'
export const NEWER_SOUND = 'It’s from a newer Keyflow: reload the page, then import it again.'
export const A_BACKUP = 'That’s a Keyflow backup: import it in Setup, under Your data.'

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** A name as typed or read from a file: spaces collapsed, control characters gone, cut to NAME_MAX; null if nothing's left. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const visible = [...raw].map((c) => (c.charCodeAt(0) < 32 || c === '\u007f' ? ' ' : c))
  const name = visible.join('').replace(/\s+/g, ' ').trim()
  return name ? [...name].slice(0, NAME_MAX).join('').trim() : null
}

/** `name`, or "name 2", "name 3"… if a sound already has it. */
export function uniqueName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()))
  if (!used.has(name.toLowerCase())) return name
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`
    const next = [...name].slice(0, NAME_MAX - suffix.length).join('') + suffix
    if (!used.has(next.toLowerCase())) return next
  }
}

export function toSoundFile(sound: Pick<UserSound, 'name' | 'knobs'>): SoundFile {
  return {
    app: SOUND_APP,
    kind: SOUND_KIND,
    format: SOUND_FORMAT,
    name: sound.name,
    preset: LAB_SYNTH.id,
    knobs: readKnobs(LAB_SYNTH, sound.knobs),
  }
}

/** A sound file's name and knobs, checked, or the message saying why it can't be imported. */
export function parseSoundFile(raw: unknown): { name: string; knobs: KnobValues } | string {
  if (!isObj(raw) || raw.app !== SOUND_APP) return NOT_A_SOUND
  if (raw.kind !== SOUND_KIND) return Number.isInteger(raw.version) ? A_BACKUP : NOT_A_SOUND
  if (!Number.isInteger(raw.format) || (raw.format as number) < 1) return NOT_A_SOUND
  if ((raw.format as number) > SOUND_FORMAT) return NEWER_SOUND
  const name = cleanName(raw.name)
  if (raw.preset !== LAB_SYNTH.id || !name || !isObj(raw.knobs)) return NOT_A_SOUND
  return { name, knobs: readKnobs(LAB_SYNTH, raw.knobs) }
}

/** A saved sound as stored or in a backup (savedAt may be its JSON string), checked, or null. */
export function parseUserSound(raw: unknown): UserSound | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id || !isObj(raw.knobs)) return null
  const name = cleanName(raw.name)
  const savedAt =
    raw.savedAt instanceof Date || typeof raw.savedAt === 'string' ? new Date(raw.savedAt) : null
  if (!name || !savedAt || Number.isNaN(savedAt.getTime())) return null
  return { id: raw.id, name, knobs: readKnobs(LAB_SYNTH, raw.knobs), savedAt }
}

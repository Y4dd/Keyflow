// Note and key names for display, spelled by key. Pure: no DOM, no Tone. Pitches stay numbers
// everywhere else; this is the display boundary (CLAUDE.md).

import { Key as TonalKey, Note, Scale } from 'tonal'
import type { HarmonyAt, Key, ScaleId } from './harmony.ts'

// Each key as its key signature spells it (the fewest accidentals for the mode).
// shortcut: fixed spellings; the flats-or-sharps question is open in the Phase 1 file.
const TONICS = {
  major: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  minor: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
}

/** A note name with ♭ and ♯ for b and #. */
export const pretty = (n: string) => n[0] + n.slice(1).replaceAll('b', '♭').replaceAll('#', '♯')

/** "E♭", "C♯": the key's tonic as its key signature spells it. */
export const keyName = (key: Key): string => pretty(TONICS[key.mode][key.tonic]!)

/**
 * The name of each pitch class (index 0..11) in a key with a solo scale: the scale's own
 * spelling first (E minor blues has B♭), then the key's, then flats in a flat key and sharps
 * otherwise. Double accidentals become their plain enharmonic (E♭ minor blues shows A).
 */
export function noteNames(key: Key, scale: ScaleId): string[] {
  const tonic = TONICS[key.mode][key.tonic]!
  const k = key.mode === 'major' ? TonalKey.majorKey(tonic) : TonalKey.minorKey(tonic)
  const keyScale = 'natural' in k ? k.natural.scale : k.scale
  const names = Array.from({ length: 12 }, (_, p) =>
    Note.pitchClass(k.alteration < 0 ? Note.fromMidi(p) : Note.fromMidiSharps(p)),
  )
  for (const n of [...keyScale, ...Scale.get(`${tonic} ${scale}`).notes])
    names[Note.chroma(n)!] = /bb|##/.test(n) ? Note.simplify(n) : n
  return names.map(pretty)
}

/**
 * A chord symbol ("Fm9", "D♭maj7", "Bm7♭5") from a harmony, its root named from `names` (from
 * noteNames). A plain major triad is the root alone; a slash chord ends in its bass ("C/E"). A raised
 * numeral's root is a sharp, as it passes up (♯iv°7 is F♯°7 in F, not G♭).
 */
export const chordSymbol = (h: HarmonyAt, names: readonly string[]): string =>
  (h.rn.startsWith('#')
    ? pretty(Note.pitchClass(Note.fromMidiSharps(h.chordRoot)))
    : names[h.chordRoot]!) +
  (h.chordQuality === 'M' ? '' : h.chordQuality.replaceAll('b', '♭').replaceAll('#', '♯')) +
  (h.chordBass === undefined ? '' : `/${names[h.chordBass]!}`)

/**
 * A Roman numeral as the screen writes it: bVII9 → ♭VII9, a slash chord's bass, I/b7 → I/♭7, and
 * a quality's, V7b9 → V7♭9 (P10-T1). No numeral or quality has a b or # that isn't one.
 */
export const numeralText = (rn: string): string => rn.replaceAll('b', '♭').replaceAll('#', '♯')

/**
 * "E♭4": a MIDI note named from `names` (from noteNames), its octave following the letter, so
 * C♭ above B3 reads C♭4 and B♯ below C4 reads B♯3.
 */
export function spellNote(midi: number, names: readonly string[]): string {
  const name = names[midi % 12]!
  return name + (Math.floor(midi / 12) - 1 + (name === 'C♭' ? 1 : name === 'B♯' ? -1 : 0))
}

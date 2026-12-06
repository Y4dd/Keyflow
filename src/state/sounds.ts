// Your sounds (P6-T2): Lab Synth patches saved by name in Dexie, played from the lab or the sound
// drawer, shared as small JSON files. Changes on a save, a load or an import, never per note.

import { create } from 'zustand'
import { LAB_SYNTH, readKnobs } from '../audio/presets/index.ts'
import type { KnobValues } from '../audio/presets/types.ts'
import {
  cleanName,
  parseSoundFile,
  SOUND_FILE_MAX_BYTES,
  NOT_A_SOUND,
  toSoundFile,
  uniqueName,
  type UserSound,
} from '../audio/presets/user.ts'
import { deleteSound, loadSounds, saveSound } from '../storage/db.ts'
import { audio, useAudioStore } from './audio.ts'

const TOO_BIG = 'That file is too big to be a sound. A backup goes in Setup, under Your data.'
const STORAGE_FAILED = 'Your sounds couldn’t be saved in the browser, so nothing changed.'

export const useSoundsStore = create<{
  /** Oldest first. */
  list: readonly UserSound[]
  /** What the last save, import or failure said; cleared by the next one. */
  message: string | null
}>(() => ({ list: [], message: null }))

let loading: Promise<void> | null = null

/** The sound these knobs are, if one is saved with exactly them. */
export function soundOf(list: readonly UserSound[], knobs: KnobValues): UserSound | undefined {
  const ids = Object.keys(LAB_SYNTH.knobs)
  return list.findLast((s) => ids.every((id) => s.knobs[id] === knobs[id]))
}

/** The sound saved under this name, case aside. */
export const named = (list: readonly UserSound[], name: string) =>
  list.find((s) => s.name.toLowerCase() === name.toLowerCase())

/** "Night Drive.keyflow-sound.json": the name, less what a file system won't take. */
const fileName = (name: string) =>
  `${name.replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+/, '')}.keyflow-sound.json`

export const sounds = {
  /** Reads the saved sounds once per page load; a failure leaves the list empty. */
  load(): Promise<void> {
    loading ??= loadSounds()
      // a row saved before a knob was added gets its default, as a sound file would
      .then((list) =>
        useSoundsStore.setState({
          list: list.map((x) => ({ ...x, knobs: readKnobs(LAB_SYNTH, x.knobs) })),
        }),
      )
      .catch(() => useSoundsStore.setState({ message: 'Your saved sounds couldn’t be read.' }))
    return loading
  },

  /**
   * Saves Lab Synth's knobs as they are now. A name already used replaces that sound (the editor
   * says so on its button first). Returns whether it was saved.
   */
  async save(rawName: string): Promise<boolean> {
    const name = cleanName(rawName)
    if (!name) return false
    await sounds.load()
    const { list } = useSoundsStore.getState()
    const knobs = { ...useAudioStore.getState().knobs[LAB_SYNTH.id] }
    // a new name on a saved sound's knobs renames it: twins couldn't be told apart (soundOf)
    const old = named(list, name) ?? soundOf(list, knobs)
    const sound: UserSound = {
      id: old?.id ?? crypto.randomUUID(),
      name,
      knobs,
      savedAt: new Date(),
    }
    try {
      await saveSound(sound)
    } catch {
      useSoundsStore.setState({ message: STORAGE_FAILED })
      return false
    }
    useSoundsStore.setState({
      list: [...list.filter((s) => s.id !== sound.id), sound],
      message: null,
    })
    return true
  },

  /** Puts a saved sound on Lab Synth's knobs (every zone playing Lab Synth hears it). */
  apply(id: string) {
    const sound = useSoundsStore.getState().list.find((s) => s.id === id)
    if (!sound) return
    for (const [knob, value] of Object.entries(sound.knobs))
      audio.setKnob(LAB_SYNTH.id, knob, value)
  },

  async remove(id: string): Promise<void> {
    try {
      await deleteSound(id)
    } catch {
      useSoundsStore.setState({ message: STORAGE_FAILED })
      return
    }
    const { list } = useSoundsStore.getState()
    useSoundsStore.setState({ list: list.filter((s) => s.id !== id), message: null })
  },

  /** Downloads a saved sound as a sound file. */
  exportFile(id: string) {
    const sound = useSoundsStore.getState().list.find((s) => s.id === id)
    if (!sound) return
    const json = JSON.stringify(toSoundFile(sound), null, 2)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName(sound.name)
    a.click()
    // After the click has started the download.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  },

  /**
   * Checks a sound file, saves it as a new sound (a used name gets a number) and plays it on Lab
   * Synth. Says what happened in `message`.
   */
  async importFile(file: File): Promise<void> {
    await sounds.load()
    // a backup is far bigger than a sound
    let parsed: ReturnType<typeof parseSoundFile> = TOO_BIG
    if (file.size <= SOUND_FILE_MAX_BYTES) {
      parsed = NOT_A_SOUND
      try {
        parsed = parseSoundFile(JSON.parse(await file.text()))
      } catch {
        // not JSON: not a sound
      }
    }
    if (typeof parsed === 'string') {
      useSoundsStore.setState({ message: parsed })
      return
    }
    const { list } = useSoundsStore.getState()
    // Your own export imported back: a second copy couldn't be told apart (soundOf).
    // shortcut: saving the same knobs under a new name still makes a twin; Load then shows the newer
    // one. Keep a current-sound id if twins confuse anyone.
    const twin = soundOf(list, parsed.knobs)
    if (twin) {
      useSoundsStore.setState({ message: `You already have this one: ${twin.name}.` })
      sounds.apply(twin.id)
      return
    }
    const sound: UserSound = {
      id: crypto.randomUUID(),
      name: uniqueName(
        parsed.name,
        list.map((s) => s.name),
      ),
      knobs: parsed.knobs,
      savedAt: new Date(),
    }
    try {
      await saveSound(sound)
    } catch {
      useSoundsStore.setState({ message: STORAGE_FAILED })
      return
    }
    useSoundsStore.setState({
      list: [...list, sound],
      message: `Imported ${sound.name}.`,
    })
    sounds.apply(sound.id)
  },
}

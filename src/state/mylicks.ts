// Your licks (P6-T5): the phrases you save from your takes, beside the shipped ones wherever a lick
// is looked up (the Licks panel, a pass's groove). Each one's grooves are worked out here, where
// P6-T4 can play it from a bar start, so they can't go stale. Below groove.ts and licks.ts, which
// both read `allLicks`.

import { create } from 'zustand'
import { cleanName, uniqueName } from '../audio/presets/user.ts'
import { GROOVES } from '../grooves/library.ts'
import type { Lick } from '../grooves/lick.ts'
import { LICKS } from '../grooves/licks.ts'
import { MINE, parseMyLick, type MyLick } from '../grooves/mine.ts'
import { barStarts } from '../practice/licks.ts'
import { deleteLick, loadLicks, saveLick } from '../storage/db.ts'

export const useMyLicks = create<{ mine: readonly Lick[] }>(() => ({ mine: [] }))

/** A stored lick as the panel plays it: the grooves it starts on a bar of (its save time kept). */
function asLick(row: MyLick): Lick {
  const lick = { ...row, grooves: [] }
  return { ...lick, grooves: GROOVES.filter((g) => barStarts(lick, g).length).map((g) => g.id) }
}

/** The shipped licks, then yours, oldest first. */
export const allLicks = (): readonly Lick[] => [...LICKS, ...useMyLicks.getState().mine]

export const isMine = (id: string) => id.startsWith(MINE)

export const myLicks = {
  /** Reads your licks; a row that doesn't check out (a damaged one) is left out, not deleted. */
  async load(): Promise<void> {
    const rows = (await loadLicks()).flatMap((r) => parseMyLick(r) ?? [])
    rows.sort((a, b) => a.createdAt - b.createdAt)
    useMyLicks.setState({ mine: rows.map(asLick) })
  },
  /** Saves a lick cut from a take, its name made unique; returns it as saved. */
  async save(cut: MyLick): Promise<Lick> {
    await myLicks.load()
    const taken = useMyLicks.getState().mine.map((l) => l.name)
    const row = parseMyLick({ ...cut, name: uniqueName(cleanName(cut.name) ?? 'My lick', taken) })
    if (!row) throw new Error('Keyflow: a cut lick failed its own check')
    await saveLick(row)
    await myLicks.load()
    return asLick(row)
  },
  async remove(id: string): Promise<void> {
    await deleteLick(id)
    await myLicks.load()
  },
}

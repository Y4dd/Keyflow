import { useState } from 'react'
import { cutLick, lastBar, type Cut } from '../analysis/phrase.ts'
import type { Take } from '../analysis/take.ts'
import { GROOVES } from '../grooves/library.ts'
import { MAX_BARS } from '../grooves/mine.ts'
import { NAME_MAX } from '../audio/presets/user.ts'
import { licks } from '../state/licks.ts'
import { myLicks } from '../state/mylicks.ts'

// Save a lick from a take (P6-T5): the Takes card's row for choosing whole bars of the take (also
// by pressing or dragging on the roll), naming them and saving them as a lick, which the Licks
// panel then teaches in every key. The bars are framed on the roll as they're chosen.

const joined = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

export function LickCut({
  take,
  cut,
  onChange,
  onClose,
  onSay,
}: {
  take: Take
  cut: Cut
  onChange: (c: Cut) => void
  onClose: () => void
  /** The one line under the row: what happened, or why not. */
  onSay: (line: string) => void
}) {
  const [name, setName] = useState('My lick')
  const [busy, setBusy] = useState(false)
  const last = lastBar(take)
  const save = async () => {
    const lick = cutLick(take, cut.from, cut.bars, name, Date.now())
    if (typeof lick === 'string') return onSay(lick)
    setBusy(true)
    try {
      const saved = await myLicks.save(lick)
      licks.show(saved.id)
      onClose()
      const over = GROOVES.filter((g) => saved.grooves.includes(g.id)).map((g) => g.name)
      onSay(`Saved “${saved.name}”: learn it in Licks, in any key, over ${joined(over)}.`)
    } catch (err) {
      console.error('Keyflow: could not save the lick', err)
      onSay('The lick couldn’t be saved in this browser, so nothing changed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="lick-cut"
      aria-label="Save bars as a lick"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation() // before Groove options' own Escape
        onClose()
      }}
    >
      <label className="field">
        From bar
        <select
          value={cut.from}
          onChange={(e) => onChange({ ...cut, from: Number(e.target.value) })}
        >
          {Array.from({ length: last + 1 }, (_, b) => (
            <option key={b} value={b}>
              {b + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="chips" role="radiogroup" aria-label="Length">
        {Array.from({ length: MAX_BARS }, (_, i) => i + 1).map((n) => (
          <label key={n} className="chip">
            <input
              type="radio"
              name="lick-cut-bars"
              checked={cut.bars === n}
              onChange={() => onChange({ ...cut, bars: n })}
            />
            {n === 1 ? '1 bar' : `${n} bars`}
          </label>
        ))}
      </div>
      <label className="field">
        Name
        <input
          type="text"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy || !name.trim()}>
        Save lick
      </button>
      <button type="button" onClick={onClose}>
        Cancel
      </button>
    </form>
  )
}

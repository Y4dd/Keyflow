import { useEffect, useMemo, useRef, useState } from 'react'
import { checkChord, createHeldNotes, type HeldNotes } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import { hearEach, heldVoicing, marksOf, voicingOf } from '../practice/library.ts'
import { useAudioStore } from '../state/audio.ts'
import { library, sound, useLibraryStore } from '../state/library.ts'

/** How the pinned voicings show (P8-T7's taste round): a line under the chips, a slot each, or
 *  one large name. shortcut: all three until the taste step picks one, then remove the others. */
export type CompareLayout = 'line' | 'slots' | 'readout'

const MAX_PINS = 3

/** Sets the pin the keys hold, only when it changes, so nothing renders per note; the keys mark
 *  its notes by its own degrees while it's held or heard (P8-T9), a store write, not a render. */
function name(held: HeldNotes, pins: ReturnType<typeof voicingOf>[]) {
  const notes = held.notes()
  const v = heldVoicing(notes, pins)
  const alt = !!v?.alt && !checkChord(notes, v.tones, v.mode).ok
  const was = useLibraryStore.getState().played
  if ((v?.item ?? null) !== (was?.item ?? null) || alt !== !!was?.alt)
    useLibraryStore.setState({
      played: v ? { item: v.item, label: v.label, chord: v.chord, ...(alt && { alt }) } : null,
    })
  sound(v && marksOf(notes, v.labels))
}

/**
 * Voicings of one chord compared by ear (P8-T7), in Learn's notes' and explanation's place: pin up
 * to three of those offered, hear each in turn, then play each; the one the keys hold is named here
 * and in the live label. The store changes only when what's held starts or stops matching a pin.
 */
export function LearnVoicings({ items, layout }: { items: string[]; layout: CompareLayout }) {
  const { split, splitNote } = useAudioStore((s) => s.layout)
  const offered = useMemo(
    () => items.map((i) => voicingOf(i, split ? splitNote : null, items[0])),
    [items, split, splitNote],
  )
  // the first three pinned until you choose, for each chord anew
  const [pins, setPins] = useState({ for: '', items: [] as string[] })
  const id = items.join()
  const pinned = pins.for === id ? pins.items : items.slice(0, MAX_PINS)
  const shown = offered.filter((v) => pinned.includes(v.item))
  const played = useLibraryStore((s) => s.played)
  const hearing = useLibraryStore((s) => s.hearing)
  // only the button that started it reads Stop (P8-T8's backlog: two Stops for one sound)
  const each = useLibraryStore((s) => s.hearing && s.heard === 'each')
  const now = shown.find((v) => v.item === played?.item)

  // what the keys hold, kept across pin changes so a new pin is checked against it at once
  const held = useRef(createHeldNotes(() => useAudioStore.getState().expression.pedalMode))
  const live = useRef(shown)
  useEffect(() => {
    live.current = shown
    name(held.current, shown)
  })
  useEffect(() => {
    const off = inputBus.subscribe((e) => {
      held.current.apply(e)
      name(held.current, live.current)
    })
    return () => {
      off()
      useLibraryStore.setState({ played: null, sounding: null })
    }
  }, [])

  const toggle = (item: string) =>
    setPins({
      for: id,
      items: pinned.includes(item) ? pinned.filter((i) => i !== item) : [...pinned, item],
    })

  return (
    <div className="learn-voicings" data-layout={layout}>
      <div className="chips" role="group" aria-labelledby="learn-voicings-label">
        <span className="chips-label" id="learn-voicings-label">
          Pin up to {MAX_PINS}
        </span>
        {offered.map((v) => (
          <label key={v.item} className="chip">
            <input
              type="checkbox"
              checked={pinned.includes(v.item)}
              disabled={!pinned.includes(v.item) && pinned.length >= MAX_PINS}
              onChange={() => toggle(v.item)}
            />
            {v.label}
          </label>
        ))}
      </div>
      {/* Hear each beside what shows, so the compare is two rows */}
      <div className="learn-voicings-body">
        <button
          type="button"
          disabled={!each && shown.length === 0}
          onClick={() =>
            each ? library.stop() : library.hear(hearEach(shown.map((v) => v.notes)), 'each')
          }
        >
          {each ? 'Stop' : 'Hear each'}
        </button>
        {layout === 'line' && (
          <p className="learn-explain learn-played" data-testid="voicing-played">
            {now ? (
              <>
                {/* Hear each sounds through the same bus: it isn't you playing (review) */}
                {!hearing && 'You played '}
                <strong>{now.label}</strong>.{now.detail && ` ${now.detail}`}
              </>
            ) : (
              'Then play each on the keys.'
            )}
          </p>
        )}
        {layout === 'slots' && (
          <ul className="learn-slots" aria-label="Pinned voicings">
            {shown.map((v) => (
              <li key={v.item} data-played={v === now || undefined}>
                <strong>{v.label}</strong>
                <span>{(v === now && played?.alt ? v.altNames! : v.names).join(' ')}</span>
              </li>
            ))}
          </ul>
        )}
        {layout === 'readout' && (
          <div className="learn-readout" data-testid="voicing-played">
            <p className="learn-readout-name">{now?.label ?? 'Play one on the keys'}</p>
            <p className="learn-readout-detail">
              {now ? (now.detail ?? now.names.join(' ')) : 'Hear each, then play each.'}
            </p>
          </div>
        )}
      </div>
      {/* the one held or heard, said for a screen reader whatever the layout (P8-T8's backlog) */}
      <p className="visually-hidden" aria-live="polite" data-testid="voicing-said">
        {/* the name alone, short as voicings change; the words stay on screen */}
        {now?.label}
      </p>
    </div>
  )
}

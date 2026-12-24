import { useEffect, useRef } from 'react'
import { Note } from 'tonal'
import { createHeldNotes, heldNames, nameHeld } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import { noteNames, spellNote } from '../music/spelling.ts'
import { useAudioStore } from '../state/audio.ts'
import { useDrillStore } from '../state/drills.ts'
import { shownGroove, useGrooveStore } from '../state/groove.ts'
import { useLibraryStore } from '../state/library.ts'
import { pillClick, routeNow, useShellStore } from '../state/route.ts'
import { useSongKeyStore } from '../state/songKey.ts'
import { useViewStore } from '../state/view.ts'
import { HelpTip } from './HelpTip.tsx'
import { PedalModeName } from './SoundPanel.tsx'

// The "?" beside a second chord name (P8-T2).
const TWO_NAMES = 'These keys spell two chords, each counted from a different root.'

// Shows what is played (P2-T9), the held notes and the pedal as received from the input bus.
// The pedal is the Pedal pill (P2-T38): its dot is dashed before first use, a ring when up and
// filled when down, written as `data-pedal` on the dock so the pedal drawer's dot follows too.
// Updated by writing to the DOM once per animation frame after an input event, not through React
// state (hot-path rule 4). Playing and Held notes show only while they have something to say
// (`data-on`, P14-T6), and keep their room, so nothing beside them moves.
// shortcut: the chord name follows a key, groove, scale, pedal-mode or drill open/close change at
// the next input event, not at once; subscribe to those stores if a stale name ever shows.
// Spelled as the screen spells (P2-T28): by an open drill's own names, by Learn's key while Learn
// shows, by the song's confirmed key while Song shows, else by the groove's key and scale.
export function LiveInput() {
  const chordOn = useViewStore((s) => s.chordName)
  const pedalMode = useAudioStore((s) => s.expression.pedalMode)
  const pedalOpen = useShellStore((s) => s.drawer === 'pedal')
  const chordRef = useRef<HTMLElement>(null)
  const alsoRef = useRef<HTMLElement>(null)
  const notesRef = useRef<HTMLElement>(null)
  const pedalRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const held = new Set<number>()
    // Sounding notes for the chord name: pedal-held ones count in Sustain mode.
    const sounding = createHeldNotes(() => useAudioStore.getState().expression.pedalMode)
    let pedal: boolean | null = null
    let frame = 0
    let names: string[] = []
    let namesFor = ''
    let pinFor = '' // the pin, key and spelling its numeral was named for, so it's named once
    let pinNumeral: string | null = null

    const render = () => {
      frame = 0
      const { tonic, scale } = useGrooveStore.getState()
      const groove = { tonic, mode: shownGroove().key.mode } // a comping run's key has its own mode
      const learn = useLibraryStore.getState() // its marks are set only while Learn shows
      const songKey = routeNow() === 'song' ? useSongKeyStore.getState().confirmed : null
      const key =
        learn.marks && learn.spell
          ? { tonic: Note.chroma(learn.spell.tonic)!, mode: learn.spell.mode }
          : (songKey ?? groove)
      // Learn's and the song's keys have no solo scale: their pentatonic adds no names the key doesn't.
      const keyScale =
        key === groove ? scale : key.mode === 'major' ? 'major pentatonic' : 'minor pentatonic'
      if (namesFor !== `${key.tonic} ${key.mode} ${keyScale}`) {
        names = noteNames(key, keyScale)
        namesFor = `${key.tonic} ${key.mode} ${keyScale}`
      }
      const drill = useDrillStore.getState().drill
      // shortcut: a D♭ minor scale drill's B♭♭ reaches tonal as is, so three held notes there read "B♭♭M/D♭"; spell chords apart from scales if a drill adds more double flats
      const spelled = drill ? drill.names : names
      if (chordRef.current) {
        // an open drill has its own key, so no numeral in another key
        const named = nameHeld(sounding.notes(), spelled, drill ? null : key)
        const { name, numeral } = named
        // a voicing pinned in Learn's compare is named as pinned (P8-T7): Dm9, rootless, not Fmaj7
        const pinned = learn.marks ? learn.played : null
        // not in a drill, whose stage may not have named the other chord yet (checklist rule 10)
        const also = drill || pinned ? null : named.also
        // a pin's numeral is its whole chord's, root and all (Dm9, rootless · ii), as the label's own
        if (pinned && pinFor !== `${pinned.item} ${namesFor}`) {
          pinFor = `${pinned.item} ${namesFor}`
          pinNumeral = nameHeld(pinned.chord, spelled, key).numeral
        }
        const label = pinned
          ? pinNumeral
            ? `${pinned.label} · ${pinNumeral}`
            : pinned.label
          : numeral
            ? `${name} · ${numeral}`
            : name || '–'
        // the same notes' second name, muted after the first, and the tip that says why (P8-T2)
        if (chordRef.current.dataset.label !== `${label}|${also}`) {
          chordRef.current.dataset.label = `${label}|${also}`
          chordRef.current.replaceChildren(
            label,
            ...(also
              ? [
                  Object.assign(document.createElement('span'), {
                    className: 'chord-also',
                    textContent: ` · ${also}`,
                  }),
                ]
              : []),
          )
          alsoRef.current!.hidden = !also
          chordRef.current.parentElement!.toggleAttribute('data-on', label !== '–')
        }
      }
      if (notesRef.current) {
        const notes = [...held].sort((a, b) => a - b)
        // an interval's upper note spelled as the interval named (D, F♯: "major 3rd", not G♭)
        const byInterval = heldNames(sounding.notes(), spelled)
        notesRef.current.textContent =
          notes.length === 0 ? 'none' : notes.map((n) => spellNote(n, byInterval)).join(' ')
        notesRef.current.toggleAttribute('data-on', notes.length > 0)
      }
      if (pedalRef.current) {
        pedalRef.current.textContent = pedal === null ? 'not used yet' : pedal ? 'down' : 'up'
        const dock = pedalRef.current.closest<HTMLElement>('.dock')
        if (dock) dock.dataset.pedal = pedal === null ? 'unused' : pedal ? 'down' : 'up'
      }
    }
    render()

    const unsubscribe = inputBus.subscribe((event) => {
      if (event.kind === 'noteOn') held.add(event.note)
      else if (event.kind === 'noteOff') held.delete(event.note)
      else if (event.kind === 'pedal') pedal = event.down
      sounding.apply(event)
      if (frame === 0) frame = requestAnimationFrame(render)
    })
    // a pin named or let go without a key moving (P8-T7: the compare closed, a pin changed)
    const unPlayed = useLibraryStore.subscribe((s, prev) => {
      if (s.played !== prev.played && frame === 0) frame = requestAnimationFrame(render)
    })
    return () => {
      unsubscribe()
      unPlayed()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <>
      <dl className="live">
        <dt hidden={!chordOn}>Playing</dt>
        <dd className="chord-name" hidden={!chordOn}>
          <span ref={chordRef} data-testid="chord-name" />
          <span ref={alsoRef} className="chord-why" hidden>
            <HelpTip about="two chord names" text={TWO_NAMES} />
          </span>
        </dd>
        <dt>Held notes</dt>
        <dd ref={notesRef} className="held" data-testid="held-notes" />
      </dl>
      <button
        type="button"
        className="zone-button pedal-button"
        aria-expanded={pedalOpen}
        onClick={pillClick('pedal')}
      >
        <span className="pedal-dot" aria-hidden="true" />
        Pedal: <PedalModeName mode={pedalMode} />
        <span className="visually-hidden">
          , <span ref={pedalRef} data-testid="pedal" />
        </span>
      </button>
    </>
  )
}

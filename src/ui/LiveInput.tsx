import { useEffect, useRef } from 'react'
import { Note } from 'tonal'
import { createHeldNotes, nameHeld } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import { noteNames, spellNote } from '../music/spelling.ts'
import { useAudioStore } from '../state/audio.ts'
import { useDrillStore } from '../state/drills.ts'
import { grooveOf, useGrooveStore } from '../state/groove.ts'
import { useLibraryStore } from '../state/library.ts'
import { toggleDrawer, useShellStore } from '../state/route.ts'
import { useViewStore } from '../state/view.ts'
import { PedalModeName } from './SoundPanel.tsx'

// Shows what is played (P2-T9), the held notes and the pedal as received from the input bus.
// The pedal is the Pedal pill (P2-T38): its dot is dashed before first use, a ring when up and
// filled when down, written as `data-pedal` on the dock so the pedal drawer's dot follows too.
// Updated by writing to the DOM once per animation frame after an input event, not through React
// state (hot-path rule 4).
// shortcut: the chord name follows a key, groove, scale, pedal-mode or drill open/close change at
// the next input event, not at once; subscribe to those stores if a stale name ever shows.
// Spelled as the screen spells (P2-T28): by an open drill's own names, by Learn's key while Learn
// shows, else by the groove's key and scale.
export function LiveInput() {
  const chordOn = useViewStore((s) => s.chordName)
  const pedalMode = useAudioStore((s) => s.expression.pedalMode)
  const pedalOpen = useShellStore((s) => s.drawer === 'pedal')
  const chordRef = useRef<HTMLElement>(null)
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

    const render = () => {
      frame = 0
      const { tonic, scale, grooveId } = useGrooveStore.getState()
      const groove = { tonic, mode: grooveOf(grooveId).key.mode }
      const learn = useLibraryStore.getState() // its marks are set only while Learn shows
      const key =
        learn.marks && learn.key
          ? { tonic: Note.chroma(learn.key.tonic)!, mode: learn.key.mode }
          : groove
      // Learn's key has no solo scale: its own pentatonic adds no names the key doesn't have.
      const keyScale =
        key === groove ? scale : key.mode === 'major' ? 'major pentatonic' : 'minor pentatonic'
      if (namesFor !== `${key.tonic} ${key.mode} ${keyScale}`) {
        names = noteNames(key, keyScale)
        namesFor = `${key.tonic} ${key.mode} ${keyScale}`
      }
      const drill = useDrillStore.getState().drill
      const spelled = drill ? drill.names : names
      if (chordRef.current) {
        // an open drill has its own key, so no numeral in another key
        const { name, numeral } = nameHeld(sounding.notes(), spelled, drill ? null : key)
        chordRef.current.textContent = numeral ? `${name} · ${numeral}` : name || '–'
      }
      if (notesRef.current) {
        const notes = [...held].sort((a, b) => a - b)
        notesRef.current.textContent =
          notes.length === 0 ? 'none' : notes.map((n) => spellNote(n, spelled)).join(' ')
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
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <>
      <dl className="live">
        <dt hidden={!chordOn}>Playing</dt>
        <dd ref={chordRef} className="chord-name" data-testid="chord-name" hidden={!chordOn} />
        <dt>Held notes</dt>
        <dd ref={notesRef} className="held" data-testid="held-notes" />
      </dl>
      <button
        type="button"
        className="zone-button pedal-button"
        aria-expanded={pedalOpen}
        // a click from a key press has no pointer clicks
        onClick={(e) => toggleDrawer('pedal', e.detail === 0)}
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

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { getPreset } from '../audio/presets/index.ts'
import type { ZoneId } from '../audio/zones.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { computerKeyboard } from '../state/input.ts'
import { pillClick, useRoute, useShellStore } from '../state/route.ts'
import { GrooveChord, Transport } from './GroovePanel.tsx'
import { LiveInput } from './LiveInput.tsx'
import { CloseIcon } from './icons.tsx'
import { OnscreenPiano } from './OnscreenPiano.tsx'
import { PedalControls, SplitRow, ZoneControls } from './SoundPanel.tsx'

/**
 * Sound off: the Start audio button in the readout (Setup's Sound card has its own). It is the
 * yellow next step only in Jam, where sound is what blocks; other views keep their own.
 */
function SoundOff({ jam }: { jam: boolean }) {
  const status = useAudioStore((s) => s.status)
  const waiting = useAudioStore((s) => s.notesWaiting)
  const label =
    status === 'suspended' ? 'Resume audio' : status === 'failed' ? 'Try again' : 'Start audio'
  return (
    <div className="dock-sound" data-testid="audio-status" data-status={status}>
      {status !== 'running' && status !== 'unsupported' && (
        <button
          type="button"
          className={jam ? 'primary' : undefined}
          onClick={(e) => {
            void audio.start()
            // after a click, Enter is the view's, while sound starts too
            if (e.detail > 0) e.currentTarget.blur()
          }}
        >
          {label}
        </button>
      )}
      {/* In place of the live items (CSS), so the readout stays one line and nothing moves. */}
      {waiting && status !== 'running' && status !== 'unsupported' && (
        <span className="hint" role="status">
          Your keyboard is playing, but sound is off. Click or press a computer key to hear it.
        </span>
      )}
    </div>
  )
}

/** A button per zone naming its sound; it opens that zone's sounds in the drawer. */
function ZoneButton({ zone }: { zone: ZoneId }) {
  const presetId = useAudioStore((s) => s.layout[zone].presetId)
  const open = useShellStore((s) => s.drawer === zone)
  return (
    <button
      type="button"
      className="zone-button"
      data-sound={presetId}
      aria-expanded={open}
      onClick={pillClick(zone)}
    >
      <span className="zone-swatch" aria-hidden="true" />
      {zone === 'left' ? 'Left' : 'Main'}: {getPreset(presetId).name}
    </button>
  )
}

const DRAWER_NAMES = { left: 'Left sound', main: 'Main sound', pedal: 'Pedal' } as const

/**
 * Pinned at the bottom of every view and mounted once, so the canvas is never remounted: Jam's and Comp's
 * transport, one readout line (sound, held notes, the Pedal pill, Jam's groove chord, the zones' sounds)
 * and the keyboard.
 */
export function Dock({ inert }: { inert: boolean }) {
  const route = useRoute()
  // Changes only on Z/X, never per note.
  const base = useSyncExternalStore(computerKeyboard.subscribe, computerKeyboard.getBaseNote)
  const split = useAudioStore((s) => s.layout.split)
  const drawer = useShellStore((s) => s.drawer)
  const zone = drawer === 'pedal' ? null : drawer
  const drawerSound = useAudioStore((s) => (zone ? s.layout[zone].presetId : null))
  const setup = route === 'setup' // Setup's Sound card has its own Start audio
  const grooved = route === 'jam' || route === 'comp' // the views with the groove's transport
  const dockRef = useRef<HTMLElement>(null)
  const doneRef = useRef<HTMLButtonElement>(null)

  // A drawer belongs to the view it was opened over; closed before the new view paints.
  useLayoutEffect(() => {
    useShellStore.setState({ drawer: null })
  }, [route])
  // Split turned off (in the Left drawer's own top row, P2-T38) leaves no left sound to show, so
  // the drawer moves to the main one rather than vanishing under the pointer.
  useLayoutEffect(() => {
    // byKey off: the split's checkbox keeps focus, rather than Done taking it
    if (!split)
      useShellStore.setState((s) => (s.drawer === 'left' ? { drawer: 'main', byKey: false } : s))
  }, [split])

  // Opened from the keyboard (Enter or Space on its pill), a drawer takes focus, so Tab walks its
  // controls next (P2-T28); opened by a click, focus stays put and Space keeps its bend job.
  useEffect(() => {
    if (drawer && useShellStore.getState().byKey) doneRef.current?.focus()
  }, [drawer])
  // Setting the split by a key listens only while its row shows: any close (Done, Escape, a press
  // outside, a view switch, Groove options, the pedal's drawer) cancels it.
  useEffect(() => {
    if (zone === null) audio.learnSplit(false)
  }, [zone])

  // Done and Escape close it. Opened from the keyboard, focus inside the drawer would be lost with
  // it, so it goes back to the pill that opened it; opened by a click it isn't kept, so a pill left
  // focused never takes the Enter that plays the groove or moves a drill on.
  const closeDrawer = () => {
    const dock = dockRef.current
    const back =
      useShellStore.getState().byKey &&
      dock?.querySelector('.sound-drawer')?.contains(document.activeElement)
        ? dock.querySelector<HTMLElement>('.readout [aria-expanded="true"]')
        : null
    useShellStore.setState({ drawer: null })
    back?.focus()
  }

  // While it's open, Escape or a press anywhere outside the dock closes it. Capture phase, so the
  // drawer takes Escape before any view's own Escape handler (P2-T19 closes a drill with it).
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      closeDrawer()
    }
    const onDown = (e: PointerEvent) => {
      if (!dockRef.current?.contains(e.target as Node)) useShellStore.setState({ drawer: null })
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onDown, true)
    }
  }, [drawer])

  return (
    <footer ref={dockRef} className="dock" inert={inert}>
      {drawer && (
        <div className="sound-drawer" role="region" aria-label={DRAWER_NAMES[drawer]}>
          <div className="sound-drawer-top" data-sound={drawerSound ?? undefined}>
            {zone && <SplitRow />}
            {drawerSound && (
              <span className="drawer-sound">
                <span className="zone-swatch" aria-hidden="true" />
                {getPreset(drawerSound).name}
              </span>
            )}
            <button
              ref={doneRef}
              type="button"
              className="leave"
              aria-label={`Done with ${DRAWER_NAMES[drawer]}`}
              onClick={closeDrawer}
              // Enter held on the pill repeats onto Done once it takes focus: not a press of Done
              onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
            >
              <CloseIcon />
              Done
            </button>
          </div>
          {zone ? <ZoneControls zone={zone} /> : <PedalControls />}
        </div>
      )}
      {grooved && <Transport />}
      <div className="readout">
        {!setup && <SoundOff jam={grooved} />}
        <LiveInput />
        {route === 'jam' && <GrooveChord />}
        <div className="zone-buttons">
          {split && <ZoneButton zone="left" />}
          <ZoneButton zone="main" />
        </div>
      </div>
      <OnscreenPiano baseNote={base} mode={grooved || route === 'song' ? route : null} />
    </footer>
  )
}

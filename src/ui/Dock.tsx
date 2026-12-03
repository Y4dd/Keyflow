import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { getPreset } from '../audio/presets/index.ts'
import type { ZoneId } from '../audio/zones.ts'
import { audio, useAudioStore } from '../state/audio.ts'
import { computerKeyboard } from '../state/input.ts'
import { toggleDrawer, useRoute, useShellStore } from '../state/route.ts'
import { GrooveChord, Transport } from './GroovePanel.tsx'
import { LiveInput } from './LiveInput.tsx'
import { CloseIcon } from './icons.tsx'
import { OnscreenPiano } from './OnscreenPiano.tsx'
import { ZoneControls } from './SoundPanel.tsx'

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
          onClick={() => void audio.start()}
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

// Opened from the keyboard (Enter or Space on its pill), the drawer takes focus, so Tab walks its
// controls next (P2-T28); opened by a click, focus stays put and Space keeps its bend job.
let openedByKey = false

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
      onClick={(e) => {
        openedByKey = e.detail === 0 // a click from a key press has no pointer clicks
        toggleDrawer(zone)
      }}
    >
      <span className="zone-swatch" aria-hidden="true" />
      {zone === 'left' ? 'Left' : 'Main'}: {getPreset(presetId).name}
    </button>
  )
}

/**
 * Pinned at the bottom of every view and mounted once, so the canvas is never remounted: Jam's
 * transport, one readout line (sound, held notes, pedal, Jam's groove chord, the zones' sounds)
 * and the keyboard.
 */
export function Dock({ inert }: { inert: boolean }) {
  const route = useRoute()
  // Changes only on Z/X, never per note.
  const base = useSyncExternalStore(computerKeyboard.subscribe, computerKeyboard.getBaseNote)
  const split = useAudioStore((s) => s.layout.split)
  const drawer = useShellStore((s) => s.drawer)
  const drawerSound = useAudioStore((s) => (drawer ? s.layout[drawer].presetId : null))
  const setup = route === 'setup' // Setup's Sound card has its own Start audio
  const dockRef = useRef<HTMLElement>(null)
  const doneRef = useRef<HTMLButtonElement>(null)

  // The sound drawer belongs to the view it was opened over; closed before the new view paints.
  useLayoutEffect(() => {
    useShellStore.setState({ drawer: null })
  }, [route])
  // Split turned off from the keyboard (no press outside the dock) leaves no left sound to show.
  useLayoutEffect(() => {
    if (!split) useShellStore.setState((s) => (s.drawer === 'left' ? { drawer: null } : s))
  }, [split])

  useEffect(() => {
    if (drawer && openedByKey) doneRef.current?.focus()
    openedByKey = false
  }, [drawer])

  // Done and Escape close it. Focus inside the drawer would be lost with it, so it goes back to
  // the pill that opened it.
  const closeDrawer = () => {
    const dock = dockRef.current
    const back = dock?.querySelector('.sound-drawer')?.contains(document.activeElement)
      ? dock.querySelector<HTMLElement>('.zone-button[aria-expanded="true"]')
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
      {drawer && drawerSound && (
        <div
          className="sound-drawer"
          role="region"
          aria-label={drawer === 'left' ? 'Left sound' : 'Main sound'}
        >
          <div className="sound-drawer-top" data-sound={drawerSound}>
            <span className="zone-swatch" aria-hidden="true" />
            {getPreset(drawerSound).name}
            <button
              ref={doneRef}
              type="button"
              className="leave"
              aria-label={drawer === 'left' ? 'Done with Left sound' : 'Done with Main sound'}
              onClick={closeDrawer}
              // Enter held on the pill repeats onto Done once it takes focus: not a press of Done
              onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
            >
              <CloseIcon />
              Done
            </button>
          </div>
          <ZoneControls zone={drawer} />
        </div>
      )}
      {route === 'jam' && <Transport />}
      <div className="readout">
        {!setup && <SoundOff jam={route === 'jam'} />}
        <LiveInput />
        {route === 'jam' && <GrooveChord />}
        <div className="zone-buttons">
          {split && <ZoneButton zone="left" />}
          <ZoneButton zone="main" />
        </div>
      </div>
      <OnscreenPiano baseNote={base} jam={route === 'jam'} />
    </footer>
  )
}

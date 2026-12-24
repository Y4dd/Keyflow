import { useAudioStore } from '../state/audio.ts'
import { usePedalStore } from '../state/step.ts'

/**
 * The keys on a step's button in Jam, in Comp and after the drills: Enter and, once a pedal has been
 * pressed, its tap (P14-T1). Not with sound off, which a pedal can't start (browsers want a click or a key).
 */
export function StepKeys() {
  const seen = usePedalStore((s) => s.seen)
  const running = useAudioStore((s) => s.status === 'running')
  return (
    <>
      <kbd aria-hidden="true">Enter</kbd>
      {seen && running && <kbd aria-hidden="true">Pedal</kbd>}
    </>
  )
}

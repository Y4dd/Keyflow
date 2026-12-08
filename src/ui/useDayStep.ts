import { useAudioStore } from '../state/audio.ts'
import { useGrooveStore } from '../state/groove.ts'
import { useTakesStore } from '../state/takes.ts'
import { today, useTodayStore } from '../state/today.ts'

/** Whether `route`'s top line says the day (today.says), re-rendering as any of it changes. */
export function useSays(route: string): boolean {
  useTodayStore((s) => s.stay)
  useGrooveStore((s) => s.playing)
  useTakesStore((s) => s.recording || s.replaying !== null)
  useAudioStore((s) => s.status)
  return today.says(route)
}

/** The day's next block, when it is `route`'s step: the mode's own yellow then gives way. */
export function useDayStep(route: string): boolean {
  const on = useTodayStore((s) => s.status === 'on')
  return useSays(route) && on
}

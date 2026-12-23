import { useAudioStore } from '../state/audio.ts'
import { useGrooveStore } from '../state/groove.ts'
import { useLickStore } from '../state/licks.ts'
import { useRoute, useShellStore } from '../state/route.ts'
import { takes, useTakesStore } from '../state/takes.ts'
import { today, useTodayStore } from '../state/today.ts'

/** Re-renders as anything today's says, ready or enter read changes. */
function useDay() {
  useTodayStore()
  useGrooveStore((s) => s.playing)
  useTakesStore((s) => s.recording || s.checking || s.replaying !== null)
  useTakesStore((s) => s.asking)
  useLickStore((s) => s.passing)
  useShellStore((s) => s.panel)
  useAudioStore((s) => s.status)
}

/** Whether `route`'s top line says the day (today.says). */
export function useSays(route: string): boolean {
  useDay()
  return today.says(route)
}

/** Whether the open block's two buttons show in `route` (today.ready, P13-T6). */
export function useReady(route: string): boolean {
  useDay()
  return today.ready(route)
}

/** Whether Enter is the day's in `route` (today.enter): the mode's own yellow then gives way. */
export function useDayStep(route: string): boolean {
  useDay()
  return today.enter(route) !== null
}

/** Whether Enter is the chosen exercise's (takes.step, P13-T7): Play then gives way, as in Licks. */
export function useExerciseStep(): boolean {
  useDay()
  useRoute()
  useTakesStore((s) => s.exercise)
  useGrooveStore((s) => s.grooveId)
  useGrooveStore((s) => s.chart)
  return takes.step() !== null
}

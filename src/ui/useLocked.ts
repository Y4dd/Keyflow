import { useCompRunStore } from '../state/comprun.ts'
import { useLickStore } from '../state/licks.ts'
import { useTakesStore } from '../state/takes.ts'

/**
 * A take keeps one groove, key and tempo (src/analysis/take.ts), and a replay plays the take's; so
 * do a comping run (P3-T11), a lick pass (P6-T4) and an exercise's example (P14-T3): while one runs,
 * the groove can't change.
 */
export function useLocked(): boolean {
  const recording = useTakesStore((s) => s.recording)
  const replaying = useTakesStore((s) => s.replaying !== null || s.hearing)
  const inRun = useCompRunStore((s) => s.running)
  const lickPass = useLickStore((s) => s.passing)
  return recording || replaying || inRun || lickPass
}

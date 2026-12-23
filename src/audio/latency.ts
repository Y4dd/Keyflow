// Reading the output latency through Tone.js's context.
//
// Tone wraps the browser's AudioContext in standardized-audio-context (25.3.77 here). The
// wrapper has baseLatency but neither outputLatency nor getOutputTimestamp, and exports no way
// to reach the native context; Tone.setContext(nativeContext) throws "param must be an
// AudioParam" in Firefox (P0-T2). So this reads the wrapper's private _nativeAudioContext
// field: the one place that does, feature-checked, returning nulls if the field ever changes.
// An e2e test (tests/e2e/audio.spec.ts) asserts the readout in both browsers, so a library
// upgrade that breaks this fails CI. Decision logged in PLAN.md (2026-11-23).

export interface NativeTiming {
  outputLatency?: number
  getOutputTimestamp?: () => { contextTime?: number; performanceTime?: number }
}

export interface LatencyReadout {
  /** Seconds-to-ms of the context's baseLatency, or null if not reported. */
  baseLatencyMs: number | null
  /** The browser's estimate of output (device) latency, ms, or null if unreachable. */
  outputLatencyMs: number | null
  /** Whether getOutputTimestamp() is callable (P0-T8 maps input to audio time with it). */
  outputTimestamp: boolean
  sampleRate: number | null
}

/** The native AudioContext behind a standardized-audio-context wrapper, or null. */
export function nativeContextOf(wrapped: unknown): NativeTiming | null {
  if (typeof wrapped !== 'object' || wrapped === null) return null
  const native = (wrapped as { _nativeAudioContext?: unknown })._nativeAudioContext
  if (typeof native !== 'object' || native === null) return null
  // Duck-typed so it also works on test fakes; a real one has both.
  if (!('currentTime' in native) || !('destination' in native)) return null
  return native as NativeTiming
}

const ms = (seconds: unknown) =>
  typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : null

export function readLatency(wrapped: unknown): LatencyReadout {
  const w = (typeof wrapped === 'object' && wrapped !== null ? wrapped : {}) as {
    baseLatency?: unknown
    sampleRate?: unknown
  }
  const native = nativeContextOf(wrapped)
  return {
    baseLatencyMs: ms(w.baseLatency),
    outputLatencyMs: ms(native?.outputLatency),
    outputTimestamp: typeof native?.getOutputTimestamp === 'function',
    sampleRate: typeof w.sampleRate === 'number' ? w.sampleRate : null,
  }
}

/** One moment read on both clocks: the audio clock (s) and performance time (ms). */
export interface ClockPair {
  contextTime: number
  performanceTime: number
  /**
   * How much later getOutputTimestamp() puts a sound than reading currentTime and
   * performance.now() together does, ms; null when that pair was used (no sane timestamp).
   */
  outputTimestampLeadMs: number | null
}

// A getOutputTimestamp() reading further than this from currentTime and performance.now() is
// taken as broken (a guard against zero or stale readings; none observed yet).
const SANE_LEAD_MS = 500

/**
 * Pairs the clocks: getOutputTimestamp() when it reads sane, else `currentTime` (s) and
 * `perfNow` (ms) read together by the caller. One reading can be late by as long as the task has
 * run (createClockReader): map with the engine's `clock()`, never with this alone.
 */
export function readClock(wrapped: unknown, perfNow: number, currentTime: number): ClockPair {
  const fallback = {
    contextTime: currentTime,
    performanceTime: perfNow,
    outputTimestampLeadMs: null,
  }
  const ts = nativeContextOf(wrapped)?.getOutputTimestamp?.()
  const { contextTime, performanceTime } = ts ?? {}
  if (
    typeof contextTime !== 'number' ||
    typeof performanceTime !== 'number' ||
    !(contextTime > 0) ||
    !(performanceTime > 0)
  )
    return fallback
  const lead = performanceTime - perfNow + (currentTime - contextTime) * 1000
  if (!Number.isFinite(lead) || Math.abs(lead) > SANE_LEAD_MS) return fallback
  return { contextTime, performanceTime, outputTimestampLeadMs: lead }
}

/** An audio-clock time (s) in performance time (ms). */
export const contextToPerfMs = (clock: ClockPair, contextTime: number) =>
  clock.performanceTime + (contextTime - clock.contextTime) * 1000

/** An audio clock's own time (s, its currentTime) at `perfNow` (ms), by a pair read earlier. */
export const currentTimeAt = (clock: ClockPair, perfNow: number) =>
  clock.contextTime + (perfNow - clock.performanceTime + (clock.outputTimestampLeadMs ?? 0)) / 1000

export interface ClockReader {
  /** Keeps a reading: call often, from short tasks of its own (the engine: Tone's context tick). */
  sample(): void
  /** As a long task starts (a groove's build): its own reading, for when none is kept yet. */
  mark(): void
  /** Whether enough readings are kept to start a graded pass on: about half a second of sound. */
  settled(): boolean
  /** The truest pair of the last second or so. Calibration and grading must both map with this. */
  clock(): ClockPair
  /** The audio clock stopped or started: what was read before no longer holds. */
  reset(): void
}

/** Readings kept: about a second of the context's ticks (50 ms apart). */
const READINGS = 20
/** In Firefox a visit's first pass was then up to 7 ms late (60 loads), against 10 with four. */
const ENOUGH = 8
// Chromium's timestamps are 17 to 450 ms early for up to 70 ms after sound starts or resumes.
const SETTLE_S = 0.1

/**
 * Reads the clocks through a task that holds them. Firefox keeps the audio clock (currentTime and
 * getOutputTimestamp() both) still while a task runs and performance.now() moves on, so a pair read
 * after building a groove's sounds put every beat 46 to 118 ms late (P13-T13). Between
 * tasks it is still 0 to 12 ms behind. Both err one way only, so of the readings kept, the one that
 * puts a sound earliest is the truest. Chromium's readings agree to within 1 ms.
 * shortcut: a dropout within that second moves the clocks apart, and this reads early by its length;
 * read again after the start if grading is ever off after one (none over 4 ms while building). And
 * until it is settled() it can be 12 ms late (20 on a loaded machine). A lick's pass waits for that
 * (audio.hold); Play and Record don't, so have them wait too if a first click on Record is ever seen
 * to matter.
 */
export function createClockReader(read: () => ClockPair): ClockReader {
  let kept: ClockPair[] = []
  let from: number | null = null
  let begun: ClockPair | null = null
  // a pair without the output timestamp leaves out the latency, so it can't be compared: it's last
  const offset = (c: ClockPair) =>
    c.outputTimestampLeadMs === null ? Infinity : c.performanceTime - c.contextTime * 1000
  return {
    sample() {
      const c = read()
      from ??= c.contextTime
      if (c.contextTime < from + SETTLE_S) return
      kept.push(c)
      if (kept.length > READINGS) kept.shift()
    },
    mark() {
      begun = read()
    },
    settled: () => kept.length >= ENOUGH,
    clock() {
      const now = read()
      // the audio clock hasn't moved since the mark: one moment, and the mark paired it first
      const own = begun?.contextTime === now.contextTime ? begun : now
      return kept.reduce((best, c) => (offset(c) < offset(best) ? c : best), own)
    },
    reset() {
      kept = []
      begun = null
      from = null
    },
  }
}

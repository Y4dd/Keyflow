// The key finder's worker (P5-T3): FFTs a song's sampled frames off the main thread and answers
// with the chromagram. The maths is src/analysis/key.ts.

import { chromagram } from '../analysis/key.ts'

export interface KeyRequest {
  frames: Float32Array
  rate: number
}

// the DOM lib types `self` as a Window; a worker's postMessage takes no target origin
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<KeyRequest>) => void) | null
  postMessage(chroma: number[]): void
}
scope.onmessage = (e) => scope.postMessage(chromagram(e.data.frames, e.data.rate))

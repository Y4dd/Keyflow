// The song worker (P5-T3, P9-T1): FFTs a song off the main thread. A key request (sampled frames)
// answers with the chromagram; a chords request (the whole song mixed down) with a chroma every hop,
// as one Float32Array. The maths is src/analysis/key.ts and chords.ts.

import { chromaFrames } from '../analysis/chords.ts'
import { chromagram } from '../analysis/key.ts'

export interface KeyRequest {
  frames: Float32Array
  rate: number
}
export interface ChordsRequest {
  kind: 'chords'
  samples: Float32Array
  rate: number
}

// the DOM lib types `self` as a Window; a worker's postMessage takes no target origin
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<KeyRequest | ChordsRequest>) => void) | null
  postMessage(answer: number[] | Float32Array, transfer?: Transferable[]): void
}
scope.onmessage = ({ data }) => {
  if (!('kind' in data)) return scope.postMessage(chromagram(data.frames, data.rate))
  const frames = chromaFrames(data.samples, data.rate)
  scope.postMessage(frames, [frames.buffer])
}

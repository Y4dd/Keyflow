// The chord model's worker (P9-T4): fetches ChordMini's weights and CQT plan from Keyflow's own
// site (kept in Cache Storage after the first time), builds the model's input from the song
// (cqt.ts) and runs the model on onnxruntime-web's single-thread WASM, as P9-T3 measured it. It
// answers each frame's best labels and their probabilities, or an error. Only songChordModel.ts
// starts it, and only when the user asks, so neither ORT nor the weights load before then.

import * as ort from 'onnxruntime-web/wasm'
import {
  BINS,
  decodePlan,
  halve,
  LABELS,
  logCqt,
  runsOf,
  SEQ,
  smoothTop,
  WINDOWS,
} from '../analysis/cqt.ts'

export interface ModelRequest {
  /** The weights' and the plan's URLs. */
  model: string
  plan: string
  /** The song as one channel at 44.1 kHz, the arithmetic mean of its channels. */
  samples: Float32Array
}
export type ModelAnswer = { labels: Int32Array; probs: Float32Array; k: number } | { error: string }

/** Labels kept a frame: enough to find three chords by root and third. */
const TOP = 12
/** The weights' folder name changes with their version, so an old copy is never read. */
const CACHE = 'keyflow-models'

/**
 * A file from the cache, or fetched and cached; plain fetch where there's no Cache Storage.
 * shortcut: an older version's files stay cached (about 17 MB); delete other keys when one ships.
 */
async function load(url: string): Promise<ArrayBuffer> {
  const cache = await globalThis.caches?.open(CACHE).catch(() => undefined)
  const hit = await cache?.match(url)
  if (hit) return hit.arrayBuffer()
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  await cache?.put(url, res.clone()).catch(() => {})
  return res.arrayBuffer()
}

async function answer({ model, plan, samples }: ModelRequest): Promise<ModelAnswer> {
  const [weights, planBytes] = await Promise.all([load(model), load(plan)])
  const p = decodePlan(planBytes)
  // 44.1 kHz to the model's 22050 through the plan's own filter, at unity gain (P9-T3)
  const { frames, features } = logCqt(halve(samples, p.half, 1), p)
  // GitHub Pages sends no cross-origin isolation, so threads aren't available anyway
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(new Uint8Array(weights), {
    executionProviders: ['wasm'],
  })
  const runs = runsOf(features, frames)
  // every run whole, padding too: the smoothing reads the padded frames at the song's end
  const logits = new Float32Array(runs.length * WINDOWS * SEQ * LABELS)
  for (const [r, run] of runs.entries()) {
    const input = new ort.Tensor('float32', run, [WINDOWS, SEQ, BINS])
    const out = (await session.run({ features: input })).logits!
    logits.set(out.data as Float32Array, r * WINDOWS * SEQ * LABELS)
  }
  await session.release()
  const probs = new Float32Array(frames * TOP)
  return { labels: smoothTop(logits, frames, TOP, probs), probs, k: TOP }
}

// the DOM lib types `self` as a Window; a worker's postMessage takes no target origin
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ModelRequest>) => void) | null
  postMessage(answer: ModelAnswer, transfer?: Transferable[]): void
}
// an async failure never reaches the page's onerror, so it's answered as an error
scope.onmessage = ({ data }) =>
  void answer(data).then(
    (a) => scope.postMessage(a, 'labels' in a ? [a.labels.buffer, a.probs.buffer] : []),
    (e: unknown) => scope.postMessage({ error: e instanceof Error ? e.message : String(e) }),
  )

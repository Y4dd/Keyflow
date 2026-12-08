// P9-T3's page side: runs ChordMini's chord model on a song in the browser under test, as the app
// would, and times each stage. chord-model-local.spec.ts serves it (types stripped) with its
// modules on a page of its own; it only imports types, so nothing here reaches the app's build.

import type * as Ort from 'onnxruntime-web'
import type * as Cqt from '../../src/analysis/cqt.ts'
import type * as Tempo from '../../src/analysis/tempo.ts'

export interface RunOptions {
  song: string
  /** 44100: decoded as the app decodes, halved by the plan's filter; 22050: the browser resamples. */
  rate: 44100 | 22050
  eps: ('webgpu' | 'wasm')[]
  /** WASM threads; more than 1 needs a cross-origin isolated page. */
  threads: number
}

export interface EpRun {
  ep: string
  createMs: number
  /** The first run (shaders compiled, buffers made), then the mean of the rest. */
  firstRunMs: number
  laterRunMs: number | null
  totalMs: number
  /** The same runs again, warm. */
  warmTotalMs: number
  labels: number[]
}

export interface RunResult {
  isolated: boolean
  adapter: string | null
  duration: number
  grid: { bpm: number; offset: number }
  frames: number
  /** The model's input, base64 float32, for the spec to check against librosa. */
  features: string
  ms: { fetchModel: number; decode: number; downmix: number; cqt: number }
  runs: EpRun[]
  /** The first run's TOP best labels a frame, best first (frames × TOP). */
  top: number[]
  /** WebGPU against WASM on this machine, when both ran. */
  diff: { maxAbs: number; labelsAgree: number } | null
  error: string | null
}

/** Enough labels a frame to find three chords by root and third (a chord's sevenths and sixths share them). */
export const TOP = 12

const base64 = (f: Float32Array) => {
  const bytes = new Uint8Array(f.buffer, f.byteOffset, f.byteLength)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const mean = (channels: Float32Array[]) => {
  const out = new Float32Array(channels[0]!.length)
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i]! += c[i]! / channels.length
  return out
}

export async function runChordModel(
  deps: { cqt: typeof Cqt; tempo: typeof Tempo; ort: typeof Ort },
  o: RunOptions,
): Promise<RunResult> {
  const { cqt, tempo, ort } = deps
  const now = () => performance.now()
  const song = await (await fetch(`/__spike/song/${encodeURIComponent(o.song)}`)).arrayBuffer()
  const plan = cqt.decodePlan(await (await fetch('/__spike/model/cqt-plan.bin')).arrayBuffer())
  let t = now()
  const model = new Uint8Array(await (await fetch('/__spike/model/chordnet.onnx')).arrayBuffer())
  const fetchModel = now() - t

  // the grid as the app reads it (songTempo.analyse), from its own decode at 44.1 kHz
  const app = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(song.slice(0))
  const appChannels = Array.from({ length: app.numberOfChannels }, (_, i) => app.getChannelData(i))
  const g = tempo.estimateTempo(tempo.onsetEnvelope(appChannels, 44100), 44100)
  const bar = (4 * 60) / g.bpm
  const grid = { bpm: g.bpm, offset: g.offset - Math.floor(g.offset / bar) * bar }

  t = now()
  const decoded =
    o.rate === 44100
      ? app
      : await new OfflineAudioContext(1, 1, 22050).decodeAudioData(song.slice(0))
  const decode = now() - t
  t = now()
  // the arithmetic mean of the channels, as librosa.load (the model is gain-sensitive)
  const mono = mean(
    Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)),
  )
  const pcm = o.rate === 44100 ? cqt.halve(mono, plan.half, 1) : mono
  const downmix = now() - t
  t = now()
  const { frames, features } = cqt.logCqt(pcm, plan)
  const cqtMs = now() - t

  const runs: EpRun[] = []
  const logitsOf: Float32Array[] = []
  let adapter: string | null = null
  let error: string | null = null
  ort.env.wasm.numThreads = o.threads
  ort.env.wasm.wasmPaths = '/__spike/ort/'
  ort.env.webgpu.powerPreference = 'high-performance'
  for (const ep of o.eps) {
    try {
      if (ep === 'webgpu') {
        const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
        if (!a) throw new Error('no WebGPU adapter')
        adapter = `${a.info.vendor} ${a.info.architecture} ${a.info.description}`.trim()
        if ((a.info as { isFallbackAdapter?: boolean }).isFallbackAdapter) adapter += ' (fallback)'
      }
      t = now()
      const session = await ort.InferenceSession.create(model, { executionProviders: [ep] })
      const createMs = now() - t
      // every run whole, padding too: the smoothing reads the padded frames at the song's end
      const batches = cqt.runsOf(features, frames)
      const logits = new Float32Array(batches.length * cqt.WINDOWS * cqt.SEQ * cqt.LABELS)
      const times: number[] = []
      const all = now()
      for (const [r, run] of batches.entries()) {
        t = now()
        const input = new ort.Tensor('float32', run, [cqt.WINDOWS, cqt.SEQ, cqt.BINS])
        const out = (await session.run({ features: input })).logits!
        const data = (await out.getData()) as Float32Array
        times.push(now() - t)
        const at = r * cqt.WINDOWS * cqt.SEQ * cqt.LABELS
        logits.set(data, at)
      }
      const totalMs = now() - all
      t = now()
      for (const run of cqt.runsOf(features, frames))
        await (
          await session.run({
            features: new ort.Tensor('float32', run, [cqt.WINDOWS, cqt.SEQ, cqt.BINS]),
          })
        ).logits!.getData()
      const warmTotalMs = now() - t
      await session.release()
      logitsOf.push(logits)
      runs.push({
        ep,
        createMs,
        firstRunMs: times[0]!,
        laterRunMs:
          times.length > 1 ? times.slice(1).reduce((a, b) => a + b) / (times.length - 1) : null,
        totalMs,
        warmTotalMs,
        labels: [...cqt.smoothTop(logits, frames)],
      })
    } catch (e) {
      error = `${ep}: ${e instanceof Error ? e.message : String(e)}`
    }
  }
  let diff: RunResult['diff'] = null
  if (logitsOf.length === 2) {
    let maxAbs = 0
    for (let i = 0; i < logitsOf[0]!.length; i++)
      maxAbs = Math.max(maxAbs, Math.abs(logitsOf[0]![i]! - logitsOf[1]![i]!))
    const [a, b] = runs.map((r) => r.labels)
    diff = { maxAbs, labelsAgree: a!.filter((l, i) => l === b![i]).length / frames }
  }
  return {
    isolated: crossOriginIsolated,
    adapter,
    duration: app.duration,
    grid,
    frames,
    features: base64(features),
    ms: { fetchModel, decode, downmix, cqt: cqtMs },
    runs,
    top: logitsOf[0] ? [...cqt.smoothTop(logitsOf[0], frames, TOP)] : [],
    diff,
    error,
  }
}

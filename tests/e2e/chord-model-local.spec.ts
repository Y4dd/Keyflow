import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { Chord } from 'tonal'
import { bestShift } from '../../src/analysis/chartScore.ts'
import { chordOfLabel, decodePlan, logCqt, MODEL_HOP, MODEL_RATE } from '../../src/analysis/cqt.ts'
import { accuracyLine, chordAccuracy, type Candidate } from './chordAccuracy.ts'
import { TOP, type RunOptions, type RunResult } from './chordModelRunner.ts'

// P9-T3's spike: ChordMini's chord model (MIT) on the user's own songs, in each browser, on WebGPU
// and single-thread WASM, scored against the charts they typed with P9-T1's accuracy line. LOCAL
// ONLY and app-free: a page of its own, its modules served from the worktree with types stripped,
// onnxruntime-web from node_modules, the weights from KEYFLOW_CHORDMINI (chordnet.onnx and
// cqt-plan.bin from huggingface musetric/chordmini-onnx) and the songs from KEYFLOW_SONGS (default
// local/songs). It runs only with KEYFLOW_CHORDMINI set, so CI never runs it and nothing ships. librosa's reference (scripts/chordmini-ref.py into <weights>/ref) adds the parity checks
// when present. Results go to <weights>/results-<browser>.json; nothing from the songs is committed.

const weights = process.env.KEYFLOW_CHORDMINI ?? join(process.cwd(), 'local', 'chordmini')
const songsDir = process.env.KEYFLOW_SONGS ?? join(process.cwd(), 'local', 'songs')
const list = join(songsDir, 'songs.json')
// only when asked for by name: a full e2e run in the main checkout (which has local/) stays fast
const ready =
  process.env.KEYFLOW_CHORDMINI !== undefined &&
  ['chordnet.onnx', 'cqt-plan.bin'].every((f) => existsSync(join(weights, f))) &&
  existsSync(list)
const songs: { file: string; bpm: number; chords: string }[] = ready
  ? JSON.parse(readFileSync(list, 'utf8'))
  : []
const stemOf = (file: string) => file.replace(/\.[^.]+$/, '')

// WebGPU on, Chromium in the full browser's new headless mode rather than the headless shell
test.use({
  channel: async ({ browserName }, provide) =>
    provide(browserName === 'chromium' ? 'chromium' : undefined),
  launchOptions: {
    args: ['--mute-audio', '--enable-unsafe-webgpu'],
    firefoxUserPrefs: { 'media.volume_scale': '0.0', 'dom.webgpu.enabled': true },
  },
})

const TYPES: Record<string, string> = { mjs: 'text/javascript', wasm: 'application/wasm' }

/** The spike's page and everything it loads, from disk; `isolated` adds COOP and COEP throughout. */
async function open(page: Page, isolated: boolean) {
  const headers: Record<string, string> = isolated
    ? {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'same-origin',
      }
    : {}
  await page.route(/\/__spike\//, async (route) => {
    const path = decodeURIComponent(
      new URL(route.request().url()).pathname.replace(/^.*?\/__spike\//, ''),
    )
    const [root, ...rest] = path.split('/')
    const file = rest.join('/')
    if (rest.includes('..')) return route.abort()
    if (path === 'index.html')
      return route.fulfill({
        contentType: 'text/html',
        headers,
        body: `<!doctype html><script type="module">
          import * as cqt from '/__spike/src/analysis/cqt.ts'
          import * as tempo from '/__spike/src/analysis/tempo.ts'
          import * as ort from '/__spike/ort/ort.webgpu.min.mjs'
          import { runChordModel } from '/__spike/tests/e2e/chordModelRunner.ts'
          window.__spike = (o) => runChordModel({ cqt, tempo, ort }, o)
        </script>`,
      })
    if (root === 'src' || root === 'tests')
      return route.fulfill({
        contentType: 'text/javascript',
        headers,
        body: stripTypeScriptTypes(readFileSync(join(process.cwd(), path), 'utf8')),
      })
    const dir = {
      ort: join('node_modules', 'onnxruntime-web', 'dist'),
      model: weights,
      song: songsDir,
    }[root!]
    if (!dir) return route.abort()
    return route.fulfill({
      contentType: TYPES[file.split('.').pop()!] ?? 'application/octet-stream',
      headers,
      body: readFileSync(join(dir, file)),
    })
  })
  await page.goto('/__spike/index.html')
  await page.waitForFunction(() => '__spike' in window)
}

const run = (page: Page, o: RunOptions) =>
  page.evaluate(
    (o) => (window as unknown as { __spike(o: RunOptions): Promise<RunResult> }).__spike(o),
    o,
  )

const floats = (b: Buffer) =>
  new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
const ref = (stem: string, ext: string) => {
  const p = join(weights, 'ref', `${stem}.${ext}`)
  return existsSync(p) ? readFileSync(p) : null
}
/** Mean |Δ| of features (base64 float32) against librosa's. */
function featureDelta(base64: string, stem: string) {
  const want = ref(stem, 'feat.f32')
  if (!want) return null
  const got = floats(Buffer.from(base64, 'base64'))
  const w = floats(want)
  let sum = 0
  const n = Math.min(got.length, w.length)
  for (let i = 0; i < n; i++) sum += Math.abs(got[i]! - w[i]!)
  return { mean: sum / n, frames: [got.length / 144, w.length / 144] }
}

/** P9-T1's candidates from the model: a frame's best labels, one per root and third, up to 3. */
function suggestFrom(top: number[], frames: number) {
  return (t: number): Candidate[] => {
    const f = Math.min(frames - 1, Math.max(0, Math.round((t * MODEL_RATE) / MODEL_HOP)))
    const seen = new Set<string>()
    const out: Candidate[] = []
    for (const label of top.slice(f * TOP, (f + 1) * TOP)) {
      const symbol = chordOfLabel(label)
      const m = symbol && /^([A-G]#?)(.*)$/.exec(symbol)
      if (!m) continue
      const root = 'C C# D D# E F F# G G# A A# B'.split(' ').indexOf(m[1]!)
      const { intervals } = Chord.get(symbol)
      const third = intervals.includes('3m') ? 'm' : intervals.includes('3M') ? 'M' : 's'
      if (seen.has(`${root}${third}`)) continue
      seen.add(`${root}${third}`)
      out.push({ root, quality: m[2] === '' ? 'M' : m[2]! })
      if (out.length === 3) break
    }
    return out
  }
}

test.describe('a chord model on your songs (local only)', () => {
  test.skip(!ready, 'no chordnet.onnx in KEYFLOW_CHORDMINI or no songs.json in KEYFLOW_SONGS')
  test.describe.configure({ mode: 'serial' }) // nothing else runs while it times
  const results: Record<string, unknown> = {}

  for (const c of songs)
    test(c.file, async ({ page }, info) => {
      test.setTimeout(300_000)
      const stem = stemOf(c.file)
      await open(page, false)
      const r = await run(page, { song: c.file, rate: 44100, eps: ['webgpu', 'wasm'], threads: 1 })
      // the browser resampling to 22050 instead: its input only, against librosa's
      const viaBrowser = await run(page, { song: c.file, rate: 22050, eps: [], threads: 1 })

      // the grid at the tempo the user gave, as Half or Double fixes it in the app
      const ratio = r.grid.bpm / c.bpm
      const fix = Math.abs(ratio * 2 - 1) < 0.02 ? 2 : Math.abs(ratio / 2 - 1) < 0.02 ? 0.5 : 1
      const bpm = r.grid.bpm * fix
      const bar = (4 * 60) / bpm
      const start = r.grid.offset - Math.floor(r.grid.offset / bar) * bar
      const accuracy = chordAccuracy(
        c.chords,
        { bpm, start, duration: r.duration, align: true },
        suggestFrom(r.top, r.frames),
      )
      // beat by beat, the exact chord too (sevenths)
      const beats = bestShift(
        Array.from(
          r.top.filter((_, i) => i % TOP === 0),
          (l, f) => ({
            t: ((f - 0.5) * MODEL_HOP) / MODEL_RATE, // a frame from half a hop before its centre
            chord: chordOfLabel(l),
          }),
        ),
        c.chords,
        { bpm, offset: start },
        r.duration,
      )
      const refLabels = ref(stem, 'idx.i32')
      const librosa = refLabels ? new Int32Array(floats(refLabels).buffer) : null
      const out = {
        line: accuracyLine(accuracy),
        beats,
        error: r.error,
        adapter: r.adapter,
        tempo: `${r.grid.bpm.toFixed(1)} heard, ${c.bpm} given`,
        frames: r.frames,
        ms: r.ms,
        features: {
          appDecodeHalved: featureDelta(r.features, stem),
          browserResampled: featureDelta(viaBrowser.features, stem),
        },
        runs: r.runs.map(({ labels, ...rest }) => ({
          ...rest,
          agreesWithLibrosa:
            librosa && labels.filter((l, i) => l === librosa[i]).length / librosa.length,
        })),
        diff: r.diff,
      }
      results[c.file] = out
      console.log(`[chordmodel] ${info.project.name} ${c.file}: ${JSON.stringify(out)}`)
      expect(r.runs.length, r.error ?? '').toBeGreaterThan(0)
    })

  // the port alone: librosa's own 22050 Hz PCM through cqt.ts (in Node), against librosa's CQT
  test('the CQT matches librosa on the same audio', ({ browserName }) => {
    test.skip(browserName !== 'chromium' || songs.some((c) => !ref(stemOf(c.file), 'pcm.f32')))
    const plan = decodePlan(
      floats(readFileSync(join(weights, 'cqt-plan.bin'))).buffer as ArrayBuffer,
    )
    for (const c of songs) {
      const stem = stemOf(c.file)
      const { features } = logCqt(floats(ref(stem, 'pcm.f32')!), plan)
      const d = featureDelta(Buffer.from(features.buffer).toString('base64'), stem)!
      console.log(`[chordmodel] same-PCM CQT ${c.file}: mean |Δ| ${d.mean.toExponential(2)}`)
      expect(d.frames[0]).toBe(d.frames[1])
      expect(d.mean).toBeLessThan(1e-3)
    }
  })

  test('threaded WASM on a cross-origin isolated page', async ({ page }, info) => {
    test.setTimeout(300_000)
    await open(page, true)
    const longest = songs.reduce((a, b) => (size(a.file) > size(b.file) ? a : b))
    const r = await run(page, { song: longest.file, rate: 44100, eps: ['wasm'], threads: 4 })
    const { labels: _, ...wasm } = r.runs[0] ?? { labels: [] }
    results.isolated = { isolated: r.isolated, song: longest.file, wasm, error: r.error }
    console.log(`[chordmodel] ${info.project.name} isolated: ${JSON.stringify(results.isolated)}`)
  })

  test.afterAll(({ browserName }) => {
    mkdirSync(weights, { recursive: true })
    writeFileSync(join(weights, `results-${browserName}.json`), JSON.stringify(results, null, 2))
  })
})

const size = (file: string) => statSync(join(songsDir, file)).size

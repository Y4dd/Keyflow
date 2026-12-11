// Pure measurements on rendered audio, for automated sound checks (nobody can listen in CI).

export interface WindowStats {
  /** Largest absolute sample. 1 is full scale; above it clips. */
  peak: number
  /** RMS level in dBFS; -Infinity for silence. */
  rmsDb: number
  /**
   * Brightness proxy: RMS of the sample-to-sample difference over the RMS of the signal.
   * Rises with high-frequency content; 0 for silence.
   */
  hf: number
}

export function windowStats(
  samples: ArrayLike<number>,
  sampleRate: number,
  from: number,
  to: number,
): WindowStats {
  const start = Math.max(0, Math.floor(from * sampleRate))
  const end = Math.min(samples.length, Math.floor(to * sampleRate))
  let peak = 0
  let sum = 0
  let diffSum = 0
  for (let i = start; i < end; i++) {
    const x = samples[i]
    const a = Math.abs(x)
    if (a > peak) peak = a
    sum += x * x
    if (i > start) {
      const d = x - samples[i - 1]
      diffSum += d * d
    }
  }
  const n = end - start
  const rms = n > 0 ? Math.sqrt(sum / n) : 0
  return {
    peak,
    rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
    hf: sum > 0 ? Math.sqrt(diffSum / sum) : 0,
  }
}

/** Time (s) of the first sample whose magnitude exceeds `threshold`, or null. */
export function onsetTime(samples: ArrayLike<number>, sampleRate: number, threshold: number) {
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > threshold) return i / sampleRate
  }
  return null
}

/**
 * The fundamental frequency over [from, to] s by autocorrelation, searching minHz to maxHz.
 * Keep the range under an octave, so a multiple of the period can't win. Null for silence or
 * a window shorter than the longest period searched.
 */
export function pitchHz(
  samples: ArrayLike<number>,
  sampleRate: number,
  from: number,
  to: number,
  minHz: number,
  maxHz: number,
): number | null {
  const start = Math.max(0, Math.floor(from * sampleRate))
  const end = Math.min(samples.length, Math.floor(to * sampleRate))
  const minLag = Math.floor(sampleRate / maxHz)
  const maxLag = Math.ceil(sampleRate / minHz)
  const n = end - start - maxLag - 1
  if (n <= 0) return null
  // The same number of products at every lag, so no lag is favoured.
  const corr = (lag: number) => {
    let sum = 0
    for (let i = start; i < start + n; i++) sum += samples[i] * samples[i + lag]
    return sum
  }
  let bestLag = -1
  let best = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    const c = corr(lag)
    if (c > best) {
      best = c
      bestLag = lag
    }
  }
  if (bestLag === -1) return null
  // Parabolic interpolation between neighbouring lags, for better than whole-sample precision.
  const a = corr(bestLag - 1)
  const c = corr(bestLag + 1)
  const denom = a - 2 * best + c
  const shift = denom < 0 ? (a - c) / (2 * denom) : 0
  return sampleRate / (bestLag + shift)
}

/**
 * Gaps of exact silence between sounds lasting 1 to 20 ms: a dropout, heard as a click. A rest in
 * the music is longer (the soul groove's is about 110 ms).
 */
export function dropouts(samples: Float32Array, rate: number): number {
  const [min, max] = [0.001 * rate, 0.02 * rate]
  let count = 0
  let silentFrom = -1
  let sounded = false
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] === 0) {
      if (silentFrom < 0) silentFrom = i
    } else {
      const gap = i - silentFrom
      if (sounded && silentFrom >= 0 && gap >= min && gap < max) count++
      silentFrom = -1
      sounded = true
    }
  }
  return count
}

/** Octave bands' centres, Hz: 63 Hz (sub) to 16 kHz (air). */
export const OCTAVES = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const

export interface Spectrum {
  /** Power per octave band (OCTAVES), dB on the same scale as rmsDb; -Infinity when empty. */
  bandsDb: number[]
  /** Power-weighted mean frequency, Hz; null for silence. */
  centroidHz: number | null
}

/** In-place radix-2 FFT; re and im have the same power-of-two length. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j]!, re[i]!]
      ;[im[i], im[j]] = [im[j]!, im[i]!]
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const step = (-2 * Math.PI) / size
    for (let start = 0; start < n; start += size)
      for (let k = 0; k < size / 2; k++) {
        const [c, s] = [Math.cos(step * k), Math.sin(step * k)]
        const [a, b] = [start + k, start + k + size / 2]
        const tr = re[b]! * c - im[b]! * s
        const ti = re[b]! * s + im[b]! * c
        re[b] = re[a]! - tr
        im[b] = im[a]! - ti
        re[a] = re[a]! + tr
        im[a] = im[a]! + ti
      }
  }
}

/**
 * The average spectrum over [from, to] s (Hann frames of 4096, a quarter apart), summed into
 * octave bands. A band's power adds up to the window's mean square (Parseval), so the bands of
 * a sound sum to its rmsDb and two sounds' bands compare directly.
 */
export function spectrum(
  samples: ArrayLike<number>,
  sampleRate: number,
  from: number,
  to: number,
): Spectrum {
  const N = 4096
  const start = Math.max(0, Math.floor(from * sampleRate))
  const end = Math.min(samples.length, Math.floor(to * sampleRate))
  const hann = Float64Array.from(
    { length: N },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N),
  )
  const power = new Float64Array(N / 2 + 1)
  // Frames a quarter apart, from three quarters before the window, zero outside it: the squared
  // Hann frames then weigh every sample of the window the same (1.5), the edges included.
  for (let at = start - (3 * N) / 4; at < end; at += N / 4) {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    for (let i = 0; i < N; i++)
      re[i] = (at + i >= start && at + i < end ? (samples[at + i] ?? 0) : 0) * hann[i]!
    fft(re, im)
    for (let k = 0; k <= N / 2; k++)
      power[k]! += (re[k]! ** 2 + im[k]! ** 2) * (k === 0 || k === N / 2 ? 1 : 2)
  }
  // Parseval: one side's |X|² over N is the frame's energy; over 1.5 × the window's length, its mean square.
  const scale = 1 / (N * 1.5 * Math.max(1, end - start))
  const bands = OCTAVES.map(() => 0)
  let total = 0
  let weighted = 0
  for (let k = 1; k <= N / 2; k++) {
    const hz = (k * sampleRate) / N
    const p = power[k]! * scale
    total += p
    weighted += p * hz
    // the lowest band takes everything under it too (a kick's or a sub's lowest partials)
    const band = OCTAVES.findIndex(
      (c, i) => (i === 0 || hz >= c / Math.SQRT2) && hz < c * Math.SQRT2,
    )
    if (band >= 0) bands[band]! += p
  }
  return {
    bandsDb: bands.map((p) => (p > 0 ? 10 * Math.log10(p) : -Infinity)),
    centroidHz: total > 0 ? weighted / total : null,
  }
}

/**
 * RMS over 20 ms (longer than a low bass's period, so a steady tone reads steady), every 5 ms
 * from `from` s: [window start s, rms][].
 */
function envelope(samples: ArrayLike<number>, rate: number, from: number, to: number) {
  const hop = Math.max(1, Math.round(0.005 * rate))
  const size = Math.max(1, Math.round(0.02 * rate))
  const out: [number, number][] = []
  const end = Math.min(samples.length, Math.floor(to * rate))
  for (let i = Math.max(0, Math.floor(from * rate)); i + size <= end; i += hop) {
    let sum = 0
    for (let j = i; j < i + size; j++) sum += (samples[j] ?? 0) ** 2
    out.push([i / rate, Math.sqrt(sum / size)])
  }
  return out
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity)

export interface NoteShape {
  /** From the key down to 90% of the envelope's peak, s. */
  attack: number | null
  /** How far it fell from its peak by the key up, dB (0 for an organ, large for a pluck). */
  heldDropDb: number | null
  /** From the key up until 30 dB under its level there (or silence), s; null if it never got there. */
  release: number | null
}

/** One note's shape: key down at `on` s, up at `off` s, read until `until` s. */
export function noteShape(
  samples: ArrayLike<number>,
  rate: number,
  on: number,
  off: number,
  until: number,
): NoteShape {
  const held = envelope(samples, rate, on, off)
  const peak = Math.max(0, ...held.map(([, r]) => r))
  if (peak === 0) return { attack: null, heldDropDb: null, release: null }
  const attack = held.find(([, r]) => r >= 0.9 * peak)![0] - on
  const atOff = held.at(-1)![1]
  const after = envelope(samples, rate, off, until)
  const floor = Math.max(atOff * 10 ** (-30 / 20), 1e-5) // 30 dB down, or -100 dBFS
  const gone = after.find(([, r]) => r <= floor)
  return {
    attack,
    heldDropDb: db(peak) - db(atOff),
    release: gone ? gone[0] - off : null,
  }
}

/**
 * ITU-R BS.1770's K-weighting at `rate`: a high shelf (+4 dB above about 1.7 kHz, the head) and a
 * high-pass at about 38 Hz, as biquads [b0, b1, b2, a1, a2] (a0 = 1). Derived for any rate from the
 * analogue prototype; at 48 kHz they are the standard's published ones.
 */
export function kWeighting(rate: number): [number[], number[]] {
  // libebur128's derivation, from the standard's analogue prototype
  const [g, q1, f1] = [3.999843853973347, 0.7071752369554196, 1681.974450955533]
  const vh = 10 ** (g / 20)
  const vb = vh ** 0.4996667741545416
  const k1 = Math.tan((Math.PI * f1) / rate)
  const s0 = 1 + k1 / q1 + k1 * k1
  const shelf = [
    (vh + (vb * k1) / q1 + k1 * k1) / s0,
    (2 * (k1 * k1 - vh)) / s0,
    (vh - (vb * k1) / q1 + k1 * k1) / s0,
    (2 * (k1 * k1 - 1)) / s0,
    (1 - k1 / q1 + k1 * k1) / s0,
  ]
  const [q2, f2] = [0.5003270373238773, 38.13547087602444]
  const k2 = Math.tan((Math.PI * f2) / rate)
  const h0 = 1 + k2 / q2 + k2 * k2
  // the numerator is 1, −2, 1 (the −0.691 dB constant allows for the gain)
  const highpass = [1, -2, 1, (2 * (k2 * k2 - 1)) / h0, (1 - k2 / q2 + k2 * k2) / h0]
  return [shelf, highpass]
}

function biquad(x: ArrayLike<number>, [b0, b1, b2, a1, a2]: number[]): Float64Array {
  const y = new Float64Array(x.length)
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  for (let i = 0; i < x.length; i++) {
    const v = b0! * x[i]! + b1! * x1 + b2! * x2 - a1! * y1 - a2! * y2
    ;[x2, x1, y2, y1] = [x1, x[i]!, y1, v]
    y[i] = v
  }
  return y
}

/**
 * Integrated loudness, LUFS (ITU-R BS.1770-4): each side K-weighted, 400 ms blocks every 100 ms,
 * gated at −70 LUFS and then 10 LU under the gated blocks' loudness; left and right weigh 1.
 * Null for silence or under one block.
 */
export function loudnessLufs(
  sides: readonly ArrayLike<number>[],
  rate: number,
  from: number,
  to: number,
): number | null {
  const [shelf, highpass] = kWeighting(rate)
  const weighted = sides.map((s) =>
    biquad(
      biquad(Array.prototype.slice.call(s, Math.round(from * rate), Math.round(to * rate)), shelf),
      highpass,
    ),
  )
  const n = weighted[0]?.length ?? 0
  const block = Math.round(0.4 * rate)
  const step = Math.round(0.1 * rate)
  const powers: number[] = []
  for (let start = 0; start + block <= n; start += step) {
    let p = 0
    for (const y of weighted) {
      let sum = 0
      for (let i = start; i < start + block; i++) sum += y[i]! * y[i]!
      p += sum / block
    }
    powers.push(p)
  }
  const lufs = (p: number) => -0.691 + 10 * Math.log10(p)
  const mean = (ps: number[]) => ps.reduce((s, p) => s + p, 0) / ps.length
  const loud = powers.filter((p) => lufs(p) > -70)
  if (loud.length === 0) return null
  const gate = lufs(mean(loud)) - 10
  return lufs(mean(loud.filter((p) => lufs(p) > gate)))
}

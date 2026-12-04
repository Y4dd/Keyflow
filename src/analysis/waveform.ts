// A song's waveform overview (P5-T1): the loudest swing in each of `buckets` equal slices of the
// audio, over every channel, so the canvas draws one bar per slice without touching the samples.
// Pure: the decoded channels in, numbers out.

/** Each slice's [lowest, highest] sample over all channels, -1..1, as pairs: min0, max0, min1… */
export function peaks(channels: readonly Float32Array[], buckets: number): Float32Array {
  const out = new Float32Array(buckets * 2)
  const length = channels[0]?.length ?? 0
  if (length === 0 || buckets <= 0) return out
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor((b * length) / buckets)
    const end = Math.max(start + 1, Math.floor(((b + 1) * length) / buckets))
    let lo = 0
    let hi = 0
    for (const data of channels)
      for (let i = start; i < end && i < length; i++) {
        const v = data[i]
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
    out[b * 2] = lo
    out[b * 2 + 1] = hi
  }
  return out
}

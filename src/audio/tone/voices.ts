// Tone.js voice graphs, one per preset kind. Built in whatever context is current (the live
// one, or Tone.Offline's for renders), and driven only with explicit times: Param.value and
// rampTo() without a time go through Tone.now(), which adds the look-ahead (CLAUDE.md).

import * as Tone from 'tone'
import { dbToGain, driveCurve, fmIndex } from '../curves.ts'
import { currentBendFeel } from '../expression.ts'
import type {
  FmPreset,
  KnobValues,
  LeadPreset,
  OrganPreset,
  PluckPreset,
  WobblePreset,
} from '../presets/types.ts'

export interface MonoVoice {
  readonly output: Tone.ToneAudioNode
  /** Glide time for legato moves, s. */
  glide(): number
  /** Moves the pitch at `time`, sliding over `glide` seconds when it's > 0. */
  setPitch(hz: number, time: number, glide: number): void
  /** A new note; `scoop` (P7-T7) starts it that far below, sliding up, on voices that take it. */
  attack(time: number, gain: number, scoop?: { semitones: number; seconds: number } | null): void
  release(time: number): void
  /** Bends to `semitones` from the played pitch, sliding over `ramp` seconds. */
  bend(semitones: number, time: number, ramp: number): void
  setKnob(id: string, value: number): void
  /** Restarts a tempo-synced LFO's cycle at `time` (a groove's first beat), on the beat. */
  restartLfo?(time: number): void
  dispose(): void
}

/** LFO cycles per beat for each Wobble sync choice (the lfoSync knob); 0 is free-running. */
export const LFO_SYNC_PER_BEAT = [0, 2, 4] as const

export interface PolyVoice {
  start(hz: number, velocity: number, gain: number, time: number): void
  stop(time: number): void
  bend(semitones: number, time: number, ramp: number): void
  setKnob(id: string, value: number): void
  dispose(): void
}

/**
 * The played pitch (`set`, with glide) times the bend ratio (`bend`). Separate params, so a
 * legato move doesn't cancel a bend in progress and a bend doesn't cancel a glide. Connect
 * the oscillators to `out`.
 */
function pitchSignal(feel = false) {
  const freq = new Tone.Signal({ value: 220, units: 'frequency' })
  const out = new Tone.Multiply(1)
  freq.connect(out)
  return {
    out,
    set(hz: number, time: number, glide: number) {
      freq.cancelAndHoldAtTime(time)
      if (glide > 0) freq.exponentialRampToValueAtTime(hz, time + glide)
      else freq.setValueAtTime(hz, time)
    },
    // An exponential ramp of the ratio moves the pitch evenly in semitones. On a lead that takes
    // the feel (P7-T7), snap approaches it fast, then settles, landing exactly at the ramp's end.
    bend(semitones: number, time: number, ramp: number) {
      const ratio = 2 ** (semitones / 12)
      out.factor.cancelAndHoldAtTime(time)
      if (ramp <= 0) out.factor.setValueAtTime(ratio, time)
      else if (!feel || currentBendFeel().curve === 'even')
        out.factor.exponentialRampToValueAtTime(ratio, time + ramp)
      else {
        out.factor.setTargetAtTime(ratio, time, ramp / 4)
        out.factor.setValueAtTime(ratio, time + ramp)
      }
    },
    dispose() {
      freq.dispose()
      out.dispose()
    },
  }
}

/**
 * The bend feel's pitch moves on a lead (P7-T7), apart from the bend's param so neither cancels
 * the other: a scoop up into the note, then a delayed vibrato, the pitch times 1 ± a sine's swing,
 * its depth held at 0 for `delay` s after each new note and then faded in, so short notes stay
 * straight and held ones sing. Both read the feel at each note, at the note's time.
 */
function createFeel() {
  const scoop = new Tone.Multiply(1)
  const vibrato = new Tone.Multiply(1)
  const lfo = new Tone.LFO({ type: 'sine', frequency: 5, min: -1, max: 1 })
  const depth = new Tone.Gain(0)
  const factor = new Tone.Add(1)
  scoop.connect(vibrato)
  lfo.chain(depth, factor, vibrato.factor)
  return {
    input: scoop,
    output: vibrato,
    start: (time: number) => lfo.start(time),
    attack(time: number, scooped: { semitones: number; seconds: number } | null | undefined) {
      scoop.factor.cancelAndHoldAtTime(time)
      if (scooped) {
        scoop.factor.setValueAtTime(2 ** (-scooped.semitones / 12), time)
        scoop.factor.exponentialRampToValueAtTime(1, time + scooped.seconds)
      } else scoop.factor.setValueAtTime(1, time)
      const v = currentBendFeel().vibrato
      depth.gain.cancelAndHoldAtTime(time)
      depth.gain.setValueAtTime(0, time)
      if (!v) return
      lfo.frequency.setValueAtTime(v.hz, time)
      depth.gain.setValueAtTime(0, time + v.delay)
      // close enough to the ratio either side at a few cents
      depth.gain.linearRampToValueAtTime(2 ** (v.cents / 1200) - 1, time + v.delay + 0.4)
    },
    dispose() {
      for (const node of [scoop, vibrato, lfo, depth, factor]) node.dispose()
    },
  }
}

/**
 * Funk Lead, Velvet Lead and the clean basses: saw + square → 24 dB low-pass with its own
 * envelope → amp envelope, plus a sine at the played pitch straight into the amp envelope. The
 * leads take the bend feel's scoop and vibrato (`bendFeel`).
 */
export function createLeadVoice(p: LeadPreset<string>, knobs: KnobValues): MonoVoice {
  const pitch = pitchSignal(p.bendFeel)
  const feel = p.bendFeel ? createFeel() : null
  const played = feel ? pitch.out.connect(feel.input) && feel.output : pitch.out
  // The oscillators run continuously; the envelopes gate them. No restart, so no phase clicks.
  const saw = new Tone.Oscillator({ type: 'sawtooth' })
  const square = new Tone.Oscillator({ type: 'square', detune: p.square.detuneCents })
  played.connect(saw.frequency)
  played.connect(square.frequency)
  const sawLevel = new Tone.Gain(p.saw.level)
  const squareLevel = new Tone.Gain(p.square.level)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, Q: p.filter.q })
  // Connecting an envelope to filter.frequency overrides the param, so the cutoff knob sets
  // the envelope's base frequency instead.
  const filterEnv = new Tone.FrequencyEnvelope({
    ...p.filter.env,
    baseFrequency: knobs.cutoff,
    octaves: p.filter.envOctaves,
  })
  filterEnv.connect(filter.frequency)
  const amp = new Tone.AmplitudeEnvelope(p.amp)
  saw.chain(sawLevel, filter)
  square.chain(squareLevel, filter)
  filter.connect(amp)
  // The clean sine skips the filter, so a bass keeps its low end at any cutoff.
  const sine = new Tone.Oscillator({ type: 'sine' })
  const sineLevel = new Tone.Gain(p.sine?.level ?? 0)
  played.connect(sine.frequency)
  sine.chain(sineLevel, amp)
  const t = Tone.immediate()
  for (const osc of [saw, square, sine]) osc.start(t)
  feel?.start(t)
  let glide = knobs.glide

  return {
    output: amp,
    glide: () => glide,
    setPitch: pitch.set,
    bend: pitch.bend,
    attack(time, gain, scoop) {
      filterEnv.triggerAttack(time)
      amp.triggerAttack(time, gain)
      feel?.attack(time, scoop)
    },
    release(time) {
      filterEnv.triggerRelease(time)
      amp.triggerRelease(time)
    },
    setKnob(id, value) {
      if (id === 'cutoff') filterEnv.baseFrequency = value
      else if (id === 'glide') glide = value
    },
    dispose() {
      pitch.dispose()
      feel?.dispose()
      for (const node of [
        saw,
        square,
        sine,
        sawLevel,
        squareLevel,
        sineLevel,
        filter,
        filterEnv,
        amp,
      ]) {
        node.dispose()
      }
    },
  }
}

/**
 * Wobble Bass: two detuned saws → LFO low-pass → distortion (4× oversampled) → amp gate →
 * compressor, * plus a sine sub an octave down on its own clean path that rejoins after the compressor, so
 * neither the distortion nor the compressor's gain changes touch it.
 */
export function createWobbleVoice(p: WobblePreset, knobs: KnobValues): MonoVoice {
  const pitch = pitchSignal()
  const sawA = new Tone.Oscillator({ type: 'sawtooth', detune: -p.saws.detuneCents })
  const sawB = new Tone.Oscillator({ type: 'sawtooth', detune: p.saws.detuneCents })
  pitch.out.connect(sawA.frequency)
  pitch.out.connect(sawB.frequency)
  const octaveDown = new Tone.Multiply(0.5)
  const sub = new Tone.Oscillator({ type: 'sine' })
  pitch.out.connect(octaveDown)
  octaveDown.connect(sub.frequency)

  const sawLevel = new Tone.Gain(p.saws.level)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, Q: p.filter.q })
  // It overrides filter.frequency, so the cutoff knob sets the sweep's top.
  // Phase 90: a (re)started cycle begins at the top, filter open, so a note on the beat speaks
  // at once (P7-T4 found its notes peaking 150 ms late from a closed start).
  const lfo = new Tone.LFO({
    type: 'sine',
    frequency: knobs.lfoRate,
    min: knobs.cutoff / p.filter.sweepRatio,
    max: knobs.cutoff,
    phase: 90,
  })
  lfo.connect(filter.frequency)
  // Synced, the rate follows the transport's tempo through Tone's syncSignal (frequency only:
  // LFO.sync() would also stop the wobble whenever the transport is stopped, as it is when you
  // play without a groove).
  const transport = lfo.context.transport
  let rate = knobs.lfoRate
  let perBeat: number = LFO_SYNC_PER_BEAT[knobs.lfoSync ?? 0] ?? 0
  function applyRate() {
    transport.unsyncSignal(lfo.frequency) // a no-op unless synced
    // Through .value, not at Tone.immediate(): unsyncSignal sets the value that way, a look-ahead
    // later, and would win over an earlier-timed value.
    if (perBeat > 0) transport.syncSignal(lfo.frequency, perBeat / transport.PPQ)
    else lfo.frequency.value = rate
  }
  applyRate()
  const drive = new Tone.Distortion({ distortion: knobs.drive, oversample: '4x' })
  const comp = new Tone.Compressor({
    threshold: p.compressor.thresholdDb,
    ratio: p.compressor.ratio,
    attack: p.compressor.attack,
    release: p.compressor.release,
  })
  const subLevel = new Tone.Gain(p.sub.level)
  // One envelope drives both paths' gains (connecting it overrides their gain params). The saw
  // gate comes before the compressor: a DynamicsCompressor delays its output by about 6 ms
  // (P0-T5 Findings), so a gate after it opened on the previous note's pitch for 6 ms.
  const env = new Tone.Envelope(p.amp)
  const sawAmp = new Tone.Gain(0)
  const subAmp = new Tone.Gain(0)
  env.connect(sawAmp.gain)
  env.connect(subAmp.gain)
  const output = new Tone.Gain(1)

  sawA.connect(sawLevel)
  sawB.connect(sawLevel)
  sawLevel.chain(filter, drive, sawAmp, comp, output)
  sub.chain(subLevel, subAmp, output)
  const t = Tone.immediate()
  for (const osc of [sawA, sawB, sub]) osc.start(t)
  lfo.start(t)
  // As Lab Synth: built or re-synced while a groove plays, a synced cycle restarts on the next
  // beat; a groove starting later restarts it itself (restartLfo).
  const lockToBeat = () => {
    if (perBeat === 0 || transport.state !== 'started') return
    const beat = transport.nextSubdivision('4n')
    lfo.stop(beat)
    lfo.start(beat)
  }
  lockToBeat()

  return {
    output,
    glide: () => p.glide,
    setPitch: pitch.set,
    bend: pitch.bend,
    attack: (time, gain) => env.triggerAttack(time, gain),
    release: (time) => env.triggerRelease(time),
    setKnob(id, value) {
      if (id === 'cutoff') {
        lfo.min = value / p.filter.sweepRatio
        lfo.max = value
      } else if (id === 'lfoRate') {
        rate = value
        if (perBeat === 0) lfo.frequency.setValueAtTime(value, Tone.immediate())
      } else if (id === 'lfoSync') {
        perBeat = LFO_SYNC_PER_BEAT[value] ?? 0
        applyRate()
        lockToBeat()
      } else if (id === 'drive') drive.distortion = value
    },
    restartLfo(time) {
      if (perBeat === 0) return
      // A new oscillator starts its cycle at 0; restarting a running one would keep its phase.
      lfo.stop(time)
      lfo.start(time)
    },
    dispose() {
      transport.unsyncSignal(lfo.frequency)
      pitch.dispose()
      for (const node of [
        sawA,
        sawB,
        octaveDown,
        sub,
        sawLevel,
        filter,
        lfo,
        drive,
        comp,
        subLevel,
        env,
        sawAmp,
        subAmp,
        output,
      ]) {
        node.dispose()
      }
    },
  }
}

/** Lab Synth's wobble rates (the wobbleRate knob), LFO cycles per beat: 3 is 8th triplets. */
export const LAB_LFO_PER_BEAT = [1, 2, 3, 4] as const
/** Lab Synth's unison voice counts (the voices knob). */
export const LAB_VOICES = [1, 3, 5, 7] as const
const LAB_WAVES = ['sine', 'sawtooth', 'square'] as const
/** Detune at 100% spreads the unison voices over this many cents. */
const LAB_DETUNE_CENTS = 60
/** Wobble at 100% sweeps the cutoff this many octaves down and back. */
const LAB_WOBBLE_OCTAVES = 4
/** The sub's gain at Sub 100%. */
const LAB_SUB_GAIN = 0.6
/** One voice's level; n voices each get n^-0.75 of it, between in-phase (n×) and detuned (√n). */
const LAB_VOICE_GAIN = 0.45
/** The drive's input is halved and its curve spans ±2, so a resonant peak bends, not clips. */
const LAB_DRIVE_RANGE = 2
const LAB_FADE_S = 0.005
/** Filter env at 100% opens the cutoff this many octaves at a note's start. */
const LAB_FILTER_ENV_OCTAVES = 5
const labQ = (resonance: number) => 0.7 + 6 * resonance
const labWave = (i: number) => LAB_WAVES[i] ?? 'sawtooth'
const labVoices = (i: number) => LAB_VOICES[i] ?? 1
const labDrive = (amount: number) => (x: number) => driveCurve(LAB_DRIVE_RANGE * x, amount)

/**
 * Lab Synth (P6-T1): unison oscillators → 24 dB low-pass (cutoff × a tempo-synced LFO's factor)
 * → drive (a soft clip, 4× oversampled) → amp envelope, plus a sine sub an octave down straight
 * into the envelope, or into the drive when its path knob says so (the lab's step 6 compares).
 */
export function createLabVoice(knobs: KnobValues): MonoVoice {
  const k = (id: string) => knobs[id] ?? 0
  const pitch = pitchSignal()
  // Unison: all seven oscillators run from the start in phase, each detuned to its slot, the
  // unused ones gated to 0. In phase, so at Detune 0 they add up to one louder note (Tone's
  // FatOscillator spreads their phases, which cancels most harmonics when they aren't detuned).
  const max = LAB_VOICES[LAB_VOICES.length - 1]
  const oscs = Array.from({ length: max }, () => new Tone.Oscillator({ type: labWave(k('wave')) }))
  const gates = oscs.map(() => new Tone.Gain(0))
  const unison = new Tone.Gain(1)
  let count = labVoices(k('voices'))
  let spread = k('detune') * LAB_DETUNE_CENTS
  function applyUnison(time: number) {
    const gain = LAB_VOICE_GAIN * count ** -0.75
    oscs.forEach((osc, i) => {
      const cents = count > 1 ? -spread / 2 + (i * spread) / (count - 1) : 0
      osc.detune.setTargetAtTime(i < count ? cents : 0, time, LAB_FADE_S)
      gates[i]!.gain.setTargetAtTime(i < count ? gain : 0, time, LAB_FADE_S)
    })
  }
  oscs.forEach((osc, i) => {
    pitch.out.connect(osc.frequency)
    osc.chain(gates[i]!, unison)
  })
  // The LFO overrides the Multiply's factor, so Wobble sets how far down it swings from 1.
  const cutoff = new Tone.Signal({ value: k('cutoff'), units: 'frequency' })
  const sweep = new Tone.Multiply(1)
  const lfo = new Tone.LFO({ type: 'sine', min: 2 ** (-k('wobble') * LAB_WOBBLE_OCTAVES), max: 1 })
  cutoff.connect(sweep)
  lfo.connect(sweep.factor)
  // The filter envelope multiplies that by 1 up to 2^octaves (FrequencyEnvelope's base 1), so at
  // Filter env 0 it's a steady 1. It overrides the second Multiply's factor.
  const filterEnv = new Tone.FrequencyEnvelope({
    attack: 0.003,
    decay: k('filterDecay') || 0.25,
    sustain: 0,
    release: 0.2,
    baseFrequency: 1,
    octaves: k('filterEnv') * LAB_FILTER_ENV_OCTAVES,
  })
  const opened = new Tone.Multiply(1)
  filterEnv.connect(opened.factor)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, Q: labQ(k('resonance')) })
  sweep.chain(opened, filter.frequency)
  // Always synced: the rate follows the transport's tempo, as Wobble Bass's synced rates do.
  const transport = lfo.context.transport
  let perBeat: number = LAB_LFO_PER_BEAT[k('wobbleRate')] ?? 2
  const applyRate = () => {
    transport.unsyncSignal(lfo.frequency)
    transport.syncSignal(lfo.frequency, perBeat / transport.PPQ)
  }
  // Built or re-rated while a groove plays, the cycle restarts on the next beat, so it locks to
  // the drums; a groove starting later restarts it itself (restartLfo).
  const lockToBeat = () => {
    if (transport.state !== 'started') return
    const beat = transport.nextSubdivision('4n')
    lfo.stop(beat)
    lfo.start(beat)
  }
  applyRate()
  const drivePre = new Tone.Gain(1 / LAB_DRIVE_RANGE)
  const shaper = new Tone.WaveShaper(labDrive(k('drive')), 4096)
  shaper.oversample = '4x'
  const amp = new Tone.AmplitudeEnvelope({
    attack: k('attack'),
    decay: k('decay'),
    sustain: k('sustain'),
    release: k('release'),
  })
  unison.chain(filter, drivePre, shaper, amp)
  // The sub's two paths are both always connected and crossfade, so switching never clicks.
  const octaveDown = new Tone.Multiply(0.5)
  const sub = new Tone.Oscillator({ type: 'sine' })
  pitch.out.connect(octaveDown)
  octaveDown.connect(sub.frequency)
  const subClean = new Tone.Gain(0)
  const subDriven = new Tone.Gain(0)
  sub.connect(subClean)
  sub.connect(subDriven)
  subClean.connect(amp)
  subDriven.connect(drivePre)
  let subLevel = k('sub')
  let subThrough = k('subPath') === 1
  function applySub(time: number) {
    const level = subLevel * LAB_SUB_GAIN
    subClean.gain.setTargetAtTime(subThrough ? 0 : level, time, LAB_FADE_S)
    subDriven.gain.setTargetAtTime(subThrough ? level : 0, time, LAB_FADE_S)
  }
  const t = Tone.immediate()
  applyUnison(t)
  applySub(t)
  for (const osc of [...oscs, sub]) osc.start(t)
  lfo.start(t)
  lockToBeat()
  let glide = k('glide')

  return {
    output: amp,
    glide: () => glide,
    setPitch: pitch.set,
    bend: pitch.bend,
    attack(time, gain) {
      filterEnv.triggerAttack(time)
      amp.triggerAttack(time, gain)
    },
    release(time) {
      filterEnv.triggerRelease(time)
      amp.triggerRelease(time)
    },
    setKnob(id, value) {
      const now = Tone.immediate()
      switch (id) {
        case 'filterEnv':
          filterEnv.octaves = value * LAB_FILTER_ENV_OCTAVES
          break
        case 'filterDecay':
          filterEnv.decay = value
          break
        case 'wave':
          for (const osc of oscs) osc.type = labWave(value)
          break
        case 'voices':
          count = labVoices(value)
          applyUnison(now)
          break
        case 'detune':
          spread = value * LAB_DETUNE_CENTS
          applyUnison(now)
          break
        case 'cutoff':
          cutoff.setValueAtTime(value, now)
          break
        case 'resonance':
          filter.Q.setValueAtTime(labQ(value), now)
          break
        case 'attack':
        case 'decay':
        case 'sustain':
        case 'release':
          amp[id] = value
          break
        case 'glide':
          glide = value
          break
        case 'wobble':
          lfo.min = 2 ** (-value * LAB_WOBBLE_OCTAVES)
          break
        case 'wobbleRate':
          perBeat = LAB_LFO_PER_BEAT[value] ?? 2
          applyRate()
          lockToBeat()
          break
        case 'drive':
          shaper.setMap(labDrive(value), 4096)
          break
        case 'sub':
          subLevel = value
          applySub(now)
          break
        case 'subPath':
          subThrough = value === 1
          applySub(now)
          break
      }
    },
    restartLfo(time) {
      lfo.stop(time)
      lfo.start(time)
    },
    dispose() {
      transport.unsyncSignal(lfo.frequency)
      pitch.dispose()
      for (const node of [
        ...oscs,
        ...gates,
        unison,
        cutoff,
        sweep,
        filterEnv,
        opened,
        lfo,
        filter,
        drivePre,
        shaper,
        amp,
        octaveDown,
        sub,
        subClean,
        subDriven,
      ]) {
        node.dispose()
      }
    },
  }
}

// Tone's FMSynth plays its carrier and its modulator at -10 dB each (volume: -10 in
// ModulationSynth.js). Dividing by it makes fmIndex() the real peak index and keeps the
// preset's levelDb comparable with the other presets.
const FM_INTERNAL_GAIN = dbToGain(-10)

type PolySynth = Tone.FMSynth | Tone.MonoSynth | Tone.Synth

/**
 * One poly voice over Tone synths that play together: `synths` each take a frequency factor of
 * the played one. Loudness goes through its own gain, not triggerAttack's velocity, which would
 * also scale an FM modulator or a filter envelope, tying tone to loudness; `before` sets those
 * per note. `scale` undoes a synth's own fixed level.
 */
function synthVoice(
  synths: readonly { synth: PolySynth; factor: number }[],
  destination: Tone.InputNode,
  scale: number,
  before: (velocity: number, time: number) => void,
  setKnob: (id: string, value: number) => void,
): PolyVoice {
  // The 3 ms ramp avoids a step when a voice is stolen.
  const level = new Tone.Gain(0).connect(destination)
  for (const { synth } of synths) synth.connect(level)
  let lastStart = -Infinity
  return {
    start(hz, velocity, gain, at) {
      // Tone throws when a sounding oscillator restarts at its last start time. Firefox's clock
      // can read the same time for several events (P0-T7 e2e), so a steal or a key pressed twice
      // in one tick would throw on the hot path; start a millisecond later instead.
      const time = Math.max(at, lastStart + 0.001)
      before(velocity, time)
      level.gain.cancelAndHoldAtTime(time)
      level.gain.linearRampToValueAtTime(gain * scale, time + 0.003)
      for (const { synth, factor } of synths) synth.triggerAttack(hz * factor, time, 1)
      // Tone moves a start time that is already past up to the clock, and Chromium's clock moves
      // on during a task (Phase 0 Findings), so the oscillators may have started later than
      // `time`. The clock read after the call is never earlier than that.
      lastStart = Math.max(time, synths[0]!.synth.immediate())
    },
    stop(time) {
      for (const { synth } of synths) synth.triggerRelease(time)
    },
    // A synth's detune moves all its oscillators (an FM carrier and modulator) together.
    bend(semitones, time, ramp) {
      for (const { synth } of synths) {
        synth.detune.cancelAndHoldAtTime(time)
        if (ramp > 0) synth.detune.linearRampToValueAtTime(semitones * 100, time + ramp)
        else synth.detune.setValueAtTime(semitones * 100, time)
      }
    },
    setKnob,
    dispose() {
      for (const { synth } of synths) synth.dispose()
      level.dispose()
    },
  }
}

/** EP Keys and Warm Tines: one two-operator FM voice. Velocity sets loudness and the modulation index. */
export function createFmVoice(
  p: Pick<FmPreset, 'harmonicity' | 'amp' | 'modulation'>,
  knobs: KnobValues,
  destination: Tone.InputNode,
): PolyVoice {
  const synth = new Tone.FMSynth({
    harmonicity: p.harmonicity,
    modulationIndex: fmIndex(0.5, knobs.brightness) / FM_INTERNAL_GAIN,
    oscillator: { type: 'sine' },
    modulation: { type: 'sine' },
    envelope: p.amp,
    modulationEnvelope: p.modulation,
  })
  let brightness = knobs.brightness
  return synthVoice(
    [{ synth, factor: 1 }],
    destination,
    1 / FM_INTERNAL_GAIN,
    (velocity, time) =>
      synth.modulationIndex.setValueAtTime(fmIndex(velocity, brightness) / FM_INTERNAL_GAIN, time),
    (id, value) => {
      if (id === 'brightness') brightness = value
    },
  )
}

/** Funk Pluck: a pulse through a snapping low-pass; harder playing opens it further. */
export function createPluckVoice(
  p: PluckPreset,
  knobs: KnobValues,
  destination: Tone.InputNode,
): PolyVoice {
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'pulse', width: p.width },
    filter: { type: 'lowpass', Q: p.filter.q, rolloff: -24 },
    envelope: p.amp,
    filterEnvelope: { ...p.filter.env, baseFrequency: knobs.tone, octaves: p.filter.octaves },
    volume: 0,
  })
  // Velocity is the pluck's bite: a soft touch lowers the whole sweep, so its peak opens half as
  // far. Set at the note's time through a gain on the envelope; the envelope's own setters land a
  // look-ahead late on live notes.
  const touch = new Tone.Multiply(1)
  synth.filterEnvelope.disconnect()
  synth.filterEnvelope.chain(touch, synth.filter.frequency)
  const voice = synthVoice(
    [{ synth, factor: 1 }],
    destination,
    1,
    (velocity, time) =>
      touch.factor.setValueAtTime(2 ** (-p.filter.octaves * 0.5 * (1 - velocity)), time),
    (id, value) => {
      if (id === 'tone') synth.filterEnvelope.baseFrequency = value
    },
  )
  return {
    ...voice,
    dispose() {
      voice.dispose()
      touch.dispose()
    },
  }
}

/** Soul Organ: one additive voice an octave down (so its 2nd harmonic is the note) and a click. */
export function createOrganVoice(p: OrganPreset, destination: Tone.InputNode): PolyVoice {
  const body = new Tone.Synth({
    oscillator: { type: 'custom', partials: [...p.drawbars] },
    envelope: p.amp,
  })
  const click = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: p.percussion.decay, sustain: 0, release: 0.05 },
    volume: 20 * Math.log10(p.percussion.level),
  })
  return synthVoice(
    [
      { synth: body, factor: 0.5 },
      { synth: click, factor: p.percussion.harmonic },
    ],
    destination,
    1,
    () => {},
    () => {},
  )
}

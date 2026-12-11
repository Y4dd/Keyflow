// The groove's drum kits (P7-T5), synthesized (no samples, so no assets or licenses), plus the
// count-in click. Every hit is a one-shot at a scheduled time. Three kits, from
// docs/design/sound-audit-2026-12.md: tight funk (dry, cracking snare, crisp hats), electro
// machine (a long sweep kick, a burst clap, metallic hats) and live soul (rounder and warmer;
// a small room in some candidate sets). Every voice's first sound is at its scheduled time, so timing is the groove's.
// shortcut: no hat choke; add one if an open hat ringing under a closed one reads wrong.

import * as Tone from 'tone'
import { createBalance, MIX_RAMP_S } from './mixer.ts'
import {
  DEFAULT_BRUSHES,
  type BrushSetId,
  type DrumVoice,
  type KitId,
  type KitSetId,
} from '../../grooves/groove.ts'

interface Membrane {
  hz: number
  decay: number
  pitchDecay: number
  octaves: number
  db: number
}

interface Noise {
  type: 'white' | 'pink'
  filter: 'highpass' | 'bandpass' | 'lowpass'
  hz: number
  q?: number
  decay: number
  db: number
  /** A brush's swish or swirl swells in over this, s; 1 ms when unset. */
  attack?: number
  /** A clap's quick bursts before its tail, this many seconds apart (the first at the hit). */
  bursts?: { count: number; gap: number }
}

/** Square-cluster (FM) hats: metallic, and the same on every render. */
interface Metal {
  metal: true
  hz: number
  resonance: number
  decay: number
  db: number
}

export interface KitSpec {
  kick: Membrane
  snare: { body: Membrane; noise: Noise }
  clap: Noise
  hat: Noise | Metal
  openHat: Noise | Metal
  rim: Membrane
  /** A small room on the whole kit (Freeverb, which is deterministic): its wet share. */
  room?: number
  /** A peaking cut on the whole kit, before its clip (Q 0.7): the brushes' high mids (P12-T5). */
  cut?: { hz: number; db: number }
  /**
   * The kit's soft clip, tanh(clip·x)/clip: unity for quiet hits, the loudest held under 1/clip.
   * It keeps the kit's peaks near the old kit's while its snare and hats come up (a mix's peak is
   * what every sound's pumping is measured against); more of it is tape-like saturation.
   */
  clip: number
}

const m = (hz: number, decay: number, pitchDecay: number, octaves: number, db: number) => ({
  hz,
  decay,
  pitchDecay,
  octaves,
  db,
})

/** Each set's three kits. Levels are set so each voice sits where TARGET.kitUnderKick wants it
 *  and each groove's drums stay at the level they had (src/dev/soundTarget.ts). */
export const KIT_SPECS: Record<KitSetId, Record<Exclude<KitId, 'brushes'>, KitSpec>> = {
  'dry-room': {
    funk: {
      kick: m(52, 0.28, 0.03, 5, -1),
      snare: {
        body: m(200, 0.12, 0.012, 1.5, -6.5),
        noise: { type: 'white', filter: 'highpass', hz: 1800, decay: 0.14, db: -4.5 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1400,
        q: 1.2,
        decay: 0.12,
        db: 16.5,
        bursts: { count: 3, gap: 0.011 },
      },
      hat: { type: 'white', filter: 'highpass', hz: 6000, decay: 0.05, db: -8 },
      openHat: { type: 'white', filter: 'highpass', hz: 7000, decay: 0.28, db: -13 },
      rim: m(440, 0.05, 0.006, 2, -6.5),
      clip: 1.3,
    },
    machine: {
      kick: m(44, 0.5, 0.07, 6, -3.5),
      snare: {
        body: m(220, 0.1, 0.01, 1.5, -4.5),
        noise: { type: 'white', filter: 'bandpass', hz: 3200, q: 0.8, decay: 0.16, db: 1.5 },
      },
      clap: {
        type: 'white',
        filter: 'bandpass',
        hz: 1600,
        q: 1.5,
        decay: 0.16,
        db: 7,
        bursts: { count: 4, gap: 0.009 },
      },
      hat: { metal: true, hz: 260, resonance: 7000, decay: 0.05, db: -13 },
      openHat: { metal: true, hz: 260, resonance: 6000, decay: 0.3, db: -19.5 },
      rim: m(560, 0.04, 0.005, 2, -5),
      clip: 1.3,
    },
    soul: {
      kick: m(56, 0.3, 0.02, 3, -1.5),
      snare: {
        body: m(180, 0.16, 0.012, 1.2, -4.5),
        noise: { type: 'white', filter: 'bandpass', hz: 2800, q: 0.6, decay: 0.2, db: -2.5 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1200,
        q: 1,
        decay: 0.14,
        db: 16,
        bursts: { count: 3, gap: 0.013 },
      },
      hat: { type: 'white', filter: 'highpass', hz: 5000, decay: 0.06, db: -9 },
      openHat: { type: 'white', filter: 'highpass', hz: 6000, decay: 0.32, db: -13.5 },
      rim: m(400, 0.06, 0.006, 2, -6.5),
      clip: 1.3,
    },
  },
  'night-machine': {
    funk: {
      kick: m(50, 0.26, 0.04, 6, -1),
      snare: {
        body: m(210, 0.1, 0.01, 1.5, -6.5),
        noise: { type: 'white', filter: 'highpass', hz: 2200, decay: 0.12, db: -2.5 },
      },
      clap: {
        type: 'white',
        filter: 'bandpass',
        hz: 1500,
        q: 1.4,
        decay: 0.12,
        db: 8.5,
        bursts: { count: 4, gap: 0.009 },
      },
      hat: { metal: true, hz: 300, resonance: 8000, decay: 0.04, db: -9 },
      openHat: { metal: true, hz: 300, resonance: 7000, decay: 0.25, db: -16.5 },
      rim: m(520, 0.04, 0.005, 2, -5),
      clip: 1.3,
    },
    machine: {
      kick: m(40, 0.7, 0.1, 7, -5),
      snare: {
        body: m(240, 0.08, 0.008, 2, -5.5),
        noise: { type: 'white', filter: 'bandpass', hz: 3800, q: 1, decay: 0.18, db: 1.5 },
      },
      clap: {
        type: 'white',
        filter: 'bandpass',
        hz: 1700,
        q: 1.8,
        decay: 0.2,
        db: 7,
        bursts: { count: 4, gap: 0.008 },
      },
      hat: { metal: true, hz: 340, resonance: 9000, decay: 0.035, db: -7.5 },
      openHat: { metal: true, hz: 340, resonance: 8000, decay: 0.35, db: -16.5 },
      rim: m(800, 0.03, 0.004, 1.5, -4.5),
      clip: 1.3,
    },
    soul: {
      kick: m(54, 0.34, 0.03, 4, -5),
      snare: {
        body: m(190, 0.14, 0.01, 1.2, -5),
        noise: { type: 'white', filter: 'bandpass', hz: 3000, q: 0.7, decay: 0.2, db: -2 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1300,
        q: 1.1,
        decay: 0.15,
        db: 15,
        bursts: { count: 3, gap: 0.012 },
      },
      hat: { metal: true, hz: 240, resonance: 4500, decay: 0.05, db: -16.5 },
      openHat: { metal: true, hz: 240, resonance: 5500, decay: 0.3, db: -21 },
      rim: m(420, 0.05, 0.006, 2, -7.5),
      room: 0.18,
      clip: 1.3,
    },
  },
  'warm-tape': {
    funk: {
      kick: m(54, 0.24, 0.025, 4, -1.5),
      snare: {
        body: m(190, 0.14, 0.012, 1.3, -3),
        noise: { type: 'white', filter: 'bandpass', hz: 3000, q: 0.7, decay: 0.15, db: 0 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1300,
        q: 1.1,
        decay: 0.13,
        db: 13.5,
        bursts: { count: 3, gap: 0.012 },
      },
      hat: { type: 'white', filter: 'bandpass', hz: 6500, q: 0.8, decay: 0.05, db: -6.5 },
      openHat: { type: 'white', filter: 'bandpass', hz: 6000, q: 0.8, decay: 0.28, db: -11.5 },
      rim: m(420, 0.05, 0.006, 2, -7),
      room: 0.1,
      clip: 2,
    },
    machine: {
      kick: m(46, 0.45, 0.06, 5, -3),
      snare: {
        body: m(210, 0.1, 0.01, 1.5, -2.5),
        noise: { type: 'white', filter: 'bandpass', hz: 3000, q: 0.8, decay: 0.16, db: 2.5 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1500,
        q: 1.4,
        decay: 0.17,
        db: 13,
        bursts: { count: 4, gap: 0.01 },
      },
      hat: { metal: true, hz: 280, resonance: 6500, decay: 0.045, db: -15.5 },
      openHat: { metal: true, hz: 280, resonance: 6000, decay: 0.3, db: -22 },
      rim: m(600, 0.04, 0.005, 2, -6),
      room: 0.1,
      clip: 2,
    },
    soul: {
      kick: m(58, 0.3, 0.02, 3, -4.5),
      snare: {
        body: m(175, 0.18, 0.012, 1.1, -3),
        noise: { type: 'white', filter: 'bandpass', hz: 2600, q: 0.6, decay: 0.22, db: -1 },
      },
      clap: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1100,
        q: 1,
        decay: 0.15,
        db: 12,
        bursts: { count: 3, gap: 0.014 },
      },
      hat: { type: 'white', filter: 'bandpass', hz: 5500, q: 0.7, decay: 0.06, db: -8 },
      openHat: { type: 'white', filter: 'bandpass', hz: 6500, q: 0.7, decay: 0.32, db: -13 },
      rim: m(380, 0.06, 0.006, 2, -8.5),
      room: 0.22,
      clip: 2,
    },
  },
}

/** One kit's voices. */
/**
 * P10-T3's brushes kit: a feathered kick, the
 * snare a brush slap with a swish (on 2 and 4), the clap a swirl that swells in, the hat a brush tap
 * and the open hat a soft ride; the rim a cross-stick. A groove's own voice names, so a brushes
 * groove writes its ride as `openHat` and its swirl as `clap`.
 * shortcut: the voices are the funk kits' names; add ride and swirl voices if a groove needs both a
 * ride and an open hat.
 */
const TODAY: KitSpec = {
  kick: m(48, 0.3, 0.02, 1.5, -5),
  snare: {
    body: m(190, 0.08, 0.01, 1, -12),
    noise: {
      type: 'pink',
      filter: 'bandpass',
      hz: 2200,
      q: 0.6,
      attack: 0.004,
      decay: 0.22,
      db: 11,
    },
  },
  clap: { type: 'pink', filter: 'bandpass', hz: 1600, q: 0.5, attack: 0.18, decay: 0.3, db: 5 },
  hat: { type: 'pink', filter: 'bandpass', hz: 3200, q: 0.8, decay: 0.04, db: 9 },
  openHat: { metal: true, hz: 340, resonance: 4500, decay: 1.1, db: -18 },
  rim: m(520, 0.04, 0.004, 1.5, -6),
  room: 0.15,
  clip: 1.1,
}

/**
 * P12-T5's candidates, the smallest change first: today's swish (2.2 kHz, Q 0.6: about 1–5 kHz, the ear's most
 * sensitive band) moved down and narrowed and swelled in over 10–20 ms instead of 4; the tap down
 * and up into the air above 5 kHz with a soft onset; a peaking cut at 3.5 kHz on the kit; the ride
 * a little lower and darker. Levels: docs/phases/phase-12-learn-by-ear.md, P12-T5's Built line.
 * shortcut: the audition's candidates, with kitSpec's `brushes` and the audit's; the pick becomes
 * the one brushes kit and the rest go.
 */
const BRUSHES: Record<BrushSetId, KitSpec> = {
  today: TODAY,
  soft: {
    ...TODAY,
    snare: {
      body: TODAY.snare.body,
      noise: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1600,
        q: 0.9,
        attack: 0.01,
        decay: 0.22,
        db: 12.3,
      },
    },
    clap: { type: 'pink', filter: 'bandpass', hz: 1400, q: 0.7, attack: 0.18, decay: 0.3, db: 5 },
    hat: { type: 'pink', filter: 'bandpass', hz: 5000, q: 1, attack: 0.003, decay: 0.04, db: 8.3 },
    cut: { hz: 3500, db: -3 },
  },
  felt: {
    ...TODAY,
    snare: {
      body: TODAY.snare.body,
      noise: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1300,
        q: 1,
        attack: 0.015,
        decay: 0.22,
        db: 11.9,
      },
    },
    clap: { type: 'pink', filter: 'bandpass', hz: 1250, q: 0.8, attack: 0.18, decay: 0.3, db: 5 },
    hat: { type: 'pink', filter: 'bandpass', hz: 5500, q: 1, attack: 0.004, decay: 0.04, db: 8.1 },
    openHat: { metal: true, hz: 340, resonance: 3500, decay: 1.1, db: -20 },
    cut: { hz: 3500, db: -4.5 },
  },
  dark: {
    ...TODAY,
    snare: {
      body: TODAY.snare.body,
      noise: {
        type: 'pink',
        filter: 'bandpass',
        hz: 1100,
        q: 1.2,
        attack: 0.02,
        decay: 0.24,
        db: 12.5,
      },
    },
    clap: { type: 'pink', filter: 'bandpass', hz: 1100, q: 0.9, attack: 0.2, decay: 0.3, db: 5 },
    hat: {
      type: 'pink',
      filter: 'bandpass',
      hz: 6000,
      q: 1.2,
      attack: 0.005,
      decay: 0.04,
      db: 9.9,
    },
    openHat: { metal: true, hz: 330, resonance: 3000, decay: 1.1, db: -21 },
    cut: { hz: 3500, db: -6 },
  },
}

/** Kit `id` as kit set `set` voices it; the brushes as `brushes` (P12-T5's audition) voices them. */
export const kitSpec = (
  set: KitSetId,
  id: KitId,
  brushes: BrushSetId = DEFAULT_BRUSHES,
): KitSpec => (id === 'brushes' ? BRUSHES[brushes] : KIT_SPECS[set][id])

export interface DrumKit {
  hit(voice: DrumVoice, velocity: number, time: number): void
  /** P12-T6: the hats and ride's balance, −1 left … 1 right (0 leaves them as they are). */
  setCymbalPan(pan: number, time: number): void
  /** P12-T6: the kit's own room (spec.room) on, or dry for the band's shared room. */
  setOwnRoom(on: boolean, time: number): void
  /** Frees its nodes (a room's worklets run on silence too); what's still ringing stops. */
  dispose(): void
}

export function createDrumKit(destination: Tone.InputNode, spec: KitSpec): DrumKit {
  // Its own context: inside an offline render the global one is the live context again.
  const context = Tone.getContext()
  const nodes: { dispose(): unknown }[] = []
  const own = <T extends { dispose(): unknown }>(node: T) => (nodes.push(node), node)
  let out: Tone.InputNode = destination
  const room =
    spec.room === undefined
      ? null
      : own(new Tone.Freeverb({ roomSize: 0.45, dampening: 4000, wet: spec.room }))
  if (room) {
    room.connect(out)
    out = room
  }
  // A shaper's curve covers input −1..1 and is flat past it, so hits summing over 1 would clip
  // hard: it takes the kit at half level and maps it back, so the soft clip reaches ±2.
  const clip = own(
    new Tone.WaveShaper((x) => Math.tanh(spec.clip * 2 * x) / spec.clip, 4096),
  ).connect(out)
  out = own(new Tone.Gain(0.5)).connect(clip)
  if (spec.cut)
    out = own(
      new Tone.Filter({ type: 'peaking', frequency: spec.cut.hz, gain: spec.cut.db, Q: 0.7 }),
    ).connect(out)
  const cymbals = own(createBalance())
  cymbals.output.connect(out)
  type Play = (velocity: number, time: number) => number
  const membrane = (s: Membrane): Play => {
    const synth = own(
      new Tone.MembraneSynth({
        pitchDecay: s.pitchDecay,
        octaves: s.octaves,
        volume: s.db,
        envelope: { attack: 0.001, decay: s.decay, sustain: 0, release: 0.02 },
      }),
    ).connect(out)
    return (v, t) => {
      synth.triggerAttackRelease(s.hz, s.decay, t, v)
      return t
    }
  }
  const noise = (s: Noise, to: Tone.InputNode = out): Play => {
    const f = own(new Tone.Filter({ type: s.filter, frequency: s.hz, Q: s.q ?? 1 })).connect(to)
    const envelope = (decay: number, attack = 0.001) => ({
      attack,
      decay,
      sustain: 0,
      release: 0.01,
    })
    const tail = own(
      new Tone.NoiseSynth({
        noise: { type: s.type },
        envelope: envelope(s.decay, s.attack),
        volume: s.db,
      }),
    ).connect(f)
    // a swell's decay starts once it has swelled in
    const length = (s.attack ?? 0) + s.decay
    const b = s.bursts
    // the bursts' own synth: only the last is released, so no stop cuts a burst after it
    const bursts =
      b &&
      own(
        new Tone.NoiseSynth({
          noise: { type: s.type },
          envelope: envelope(0.008),
          volume: s.db,
        }),
      ).connect(f)
    return (v, t) => {
      if (!bursts || !b) {
        tail.triggerAttackRelease(length, t, v)
        return t
      }
      for (let i = 0; i < b.count - 1; i++) bursts.triggerAttack(t + i * b.gap, v)
      const last = t + (b.count - 1) * b.gap
      bursts.triggerAttackRelease(0.008, last, v)
      tail.triggerAttackRelease(length, last, v)
      return last
    }
  }
  const metal = (s: Metal, to: Tone.InputNode): Play => {
    const synth = own(
      new Tone.MetalSynth({
        harmonicity: 5.1,
        modulationIndex: 32,
        octaves: 1.5,
        resonance: s.resonance,
        volume: s.db,
        envelope: { attack: 0.001, decay: s.decay, release: 0.01 },
      }),
    ).connect(to)
    return (v, t) => {
      synth.triggerAttackRelease(s.hz, s.decay, t, v)
      return t
    }
  }
  const cymbal = (s: Noise | Metal) =>
    'metal' in s ? metal(s, cymbals.input) : noise(s, cymbals.input)

  const snareBody = membrane(spec.snare.body)
  const snareNoise = noise(spec.snare.noise)
  const voices: Record<DrumVoice, Play> = {
    kick: membrane(spec.kick),
    snare: (v, t) => {
      snareBody(v, t)
      return snareNoise(v, t)
    },
    clap: noise(spec.clap),
    hat: cymbal(spec.hat),
    openHat: cymbal(spec.openHat),
    rim: membrane(spec.rim),
  }
  // Tone throws when a one-shot restarts at or before its last start. It moves a past time up
  // to the clock, so after a main-thread stall two late hits (or a late clap's bursts) could land
  // on the same time; a play pressed right after a stop could too. So a hit starts no earlier
  // than now, as Tone would move it, and at least 1 ms after the last one's last part.
  const last = new Map<DrumVoice, number>()
  return {
    hit(voice, velocity, time) {
      const t = Math.max(time, context.immediate(), (last.get(voice) ?? -Infinity) + 0.001)
      last.set(voice, voices[voice](velocity, t))
    },
    setCymbalPan: (pan, time) => cymbals.set(pan, time),
    setOwnRoom(on, time) {
      if (room) room.wet.rampTo(on ? spec.room! : 0, MIX_RAMP_S, time)
    },
    dispose: () => {
      for (const n of nodes) n.dispose()
    },
  }
}

/** The count-in click, apart from the kits, so it stays when the drums are muted. */
export function createClick(destination: Tone.InputNode) {
  const context = Tone.getContext()
  const click = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.01 },
    volume: -10,
  }).connect(destination)
  let last = -Infinity
  return (accent: boolean, time: number) => {
    const t = Math.max(time, last + 0.001)
    click.triggerAttackRelease(accent ? 1760 : 880, 0.03, t)
    last = Math.max(t, context.immediate())
  }
}

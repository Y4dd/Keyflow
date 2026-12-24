// Dev-only: the sound audit (P7-T4). Renders every built-in preset, the drum kit's voices and
// each groove's stems offline, before the limiter (it flattens the very differences measured),
// and measures loudness, register, spectral balance, note shape and masking. Numbers only, never
// samples. tests/e2e/sound-audit.spec.ts runs it and holds it to src/dev/soundTarget.ts.

import * as Tone from 'tone'
import {
  DEFAULT_BAND_MIX,
  DEFAULT_MIXER,
  type BandMixId,
  type Channel,
  type MixerSettings,
} from '../audio/mixer.ts'

import { createDrumKit, KIT_SPECS } from '../audio/tone/drums.ts'
import { createMaster, LIMITER } from '../audio/tone/master.ts'
import { BAND_MIX, GROOVE_LEVEL_DB } from '../audio/tone/mixer.ts'
import { dbToGain } from '../audio/curves.ts'
import { formBars, KITS, type DrumVoice, type KitId } from '../grooves/groove.ts'
import { GROOVES } from '../grooves/library.ts'
import { grooveSamples, presetSamples, type RenderNote } from './render.ts'
import { loudnessLufs, noteShape, spectrum, windowStats } from './signal.ts'
import {
  ROLES,
  type KitVoiceAudit,
  type Measure,
  type Role,
  type SoundAudit,
  type SoundId,
} from './soundTarget.ts'

/**
 * Both sides of a render (P12-T6, for panning): RMS and bands their power average, so an unpanned
 * render reads as one side did before, and the peak the louder side's.
 */
const measure = (sides: Float32Array[], rate: number, from: number, to: number): Measure => {
  const db = (x: number) => 10 * Math.log10(x)
  const pow = (d: number) => 10 ** (d / 10)
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
  const each = sides.map((s) => ({
    w: windowStats(s, rate, from, to),
    sp: spectrum(s, rate, from, to),
  }))
  const power = each.map((e) => pow(e.w.rmsDb))
  const centroids = each.map((e) => e.sp.centroidHz)
  return {
    rmsDb: db(mean(power)),
    peak: Math.max(...each.map((e) => e.w.peak)),
    bandsDb: each[0]!.sp.bandsDb.map((_, b) => db(mean(each.map((e) => pow(e.sp.bandsDb[b]!))))),
    centroidHz: centroids.includes(null)
      ? null
      : centroids.reduce((s, c, i) => s! + c! * power[i]!, 0)! / power.reduce((s, p) => s + p, 0),
  }
}
/** Two sides summed sample by sample, each side on its own (`b` loops, as a phrase over a groove). */
const add = (a: Float32Array[], b: Float32Array[], sign = 1) =>
  a.map((s, c) => s.map((x, i) => x + sign * b[c]![i % b[c]!.length]!))

/** Each role's phrase from `root` (MIDI), 4 s: leads and basses a line, keys stabs and a held chord. */
function phrase(role: Role, root: number, minor: boolean): RenderNote[] {
  const third = minor ? 3 : 4
  const v = 0.8
  if (role === 'keys') {
    const chord = [0, third, 7, minor ? 10 : 11].map((i) => root + i)
    return [
      ...chord.map((note) => ({ note, velocity: v, on: 0.1, off: 0.35 })),
      ...chord.map((note) => ({ note, velocity: v, on: 0.85, off: 1.1 })),
      ...chord.map((note) => ({ note, velocity: v, on: 1.6, off: 3.4 })),
    ]
  }
  const line = [0, 7, 10, 12, 10, 7, third, 0].map((i) => root + i)
  return [
    ...line.map((note, i) => ({ note, velocity: v, on: 0.1 + i * 0.25, off: 0.3 + i * 0.25 })),
    { note: root, velocity: v, on: 2.2, off: 3.4 },
  ]
}

/** Where each role plays: leads around C4, basses around C2, keys' chords from C4 down a fifth. */
const REGISTER: Record<Role, number> = { lead: 60, bass: 36, keys: 55 }
const PHRASE_S = 4

/** The phrase rooted on a groove's tonic, in the role's register, into the master as
 * your sound goes (the `you` bus is unity at the default mixer). */
async function presetIn(id: SoundId, role: Role, tonic: number, minor: boolean, bpm: number) {
  const root = REGISTER[role] + ((tonic + 6) % 12) - 6 // nearest the register
  return presetSamples({
    preset: id,
    notes: phrase(role, root, minor),
    duration: PHRASE_S,
    bpm,
    lfoRestartAt: 0,
    master: 'noLimiter',
    channels: 2,
  })
}

const KIT: readonly DrumVoice[] = ['kick', 'snare', 'clap', 'hat', 'openHat', 'rim']

async function kitVoice(bandMix: BandMixId, kit: KitId, voice: DrumVoice): Promise<KitVoiceAudit> {
  const buffer = await Tone.Offline(
    () => {
      const master = createMaster({ limiter: false })
      const groove = new Tone.Gain(dbToGain(GROOVE_LEVEL_DB)).connect(master.input)
      const drums = createDrumKit(groove, KIT_SPECS[kit])
      // as the band mix plays it: the brushes' own room off for the shared one
      drums.setOwnRoom(BAND_MIX[bandMix].ownRooms, 0)
      drums.hit(voice, 1, 0.05)
    },
    1,
    2, // the noise is stereo: both sides, as the speakers play them
  )
  const samples = buffer.getChannelData(0)
  const sides = [samples, buffer.getChannelData(1)]
  const rate = buffer.sampleRate
  return {
    kit,
    voice,
    ...measure(sides, rate, 0, 0.55),
    onsetPeak: measure(sides, rate, 0.05, 0.06).peak,
    decay: noteShape(samples, rate, 0.05, 0.07, 1).release,
  }
}

const muteAllBut = (keep: Channel | 'all'): MixerSettings => ({
  ...DEFAULT_MIXER,
  channels: Object.fromEntries(
    Object.entries(DEFAULT_MIXER.channels).map(([c, l]) => [
      c,
      { ...l, muted: keep !== 'all' && c !== keep },
    ]),
  ) as MixerSettings['channels'],
})

/** A band counts as yours within this of your loudest band. */
const OWN_BAND_DB = 20

/**
 * The audit of the sounds, `presets` a subset to tune a few at a time (empty measures only the
 * kits and grooves). The kits and grooves play in band mix `bandMix` (P12-T6's audition).
 */
export async function soundAudit(
  presets: readonly { id: SoundId; role: Role }[] = ROLES,
  bandMix: BandMixId = DEFAULT_BAND_MIX,
) {
  const audit: SoundAudit = { presets: [], kit: [], grooves: [], over: [] }
  for (const { id, role } of presets) {
    const alone = await presetIn(id, role, 0, true, 120)
    const one = await presetSamples({
      preset: id,
      notes: [{ note: REGISTER[role] + 5, velocity: 0.8, on: 0.1, off: 1.1 }],
      duration: 3,
      // the groove restarts a synced wobble on its start, so a note on the beat meets it there
      lfoRestartAt: 0.1,
      master: 'noLimiter',
      channels: 2,
    })
    audit.presets.push({
      id,
      role,
      ...measure(alone.channels, alone.rate, 0, PHRASE_S),
      shape: noteShape(one.samples, one.rate, 0.1, 1.1, 3),
    })
  }
  for (const { id } of KITS)
    for (const voice of KIT) audit.kit.push(await kitVoice(bandMix, id, voice))
  for (const groove of GROOVES) {
    const bars = groove.bars
    const minor = groove.key.mode === 'minor'
    const yours = []
    for (const { id, role } of presets) {
      const { channels, rate } = await presetIn(id, role, groove.key.tonic, minor, groove.tempo)
      yours.push({ id, role, channels, ...measure(channels, rate, 0, PHRASE_S) })
    }
    // Each pass through the chords on its own (P14-T2), so an arrangement's fuller half meets the
    // target by itself, not averaged with its plainer one.
    for (let from = 0; from < formBars(groove); from += bars) {
      const render = (keep: Channel | 'all') =>
        grooveSamples({
          groove: groove.id,
          bars,
          from,
          mixer: muteAllBut(keep),
          noLimiter: true,
          channels: 2,
          bandMix,
        })
      const mix = await render('all')
      const end = mix.bar * bars
      const bass = (await render('bass')).channels
      const stems = {
        drums: measure((await render('drums')).channels, mix.rate, 0, end),
        bass: measure(bass, mix.rate, 0, end),
        chords: measure((await render('chords')).channels, mix.rate, 0, end),
      }
      const mixMeasure = measure(mix.channels, mix.rate, 0, end)
      audit.grooves.push({
        id: groove.id,
        stems,
        mix: mixMeasure,
        lufs: loudnessLufs(mix.channels, mix.rate, 0, end),
      })
      // Your bass plays with the groove's bass off ("you play bass"). Before the limiter the stems
      // add linearly, and the bass is the same in every render, so taking it away is exact.
      const noBass = add(mix.channels, bass, -1)
      const under = { lead: mix.channels, keys: mix.channels, bass: noBass }
      const underMeasure = {
        lead: mixMeasure,
        keys: mixMeasure,
        bass: measure(noBass, mix.rate, 0, end),
      }
      for (const you of yours) {
        // Before the limiter it's all linear gain, so the two add sample by sample; the phrase loops.
        const grooveMeasure = underMeasure[you.role]
        let peak = 0
        for (const side of add(under[you.role], you.channels))
          for (const x of side) peak = Math.max(peak, Math.abs(x))
        audit.over.push({
          preset: you.id,
          groove: groove.id,
          aboveDb: you.rmsDb - grooveMeasure.rmsDb,
          buried: you.bandsDb.flatMap((d, band) =>
            d >= Math.max(...you.bandsDb) - OWN_BAND_DB && grooveMeasure.bandsDb[band]! - d >= 6
              ? [band]
              : [],
          ),
          overLimiterDb: 20 * Math.log10(Math.max(peak, 1e-9)) - LIMITER.threshold,
        })
      }
    }
  }
  return audit
}

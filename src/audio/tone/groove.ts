// The groove player: the pure schedule (src/grooves/schedule.ts) on Tone's Transport. Drums,
// bass and chords (the groove's parts, GROOVE_PARTS) play at the transport callbacks' times, never
// through the live input path.
//
// Transport ticks start at 0 with the count-in bar, when there is one; groove ticks are
// transport ticks minus it, so the count-in is groove bar −1 (harmonyAt's negative ticks).
// Each bar is scheduled half a bar before it starts: far enough ahead of the look-ahead, and a
// key change made in the first half of a bar reaches the next one.

import * as Tone from 'tone'
import {
  DEFAULT_BRUSHES,
  DEFAULT_KIT_SET,
  kitOf,
  PPQ,
  scaleChanges,
  transpose,
  type Groove,
  type KitId,
  GROOVE_PARTS,
  type KitSetId,
  type BrushSetId,
} from '../../grooves/groove.ts'
import { BAR_TICKS, barEvents, countInEvents, type GrooveEvent } from '../../grooves/schedule.ts'
import { createClick, createDrumKit, kitSpec, type DrumKit } from './drums.ts'
import type { Instrument } from './instrument.ts'
import { BAND_MIX, type Genre, type GroovePartPreset, type MixBuses } from './mixer.ts'
import { DEFAULT_BAND_MIX, type BandMixId } from '../mixer.ts'

export type GroovePart = 'bass' | 'chords'

export { GROOVE_PARTS }

export interface GrooveSettings {
  groove: Groove
  /** Key tonic, pitch class; the groove is transposed to it. */
  tonic: number
  bpm: number
  /** Plays on until stopped; off, it ends after the groove's bars. */
  loop: boolean
  countIn: boolean
  /** The drum kit (P7-T5); the groove's own when unset. */
  kit?: KitId
  /** shortcut: P7-T5's audition of kit sets; goes with the sets not picked. */
  kitSet?: KitSetId
  /** shortcut: P12-T5's audition of brush voicings; goes with the ones not picked. */
  brushes?: BrushSetId
  /** shortcut: P12-T6's audition of band mixes; goes with the ones not picked. */
  bandMix?: BandMixId
  /** Jam's scale follows the groove's chords, when it can (P10-T6): off, one scale is picked. */
  chordScales?: boolean
  /** Comp's Hear it (P12-T4): chords-part notes at groove ticks, in the key, with the groove. */
  hear?: readonly GrooveEvent[]
}

export interface GroovePlayer {
  /**
   * Starts from the top (after a stop, if it was playing), at `at` (audio-clock s) when that's past
   * one look-ahead, else one look-ahead out. Calls `onEnd` with the time it ends at if it ends by
   * itself, from inside the transport's clock window: play again only once that callback returns. Returns the audio-clock
   * time (s) the transport starts at: tick 0, the count-in when on.
   */
  play(settings: GrooveSettings, onEnd: (time: number) => void, at?: number): number
  /** Key, tempo and loop changes while playing; the count-in applies from the next play. */
  update(settings: GrooveSettings): void
  stop(): void
  /** Groove ticks at the audio clock now (negative in the count-in); null when stopped. */
  ticks(): number | null
  /** Notes held by the parts, or by one part's current sound. */
  heldCount(part?: GroovePart): number
  /** The kit last chosen, `<set> <kit>` (the dev probe's); null before the first play. */
  kit(): string | null
  /** The chords part's last notes struck, by event id and groove tick, across plays (e2e). */
  chordLog(): readonly { id: string; tick: number; note: number }[]
  /**
   * Comp's ladder (P11-T3), after `play`: at each groove tick of `ticks` the backing waits, its
   * transport paused there, if `wait(i, canHold)` says so half a beat before (`canHold` false when
   * a stalled page checks too late to pause in time); `resume` goes on. Notes
   * sounding then ring on through the wait (their offs come after it); the drums stop.
   */
  holdAt(ticks: readonly number[], wait: (index: number, canHold: boolean) => boolean): void
  /** Goes on from a wait, or cancels one about to start: true if the backing had stopped. */
  resume(): boolean
}

export function createGroovePlayer(options: {
  /** The instrument playing a part's sound: the caller builds it once and keeps it. */
  part(id: GroovePartPreset, part: GroovePart): Instrument
  /** Where the drums go. */
  destination: Tone.InputNode
  /** Where the count-in click goes; the drums' destination when unset. */
  click?: Tone.InputNode
  /** The transport starts at `time`: line tempo-synced LFOs up with it. */
  onStart(time: number): void
  /** A groove that follows its chords moves Jam's scale at `time`, a chord's change (P10-T6). */
  onScale?(scale: number[], time: number): void
  /** The band's shared room and spread (P12-T6), set for each groove's genre. */
  band?: MixBuses['band']
  /** The audio clock now, s, also late in a long task (createClockReader); offline, the clock's. */
  now?(): number
}): GroovePlayer {
  const transport = Tone.getTransport()
  // The schedule's ticks assume Tone's default PPQ.
  if (transport.PPQ !== PPQ) throw new Error(`Transport PPQ is ${transport.PPQ}, not ${PPQ}`)
  transport.swing = 0 // swing is in the schedule (stepTick)
  const context = Tone.getContext()
  const click = createClick(options.click ?? options.destination)
  // One kit at a time, built when it's first chosen: the one it replaces is freed (a room's
  // worklets would run on silence), and its ringing hits stop with it.
  let drums: { key: string; kit: DrumKit } | null = null
  const chooseKit = (s: GrooveSettings, g: Groove) => {
    const set = s.kitSet ?? DEFAULT_KIT_SET
    const id = s.kit ?? kitOf(g)
    const brushes = s.brushes ?? DEFAULT_BRUSHES
    const key = id === 'brushes' ? `${id} ${brushes}` : `${set} ${id}`
    if (drums?.key === key) return
    // The replaced kit rings out (a ride, a room's tail) and plays the hits already handed to it;
    // then it's freed.
    const old = drums?.kit
    if (old) setTimeout(() => old.dispose(), 1500)
    drums = { key, kit: createDrumKit(options.destination, kitSpec(set, id, brushes)) }
  }
  let parts: Record<GroovePart, Instrument> | null = null
  // Every part played since the last stop: a groove change can switch sounds mid-note.
  const used = new Set<Instrument>()
  const chooseParts = (g: Groove) => {
    const ids = GROOVE_PARTS[g.parts ?? 'funk']
    parts = { bass: options.part(ids.bass, 'bass'), chords: options.part(ids.chords, 'chords') }
    used.add(parts.bass).add(parts.chords)
  }
  // The pitch and instrument each sounding note started at, by event id, so its off ends that
  // pitch even after a key change, on the part that started it.
  const sounding = new Map<string, { note: number; part: Instrument }>()
  const ids = new Set<number>()
  let settings: GrooveSettings | null = null
  let groove: Groove | null = null
  let offset = 0
  let nextBar = 0
  let ended: ((time: number) => void) | null = null
  // shortcut: kept for the e2e probe only, capped; drop it once a spec can read the transport
  const chordLog: { id: string; tick: number; note: number }[] = []
  // the audio time a hold pauses the transport at (P11-T3), until resumed
  let pausedAt: number | null = null

  function fire(e: GrooveEvent, time: number) {
    // A throw here would make the Transport drop the rest of its tick window, note-offs
    // included, and leave notes stuck; one lost event is the smaller harm.
    try {
      send(e, time)
    } catch (err) {
      console.error('Groove event failed', err)
    }
  }

  function send(e: GrooveEvent, time: number) {
    switch (e.kind) {
      case 'drum':
        drums?.kit.hit(e.voice, e.velocity, time)
        break
      case 'click':
        click(e.accent, time)
        break
      case 'on': {
        const part = parts?.[e.part]
        if (!part) break
        sounding.set(e.id, { note: e.note, part })
        part.noteOn(e.note, e.velocity, time)
        if (e.part === 'chords') {
          chordLog.push({ id: e.id, tick: e.tick, note: e.note })
          if (chordLog.length > 512) chordLog.shift()
        }
        break
      }
      case 'off': {
        const on = sounding.get(e.id)
        if (on === undefined) break
        sounding.delete(e.id)
        on.part.noteOff(on.note, time)
        break
      }
    }
  }

  const once = (fn: (time: number) => void, tick: number) => {
    const id = transport.scheduleOnce((time) => {
      ids.delete(id)
      fn(time)
    }, `${tick}i`)
    ids.add(id)
  }

  /** Schedules groove bar `bar` (−1 is the count-in). */
  function scheduleBar(bar: number) {
    if (!groove) return
    // At the end of each pass, Loop off (as it is then) ends the groove before the next bar's
    // events at that tick, which the end clears.
    if (bar > 0 && bar % groove.bars === 0) {
      once(
        (time) => {
          if (settings && !settings.loop) end(time)
        },
        bar * BAR_TICKS + offset,
      )
    }
    const events = bar < 0 ? countInEvents() : barEvents(groove, bar)
    // Hear it's notes in this bar, already in the key (its pickup push is in the count-in)
    for (const e of settings?.hear ?? [])
      if (e.tick >= bar * BAR_TICKS && e.tick < (bar + 1) * BAR_TICKS) events.push(e)
    for (const e of events) once((time) => fire(e, time), e.tick + offset)
    // At the sounding change, where the keys show it half a beat before (previewTick): a bend
    // goes to a tone of the chord under it. Read at the change, so picking one scale stops them.
    const onScale = options.onScale
    if (onScale && bar >= 0 && groove.chordScales)
      for (const c of scaleChanges(groove, bar))
        once((time) => settings?.chordScales !== false && onScale(c.scale, time), c.tick + offset)
  }

  /** The band mix for this groove's genre: the room, the spread and which own rooms stay on. */
  function chooseMix(s: GrooveSettings) {
    const id = s.bandMix ?? DEFAULT_BAND_MIX
    const mix = BAND_MIX[id]
    const genre: Genre = (s.groove.parts ?? 'funk') === 'funk' ? 'funk' : 'jazz'
    const now = context.immediate()
    options.band?.set(id, genre, now)
    drums?.kit.setCymbalPan(mix.pan[genre].cymbals, now)
    // only the brushes' room goes to the shared one: P7-T5's kit sets keep theirs (their audition)
    drums?.kit.setOwnRoom(mix.ownRooms || (s.kit ?? kitOf(s.groove)) !== 'brushes', now)
    // the comping grand's own room (the ear prompts' grand is another instrument)
    if (parts?.chords.preset.kind === 'sampled') parts.chords.setKnob('ownRoom', +mix.ownRooms)
  }

  function apply(next: GrooveSettings) {
    settings = next
    groove = transpose(next.groove, next.tonic - next.groove.key.tonic)
    chooseKit(next, next.groove)
    chooseParts(next.groove)
    chooseMix(next)
    transport.bpm.value = next.bpm
  }

  /** Stops at `time`, releasing every groove note then (and any scheduled up to it). */
  function halt(time: number) {
    // Only the player's own events: nothing else uses the transport yet, but it's shared.
    for (const id of ids) transport.clear(id)
    ids.clear()
    transport.stop(time)
    for (const part of used) part.releaseAll(time)
    used.clear()
    if (parts) used.add(parts.bass).add(parts.chords)
    sounding.clear()
    settings = null
    groove = null
    pausedAt = null
  }

  function end(time: number) {
    const done = ended
    ended = null
    halt(time)
    done?.(time)
  }

  function stop() {
    if (!settings) return
    ended = null
    // Everything the transport already handed to the instruments starts within one look-ahead.
    halt(Tone.immediate() + context.lookAhead)
  }

  return {
    play(next, onEnd, at) {
      stop()
      apply(next)
      ended = onEnd
      offset = next.countIn ? BAR_TICKS : 0
      nextBar = next.countIn ? -1 : 0
      scheduleBar(nextBar++)
      // Each bar's events go in half a bar before it starts.
      ids.add(
        transport.scheduleRepeat(
          () => scheduleBar(nextBar++),
          `${BAR_TICKS}i`,
          `${BAR_TICKS / 2}i`,
        ),
      )
      // One look-ahead out: the Clock runs ticks from where it last got to, which is up to a
      // look-ahead past the audio clock, so an earlier start would skip tick 0.
      // From the clock as it is after the build above, which Firefox's own doesn't show: a start
      // already past would play the first clicks late (P13-T13).
      const start = Math.max((options.now ?? Tone.immediate)() + context.lookAhead, at ?? 0)
      transport.start(start)
      options.onStart(start)
      return start
    },
    update(next) {
      if (settings) apply({ ...next, countIn: settings.countIn })
    },
    stop,
    ticks: () => (settings ? transport.getTicksAtTime(Tone.immediate()) - offset : null),
    heldCount: (part) =>
      part ? (parts?.[part].heldCount() ?? 0) : [...used].reduce((n, p) => n + p.heldCount(), 0),
    kit: () => drums?.key ?? null,
    chordLog: () => chordLog,
    holdAt(ticks, wait) {
      // Decided half a beat ahead, so the pause is in the transport's timeline before its clock
      // reaches it: one set inside the clock's current window would repeat that tick's events.
      const lead = PPQ / 2
      ticks.forEach((tick, i) =>
        once(
          (time) => {
            const at = time + (60 / transport.bpm.value) * (lead / PPQ)
            // a page stalled past the check can't pause in time: the pass goes on (`canHold`)
            if (!wait(i, at > Tone.immediate() + context.lookAhead)) return
            pausedAt = at
            transport.pause(at)
          },
          tick - lead + offset,
        ),
      )
    },
    resume() {
      if (pausedAt === null) return false
      const now = Tone.immediate()
      const stopped = pausedAt <= now
      // never before the pause itself: a start that early would leave the pause after it
      const start = Math.max(now + context.lookAhead, pausedAt + 0.001)
      transport.start(start)
      options.onStart(start) // tempo-synced LFOs back on the beat
      pausedAt = null
      return stopped
    },
  }
}

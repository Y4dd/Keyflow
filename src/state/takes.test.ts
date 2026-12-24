import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SONG_TAKE, TAKE_FORMAT, type Take } from '../analysis/take.ts'

// A replay gives Jam back what it put the take's own over (P13-T11), however it ends, less what
// was set meanwhile. Today's blocks set their groove just after stopping one, so the order counts.
const tempos: number[] = []
let starts = true // whether the player has sound to start
let end = () => {} // the last play's end, by itself
const player = {
  play: (_: unknown, onEnd: (time: number) => void) => ((end = () => onEnd(0)), 1),
  stop: () => {},
  update: () => {},
  ticks: () => 0,
}
const engine = {
  state: () => (starts ? 'running' : 'suspended'),
  groove: () => player,
  setTempo: (bpm: number) => tempos.push(bpm),
  setSoloScale: () => {},
  clock: () => ({ contextTime: 1, performanceTime: 0, outputTimestampLeadMs: null }),
}
let drops = 0 // presses waiting for sound forgotten (audio.drop)
let loan: unknown = null // the pedal and bends lent (audio.lendExpression)
let expression = { pedalMode: 'sustain', bendSemitones: 'scale' }
let route = 'jam'
let onHash = () => {}
vi.mock('./audio.ts', () => ({
  audio: {
    engine: () => engine,
    drop: () => void drops++,
    lendExpression: (patch: object | null) => {
      loan = patch
      expression = { pedalMode: 'sustain', bendSemitones: 'scale', ...patch }
    },
  },
  useAudioStore: {
    getState: () => ({ layout: { split: false }, status: 'running', expression }),
    subscribe: () => () => {},
  },
}))
let stored: (Take & { id: number })[] = []
const saved: Take[] = []
let items: { id: string; card: { reps: number } }[] = []
vi.mock('../storage/db.ts', () => ({
  loadTakes: async () => stored,
  deleteTake: async () => {},
  saveTake: async (t: Take) => (saved.push(t), saved.length + 100),
  loadItems: async () => items,
}))
vi.mock('./route.ts', () => ({
  routeNow: () => route,
  useShellStore: { getState: () => ({ panel: 'takes' }) },
}))
vi.mock('./answer.ts', () => ({ answer: {} }))
const SONG = { name: 'clicks.wav', duration: 8 }
vi.mock('./song.ts', () => ({
  song: {
    setRate: () => {},
    // as song.ts: a pass stops the groove before it starts; this one then doesn't start
    playPass: async () => {
      groove.stop()
      return false
    },
  },
  useSongStore: { getState: () => ({ ...SONG, status: 'ready' }), subscribe: () => {} },
}))
vi.mock('./songChart.ts', () => ({ chartTick: () => 0, songChart: {}, useSongChartStore: {} }))
vi.mock('./songKey.ts', () => ({ useSongKeyStore: {} }))
vi.mock('./songTempo.ts', () => ({ useSongTempoStore: { subscribe: () => {} } }))
vi.stubGlobal('window', {
  setTimeout: () => 0,
  clearTimeout: () => {},
  addEventListener: (_: string, f: () => void) => void (onHash = f),
})
const { groove, useGrooveStore } = await import('./groove.ts')
const { hearFirst, ownChart, takes, useTakesStore } = await import('./takes.ts')
const { CHART_ID } = await import('../grooves/chart.ts')
const { inputBus } = await import('../input/bus.ts')

const VAMP = 'electro-funk-vamp' // D minor, 108 BPM
const SOUL = 'neo-soul-drift'
const take = (id: number, more: Partial<Take> = {}): Take & { id: number } => ({
  id,
  format: TAKE_FORMAT,
  createdAt: id,
  grooveId: VAMP,
  tonic: 2,
  bpm: 100,
  scale: 'minor pentatonic',
  countIn: true,
  lengthMs: 5000,
  events: [{ kind: 'noteOn', note: 62, velocity: 0.5, at: 0 }],
  offsetMs: null,
  offsetLeadMs: null,
  leadMs: null,
  ...more,
})
const jam = () => {
  const { grooveId, tonic, bpm, scale, chordScales, countIn, loop, chart } =
    useGrooveStore.getState()
  return { grooveId, tonic, bpm, scale, chordScales, countIn, loop, chart }
}

let before: ReturnType<typeof jam>
beforeEach(async () => {
  starts = true
  groove.stop()
  stored = [
    take(3, { exercise: 'space' }),
    take(2, { bpm: 90, countIn: false }),
    take(1, { exercise: null }),
  ]
  useTakesStore.setState({ takes: [], selected: null })
  await takes.load()
  groove.setGroove(SOUL)
  groove.setTonic(4)
  groove.setBpm(70)
  groove.setCountIn(false)
  groove.setLoop(false)
  before = jam()
})

describe('a replay', () => {
  it('gives Jam back its settings, and the engine its tempo, as it stops', () => {
    takes.replay(3)
    expect(jam()).toMatchObject({ grooveId: VAMP, tonic: 2, bpm: 100, countIn: true, loop: true })
    tempos.length = 0
    takes.stopReplay()
    expect(useTakesStore.getState().replaying).toBeNull()
    expect(jam()).toEqual(before)
    expect(tempos).toEqual([70])
  })

  it('gives them back once, so a choice made after it stays', () => {
    takes.replay(3)
    groove.stop()
    groove.setGroove(VAMP)
    groove.play()
    groove.stop()
    expect(jam()).toMatchObject({ grooveId: VAMP, bpm: 108 })
  })

  it('gives back Jam’s own after another replay replaces it', () => {
    takes.replay(3)
    takes.replay(2)
    expect(useTakesStore.getState().replaying).toBe(2)
    expect(jam()).toMatchObject({ grooveId: VAMP, bpm: 90, countIn: false, loop: true })
    groove.stop()
    expect(jam()).toEqual(before)
  })

  it('gives them back when a take over a song replaces it, the engine’s tempo too', async () => {
    const ref = { ...SONG, at: 0, rate: 1, startTick: 0, chart: '', mode: 'major' } as const
    stored = [take(9, { grooveId: SONG_TAKE, song: ref })]
    await takes.load()
    takes.replay(3)
    takes.replay(9)
    expect(jam()).toEqual(before)
    expect(tempos.at(-1)).toBe(70)
  })

  it('gives them back when sound stops under it', () => {
    takes.replay(3)
    useGrooveStore.setState({ playing: false, hear: false }) // groove.ts, on the audio's status
    expect(useTakesStore.getState().replaying).toBeNull()
    expect(jam()).toEqual(before)
  })

  it('changes nothing when it can’t start', () => {
    starts = false
    takes.replay(3)
    expect(useTakesStore.getState().replaying).toBeNull()
    expect(jam()).toEqual(before)
  })

  it('never undoes a block that opens over it', () => {
    takes.replay(3)
    // apply.open's order: the groove stops, then the block's groove, key and ramp go on
    groove.stop()
    groove.setGroove(VAMP)
    groove.setProg('dorian-vamp', 2)
    groove.setRamp(true, 81)
    expect(jam()).toMatchObject({ grooveId: VAMP, tonic: 2, bpm: 81 })
    groove.stop()
    expect(jam()).toMatchObject({ grooveId: VAMP, tonic: 2, bpm: 81 })
    groove.setProg(null)
  })

  it('keeps the Loop and Count-in set during it', () => {
    takes.replay(3)
    groove.setCountIn(false)
    groove.setCountIn(true) // Jam's was off: on is the choice now, though the take's was on too
    groove.setLoop(false)
    groove.setLoop(true)
    groove.stop()
    expect(jam()).toEqual({ ...before, countIn: true, loop: true })
  })

  it('keeps a groove set during it whole, whatever it shares with the take’s', () => {
    takes.replay(3)
    groove.setGroove(VAMP) // its own 108: only the tempo differs from the take's
    groove.stop()
    expect(jam()).toMatchObject({
      grooveId: VAMP,
      tonic: 2,
      bpm: 108,
      countIn: false,
      loop: false,
    })
  })

  it('keeps a scale picked during it only over Jam’s own groove', () => {
    takes.replay(3)
    groove.setScale('minor blues')
    groove.stop()
    expect(jam()).toEqual(before) // picked for the take's groove, which has gone

    groove.setGroove(VAMP)
    takes.replay(3)
    groove.setScale('minor blues')
    groove.stop()
    expect(jam()).toMatchObject({
      grooveId: VAMP,
      bpm: 108,
      scale: 'minor blues',
      chordScales: false,
    })
  })

  it('over your chart gives the chart’s own key back, the one saved meanwhile', async () => {
    groove.setChart({ ...before.chart, text: '| Am7 | D7 |', tonic: 0, mode: 'major' })
    const { chart } = useGrooveStore.getState()
    stored = [take(9, { grooveId: CHART_ID, tonic: 9, chart: { text: chart.text, mode: 'minor' } })]
    await takes.load()
    takes.replay(9)
    expect(jam()).toMatchObject({ grooveId: CHART_ID, chart: { tonic: 9, mode: 'minor' } })
    expect(ownChart()).toEqual(chart)
    groove.stop()
    expect(jam()).toEqual({ ...before, chart })
    // a session's Jam sets its groove during one: the chart is still yours
    takes.replay(9)
    groove.setGroove('soul-groove')
    expect(ownChart()).toEqual(chart)
    groove.stop()
    expect(jam()).toMatchObject({ grooveId: 'soul-groove', chart })
  })
})

describe('the list', () => {
  it('holds every take, free ones first, and deleting shows the next in it', async () => {
    const ids = () => useTakesStore.getState().takes.map((t) => t.id)
    stored = Array.from({ length: 60 }, (_, i) => take(62 - i, { exercise: 'space' }))
    stored.push(take(2), take(1, { exercise: null }))
    useTakesStore.setState({ takes: [] })
    await takes.load()
    expect(ids()).toEqual([1, 2, ...Array.from({ length: 60 }, (_, i) => 62 - i)])
    takes.select(1)
    await takes.remove(1)
    expect(useTakesStore.getState()).toMatchObject({ selected: 2 })
    expect(ids()).toHaveLength(61)
  })
})

it('drops a press waiting for sound as another exercise is chosen, or a groove starts', () => {
  for (const act of [() => takes.setExercise('space'), () => groove.play()]) {
    drops = 0
    act()
    expect(drops).toBeGreaterThan(0)
  }
  takes.setExercise(null)
})

describe('Hear one', () => {
  const state = useTakesStore.getState
  beforeEach(() => {
    items = []
    useTakesStore.setState({ tried: new Set() })
    groove.setGroove(VAMP)
  })
  afterEach(() => {
    groove.stop()
    takes.setExercise(null)
  })

  it('is the step until an example is heard, however it stopped, then Start is', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    takes.setExercise('space')
    takes.step()!()
    expect(state()).toMatchObject({ hearing: true, recording: false, heard: false })
    expect(useGrooveStore.getState()).toMatchObject({ playing: true, solo: true })
    expect(takes.step()).toBeNull() // Enter stops it
    groove.stop() // before its first note: nothing to hand over
    expect(state()).toMatchObject({ hearing: false, heard: false })
    expect(useGrooveStore.getState().solo).toBe(false)
    expect(hearFirst(state())).toBe(false)
    takes.hear()
    now.mockReturnValue(10_000)
    groove.stop()
    expect(state()).toMatchObject({ hearing: false, heard: true })
    takes.step()!()
    expect(state()).toMatchObject({ hearing: false, recording: true, heard: false })
    now.mockRestore()
  })

  it('is never the step of an exercise rated before, nor of Answer the groove', async () => {
    items = [
      { id: 'solo:space', card: { reps: 1 } },
      { id: 'solo:blue', card: { reps: 0 } },
    ]
    await takes.load()
    expect(hearFirst({ ...state(), exercise: 'space' })).toBe(false)
    expect(hearFirst({ ...state(), exercise: 'blue' })).toBe(true)
    expect(hearFirst({ ...state(), exercise: 'answer' })).toBe(false)
  })

  it('stops for a run, another exercise or a view left, letting go of its keys', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0) // the start: its first key is down
    for (const leave of [() => takes.record(true), () => takes.setExercise('rest'), takes.unhear]) {
      takes.setExercise('three')
      const held = new Set<number>()
      const off = inputBus.subscribe((e) => {
        if (e.kind === 'noteOn') held.add(e.note)
        else if (e.kind === 'noteOff') held.delete(e.note)
      })
      takes.hear()
      expect(held.size).toBe(1)
      leave()
      expect(state().hearing).toBe(false)
      expect(held.size).toBe(0)
      off()
      groove.stop()
    }
    now.mockRestore()
  })

  it('changes nothing when it can’t start', () => {
    takes.setExercise('space')
    starts = false
    takes.hear()
    expect(state()).toMatchObject({ hearing: false, heard: false })
    expect(useGrooveStore.getState().solo).toBe(false)
  })
})

describe('an exercise run with nothing played', () => {
  const state = useTakesStore.getState
  beforeEach(() => {
    groove.setGroove(VAMP)
    takes.setExercise('space')
    useTakesStore.setState({ asks: false }) // a run before it was checked, so its take shows
  })
  afterEach(() => {
    groove.stop()
    takes.setExercise(null)
  })

  it('says so and asks again, saving and checking nothing', () => {
    const before = state().takes
    takes.record(true)
    // a foot on the pedal is no playing
    inputBus.emit({ kind: 'pedal', down: true, time: 5, source: 'sim' })
    inputBus.emit({ kind: 'pedal', down: false, time: 9, source: 'sim' })
    end()
    expect(state()).toMatchObject({ silent: true, asks: true, checking: false, result: null })
    expect(state().takes).toBe(before)
    takes.record(true)
    expect(state().silent).toBe(false)
  })

  it('only asks again when you stopped it', () => {
    takes.record(true)
    groove.stop()
    expect(state()).toMatchObject({ silent: false, asks: true })
  })
})

describe('Bend into it’s pedal (P14-T4)', () => {
  const state = useTakesStore.getState
  const RUN = { pedalMode: 'bend', bendSemitones: 'scale' }
  beforeEach(() => {
    route = 'jam'
    groove.setGroove(VAMP)
    takes.setExercise('bend')
  })
  afterEach(() => {
    groove.stop()
    takes.setExercise(null)
  })

  it('bends in its run, and is the learner’s again once that finishes, stops or is left', () => {
    for (const over of [
      () => end(),
      () => groove.stop(),
      () => useGrooveStore.setState({ playing: false, hear: false }), // sound stopped under it
      () => ((route = 'practice'), onHash()),
    ]) {
      route = 'jam'
      takes.record(true)
      expect(loan).toEqual(RUN)
      over()
      expect(state().recording).toBe(false)
      expect(loan).toBeNull()
    }
  })

  it('is lent no pedal by Hear one, only how far its bends go, and Enter then starts the run', () => {
    takes.hear()
    expect(loan).toEqual({ bendSemitones: 'scale' })
    takes.record(true)
    expect(loan).toEqual(RUN)
    groove.stop()
    expect(loan).toBeNull()
  })

  it('stays the learner’s in another exercise, a free take, or a run that can’t start', () => {
    takes.record(false)
    expect(loan).toBeNull()
    groove.stop()
    starts = false
    takes.record(true)
    expect(loan).toBeNull()
    starts = true
    takes.setExercise('slide')
    takes.record(true)
    expect(loan).toBeNull()
    route = 'practice'
    onHash()
    expect(state().recording).toBe(true) // the others play on under another view
  })

  it('is kept in the take as the bend it was, and its replay bends as far', async () => {
    saved.length = 0
    takes.record(true)
    const at = performance.now()
    inputBus.emit({ kind: 'noteOn', note: 65, velocity: 0.5, time: at, source: 'sim' })
    inputBus.emit({ kind: 'pedal', down: true, time: at + 1, source: 'sim' })
    inputBus.emit({ kind: 'pedal', down: false, time: at + 2, source: 'sim' })
    groove.stop()
    await vi.waitFor(() => expect(state().selected).toBe(101))
    expect(saved[0]!.events.map((e) => e.kind)).toEqual(['noteOn', 'bend', 'bend', 'noteOff'])
    takes.replay(101)
    expect(loan).toEqual({ bendSemitones: 'scale' })
    takes.stopReplay()
    expect(loan).toBeNull()
  })
})

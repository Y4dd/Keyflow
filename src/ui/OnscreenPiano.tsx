import { useEffect, useRef, type PointerEvent } from 'react'
import { inputBus } from '../input/bus.ts'
import { attachWheelBend } from '../input/computer/bend.ts'
import { KEY_OFFSETS } from '../input/computer/keyboard.ts'
import type { Chart } from '../grooves/chart.ts'
import { BEATS_PER_BAR, harmonyAt, stepIndexAt, type Groove } from '../grooves/groove.ts'
import type { KeyboardLayout } from '../audio/zones.ts'
import { ChordType } from 'tonal'
import { degreeNamesOf, degreesOf, type Degree } from '../music/degrees.ts'
import type { Wheels } from '../music/highlight.ts'
import { ghostNotes } from '../music/voicing.ts'
import { ghostChord, ghostLow, runVoicings, stepShape } from '../practice/comprun.ts'
import { noteNames } from '../music/spelling.ts'
import { useAudioStore } from '../state/audio.ts'
import { useDrillStore } from '../state/drills.ts'
import { useLibraryStore } from '../state/library.ts'
import { licks, useLickStore } from '../state/licks.ts'
import { keyboardConnected, useMidiStore } from '../state/midi.ts'
import {
  jamScale,
  shownGroove,
  shownTick,
  shownWheels,
  twoHanded,
  useGrooveStore,
} from '../state/groove.ts'
import { laptopBend, pointerPiano } from '../state/input.ts'
import { songAt } from '../state/songChart.ts'
import { toggleDrawer } from '../state/route.ts'
import { useViewStore } from '../state/view.ts'
import { drawKeyboard, ZONE_STRIP } from './canvas/keyboard.ts'
import { HIGH_NOTE, keyRects, LOW_NOTE, noteAt, type KeyRect, type Mark } from './canvas/keys.ts'

const KEY_LABELS: [code: string, label: string][] = Object.keys(KEY_OFFSETS).map((code) => [
  code,
  code === 'Semicolon' ? ';' : code === 'Quote' ? "'" : code.slice(3),
])

/** Learn's marks: what a voicing or progression sounding now marks, else the chord shown (P8-T9). */
const learnMarks = () => {
  const s = useLibraryStore.getState()
  return s.sounding ?? s.marks
}

/**
 * The 61-key canvas keyboard: lights every held note by velocity, whatever the source (MIDI,
 * computer keys, pointer, sim), shows the zones and the split point, highlights the groove's
 * chord and scale tones in Jam and a suggested voicing in Comp (P3-T1; a drill's hint keys or the
 * library's chord instead, P2-T4, P2-T10), Jam's highlighting over the song's chart in Song
 * (P5-T6; its key's scale where there's no chord, P14-T8), and plays on click or touch. It redraws in an
 * animation frame after a change, reading state there, never through React (hot-path rule 4).
 * While a groove plays it checks each frame whether the shown chord moved on, and redraws only
 * when it did; in Song it checks every frame, as a paused seek or a chart edit moves the chord too.
 */
export function OnscreenPiano({
  baseNote,
  mode,
}: {
  baseNote: number
  /** The view whose help the keys show: Jam's highlighting (over the song's chart in Song),
   *  Comp's suggested voicing, or none. */
  mode: 'jam' | 'comp' | 'song' | null
}) {
  // a P3-T10 direction colours the keys' stage by the main sound; changes only with the sound
  const mainSound = useAudioStore((s) => s.layout.main.presetId)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const keysRef = useRef<KeyRect[]>([])
  const baseRef = useRef(baseNote)
  const modeRef = useRef(mode)
  const redrawRef = useRef(() => {})

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const container = canvas.parentElement!
    const held = new Map<number, number>()
    let size = { width: 0, height: 0 }
    let frame = 0
    // Chord tones just played (P12-T7): note → numeral and until when (performance ms), named
    // after the try for a bar. `jamShown`: the last frame drew the jam's highlighting.
    // shortcut: the bar is the groove's tempo, in Song too; take the song's if it reads wrong.
    // A numeral goes early when the chord changes: it named the note in the chord it was played on.
    const played = new Map<number, { numeral: string; until: number; chord: string }>()
    let jamShown = false
    let expire = 0 // the timer that redraws as the next numeral's bar is over
    let watch = 0
    let shownStep = -1
    let shownChart: Chart | null = null // the song's chart the keys show, in Song
    let shownNext = '' // the lick's next key the keys show while a pass plays (P6-T12)
    const lickNext = () => String(licks.follow()?.next ?? '')
    let names: string[] = []
    let namesFor = '' // the key and scale \`names\` was spelled for: it changes only with them
    let voicings: number[][] = []
    let voicedFor = '' // the groove, key, register and ladder step `voicings` were led for
    let shape: Groove['shape'] // the shape `voicings` are in
    let degrees = new Map<number, Degree>()
    let degreeNames = new Map<number, string>() // a played tone's label: 1, ♭3, 5 (P12-T10)
    let degreesFor = '' // the chord `degrees` was found for: it changes only with the chord
    // Comp's suggested voicing (P3-T1): the chord's voice-led voicing, in the main zone, faded by
    // Help on the keys (named at 3, whole at 2, guide tones at 1), marked like a hint's keys.
    // With two hands (P3-T7) the root shows too, the left zone's highest, from 1 up: it's required.
    // A slash chord's bass (P8-T4) shows instead, and with one hand just under the voicing.
    const ghost = (
      g: Groove,
      layout: KeyboardLayout,
      step: number,
      tones: number[],
      slash: number | undefined,
      wheels: Wheels,
    ): Map<number, Mark> => {
      // In the main zone, but never past the top key (a split above F♯5 leaves under 2 octaves)
      const low = ghostLow(layout.split ? layout.splitNote : null, HIGH_NOTE)
      // Comp's ladder (P11-T3): a run's Shells step shows shells, its Roots step the root alone
      const { prog, step: rung } = useGrooveStore.getState()
      const ladder = prog === null ? 'time' : rung
      if (voicedFor !== `${g.id} ${g.key.tonic} ${low} ${ladder}`) {
        // a run in a jazz shape (P10-T5) shows that shape, as it's scored
        shape = stepShape(g, ladder)
        voicings = runVoicings({ ...g, shape }, low)
        voicedFor = `${g.id} ${g.key.tonic} ${low} ${ladder}`
      }
      // a shell's root is the left hand's with two (shown as the bass). A jazz shape is graded
      // whole, so help's guide tones (1) show all of it: its 3rd and 7th alone would be wrong
      const split = twoHanded() ? layout.splitNote : null
      const { hand, bass } = ghostChord(
        voicings[step]!,
        tones[0]!,
        slash,
        ladder,
        shape,
        split,
        low,
        LOW_NOTE,
      )
      const notes = shape && wheels === 1 ? hand : ghostNotes(hand, tones, wheels)
      if (wheels > 0 && bass !== null) notes.unshift(bass)
      return new Map(
        notes.map((n) => [
          n,
          { label: wheels === 3 ? names[n % 12]! : '', degree: degrees.get(n % 12) },
        ]),
      )
    }
    const draw = () => {
      frame = 0
      const base = baseRef.current
      const { keyLetters, look } = useViewStore.getState()
      // The letters are for playing on the computer keys, so they show only while no MIDI
      // keyboard is connected (D6); the Setup checkbox can still hide them.
      // shortcut: with a keyboard connected they can't be forced on; make the checkbox a
      // three-way choice (auto, on, off) if a learner with a keyboard wants them.
      const showLetters = keyLetters && !keyboardConnected(useMidiStore.getState())
      const letters = new Map(
        showLetters ? KEY_LABELS.map(([code, label]) => [base + KEY_OFFSETS[code], label]) : [],
      )
      const { layout } = useAudioStore.getState()
      const mode = modeRef.current
      // Song shows its chart over the key's pentatonic (P5-T6), or its key alone (P14-T8)
      const over = mode === 'song' ? songAt() : null
      const groove = useGrooveStore.getState()
      const wheels = shownWheels(groove) // dark in a Today block (P12-T1)
      const scale = over ? over.chart.soloScale : groove.scale
      const tonic = over ? over.chart.key.tonic : groove.tonic
      const own = shownGroove()
      const g: Chart = over?.chart ?? own
      const tick = over?.tick ?? shownTick()
      shownChart = over?.chart ?? null
      shownStep = mode === 'song' && !over ? -1 : stepIndexAt(g, tick)
      if (mode === 'song' && watch === 0) watch = requestAnimationFrame(follow)
      const key = { tonic, mode: g.key.mode }
      if (namesFor !== `${tonic} ${key.mode} ${scale}`) {
        names = noteNames(key, scale)
        namesFor = `${tonic} ${key.mode} ${scale}`
      }
      // The groove's highlighting shows only in Jam (P2-T16): elsewhere it would advertise the
      // groove's key; and it would give drill answers away, so it is off while a drill is open.
      const { drill, hint, fix, whyKeys } = useDrillStore.getState()
      const shown = (mode === 'jam' || over) && !drill ? wheels : 0
      // Jam's own scale: each chord's on a groove that follows its chords (P10-T6)
      const harmony = harmonyAt(g, tick, over ? scale : jamScale())
      const { chordRoot, chordQuality } = harmony
      const shaped = over ? undefined : own.shape
      if (degreesFor !== `${chordRoot} ${chordQuality} ${shaped}`) {
        const intervals = ChordType.get(chordQuality).intervals
        // a rootless run's ø7 is played with the ♮9 it doesn't name, so mark it 9 (P10-T5)
        const ninth = shaped === 'rootless' && !intervals.some((i) => i.startsWith('9'))
        const tones = ninth ? [...intervals, '9M'] : intervals
        degrees = degreesOf(chordRoot, tones)
        degreeNames = degreeNamesOf(chordRoot, tones)
        degreesFor = `${chordRoot} ${chordQuality} ${shaped}`
      }
      const jam = { harmony, wheels: shown, names, degrees, look }
      jamShown = (mode === 'jam' || over !== null) && !drill
      const now = performance.now()
      for (const [n, p] of played)
        if (p.until <= now || !jamShown || p.chord !== degreesFor) played.delete(n)
      const numerals = new Map([...played].map(([n, p]) => [n, p.numeral]))
      window.clearTimeout(expire)
      if (played.size) {
        const next = Math.min(...[...played.values()].map((p) => p.until))
        expire = window.setTimeout(redraw, next - now + 20)
      }
      // for e2e (the canvas is aria-hidden): written only when it changes
      const shownNumerals = [...numerals].map(([n, s]) => `${n}:${s}`).join(' ')
      if (canvas.dataset.played !== shownNumerals) canvas.dataset.played = shownNumerals
      // a miss's action marks its keys (P4-T18) until a hint step or the answer replaces them
      // after the answer, the why's chord sounding (P4-T22)
      const keyed = fix ?? whyKeys
      const learn = learnMarks()
      const marks = keyed
        ? new Map(keyed.map((k) => [k.note, k]))
        : hint
          ? new Map(hint.keys.map((k) => [k.note, k]))
          : mode === 'comp'
            ? ghost(own, layout, shownStep, harmony.chordTones, harmony.chordBass, wheels)
            : (learn ?? licks.keys())
      shownNext = lickNext()
      if (canvas.dataset.next !== shownNext) canvas.dataset.next = shownNext // for e2e
      const ruler = hint?.ruler ?? null // the hint's words count on it, marks or not
      // The ghost's notes, for e2e (the canvas is aria-hidden): written only when they change.
      const ghosted = mode === 'comp' && !hint && marks ? [...marks.keys()].join(' ') : ''
      if (canvas.dataset.ghost !== ghosted) canvas.dataset.ghost = ghosted
      // Learn's marks, note and degree, for e2e (P8-T9): written only when they change
      const marked = [...(marks === learn ? (learn ?? []) : [])]
        .map(([n, m]) => `${n}:${m.label.split('\n')[1]}`)
        .join(' ')
      if (canvas.dataset.marked !== marked) canvas.dataset.marked = marked
      drawKeyboard(ctx, {
        ...size,
        keys: keysRef.current,
        held,
        layout,
        letters,
        jam,
        hint: marks,
        ruler,
        played: numerals,
      })
    }
    const redraw = () => {
      if (frame === 0) frame = requestAnimationFrame(draw)
    }
    redrawRef.current = redraw
    // While playing (or in Song): one cheap step lookup a frame, a redraw only when the chord moves on.
    const follow = () => {
      const song = modeRef.current === 'song'
      if (!song && !useGrooveStore.getState().playing) {
        watch = 0
        return
      }
      const over = song ? songAt() : null
      const step = over
        ? stepIndexAt(over.chart, over.tick)
        : song
          ? -1
          : stepIndexAt(shownGroove(), shownTick())
      if (step !== shownStep || (over?.chart ?? null) !== shownChart || lickNext() !== shownNext)
        redraw()
      watch = requestAnimationFrame(follow)
    }

    // shortcut: a zoom that changes devicePixelRatio but not the CSS size keeps the old
    // resolution until the next resize; listen to matchMedia resolution changes if it blurs.
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      size = { width, height }
      keysRef.current = keyRects(width, height, ZONE_STRIP)
      redraw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const unsubscribe = inputBus.subscribe((event) => {
      if (event.kind === 'noteOn') {
        held.set(event.note, event.velocity)
        // a chord tone of the chord heard now (the last frame's), named for a bar
        const numeral = jamShown ? degreeNames.get(event.note % 12) : undefined
        if (numeral) {
          const bar = (BEATS_PER_BAR * 60_000) / useGrooveStore.getState().bpm
          played.set(event.note, { numeral, until: performance.now() + bar, chord: degreesFor })
        }
      } else if (event.kind === 'noteOff') held.delete(event.note)
      else return
      redraw()
    })
    const unsubscribeLayout = useAudioStore.subscribe((s, prev) => {
      if (s.layout !== prev.layout) redraw()
    })
    // Every groove control change (groove, key, scale, training wheels, play and stop) redraws.
    const unsubscribeGroove = useGrooveStore.subscribe((s) => {
      redraw()
      if (s.playing && watch === 0) watch = requestAnimationFrame(follow)
    })
    const unsubscribeView = useViewStore.subscribe(redraw)
    const unsubscribeMidi = useMidiStore.subscribe((s, prev) => {
      if (keyboardConnected(s) !== keyboardConnected(prev)) redraw()
    })
    const unsubscribeDrill = useDrillStore.subscribe((s, prev) => {
      if (
        !s.drill !== !prev.drill ||
        s.hint !== prev.hint ||
        s.fix !== prev.fix ||
        s.whyKeys !== prev.whyKeys
      )
        redraw()
    })
    const unsubscribeLibrary = useLibraryStore.subscribe((s, prev) => {
      if (s.marks !== prev.marks || s.sounding !== prev.sounding) redraw()
    })
    const unsubscribeLicks = useLickStore.subscribe((s, prev) => {
      if (s.marks !== prev.marks) redraw()
    })
    const detachWheel = attachWheelBend(laptopBend, container) // scroll over the keys to bend
    return () => {
      unsubscribe()
      unsubscribeLayout()
      unsubscribeGroove()
      unsubscribeView()
      unsubscribeMidi()
      unsubscribeDrill()
      unsubscribeLibrary()
      unsubscribeLicks()
      observer.disconnect()
      detachWheel()
      cancelAnimationFrame(frame)
      cancelAnimationFrame(watch)
      window.clearTimeout(expire)
      redrawRef.current = () => {}
      pointerPiano.releaseAll(performance.now())
    }
  }, [])

  useEffect(() => {
    baseRef.current = baseNote
    modeRef.current = mode
    redrawRef.current()
  }, [baseNote, mode])

  const noteUnder = (e: PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return noteAt(keysRef.current, e.clientX - rect.left, e.clientY - rect.top)
  }
  // The zone strip over the keys opens that zone's sounds in the drawer.
  const zoneUnder = (e: PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    if (e.clientY - rect.top >= ZONE_STRIP) return null
    const { split, splitNote } = useAudioStore.getState().layout
    const at = keysRef.current.find((k) => k.note === splitNote)
    return split && at && e.clientX - rect.left < at.x ? 'left' : 'main'
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const note = noteUnder(e)
    if (note === null) {
      const zone = zoneUnder(e)
      if (zone) toggleDrawer(zone)
      return
    }
    e.preventDefault() // no text selection or focus change
    e.currentTarget.setPointerCapture(e.pointerId)
    pointerPiano.down(e.pointerId, note, e.timeStamp)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0) return
    pointerPiano.move(e.pointerId, noteUnder(e), e.timeStamp)
  }
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) =>
    pointerPiano.up(e.pointerId, e.timeStamp)

  // shortcut: below about 600 px wide the keys get thin for fingers; add a scrolling or
  // zoomed view if phones matter.
  return (
    <div
      className="piano"
      data-sound={mainSound}
      role="group"
      aria-label="On-screen piano"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
    >
      <canvas ref={canvasRef} className="piano-canvas" aria-hidden="true" />
    </div>
  )
}

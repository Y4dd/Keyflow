import { useEffect, useMemo, useRef, useState } from 'react'
import { createHeldNotes } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import { CHART_ID } from '../grooves/chart.ts'
import { GROOVES, grooveFor } from '../grooves/library.ts'
import type { Progression } from '../music/progressions.ts'
import { pretty } from '../music/spelling.ts'
import { VOICING } from '../music/voicing.ts'
import { drillOf, qualityWord, SCALE_BPM } from '../practice/drills.ts'
import {
  grooveChords,
  idRoot,
  LIBRARY,
  libraryEntry,
  marksOf,
  progressionHear,
  progressionLabels,
  progressionsWith,
  secondaryOf,
  slashLine,
  soundingIn,
  shapesOf,
  voicingsOf,
  ROOTS,
  type Labels,
  type LibraryKey,
  type Pick,
} from '../practice/library.ts'
import { apply } from '../state/apply.ts'
import { drills } from '../state/drills.ts'
import { useAudioStore } from '../state/audio.ts'
import { useCompRunStore } from '../state/comprun.ts'
import { groove, grooveOf, useGrooveStore } from '../state/groove.ts'
import { library, sound, useLibraryStore } from '../state/library.ts'
import { useTakesStore } from '../state/takes.ts'
import { HelpTip } from './HelpTip.tsx'
import { LearnVoicings, type CompareLayout } from './LearnVoicings.tsx'

// P8-T7's taste round: the compare's layouts, on a temporary menu (shortcut: remove with the pick)
const COMPARE_LAYOUTS: Record<CompareLayout, string> = {
  line: 'Line',
  slots: 'Slots',
  readout: 'Big name',
}
// shortcut: a 9th shows four inversion chips, add a 4th label when 9th inversions are drilled
const INVERSIONS = ['Root', '1st', '2nd', '3rd']
const MODES = ['major', 'minor'] as const
const word = (type: Pick['type'], q: string) => {
  const w = qualityWord(type, q)!
  return w[0]!.toUpperCase() + w.slice(1)
}
const home = (k: LibraryKey): Pick => ({
  root: k.tonic,
  type: 'chord',
  quality: k.mode === 'minor' ? 'min' : 'maj',
  inversion: 0,
})

/**
 * The chord and scale library (P2-T10): pick a key and a chord or scale, see it on the pinned
 * keyboard (names over degrees) with each inversion, how it's built and the key's chords, hear it,
 * and drill it. The key is Learn's own (P2-T20): choosing one of its chords changes only what's
 * shown. Renders on a pick, never per note.
 */
export function LearnPanel() {
  const stored = useLibraryStore((s) => s.key)
  const storedPick = useLibraryStore((s) => s.pick)
  const grooveTonic = useGrooveStore((s) => s.tonic)
  const grooveId = useGrooveStore((s) => s.grooveId)
  const grooveMode = grooveOf(grooveId).key.mode
  // as Jam's picker: a take, a replay or a run keeps its groove
  const takeLock = useTakesStore((s) => s.recording || s.replaying !== null)
  const grooveLocked = useCompRunStore((s) => s.running) || takeLock
  // the groove's own chords, in its key as transposed, beside Learn's key (P3-T9)
  const grooveRow = useMemo(
    () =>
      grooveChords(
        { tonic: grooveTonic, mode: grooveMode },
        grooveOf(grooveId).progression.map((p) => p.rn),
      ),
    [grooveId, grooveTonic, grooveMode],
  )
  // the groove's key until one is picked here
  const key = useMemo(
    () => stored ?? { tonic: ROOTS[grooveTonic]!, mode: grooveMode },
    [stored, grooveTonic, grooveMode],
  )
  const pick = useMemo(() => storedPick ?? home(key), [storedPick, key])
  const show = (p: Pick, k: LibraryKey = key) => useLibraryStore.setState({ key: k, pick: p })
  const { split, splitNote } = useAudioStore((s) => s.layout)
  const entry = useMemo(() => {
    const e = libraryEntry(pick, key)
    // up by octaves above the split, so the main sound plays it and the bass zone stays clear
    // shortcut: a split above about C6 lifts a scale's top past the keyboard; clamp if anyone does that
    const lift = split ? 12 * Math.max(0, Math.ceil((splitNote - e.tones[0]!.note) / 12)) : 0
    return {
      ...e,
      tones: e.tones.map((t) => ({ ...t, note: t.note + lift })),
      hear: e.hear.map((x) => ('note' in x ? { ...x, note: x.note + lift } : x)),
    }
  }, [pick, key, split, splitNote])
  const listed = LIBRARY.some((g) => g.type === pick.type && g.qualities.includes(pick.quality))
  // Hear it's Stop also stops a progression from the list, which has no Stop of its own
  const hearing = useLibraryStore((s) => s.hearing && s.heard === 'it')
  // what takes the notes' and explanation's place while asked for: the progressions that use the
  // chord (P8-T6) or its voicings to compare (P8-T7); a scale has neither
  const [panel, setPanel] = useState<'progs' | 'voicings' | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const progs = useMemo(() => progressionsWith(pick, key), [pick, key])
  const picked = progs.find((g) => g.id === chosen) ?? progs[0]
  const slash = useMemo(() => slashLine(progs, key), [progs, key])
  const voicings = useMemo(() => voicingsOf(pick, key), [pick, key])
  // P10-T5: the jazz shapes, a set of their own so each set's chips stay one row; a ø7 has only them
  const shapes = useMemo(() => shapesOf(pick, key), [pick, key])
  const [jazz, setJazz] = useState(false)
  const compared = jazz || !voicings.length ? shapes : voicings
  const showList = panel === 'progs' && pick.type === 'chord'
  const showVoicings = panel === 'voicings' && compared.length > 0
  const [layout, setLayout] = useState<CompareLayout>('line')
  // above the split, so the main sound voices it and the bass zone takes the bass
  const playing = useRef<Labels[]>([])
  const play = (g: Progression) => {
    playing.current = progressionLabels(g, key.tonic, key.mode)
    library.hear(
      progressionHear(g, key.tonic, split ? Math.max(VOICING.low, splitNote) : VOICING.low),
    )
  }
  // P8-T9: while a progression from the list plays, the keys mark each chord as it sounds, its
  // own degrees in place of the shown chord's (checklist 6); a store write per change, no render.
  // The gap between two chords keeps the last one's, so the shown chord's don't blink between.
  // shortcut: notes under a held sustain pedal stay held, so two chords' union matches none and the
  // shown chord's marks return; track the sim's notes apart from the pedal if that matters at the stand
  useEffect(() => {
    if (!showList) return
    const held = createHeldNotes(() => useAudioStore.getState().expression.pedalMode)
    const off = inputBus.subscribe((e) => {
      held.apply(e)
      const notes = held.notes()
      if (!useLibraryStore.getState().hearing) return sound(null)
      if (!notes.length) return
      const c = soundingIn(notes, playing.current)
      sound(c && marksOf(notes, c))
    })
    const done = useLibraryStore.subscribe((s, prev) => prev.hearing && !s.hearing && sound(null))
    return () => {
      off()
      done()
      sound(null)
    }
  }, [showList])
  // as Today's Comp block (grooveFor), the current groove if it fits (not Jam's chart, P7-T10: the
  // run's key would become the chart's)
  const comp = (g: Progression) =>
    apply.open({
      route: 'comp',
      grooveId: grooveFor(g, grooveId === CHART_ID ? undefined : grooveOf(grooveId)).id,
      tonic: ROOTS.indexOf(idRoot(key.tonic)),
      prog: g.id,
    })
  const set = (patch: Partial<Pick>) => show({ ...pick, ...patch })
  // a new key keeps the degree shown (iv stays iv, a 7th a 7th, VI7 VI7, inversion too); anything else
  // takes `other`
  const rekey = (k: LibraryKey, other: Pick) => {
    const c =
      libraryEntry(pick, k).key.chords[entry.key.shown] ??
      secondaryOf(k.tonic, k.mode).find(
        (s) => s.numeral === entry.key.secondary[entry.key.second]?.numeral,
      )
    show(c ? { ...c.pick, inversion: pick.inversion } : other, k)
  }

  useEffect(() => {
    library.stop()
    useLibraryStore.setState({
      marks: new Map(
        entry.tones.map((t) => [t.note, { label: `${t.name}\n${t.degree}`, degree: t.tag }]),
      ),
    })
  }, [entry])
  useEffect(
    () => () => {
      library.stop()
      useLibraryStore.setState({ marks: null })
    },
    [],
  )

  return (
    <section className="card learn" aria-labelledby="learn-tab" data-testid="learn">
      {/* One card in the view: the top bar's view tab names it (P2-T24). */}
      <h2 className="visually-hidden" id="learn-tab">
        Learn
      </h2>
      <div className="learn-pick">
        <div className="learn-key-set">
          <div className="chips learn-roots" role="radiogroup" aria-label="Key root">
            {ROOTS.map((r) => (
              <label key={r} className="chip">
                <input
                  type="radio"
                  name="learn-root"
                  checked={idRoot(key.tonic) === r}
                  onChange={() => rekey({ ...key, tonic: r }, { ...pick, root: r })}
                />
                {pretty(r)}
              </label>
            ))}
          </div>
          {/* the key's mode beside what to show, a row less, so the explanation fits (P4-T11) */}
          <div className="learn-row">
            <div className="chips" role="radiogroup" aria-labelledby="learn-mode-label">
              {/* labelled where it shows, so "Minor" reads as the key's, not the triad's */}
              <span className="chips-label" id="learn-mode-label">
                Key
              </span>
              {MODES.map((mode) => (
                <label key={mode} className="chip">
                  <input
                    type="radio"
                    name="learn-mode"
                    checked={key.mode === mode}
                    onChange={() => rekey({ ...key, mode }, pick)}
                  />
                  {mode === 'major' ? 'Major' : 'Minor'}
                </label>
              ))}
            </div>
            <label className="field">
              Chord or scale
              <select
                value={`${pick.type}:${pick.quality}`}
                onChange={(e) => {
                  const [type, quality] = e.target.value.split(':') as [Pick['type'], string]
                  // a scale is the key's own, so the key's chips always say where it sits
                  set({ type, quality, inversion: 0, ...(type === 'scale' && { root: key.tonic }) })
                }}
              >
                {LIBRARY.map((g) => (
                  <optgroup key={g.group} label={g.group}>
                    {g.qualities.map((q) => (
                      <option key={q} value={`${g.type}:${q}`}>
                        {word(g.type, q)}
                        {g.group === 'Triads' && ' triad'}
                      </option>
                    ))}
                    {/* a groove's 9th or a key's half-diminished 7th: listed while it's shown */}
                    {g.type === pick.type && g.group !== 'Triads' && !listed && (
                      <option value={`${pick.type}:${pick.quality}`}>
                        {word(pick.type, pick.quality)}
                      </option>
                    )}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
        </div>
        {pick.type === 'chord' && (
          <div className="learn-key">
            <div
              className="chips"
              role="radiogroup"
              aria-labelledby="learn-key-name"
              // digits pick by degree; arrows walk them natively
              onKeyDown={(e) => {
                if (e.ctrlKey || e.metaKey || e.altKey) return // Ctrl+1 and Alt+1 are the browser's
                const n = Number(e.key)
                const radio = n >= 1 ? e.currentTarget.querySelectorAll('input')[n - 1] : undefined
                if (!radio) return
                radio.focus()
                radio.click()
              }}
            >
              {/* inline, so a 7th's wider row wraps once, not under its own label line */}
              <span className="chips-label" id="learn-key-name">
                In {entry.key.name}
              </span>
              {entry.key.chords.map((c, i) => (
                <label key={c.numeral} className="chip">
                  <input
                    type="radio"
                    name="learn-degree"
                    aria-keyshortcuts={String(i + 1)}
                    checked={entry.key.shown === i}
                    onChange={() => show(c.pick)}
                  />
                  {c.numeral} <span className="learn-symbol">{c.symbol}</span>
                </label>
              ))}
            </div>
            {/* P8-T3: a second line, each the V7 of one of the chords above; the why shows with it.
                Under the triads only: the key's 7ths take this line's room (library.ts) */}
            {entry.key.secondary.length > 0 && (
              <div
                className="chips learn-secondary"
                role="radiogroup"
                aria-labelledby="learn-secondary-name"
              >
                <span className="chips-label" id="learn-secondary-name">
                  Their own V7s
                </span>
                {entry.key.secondary.map((c, i) => (
                  <label key={c.numeral} className="chip">
                    <input
                      type="radio"
                      name="learn-secondary"
                      checked={entry.key.second === i}
                      onChange={() => show(c.pick)}
                    />
                    {c.numeral} <span className="learn-symbol">{c.symbol}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="learn-key learn-groove">
          {/* the groove itself, here too (P3-T14): Jam's own, so both views show the same one */}
          <label className="field">
            This groove
            <select
              value={grooveId}
              disabled={grooveLocked}
              onChange={(e) => {
                groove.setGroove(e.target.value)
                e.currentTarget.blur() // as Jam's: a focused select would take the computer keys
              }}
            >
              {GROOVES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
              <option value={CHART_ID}>Your chart</option>
            </select>
          </label>
          {/* the key beside the picker, so a groove's four chords fit one line under it; outside
              the label, so the select's name stays "This groove" */}
          <span className="chips-label">in {grooveRow.name}</span>
          {/* shortcut: P8-T7's taste round; remove once the user picks a layout */}
          {showVoicings && (
            <label className="field">
              Compare layout
              <select
                value={layout}
                onChange={(e) => {
                  setLayout(e.target.value as CompareLayout)
                  e.currentTarget.blur() // a focused select would take the computer keys
                }}
              >
                {Object.entries(COMPARE_LAYOUTS).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* shows its chord without moving Learn's key, so G7 over D minor can be seen */}
          <div className="chips" role="radiogroup" aria-label={`This groove, in ${grooveRow.name}`}>
            {grooveRow.chords.map((c) => (
              <label key={c.numeral} className="chip">
                <input
                  type="radio"
                  name="learn-groove"
                  checked={
                    pick.type === 'chord' &&
                    pick.quality === c.pick.quality &&
                    idRoot(pick.root) === idRoot(c.pick.root)
                  }
                  onChange={() => show(c.pick)}
                />
                {c.numeral} <span className="learn-symbol">{c.symbol}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="learn-shown">
        <p className="learn-title" data-testid="learn-title">
          {entry.title}
        </p>
        {entry.inversions > 0 && (
          <div className="chips">
            {/* the radios their own group, so Jazz shapes after them isn't one of them */}
            <span
              className="learn-progs-group"
              role="radiogroup"
              aria-labelledby="learn-inversion-label"
            >
              <span className="chips-label" id="learn-inversion-label">
                Inversion
              </span>
              {INVERSIONS.slice(0, entry.inversions).map((label, i) => (
                <label key={label} className="chip">
                  <input
                    type="radio"
                    name="learn-inversion"
                    checked={pick.inversion === i}
                    onChange={() => set({ inversion: i })}
                  />
                  {label}
                </label>
              ))}
            </span>
            {/* at the row's end, where a 7th's four inversions leave room (P10-T5) */}
            {showVoicings && voicings.length > 0 && shapes.length > 0 && (
              <label className="chip learn-jazz">
                <input type="checkbox" checked={jazz} onChange={() => setJazz(!jazz)} />
                Jazz shapes
              </label>
            )}
          </div>
        )}
        {/* the list takes the notes' place too: the keys still mark them, names and degrees, and a
            7th's title in 3rd inversion takes two lines (P8-T6) */}
        {showVoicings ? (
          <LearnVoicings items={compared} layout={layout} />
        ) : !showList ? (
          <>
            {/* P11-T4: the production effect, each name said aloud as it's played, the list its
                names; a scale's eight wrap under it, where a chord's inversion row would be */}
            <div className="learn-tones-row" data-testid="learn-say">
              <span>Say each name as you press it:</span>
              <ul className="learn-tones" aria-label="Notes, low to high">
                {entry.tones.map((t, i) => (
                  <li key={i} data-note={t.note}>
                    <strong>{t.name}</strong>{' '}
                    {/* in its tag's colour, so the list is the keys' colour key */}
                    <span data-degree={t.tag}>{t.degree}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="learn-explain" data-testid="learn-explain">
              {entry.explain}
            </p>
          </>
        ) : progs.length ? (
          <div className="chips learn-progs">
            <span className="chips-label" id="learn-progs-label">
              {/* says a chip plays (P8-T8's backlog), where Used in didn't */}
              Hear it in
            </span>
            {/* what IV/5 in a title means, beside the titles, outside the radios (checklist 10) */}
            {slash && <HelpTip about="the slash" text={slash} />}
            {/* the radios their own group, so Comp it after them isn't one of them */}
            <span
              className="learn-progs-group"
              role="radiogroup"
              aria-labelledby="learn-progs-label"
            >
              {progs.map((g) => (
                <label key={g.id} className="chip">
                  <input
                    type="radio"
                    name="learn-prog"
                    checked={picked === g}
                    onChange={() => setChosen(g.id)}
                    onClick={() => play(g)} // a click on the chosen one plays it again
                  />
                  {g.title}
                </label>
              ))}
            </span>
            {picked && (
              <button
                type="button"
                aria-label={`Comp ${picked.title} in ${entry.key.name}`}
                disabled={grooveLocked}
                onClick={() => comp(picked)}
              >
                Comp it
              </button>
            )}
          </div>
        ) : (
          <p className="learn-explain">
            No progression in the library uses it in {entry.key.name}.
          </p>
        )}
        <div className="actions">
          <button
            type="button"
            onClick={() => {
              playing.current = [] // the shown chord, marked as it is
              if (hearing) library.stop()
              else library.hear(entry.hear)
            }}
          >
            {hearing ? 'Stop' : 'Hear it'}
          </button>
          <button
            type="button"
            aria-label={`Drill this ${pick.type}`}
            onClick={() => {
              drills.start(drillOf(entry.item, { bpm: SCALE_BPM }))
              location.hash = '#/practice'
            }}
          >
            Drill this
          </button>
          {/* each opens its panel, and while it's open reads How it's built, the way back, in its
              place (P8-T8's backlog: a pressed toggle didn't say so; a third button didn't fit) */}
          {pick.type === 'chord' && (showList || progs.length > 0) && (
            <button type="button" onClick={() => setPanel(showList ? null : 'progs')}>
              {showList
                ? 'How it’s built'
                : `In ${progs.length} progression${progs.length === 1 ? '' : 's'}`}
            </button>
          )}
          {compared.length > 0 && (
            <button type="button" onClick={() => setPanel(showVoicings ? null : 'voicings')}>
              {showVoicings ? 'How it’s built' : 'Voicings'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

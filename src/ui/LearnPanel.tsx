import { useEffect, useMemo, useRef, useState } from 'react'
import { createHeldNotes } from '../analysis/recognize.ts'
import { inputBus } from '../input/bus.ts'
import { CHART_ID } from '../grooves/chart.ts'
import { GROOVES, grooveFor } from '../grooves/library.ts'
import type { Progression } from '../music/progressions.ts'
import { keyName, pretty } from '../music/spelling.ts'
import { VOICING } from '../music/voicing.ts'
import { drillOf, qualityWord, SCALE_BPM } from '../practice/drills.ts'
import {
  grooveRow,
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
import { grooveOf, useGrooveStore } from '../state/groove.ts'
import { library, sound, useLibraryStore, type GrooveIn } from '../state/library.ts'
import { useTakesStore } from '../state/takes.ts'
import { today } from '../state/today.ts'
import { HelpTip } from './HelpTip.tsx'
import { LearnVoicings } from './LearnVoicings.tsx'

// shortcut: a 9th shows four inversion chips, add a 4th label when 9th inversions are drilled
const INVERSIONS = ['Root', '1st', '2nd', '3rd']
const MODES = ['major', 'minor'] as const
const word = (type: Pick['type'], q: string) => {
  const w = qualityWord(type, q)!
  return w[0]!.toUpperCase() + w.slice(1)
}
const same = (a: Pick, b: Pick) =>
  a.type === b.type && a.quality === b.quality && idRoot(a.root) === idRoot(b.root)
const own = (id: string): GrooveIn => ({ id, tonic: grooveOf(id).key.tonic })
const valueOf = (g: GrooveIn) => `${g.id} ${g.tonic}`

/**
 * The chord and scale library (P2-T10). It opens on the groove being practised (P13-T12): its
 * chords and its solo scale, the first of them shown on the pinned keyboard (names over degrees)
 * with how it's built, to hear and to drill. One button unfolds the rest: every key and quality,
 * each inversion, a key's chords and their V7s, voicings, progressions and the other grooves. The
 * key and the groove are Learn's own (P2-T20): nothing picked here changes another view. Renders on
 * a pick, never per note.
 */
export function LearnPanel() {
  const stored = useLibraryStore((s) => s.key)
  const all = useLibraryStore((s) => s.open)
  const jamId = useGrooveStore((s) => s.grooveId)
  const jamTonic = useGrooveStore((s) => s.tonic)
  const practised = useLibraryStore((s) => s.practised)
  const grooveId = useLibraryStore((s) => (s.groove ?? s.practised)?.id) ?? jamId
  const itsTonic = useLibraryStore((s) => (s.groove ?? s.practised)?.tonic) ?? jamTonic
  // a chart is only ever in its own key: Jam's Key menu rewrites its chords for the new one
  const grooveTonic = grooveId === CHART_ID ? grooveOf(CHART_ID).key.tonic : itsTonic
  const at = valueOf({ id: grooveId, tonic: grooveTonic })
  // a pick with no key of its own is in the groove's, so it goes with the groove
  const storedPick = useLibraryStore((s) => (s.key || s.over === at ? s.pick : null))
  const { name: grooveName, key: grooveKey } = grooveOf(grooveId)
  useEffect(() => {
    today
      .groove()
      .then((practised) => useLibraryStore.setState({ practised }))
      .catch(() => undefined) // a chunk gone after a deploy: the last one known stays
  }, [])
  // Comp it waits for a take, a replay or a run, which keep their groove
  const takeLock = useTakesStore((s) => s.recording || s.replaying !== null)
  const grooveLocked = useCompRunStore((s) => s.running) || takeLock
  // the groove's own chords and solo scale, beside Learn's key (P3-T9)
  const row = useMemo(() => {
    const g = grooveOf(grooveId)
    const rns = g.progression.map((p) => p.rn)
    return grooveRow({ tonic: grooveTonic, mode: g.key.mode }, rns, g.soloScale)
  }, [grooveId, grooveTonic])
  // every groove in its own key, and as transposed in Jam or by Today
  const moved = [
    { id: jamId, tonic: jamTonic },
    { id: grooveId, tonic: grooveTonic },
    ...(practised ? [practised] : []),
  ].filter((g) => g.id !== CHART_ID)
  const listedGrooves = [...GROOVES.map((g) => own(g.id)), own(CHART_ID), ...moved]
  const grooves = [...new Map(listedGrooves.map((g) => [valueOf(g), g])).values()]
  // the groove's key until one is picked here
  const key = useMemo(
    () => stored ?? { tonic: ROOTS[grooveTonic]!, mode: grooveKey.mode },
    [stored, grooveTonic, grooveKey.mode],
  )
  const pick = storedPick ?? row.chords[0]?.pick ?? row.scale.pick
  const ofGroove = [...row.chords.map((c) => c.pick), row.scale.pick].some((p) => same(p, pick))
  const show = (p: Pick, k = stored) => useLibraryStore.setState({ key: k, pick: p, over: at })
  const { split, splitNote } = useAudioStore((s) => s.layout)
  const entry = useMemo(() => {
    const e = libraryEntry(pick, key, all)
    // up by octaves above the split, so the main sound plays it and the bass zone stays clear
    // shortcut: a split above about C6 lifts a scale's top past the keyboard; clamp if anyone does that
    const lift = split ? 12 * Math.max(0, Math.ceil((splitNote - e.tones[0]!.note) / 12)) : 0
    return {
      ...e,
      tones: e.tones.map((t) => ({ ...t, note: t.note + lift })),
      hear: e.hear.map((x) => ('note' in x ? { ...x, note: x.note + lift } : x)),
    }
  }, [pick, key, all, split, splitNote])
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
  const showList = all && panel === 'progs' && pick.type === 'chord'
  const showVoicings = all && panel === 'voicings' && compared.length > 0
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

  // folding goes back to the groove: its chord or scale shown, else its first chord
  const fold = () => {
    setPanel(null)
    useLibraryStore.setState(
      all
        ? { open: false, key: null, pick: ofGroove ? { ...pick, inversion: 0 } : null, over: at }
        : { open: true },
    )
  }

  useEffect(() => {
    library.stop()
    useLibraryStore.setState({
      spell: key,
      marks: new Map(
        entry.tones.map((t) => [t.note, { label: `${t.name}\n${t.degree}`, degree: t.tag }]),
      ),
    })
  }, [entry, key])
  useEffect(
    () => () => {
      library.stop()
      useLibraryStore.setState({ marks: null, spell: null })
    },
    [],
  )

  return (
    <section
      className="card learn"
      aria-labelledby="learn-tab"
      data-testid="learn"
      data-all={all || undefined}
    >
      {/* One card in the view: the top bar's view tab names it (P2-T24). */}
      <h2 className="visually-hidden" id="learn-tab">
        Learn
      </h2>
      <div className="learn-pick">
        <div className="learn-groove">
          {all ? (
            <div className="learn-row">
              <label className="field">
                This groove
                <select
                  value={at}
                  onChange={(e) => {
                    const [id, tonic] = e.target.value.split(' ')
                    // its first chord shows, unless a key was picked here
                    useLibraryStore.setState({ groove: { id: id!, tonic: Number(tonic) } })
                    e.currentTarget.blur() // as Jam's: a focused select would take the computer keys
                  }}
                >
                  {grooves.map((g) => {
                    const { name, key } = grooveOf(g.id)
                    const other = g.tonic !== key.tonic
                    return (
                      <option key={valueOf(g)} value={valueOf(g)}>
                        {g.id === CHART_ID ? 'Your chart' : name}
                        {other && ` in ${keyName({ tonic: g.tonic, mode: key.mode })} ${key.mode}`}
                      </option>
                    )
                  })}
                </select>
              </label>
              {/* outside the label, so the select's name stays "This groove" */}
              <span className="chips-label">in {row.name}</span>
            </div>
          ) : (
            <p className="learn-groove-name" data-testid="learn-groove">
              {grooveId === CHART_ID ? 'Your chart' : grooveName} in {row.name}
            </p>
          )}
          <div className="chips" role="radiogroup" aria-label={`This groove, in ${row.name}`}>
            {/* a chord shows without moving Learn's key, so G7 over C minor can be seen */}
            {row.chords.map((c) => (
              <label key={c.numeral} className="chip">
                <input
                  type="radio"
                  name="learn-groove"
                  checked={same(c.pick, pick)}
                  onChange={() => show(c.pick)}
                />
                {c.numeral} <span className="learn-symbol">{c.symbol}</span>
              </label>
            ))}
            {/* a scale is the key's own, so Learn's key goes back to the groove's */}
            <label className="chip">
              <input
                type="radio"
                name="learn-groove"
                checked={same(row.scale.pick, pick)}
                onChange={() => show(row.scale.pick, null)}
              />
              {row.scale.name}
            </label>
          </div>
          <button type="button" className="learn-fold" onClick={fold}>
            {all ? 'Just this groove' : 'All keys and voicings'}
          </button>
        </div>
        {all && (
          <>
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
                      set({
                        type,
                        quality,
                        inversion: 0,
                        ...(type === 'scale' && { root: key.tonic }),
                      })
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
                    const radio =
                      n >= 1 ? e.currentTarget.querySelectorAll('input')[n - 1] : undefined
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
                Under the key's 7ths too (P13-T12), so they're there from the groove's first chord */}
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
          </>
        )}
      </div>
      <div className="learn-shown">
        <p className="learn-title" data-testid="learn-title">
          {entry.title}
        </p>
        {all && entry.inversions > 0 && (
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
          <LearnVoicings items={compared} />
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
          {all && pick.type === 'chord' && (showList || progs.length > 0) && (
            <button type="button" onClick={() => setPanel(showList ? null : 'progs')}>
              {showList
                ? 'How it’s built'
                : `In ${progs.length} progression${progs.length === 1 ? '' : 's'}`}
            </button>
          )}
          {all && compared.length > 0 && (
            <button type="button" onClick={() => setPanel(showVoicings ? null : 'voicings')}>
              {showVoicings ? 'How it’s built' : 'Voicings'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

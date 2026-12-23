// The curriculum graph (P2-T5). Pure data plus two small functions: the graph says which items
// exist and what must be stable before they unlock; `unlockNext` says which to unlock now: the
// white keys, one groove's set at a time (P13-T2), then stage by stage in all 12 keys (P2-T40,
// P2-T41: note names, scales, triads, chords in a key, 7ths, chord variations; P3-T3, P3-T4:
// voicings, progressions).
// Item IDs follow docs/learning-design.md. The session builder (P2-T6) calls `unlockNext`, and
// the progress view (P2-T7) reads `CURRICULUM` and `unitProgress`.

import { Note } from 'tonal'
import { PROG_KEYS, PROGRESSIONS, progItemsOf } from '../music/progressions.ts'
import { isItemId, type Item } from './items.ts'

export type TrackId =
  | 'geography'
  | 'scales'
  | 'triads'
  | 'sevenths'
  | 'chordsInKey'
  | 'voicings'
  | 'progressions'
  /** P10-T5: shells and rootless A and B, a heatmap of their own after the voicings */
  | 'jazz'
  | 'ear'

/**
 * The ear track (P4-T4) runs beside the stages, not in one: the user wants ear items in every
 * session, so no stage waits for it and it waits for no stage, only for its own prerequisites.
 */
const beside = (unit: Unit) => unit.track === 'ear'

export interface Unit {
  id: string
  track: TrackId
  title: string
  /** Item IDs in the order they unlock. */
  items: readonly string[]
  /** Units that must be stable first (see UNLOCK); none for a track's start. */
  after: readonly string[]
  /** The stage it opens in when not its track's (P2-T41: inversions, sus and dim after the 7ths). */
  stage?: StageId
  /** The share of each prerequisite's items that must be stable, when not UNLOCK.share. */
  share?: number
  /** P13-T2: the groove (its id) whose set this unit is in. A set's units share one gate (currentSet). */
  set?: string
}

/**
 * When a unit counts as stable, and how many new items one session may unlock.
 * shortcut: starting values picked by feel, not measured; tune them once there is real review
 * data (the progress view shows it).
 */
export const UNLOCK = {
  /** FSRS stability in days (days until recall drops to 90%) for one item to count as stable. */
  stableDays: 7,
  /**
   * The share of a prerequisite unit's items that must be stable: 0.5 is "about six keys" of 12.
   * A stage is stable once all its units are.
   */
  share: 0.5,
  /** New items per session: learning-design.md allows 2 to 4. */
  perSession: 3,
  /**
   * P13-T2, no starving: an item practised this many times, over more than `triesDays` days (so
   * one evening's repeats don't count), no longer holds a groove set back, stable or not. Its
   * reviews go on. The 12-key stages still wait for stable.
   */
  tries: 4,
  triesDays: 2,
}

// ---- The data ----

// Roots with the keys the grooves use (D, E♭, D♭, F) first, so new items pay off in jam mode
// right away (the phase file's open question, recommended order).
const ROOTS = ['D', 'Eb', 'Db', 'F', 'A', 'E', 'G', 'C', 'Bb', 'Ab', 'B', 'F#']
const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const BLACK = ['C#', 'Db', 'D#', 'Eb', 'F#', 'Gb', 'G#', 'Ab', 'A#', 'Bb']
// common keys for chords in key, groove keys first
const RN_KEYS = { major: ['Eb', 'Db', 'C', 'G'], minor: ['D', 'F', 'A', 'E'] }
const RN_NUMERALS = {
  triads: { major: ['ii', 'iii', 'IV', 'V', 'vi'], minor: ['iv', 'v', 'bIII', 'bVI', 'bVII'] },
  sevenths: { major: ['ii7', 'V7', 'IVmaj7'], minor: ['iv7', 'bVImaj7'] },
}

const geo = (notes: string[]) => notes.map((n) => `geo:${n}`)
const chords = (quality: string, variant: string) =>
  ROOTS.map((r) => `chord:${r}:${quality}:${variant}`)
const degrees = (ds: string[]) => ds.map((d) => `ear:degree:${d}`)
const scales = (quality: string) => ROOTS.map((r) => `scale:${r}:${quality}:asc1`)
const rn = (kind: 'triads' | 'sevenths') =>
  (['major', 'minor'] as const).flatMap((mode) =>
    RN_NUMERALS[kind][mode].flatMap((n) => RN_KEYS[mode].map((k) => `rn:${k}:${mode}:${n}`)),
  )

const u = (
  id: string,
  track: TrackId,
  title: string,
  items: string[],
  ...after: string[]
): Unit => ({ id, track, title, items, after })
/** A triads unit that opens after the 7th chords (P2-T41): basic chords, functions, then these. */
const variation = (unit: Unit): Unit => ({ ...unit, stage: 'variations' })
/** A unit in another track that opens with the voicings (P3-T3: the 7ths' 2nd inversions). */
const voicing = (unit: Unit): Unit => ({ ...unit, stage: 'voicings' })
/** P10-T5: a unit in the jazz stage, after the progressions (so it holds none back). */
const jazz = (unit: Unit): Unit => ({ ...unit, stage: 'jazz' })
/** The curriculum's root spelling a number of semitones above a key in PROG_KEYS. */
const rootAbove = (key: string, semis: number) =>
  ROOTS.find((r) => Note.chroma(r) === (Note.chroma(key)! + semis) % 12)!
/**
 * P10-T5: each key's ii, V and I (or i) together, in the order the progressions' keys open (the
 * grooves' keys first), as `<quality>:<variant>` at 2, 7 and 0 semitones above the tonic.
 */
const iiVI = (...chords: [ii: string, v: string, i?: string][]) =>
  PROG_KEYS.flatMap((k) =>
    chords.flatMap(([ii, v, i]) => [
      `chord:${rootAbove(k, 2)}:${ii}`,
      `chord:${rootAbove(k, 7)}:${v}`,
      ...(i ? [`chord:${rootAbove(k, 0)}:${i}`] : []),
    ]),
  )

/** P10-T5: the units a jazz-shape progression waits for, by shape and mode. */
const SHAPE_UNITS = {
  shell: { major: ['jazz-shells'], minor: ['jazz-shells-minor'] },
  rootless: { major: ['jazz-rootless-b'], minor: ['jazz-rootless-minor'] },
}

/** A unit in a groove's set. It waits for the white keys only: a 12-key unit would hold it back. */
const inSet =
  (set: string) =>
  (id: string, track: TrackId, title: string, items: string[]): Unit => ({
    ...u(id, track, title, items, 'geo-white'),
    set,
  })
const vamp = inSet('electro-funk-vamp')
const soul = inSet('soul-groove')

/** P13-T2: one groove's scale and chords, then the next's, each in the order it opens. */
const GROOVE_SETS: readonly Unit[] = [
  // D minor, i7–IV7
  vamp('vamp-minpent', 'scales', 'D minor pentatonic', ['scale:D:minPent:asc1']),
  vamp('vamp-triads', 'triads', 'D minor and G major', ['chord:D:min:root', 'chord:G:maj:root']),
  vamp('vamp-sevenths', 'sevenths', 'Dm7 and G7', ['chord:D:m7:any', 'chord:G:7:any']),
  vamp('vamp-blues', 'scales', 'D blues scale', ['scale:D:blues:asc1']),
  vamp('vamp-guides', 'voicings', 'Guide tones of Dm7 and G7', [
    'chord:D:m7:guide',
    'chord:G:7:guide',
  ]),
  vamp('vamp-dorian', 'scales', 'D Dorian', ['scale:D:dorian:asc1']),
  // E♭ major, Imaj7–vi7–ii7–V7
  soul('soul-majpent', 'scales', 'E♭ major pentatonic', ['scale:Eb:majPent:asc1']),
  soul('soul-triads', 'triads', 'E♭ major, C minor, F minor and B♭ major', [
    'chord:Eb:maj:root',
    'chord:C:min:root',
    'chord:F:min:root',
    'chord:Bb:maj:root',
  ]),
  soul('soul-sevenths', 'sevenths', 'E♭maj7, Cm7, Fm7 and B♭7', [
    'chord:Eb:maj7:any',
    'chord:C:m7:any',
    'chord:F:m7:any',
    'chord:Bb:7:any',
  ]),
  soul('soul-major', 'scales', 'E♭ major scale', ['scale:Eb:major:asc1']),
]
const inSets = new Set(GROOVE_SETS.flatMap((x) => x.items))

// shortcut: scales are the ascending-octave item only; add desc1 and updown1 units once those
// feel worth drilling separately.
const ALL_KEYS: readonly Unit[] = [
  u('geo-white', 'geography', 'White keys', geo(WHITE)),
  u('geo-black', 'geography', 'Black keys, sharp and flat names', geo(BLACK), 'geo-white'),

  // the scales the keys are named for open first in the scales stage, major and minor side by side
  u(
    'major-minor',
    'scales',
    'Major and natural minor scales',
    ROOTS.flatMap((r) => [`scale:${r}:major:asc1`, `scale:${r}:minor:asc1`]),
    'geo-white',
  ),

  u('minpent-all', 'scales', 'Minor pentatonic', scales('minPent'), 'geo-white'),
  u('blues', 'scales', 'Blues scale', scales('blues'), 'minpent-all'),
  u('dorian', 'scales', 'Dorian', scales('dorian'), 'minpent-all'),
  u('majpent', 'scales', 'Major pentatonic', scales('majPent'), 'minpent-all'),
  u('mixolydian', 'scales', 'Mixolydian', scales('mixolydian'), 'majpent', 'dorian'),

  u('triads-min', 'triads', 'Minor triads in all 12 keys', chords('min', 'root'), 'geo-white'),
  u('triads-maj', 'triads', 'Major triads in all 12 keys', chords('maj', 'root'), 'geo-white'),
  // the variations stay in the triads track (Learn and the heatmap group them there) but open in
  // the last stage; no Roman numeral here needs one (no vii° or ii°)
  // P4-T17: first, the same root as major then minor, so the one key between them is what's drilled
  variation(
    u(
      'triads-contrast',
      'triads',
      'Major to minor, one key',
      chords('min', 'contrast'),
      'triads-min',
      'triads-maj',
    ),
  ),
  variation(
    u(
      'triads-dim',
      'triads',
      'Diminished triads',
      chords('dim', 'root'),
      'triads-min',
      'triads-maj',
    ),
  ),
  variation(
    u(
      'triads-sus',
      'triads',
      'Sus2 and sus4',
      [...chords('sus2', 'root'), ...chords('sus4', 'root')],
      'triads-min',
      'triads-maj',
    ),
  ),
  // P4-T17: inversions wait until major and minor are stable in all 12 keys, not about half.
  // shortcut: one lapsed key holds every new inversion back; lower the share if that stalls them.
  {
    ...variation(
      u(
        'triads-inv1',
        'triads',
        'First inversions',
        [...chords('maj', 'inv1'), ...chords('min', 'inv1')],
        'triads-min',
        'triads-maj',
        'vamp-triads', // the six the groove sets hold, so it's still all 12 keys (P13-T2)
        'soul-triads',
      ),
    ),
    share: 1,
  },
  // shortcut: needs only inv1 half stable, so data from before P4-T17 (inv1 already well along) can
  // open these while a triad key is shaky; add the triads at share 1 if the logs show that.
  variation(
    u(
      'triads-inv2',
      'triads',
      'Second inversions',
      [...chords('maj', 'inv2'), ...chords('min', 'inv2')],
      'triads-inv1',
    ),
  ),

  u('m7', 'sevenths', 'Minor 7th chords', chords('m7', 'any'), 'triads-min'),
  u('dom7', 'sevenths', 'Dominant 7th chords', chords('7', 'any'), 'triads-maj', 'm7'),
  u('maj7', 'sevenths', 'Major 7th chords', chords('maj7', 'any'), 'triads-maj', 'm7'),

  u(
    'rn-triads',
    'chordsInKey',
    'Diatonic triads by Roman numeral',
    rn('triads'),
    'triads-min',
    'triads-maj',
  ),
  u(
    'rn-sevenths',
    'chordsInKey',
    'Diatonic 7ths by Roman numeral',
    rn('sevenths'),
    'rn-triads',
    'm7',
    'dom7',
    'maj7',
  ),

  // P3-T3: soul voicings, in their own stage after the variations. 2nd inversions of the 7ths
  // only: from root position, a root moving up a 4th (the two-chord progressions, ii–V–I) lands
  // smoothest on the 2nd inversion and back.
  // shortcut: no 1st or 3rd inversion units, which the turnaround and the descent move to from
  // root position (I–vi, iii–ii); add them if P3-T11's runs show big leaps there.
  u('guide-m7', 'voicings', 'Guide tones of minor 7ths', chords('m7', 'guide'), 'm7'),
  u('guide-dom7', 'voicings', 'Guide tones of dominant 7ths', chords('7', 'guide'), 'dom7'),
  u('guide-maj7', 'voicings', 'Guide tones of major 7ths', chords('maj7', 'guide'), 'maj7'),
  voicing(
    u(
      'sevenths-inv2',
      'sevenths',
      '7th chords in 2nd inversion',
      [...chords('m7', 'inv2'), ...chords('7', 'inv2'), ...chords('maj7', 'inv2')],
      'm7',
      'dom7',
      'maj7',
      'triads-inv1', // P4-T17: no inversion before major and minor are sure in all 12 keys
    ),
  ),
  u('m9', 'voicings', 'Rootless minor 9ths', chords('m9', 'rootless'), 'guide-m7'),
  u('dom9', 'voicings', 'Rootless dominant 9ths', chords('9', 'rootless'), 'guide-dom7'),
  u('maj9', 'voicings', 'Rootless major 9ths', chords('maj9', 'rootless'), 'guide-maj7'),
  u('sus7', 'voicings', '7sus4 chords', chords('7sus4', 'any'), 'dom7', 'triads-sus'),
  // P8-T4: a major triad over the note 2 keys above its root (F/G), each key's IV first in the order the
  // progressions' keys open, so a key's ii–IV/5–I run finds its own one open
  u(
    'slash-over2',
    'voicings',
    'Major triads over the note 2 keys above the root: F/G',
    PROG_KEYS.map(
      (k) => `chord:${ROOTS.find((r) => Note.chroma(r) === (Note.chroma(k)! + 5) % 12)!}:maj:over2`,
    ),
    'triads-maj',
  ),

  // P3-T4: each progression in all 12 keys, the grooves' keys first. They need the Roman-numeral
  // 7ths, so they open in the last stage; a comping run (P3-T11) is what plays them.
  // P8-T3: one with a diminished 7th (°7) waits for the diminished triads too, which name the °.
  // P8-T4: one over a bass (IV/5) waits for the triads over a bass, which name the slash.
  // shortcut: Learn has no diminished 7th entry, so only the run's ghosted keys show its notes; add a
  // dim7 entry to Learn if the °7 needs its own explanation.
  // P10-T5: one in a jazz shape waits for that shape's units, in the jazz stage.
  ...PROGRESSIONS.map((p) =>
    (p.voicing ? jazz : (x: Unit) => x)(
      u(
        `prog-${p.id}`,
        'progressions',
        p.title,
        progItemsOf(p),
        'rn-sevenths',
        ...(p.numerals.some((n) => n.includes('°')) ? ['triads-dim'] : []),
        // P8-T4: one over a bass (IV/5) waits for the triads over a bass
        ...(p.numerals.some((n) => /\/\d$/.test(n)) ? ['slash-over2'] : []),
        ...(p.voicing ? SHAPE_UNITS[p.voicing][p.mode] : []),
      ),
    ),
  ),

  // P10-T5: jazz voicings for the ii–V–I, after the guide tones and rootless 9ths they build on.
  // Listed after the shaped runs above, so a shape's Comp run opens as soon as the shape is half
  // known, before the next shape's units.
  // A key's minor i is another key's ii (m7, m9), so the minor units add only the iiø7 and V7♭9.
  jazz(
    u(
      'jazz-shells',
      'jazz',
      'Shells for the ii–V–I',
      iiVI(['m7:shell', '7:shell', 'maj7:shell']),
      'guide-m7',
      'guide-dom7',
      'guide-maj7',
      'slash-over2',
    ),
  ),
  jazz(
    u(
      'jazz-shells-minor',
      'jazz',
      'Half-diminished shells for the minor ii–V–i',
      iiVI(['m7b5:shell', '7:shell']).filter((id) => id.includes(':m7b5:')),
      'jazz-shells',
      'triads-dim',
    ),
  ),
  // A–B–A then B–A–B: each chord's 7th falls to the next one's 3rd, so the shapes alternate
  jazz(
    u(
      'jazz-rootless-a',
      'jazz',
      'Rootless ii–V–I from A',
      iiVI(['m9:rootA', '9:rootB', 'maj9:rootA']),
      'm9',
      'dom9',
      'maj9',
      'jazz-shells',
    ),
  ),
  jazz(
    u(
      'jazz-rootless-b',
      'jazz',
      'Rootless ii–V–I from B',
      iiVI(['m9:rootB', '9:rootA', 'maj9:rootB']),
      'jazz-rootless-a',
    ),
  ),
  jazz(
    u(
      'jazz-rootless-minor',
      'jazz',
      'Rootless minor ii–V–i',
      iiVI(['m7b5:rootA', '7b9:rootB'], ['m7b5:rootB', '7b9:rootA']),
      'jazz-rootless-b',
      'jazz-shells-minor',
    ),
  ),

  // P4-T4: scale degrees by ear, beside the stages. Like every track, it waits for the white keys
  // (an answer is played); home and the tonic triad first, then the rest of the major scale, then
  // the soul and blues notes, then the last two. P4-T3: a phrase played back from each of the
  // first three units' notes (call and response): 1 3 5 straight after those three open (its
  // length adapts, so it needn't wait for them), the others once their unit is stable.
  u('ear-home', 'ear', 'Hear 1, 5 and 3', degrees(['1', '5', '3']), 'geo-white'),
  u('phrase-home', 'ear', 'Play back 1, 3 and 5', ['ear:phrase:home'], 'geo-white'),
  // P4-T6: chord quality, answered with any root, so one known major and minor shape will do
  u('chord-majmin', 'ear', 'Hear major and minor', ['ear:chord:maj', 'ear:chord:min'], 'geo-white'),
  u(
    'chord-sevenths',
    'ear',
    'Hear the 7ths',
    ['ear:chord:7', 'ear:chord:m7', 'ear:chord:maj7'],
    'chord-majmin',
  ),
  // P4-T5: find home in a groove, minor first (the funk vamps), after the items above
  u('ear-key', 'ear', 'Find home in a groove', ['ear:key:minor', 'ear:key:major'], 'geo-white'),
  u('ear-major', 'ear', 'Hear 2, 4, 6 and 7', degrees(['2', '4', '6', '7']), 'ear-home'),
  u('phrase-major', 'ear', 'Play back major phrases', ['ear:phrase:major'], 'ear-major'),
  u('ear-blue', 'ear', 'Hear ♭3, ♭7 and ♭5', degrees(['b3', 'b7', 'b5']), 'ear-major'),
  u('phrase-blue', 'ear', 'Play back soul phrases', ['ear:phrase:blue'], 'ear-blue'),
  u('ear-chromatic', 'ear', 'Hear ♭2 and ♭6', degrees(['b2', 'b6']), 'ear-blue'),
]

/**
 * Every unit. An item sits in one unit only, so the 12-key units leave out what the groove sets
 * hold. The sets open first but are listed last, which keeps Learn's and Progress's order.
 */
export const CURRICULUM: readonly Unit[] = [
  ...ALL_KEYS.map((x) => ({ ...x, items: x.items.filter((id) => !inSets.has(id)) })),
  ...GROOVE_SETS,
]

// ---- Validation ----

/** Everything wrong with a graph: duplicate IDs, a bad item ID, a missing prerequisite, a cycle. */
export function validateCurriculum(units: readonly Unit[] = CURRICULUM): string[] {
  const errors: string[] = []
  const byId = new Map<string, Unit>()
  const owner = new Map<string, string>()
  for (const unit of units) {
    if (byId.has(unit.id)) errors.push(`duplicate unit ${unit.id}`)
    byId.set(unit.id, unit)
    if (unit.items.length === 0) errors.push(`${unit.id}: no items`)
    for (const item of unit.items) {
      if (!isItemId(item)) errors.push(`${unit.id}: bad item ID ${item}`)
      const other = owner.get(item)
      if (other) errors.push(`${item} is in both ${other} and ${unit.id}`)
      owner.set(item, unit.id)
    }
  }
  for (const unit of units)
    for (const p of unit.after)
      if (!byId.has(p)) errors.push(`${unit.id}: unknown prerequisite ${p}`)

  // depth-first, 0 = unseen, 1 = on the current path, 2 = done
  const state = new Map<string, 1 | 2>()
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return
    if (state.get(id) === 1) {
      errors.push(`cycle: ${[...path.slice(path.indexOf(id)), id].join(' → ')}`)
      return
    }
    state.set(id, 1)
    for (const p of byId.get(id)?.after ?? []) if (byId.has(p)) visit(p, [...path, id])
    state.set(id, 2)
  }
  for (const unit of units) visit(unit.id, [])
  return errors
}

// ---- Unlocking ----

type Progress = Pick<Item, 'id' | 'card' | 'unlocked'>

const isStable = (i: Progress) => i.card.stability >= UNLOCK.stableDays
/** What a groove set's gates count (P13-T2): stable, or practised UNLOCK.tries times over days. */
export const isSettled = (i: Progress) =>
  isStable(i) ||
  (i.card.reps >= UNLOCK.tries &&
    Number(i.card.lastReviewAt) - Number(i.unlocked) > UNLOCK.triesDays * 86_400_000)

/** The share of `ids` that are unlocked and `done`. */
function shareOf(
  ids: readonly string[],
  items: readonly Progress[],
  done: (i: Progress) => boolean,
): number {
  const ok = new Set(items.filter((i) => i.unlocked && done(i)).map((i) => i.id))
  return ids.filter((id) => ok.has(id)).length / ids.length
}

/** The share of a unit's items that are unlocked and have reached the stability threshold. */
export const unitProgress = (unit: Unit, items: readonly Progress[]): number =>
  shareOf(unit.items, items, isStable)

/** The groove sets' grooves, in order. */
export const setsOf = (units: readonly Unit[]) => [...new Set(units.flatMap((x) => x.set ?? []))]

/**
 * The groove set being learned (P13-T2), as its groove's id: the first with less than UNLOCK.share
 * of its items settled, its units pooled. Null once every set has passed, when the 12-key stages go on.
 */
export function currentSet(
  items: readonly Progress[],
  units: readonly Unit[] = CURRICULUM,
): string | null {
  const ids = (set: string) => units.filter((x) => x.set === set).flatMap((x) => x.items)
  return setsOf(units).find((s) => shareOf(ids(s), items, isSettled) < UNLOCK.share) ?? null
}

export type StageId = TrackId | 'variations'

/**
 * The stages new items open in (P2-T40, P2-T41, the user's order): note names, the scales (major
 * and minor first), major and minor triads, chords in a key, 7th chords, then the triads'
 * variations (inversions, sus, dim), then the soul voicings (P3-T3), then the progressions (P3-T4).
 * A unit's stage is its own `stage` or its track's, or a later one if a prerequisite sits later
 * (so the Roman-numeral 7ths wait with the 7th chords). A groove set's units open before them all
 * (P13-T2), so their stage isn't read.
 */
export const STAGES: readonly StageId[] = [
  'geography',
  'scales',
  'triads',
  'chordsInKey',
  'sevenths',
  'variations',
  'voicings',
  'progressions',
  'jazz',
]

/** Each unit's stage, as an index into STAGES. Assumes a valid graph (validateCurriculum). */
export function stagesOf(units: readonly Unit[] = CURRICULUM): Map<string, number> {
  const byId = new Map(units.map((x) => [x.id, x]))
  const stage = new Map<string, number>()
  const of = (unit: Unit): number => {
    if (!stage.has(unit.id))
      stage.set(
        unit.id,
        Math.max(
          STAGES.indexOf(unit.stage ?? unit.track),
          ...unit.after.map((p) => of(byId.get(p)!)),
        ),
      )
    return stage.get(unit.id)!
  }
  for (const unit of units) of(unit)
  return stage
}

/** Whether a unit's prerequisites are stable enough for it to open (its share, or UNLOCK.share). */
function readyIn(units: readonly Unit[], items: readonly Progress[]): (unit: Unit) => boolean {
  const byId = new Map(units.map((x) => [x.id, x]))
  return (unit) =>
    unit.after.every(
      (p) =>
        shareOf(byId.get(p)!.items, items, unit.set ? isSettled : isStable) >=
        (unit.share ?? UNLOCK.share),
    )
}

/**
 * The stage new items come from: the first with a unit that isn't stable yet, by the rule a
 * prerequisite uses (UNLOCK.share of its items at UNLOCK.stableDays). STAGES.length once all are.
 * A unit that can't open yet holds no stage (P4-T17: inversions waiting for all 12 keys of major
 * and minor don't hold the voicings back); its unstable prerequisite holds an earlier one anyway.
 * While a groove set is being learned it's the first: only the black keys' names open beside it.
 */
export function currentStage(
  items: readonly Progress[],
  units: readonly Unit[] = CURRICULUM,
): number {
  if (currentSet(items, units)) return 0
  const stage = stagesOf(units)
  const ready = readyIn(units, items)
  const unstable = units.filter(
    (x) => !beside(x) && !x.set && ready(x) && unitProgress(x, items) < UNLOCK.share,
  )
  return Math.min(STAGES.length, ...unstable.map((x) => stage.get(x.id)!))
}

/**
 * The item IDs to unlock now, at most `cap`: the next locked items of units whose prerequisites are
 * stable, the white keys first, then the groove sets up to the current one (P13-T2), then the
 * stages up to the current one, earlier ones first, then in unit and item order.
 * Items already open in a later stage stay open and come back as reviews; nothing new opens there.
 * With `ear`, the ear track's next items instead, in unit order, ready by prerequisites alone.
 * shortcut: throws on an unknown prerequisite and overflows the stack on a cycle; run
 * validateCurriculum on custom graphs.
 */
export function unlockNext(
  items: readonly Progress[],
  cap = UNLOCK.perSession,
  units: readonly Unit[] = CURRICULUM,
  ear = false,
): string[] {
  const open = new Set(items.filter((i) => i.unlocked).map((i) => i.id))
  const ready = readyIn(units, items)
  const stage = stagesOf(units)
  const now = currentStage(items, units)
  const sets = setsOf(units)
  const set = sets.indexOf(currentSet(items, units) ?? sets.at(-1)!)
  // the white keys, the sets in order, then the stages, the black keys' names first
  const at = (x: Unit) =>
    x.set ? sets.indexOf(x.set) - sets.length : x.id === 'geo-white' ? -99 : stage.get(x.id)!
  const opens = (x: Unit) => (x.set ? sets.indexOf(x.set) <= set : stage.get(x.id)! <= now)
  return units
    .filter((x) => beside(x) === ear && (ear || opens(x)) && ready(x))
    .sort((a, b) => at(a) - at(b)) // stable: unit order within a set or stage
    .flatMap((x) => x.items.filter((id) => !open.has(id)))
    .slice(0, cap)
}

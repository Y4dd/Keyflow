// The session builder (P2-T6). Pure: the store (src/state/session.ts) loads the items and recent
// ratings and plays the queue. A core session is the due items, most overdue first, capped and
// interleaved, then the curriculum's new items (unlockNext), as many as the rolling success
// rate allows (learning-design.md, "Session structure" and "Desirable difficulty").

import type { Grade } from 'ts-fsrs'
import type { Groove } from '../grooves/groove.ts'
import { chordOf, pc, type ScaleId } from '../music/harmony.ts'
import { CURRICULUM, UNLOCK, unlockNext } from './curriculum.ts'
import { drillOf, SCALE_BPM, type Drill } from './drills.ts'
import { RATING } from './grading.ts'
import { phraseLength, type Tried } from './ear/phrase.ts'
import type { Item } from './items.ts'

/**
 * shortcut: starting values picked by feel (about 15 s a drill fills 5 minutes); tune them once
 * there is review data. Strict modes aren't raised with the success rate yet, only new items;
 * add them (strict inversion once root positions are stable) with the phase's open question.
 */
export const SESSION = {
  /** Due reviews in one core session, so a week away isn't a 60-drill "5 minutes". */
  dueCap: 20,
  /** The last N attempts the success rate is measured over. */
  window: 20,
  /** Fewer attempts than this count as neither high nor low. */
  minAttempts: 10,
  /** Success rate (not Again) above which a session gets one more new item. */
  high: 0.9,
  /** Success rate below which a session gets the fewest new items. */
  low: 0.7,
  /** New items per session at a low, normal and high rate: learning-design.md allows 2 to 4. */
  newItems: { low: 2, normal: UNLOCK.perSession, high: 4 },
  /** Drills in a Practice more session (P2-T22), about two minutes, since it's on top. */
  extra: 8,
  /** Ear items (P4-T4) a session may hold however few other drills it has. */
  earMin: 2,
  /** New ear items per session, on top of the drills' new items. */
  earNew: 1,
  /** Other drills between a try not played unaided and the item's next try (P11-T2). */
  gap: 2,
  /** Tries an item gets in one session, the first (the rated one) included. */
  tries: 3,
  /**
   * Repeats Today's Core minutes expect for each new item.
   * shortcut: one is a guess; tune it from the logs' repeat rows once days have run.
   */
  newRepeats: 1,
}

/**
 * The ear items a session with `others` other drills may hold: half as many, so about a third of
 * the session (the user's cap, P4-T4), and at least SESSION.earMin on a light day.
 */
export const earCap = (others: number) => Math.max(SESSION.earMin, Math.ceil(others / 2))

/** How many new items this session gets, from the latest ratings (any order). */
export function newItemCap(ratings: readonly Grade[]): number {
  const recent = ratings.slice(-SESSION.window)
  if (recent.length < SESSION.minAttempts) return SESSION.newItems.normal
  const rate = recent.filter((r) => r > 1).length / recent.length
  if (rate > SESSION.high) return SESSION.newItems.high
  if (rate < SESSION.low) return SESSION.newItems.low
  return SESSION.newItems.normal
}

const typeOf = (id: string) => id.split(':')[0]!
const keyOf = (id: string) => id.split(':')[1]!
const isEar = (id: string) => typeOf(id) === 'ear'

/**
 * The IDs reordered so neighbours differ in type (geo, chord, scale, rn) wherever the mix allows,
 * then in key, keeping the given priority within a type. `previous` is the item shown just
 * before, so a session never opens with it unless it is the only one.
 */
export function interleave(ids: readonly string[], previous: string | null = null): string[] {
  const byType = new Map<string, string[]>()
  for (const id of ids) byType.set(typeOf(id), [...(byType.get(typeOf(id)) ?? []), id])
  const out: string[] = []
  let prev = previous
  while (out.length < ids.length) {
    // the fullest type that isn't the last one shown spreads the rest best
    const rank = (type: string, q: string[]) =>
      (prev !== null && typeOf(prev) === type ? ids.length : 0) - q.length
    let q: string[] = []
    let best = Infinity
    for (const [type, left] of byType)
      if (left.length && rank(type, left) < best) [q, best] = [left, rank(type, left)]
    // within it, the first in priority that isn't the last item, in another key if one is left
    const otherKey = q.findIndex(
      (id) => id !== prev && (prev === null || keyOf(id) !== keyOf(prev)),
    )
    const i =
      otherKey >= 0
        ? otherKey
        : Math.max(
            0,
            q.findIndex((id) => id !== prev),
          )
    const id = q.splice(i, 1)[0]!
    out.push(id)
    prev = id
  }
  return out
}

/**
 * The drill for a session item: scales in time, a chord item new to the learner built, and an ear
 * phrase as long as the phrase items' attempts in `phrases` (oldest first) have earned (P4-T3).
 */
function drillFor(
  id: string,
  isNew: boolean,
  phrases: readonly Tried[] = [],
  intro = false,
): Drill | null {
  try {
    const variant = id.split(':')[3]
    return drillOf(id, {
      bpm: SCALE_BPM,
      build: isNew && typeOf(id) === 'chord' && (variant === 'root' || variant === 'any'),
      length: phraseLength(phrases),
      intro,
    })
  } catch {
    return null // a row drills can't play (a lick item, a bad import): skipped
  }
}

/**
 * Today's core session: due reviews first (unlocked items due by `now`, most overdue first, at
 * most SESSION.dueCap), interleaved, then up to newItemCap(ratings) new items, interleaved. Ear
 * items (P4-T4) mix in, due ones first, then SESSION.earNew new, up to earCap of the others. All of
 * it in the time of `places` drills (today.ts's TODAY.core), a new item's repeats included. What's
 * due comes first, so new items wait while reviews fill a short day, and the reviews can't pile up.
 */
export function buildSession(
  items: readonly Item[],
  ratings: readonly Grade[],
  now: Date,
  previous: string | null = null,
  phrases: readonly Tried[] = [],
  places = Infinity,
): Drill[] {
  const open = items
    .filter((i) => i.unlocked && i.card.dueAt <= now && drillFor(i.id, false))
    .sort((a, b) => a.card.dueAt.getTime() - b.card.dueAt.getTime())
    .map((i) => i.id)
  const others = open.filter((id) => !isEar(id)).slice(0, SESSION.dueCap)
  const news = unlockNext(items, newItemCap(ratings)).filter((id) => drillFor(id, true))
  // of a short day too, ear items are about a third
  const cap = earCap(Math.min(others.length + news.length, (places * 2) / 3))
  const all = [...others, ...open.filter(isEar).slice(0, cap)]
  const oldest = open.filter((id) => all.includes(id)).slice(0, places)
  const due = all.filter((id) => oldest.includes(id))
  /** The new items there's time for beside the ones due. */
  const room = Math.floor((places - due.length) / (1 + SESSION.newRepeats))
  const fresh = news.slice(0, room)
  const ears = Math.min(SESSION.earNew, cap - due.filter(isEar).length, room - fresh.length)
  const earNew = unlockNext(items, ears, CURRICULUM, true)
  fresh.push(...earNew.filter((id) => drillFor(id, true)))
  const first = interleave(due, previous)
  // a chord quality never drilled before says what to look and listen for, once (P4-T16)
  const met = new Set(
    items.filter((i) => i.card.reps > 0 && typeOf(i.id) === 'chord').map((i) => i.id.split(':')[2]),
  )
  return [
    ...first.map((id) => drillFor(id, false, phrases)!),
    ...interleave(fresh, first.at(-1) ?? previous).map((id) => {
      const q = typeOf(id) === 'chord' ? id.split(':')[2]! : null
      const intro = q !== null && !met.has(q)
      if (intro) met.add(q)
      return drillFor(id, true, phrases, intro)!
    }),
  ]
}

/**
 * The rest of the session's queue after a try at `drill` (P11-T2; learning-design.md, "Session
 * structure"): a try below Good comes back after SESSION.gap other drills when the item is new
 * today, the try is Again, or it's already a repeat, until a try is Good or Easy (played
 * unaided) or the item has had SESSION.tries. `tries` counts this one; a skip with nothing tried
 * (`rating` null) doesn't come back. With fewer than SESSION.gap left the repeat comes last, so
 * a missed last item comes straight back: reaching the criterion beats the gap.
 */
export function comeBack(
  rest: readonly Drill[],
  drill: Drill,
  rating: Grade | null,
  tries: number,
  isNew: boolean,
): Drill[] {
  if (!comesBack(rating, tries, isNew)) return [...rest]
  // a new chord's repeat drops its first-time intro (P4-T16): built again, it shows the formula
  const again = (typeOf(drill.item) === 'chord' && drillFor(drill.item, isNew)) || drill
  const at = Math.min(SESSION.gap, rest.length)
  return [...rest.slice(0, at), again, ...rest.slice(at)]
}

/** Whether a try rated `rating` brings its item back in the session (comeBack's rule), so a
 *  right answer can say so (P11-T6). */
export const comesBack = (rating: Grade | null, tries: number, isNew: boolean) =>
  rating !== null &&
  rating < RATING.good &&
  tries < SESSION.tries &&
  (isNew || tries > 1 || rating === RATING.again)

/** One try in a session, for its end: right without a hint, right with one, or moved on from. */
export interface Try {
  drill: Drill
  how: 'alone' | 'helped' | 'skipped'
  rating: Grade | null
}

/**
 * The session's end line: each item counted once, by its first (rated) try, then the ones that
 * came back (P11-T2), said plainly: "5 drills: 1 right on your own, 4 skipped. D minor came back
 * twice, the last time played on your own." "On your own" there means a Good or Easy try, the
 * repeat's criterion, so a try after a marked key isn't credited (checklist rule 3).
 */
export function endOf(tries: readonly Try[]): string {
  const first = new Map<string, Try>()
  const after = new Map<string, Try[]>()
  for (const t of tries) {
    if (!first.has(t.drill.item)) first.set(t.drill.item, t)
    else after.set(t.drill.item, [...(after.get(t.drill.item) ?? []), t])
  }
  const count = (how: Try['how']) => [...first.values()].filter((t) => t.how === how).length
  const [alone, helped, skipped] = [count('alone'), count('helped'), count('skipped')]
  const n = first.size
  const parts = [
    alone && `${alone} right on your own`,
    helped && `${helped} with hints`,
    skipped && `${skipped} skipped`,
  ].filter(Boolean)
  const line = `${n} ${n === 1 ? 'drill' : 'drills'}: ${parts.join(', ')}.`
  if (!after.size) return line
  const names = [...after.keys()].map((id) => nameOf(first.get(id)!.drill))
  const said = names.length < 2 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  const right = [...after.values()].every((ts) => (ts.at(-1)!.rating ?? 0) >= RATING.good)
  const twice = after.size === 1 && [...after.values()][0]!.length === 2 ? ' twice' : ''
  const how = !right
    ? ''
    : after.size === 1
      ? ', the last time played on your own'
      : ', each until played on your own'
  return `${line} ${said[0]!.toUpperCase()}${said.slice(1)} came back${twice}${how}.`
}

export interface Plan {
  /** core: the day's drills; more: it would be empty, so the least-known items, early (P2-T22). */
  kind: 'core' | 'more'
  drills: Drill[]
  /** Unlocked items due by now, and when the first one after now comes due (null: none). */
  due: number
  nextDue: Date | null
}

/**
 * What Start plays: today's core session, or, once nothing is due and no new item opens, a
 * Practice more session of the least-known items (lowest FSRS stability first, at most
 * SESSION.extra), interleaved. It never adds new items, so the core's cap stands. `more` asks for
 * Practice more outright, as a finished Today does (P7-T8's backlog): no new items after the day,
 * unless nothing is open yet.
 */
export function planSession(
  items: readonly Item[],
  ratings: readonly Grade[],
  now: Date,
  previous: string | null = null,
  phrases: readonly Tried[] = [],
  more = false,
  places = Infinity,
): Plan {
  const open = items.filter((i) => i.unlocked && drillFor(i.id, false))
  const later = open.filter((i) => i.card.dueAt > now).map((i) => i.card.dueAt.getTime())
  const due = open.length - later.length
  const nextDue = later.length ? new Date(Math.min(...later)) : null
  // with nothing open yet there is nothing to practise more of: the day's drills it is
  const core =
    more && open.length ? [] : buildSession(items, ratings, now, previous, phrases, places)
  if (core.length) return { kind: 'core', drills: core, due, nextDue }
  const least = open.sort((a, b) => a.card.stability - b.card.stability).map((i) => i.id)
  // shortcut: with ear items open this runs up to half again as long (8 drills plus 4 ear items);
  // take the ear items out of the 8 if it feels long.
  const others = least.filter((id) => !isEar(id)).slice(0, SESSION.extra)
  const ear = least.filter(isEar).slice(0, earCap(others.length))
  const drills = interleave([...others, ...ear], previous)
    .slice(0, places)
    .map((id) => drillFor(id, false, phrases)!)
  return { kind: 'more', drills, due, nextDue }
}

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** When `next` comes, said from `now` in local days: "in 20 minutes", "in 3 hours", "tomorrow". */
export function dueWhen(next: Date, now: Date): string {
  const days = Math.round((dayOf(next) - dayOf(now)) / 86_400_000)
  const plural = (n: number, unit: string) => `in ${n} ${unit}${n === 1 ? '' : 's'}`
  const ms = next.getTime() - now.getTime()
  if (days > 1) return plural(days, 'day')
  if (days === 1) return 'tomorrow'
  if (ms < 3_600_000) return plural(Math.max(1, Math.round(ms / 60_000)), 'minute')
  return plural(Math.round(ms / 3_600_000), 'hour')
}

// scale item qualities (learning-design.md's vocabulary) as the grooves' solo scales
const SOLO: Record<string, ScaleId> = {
  minPent: 'minor pentatonic',
  blues: 'minor blues',
  dorian: 'dorian',
  majPent: 'major pentatonic',
  mixolydian: 'mixolydian',
  major: 'major',
}

export interface Jam {
  grooveId: string
  scale: ScaleId
  /** The key's tonic as a pitch class, and its name as the item spells it ("Eb"). */
  tonic: number
  root: string
  /** A chord to play over it instead of the scale ("E minor"), when a new chord is the reason. */
  chord?: string
}

/**
 * A new item in the day's drills, for their end (P4-T19 audit, checklist rule 12): what to call it
 * and one musical place to use it, or null.
 */
export interface Fresh {
  item: string
  name: string
  jam: Jam | null
}

/** The session's new items: the ones not unlocked before it, in the order they come. */
export function freshOf(
  session: readonly Drill[],
  items: readonly Item[],
  grooves: readonly Groove[],
): Fresh[] {
  const known = new Set(items.filter((i) => i.unlocked).map((i) => i.id))
  return session
    .filter((d) => !known.has(d.item))
    .map((d) => ({
      item: d.item,
      name: nameOf(d),
      jam: setJam(d, grooves) ?? jamOf([d], grooves) ?? chordJam(d, grooves),
    }))
}

/** A groove set's item is used over the set's own groove, in its key (P13-T2), or null. */
function setJam(d: Drill, grooves: readonly Groove[]): Jam | null {
  const set = CURRICULUM.find((u) => u.set && u.items.includes(d.item))?.set
  const g = grooves.find((x) => x.id === set)
  if (!g) return null
  if (d.kind !== 'chord' && d.kind !== 'build') return jamOf([d], [g])
  const { tonic } = g.key
  return { grooveId: g.id, scale: g.soloScale, tonic, root: d.names[tonic]!, chord: d.chordName }
}

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1)
/** An ear item's skill, by its argument. */
const EAR_CHORDS: Record<string, string> = {
  maj: 'major chords',
  min: 'minor chords',
  '7': 'dominant 7ths',
  m7: 'minor 7ths',
  maj7: 'major 7ths',
}
const PHRASES: Record<string, string> = {
  home: 'phrases on 1, 3 and 5',
  major: 'major phrases',
  blue: 'soul phrases',
}

/** What a drill's item is called on the session's end: "E minor", "D minor pentatonic", "hearing ♭3". */
export function nameOf(d: Drill): string {
  switch (d.kind) {
    case 'note':
    case 'chordInKey':
      return lower(d.prompt) // "the note F♯", "the ii chord in C"
    case 'scale':
      return d.prompt.split(',')[0]! // its run and tempo are how it's drilled, not what it is
    case 'build':
      return d.chordName
    case 'chord':
      return d.from ? `${d.from.chordName} to ${d.chordName}` : d.prompt
    case 'ear': {
      const [, game, arg] = d.item.split(':')
      if (game === 'degree') return `hearing ${arg!.replace('b', '♭')}`
      if (game === 'chord') return `hearing ${EAR_CHORDS[arg!] ?? 'chords'}`
      if (game === 'phrase') return `playing back ${PHRASES[arg!] ?? 'phrases'}`
      if (game === 'key') return `finding home in a ${arg} groove`
      return lower(d.prompt)
    }
  }
}

/**
 * A jam where a new chord sounds: a groove chord that holds its notes on its root (E minor in the
 * electro-funk vamp's i7), the groove moved so that chord's root is this one's. A groove's home
 * chord first, so the chord is the key's and sounds most of the loop; null when no groove has one.
 */
export function chordJam(d: Drill, grooves: readonly Groove[]): Jam | null {
  if (d.kind !== 'chord' && d.kind !== 'build' && d.kind !== 'chordInKey') return null
  // a slash chord's place is the Comp runs over its progressions, not a groove chord its notes fit
  if (d.item.endsWith(':over2')) return null
  const root = d.tones[0]!
  const steps = d.tones.map((t) => pc(t - root))
  const fits = grooves.flatMap((g) =>
    g.progression
      .map(({ rn }) => chordOf(rn, 0))
      .filter((c) => steps.every((s) => c.tones.includes(pc(c.root + s))))
      .map((c) => ({ g, c })),
  )
  const fit = fits.find(({ c }) => c.root === 0) ?? fits[0]
  if (!fit) return null
  const tonic = pc(root - fit.c.root)
  return {
    grooveId: fit.g.id,
    scale: fit.g.soloScale,
    tonic,
    root: d.names[tonic]!,
    chord: d.chordName, // "play E minor", whatever shape it was drilled in
  }
}

/**
 * The jam to offer after a session: the last scale practised that a groove offers as its solo
 * scale, in that scale's key; null when there's none.
 * A new chord's jam (chordJam) comes first when one was learned today; this is the fallback.
 * shortcut: notes and ear items offer none, and a chord no groove holds (sus, dim) none; give
 * them a place once one fits.
 */
export function jamOf(session: readonly Drill[], grooves: readonly Groove[]): Jam | null {
  for (const d of [...session].reverse()) {
    if (d.kind !== 'scale') continue
    const [, root, quality] = d.item.split(':')
    const scale = SOLO[quality!]
    const g = grooves.find((g) => scale && [g.soloScale, ...g.altScales].includes(scale))
    if (g && scale) return { grooveId: g.id, scale, tonic: d.target[0]! % 12, root: root! }
  }
  return null
}

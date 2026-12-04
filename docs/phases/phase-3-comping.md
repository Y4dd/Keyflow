# Phase 3: Comping Mode

**Status:** see `PLAN.md`. **Depends on:** Phase 1 (grooves, harmony timeline) and Phase 2 (item engine, chord recognition, 7th chords). **Read first:** `CLAUDE.md`, [`../learning-design.md`](../learning-design.md), [`../architecture.md`](../architecture.md).

## Goal

Play chord changes **in time, with feel**, over a groove. That means soul voicings that move smoothly and funk stabs that lock to the beat. Comping is the user's second priority.

## In scope
Chord-along view, comping scoring (chord, timing, voice leading, rhythm, dynamics), soul voicing items, a progression library, rhythm patterns, tempo ramping, and a left-hand bass plus right-hand chords mode.

## Out of scope
Solo coaching (Phase 4) and songs (Phase 5).

---

## Tasks

**Order** (planned 2026-12-04): wave 1 is P3-T8, P3-T2 and P3-T4, which share no file. Then P3-T1 (after T8: both draw on `src/ui/canvas/keyboard.ts`), P3-T9 and P3-T3 (after T4: both add items in `src/practice/items.ts` and `curriculum.ts`), then P3-T11, which ties the view, the scoring and the `prog:` items into a run; P3-T5, T6 and T7 build on it, one at a time, since all three edit the run's files. P3-T10 is last and is the phase's design round. No task expects a Dexie schema change; one that needs it owns its migration.

### P3-T8: Hint step 2 as a half-step ruler (from Phase 2, review D7) [done 2026-12-03]
**Depends on:** none. **Model:** Opus.

From [`docs/design/review-2026-11-29.md`](../design/review-2026-11-29.md) (D7, accepted 2026-11-30): hint step 2 shows a half-step ruler, small counts 1…n on the keys above the anchor, for notes, scales and chords, so step 2 helps without giving the answer away. Check it against `docs/learning-design.md` and update it.

**Built:** `Hint` gains an optional `ruler` (`from`, `n`), kept apart from `keys`, so step 2's lit keys are the anchor alone (chords no longer light R, +3, +4) and the split lift moves the ruler with them. The ruler runs to the octave, or one key past a shape that reaches over it (9ths), so its end never singles out the answer; the same anchor gives the same ruler whatever the answer (unit-tested). The chord and scale hint lines keep the stepwise formula and add the tones' places on the ruler ("On the ruler: 3, 7."), since the ruler counts from the anchor while the formula counts from each tone; Find the note's line was already counted from its anchor. The counts are drawn in the label font at the names' height, so they run in a row with the anchor's tag and the computer-key letters stay below (drawing them in the letters' place mixed counts and letters in one row); they take the letters' colours and are squeezed to the key so "12" fits a black one. Not drawn under the 14px labels gate (a `shortcut:`). No manual check: legibility was checked in a 1280×720 screenshot, and the counts use the letters' existing font. Rating is unchanged: step 2 still caps at Hard.

### P3-T2: Comping scoring [done 2026-12-04]
**Depends on:** none (pure, in `src/analysis/`). **Model:** Opus.

For each chord span, score:
- **Chord correctness:** the required tones are present. For 7th chords the **3rd and 7th are required** and the root is optional, because soul voicings are often rootless.
- **Timing:** the onset relative to the expected hit, after the calibration offset. Show "early" or "late", not just a number.
- **Voice leading:** total semitone movement between consecutive voicings. Lower is smoother; highlight big leaps.
- **Rhythm match** (when a rhythm pattern is set): the hits match the pattern's onsets within a tolerance. This task defines the input as expected onsets in ticks with an accent flag; P3-T5 supplies the patterns. Default tolerance ±40 ms after calibration, in config.
- **Dynamics:** accents and ghost notes by velocity.
- **Automated:** scoring unit tests with fixture takes (good, late, wrong chord, rootless voicing, big leaps).
- **Built:** 2026-12-04, `src/analysis/comping.ts` (pure), thresholds in `COMPING` (starting values). `scoreComping(take, spans, pattern?)` scores a Take, so the calibration offset applies through `heard` as for the Takes card; `spansOf(progression, tonic, endTick)` loops a progression into spans (groove ticks, contiguous, from 0). **Hits:** presses within `chordWindowMs` (60) are one hit, timed from its first press; its voicing is the keys down at it (struck plus held from before), so held common tones count, and a key from before released within `legatoMs` (80) is legato overlap and doesn't; the pedal isn't applied (shortcut). **Chord:** a triad needs all its tones; a chord with a 7th needs only its 3rd (a sus chord's 4th or 2nd), its 7th and an altered 5th, so rootless voicings, guide tones and an m7 voicing over the grooves' 9th chords pass; extra tones are reported, never failed; a span's chord is ok when every hit's is. **Span near a change:** a hit within the tolerance before it belongs to the new chord (so the old chord a hair early is a wrong chord, not nothing); up to `pushTicks` (an 8th) plus the tolerance before it, it moves on only if it fits the next chord and not the old (a push, versus a restrike); a push into the run's end is dropped. **Timing:** the first hit against the nearest expected onset (the span's start without a pattern), early or late beyond `toleranceMs` (40, also the rhythm tolerance). **Leaps:** total semitones (voice by voice when the sizes match, else each note of the larger to the nearest of the smaller), big when one voice moves more than `bigLeap` (4), so four voices stepping by 2 stay smooth. **Rhythm contract for P3-T5:** `RhythmPattern { length, onsets: { tick, accent }[] }`, straight ticks from the pattern start (apply swing before), length > 0, looping from groove tick 0; an onset within `pushTicks` before a change is a push and expects the next chord (a pattern can't restrike the old chord that close, shortcut), one before the first bar counts only with a count-in, and one within `pushTicks` of the run's end is dropped. Each onset takes the nearest unmatched hit within the tolerance, and a matched hit goes with its onset's span. **Dynamics:** hits under `ghostBelow` (0.35) are ghosts, from `accentFrom` (0.75) accents (guesses, not measured on the YPT-380); with a pattern, a matched hit whose accent differs from its onset's is a wrong accent. **Live (P3-T11):** a span's score is final once the take, as heard, is past its end by `chordWindowMs + legatoMs`; keys with no release yet count as down. Not done here: the left-hand bass in a voicing reads as a big leap (P3-T7 should pass only the right zone's notes); a slow roll over 60 ms splits into two hits (tune `chordWindowMs` from logged runs).

### P3-T4: Progression library [done 2026-12-04]
**Depends on:** none. **Model:** Sonnet.

Stored as Roman numerals and transposable. Starting set:
- i7 – IV7 (Dorian funk vamp)
- ii7 – V7 – Imaj7
- Imaj7 – vi7 – ii7 – V7
- IVmaj7 – iii7 – ii7 – Imaj7 (neo-soul descent)
- i7 – iv7
- Imaj7 – IVmaj7

Each progression in each key becomes a `prog:` item. New keys open in the grooves' keys first, then around the circle of fifths.

**Built:** `src/music/progressions.ts` holds the six progressions as Roman numerals (`PROGRESSIONS`) and `progOf(item)`, which turns `prog:<id>:<key>` into the key's tonic and its chords through `chordOf` (P3-T11 reads it). IDs are `dorian-vamp`, `ii-V-I`, `turnaround`, `neo-descent`, `minor-iv`, `maj-IV`; the key segment is the curriculum's root spelling, and the two minor progressions read the key as the tonic's minor (D = Dm7–G7). Keys: `D`, `E♭`, `D♭`, `F` (the grooves'), then `C G A E B F♯ A♭ B♭` around the circle of fifths. In the curriculum each progression is a unit (`prog-<id>`, track `progressions`) after `rn-sevenths`, in a new last stage, because the drills can't play a `prog:` item yet: `buildSession` skips it (it already skips what `drillOf` can't make), and sitting last means it never holds back the variations. When P3-T11 can play them, move the stage earlier if the learner should meet them before sus, dim and inversions. No schema change.

### P3-T1: Chord-along view [built 2026-12-03, manual check pending]
**Depends on:** P3-T8 (shares the canvas keyboard). **Model:** Opus.
- A chord lane scrolls in time with the groove: the current chord, the next one, and beats to go before the change.
- Optional ghost "suggested voicing" shown on the canvas keyboard, which fades with training-wheel level. Default: shown while the hint level is high, fading like the drills' hints.
- New screen: the manual check has a taste step from the stand.

**Built:** Comp is its own view (`#/comp`, a top-bar tab after Jam, the product's Comp pillar), not a Jam panel: P3-T11's runs and P3-T5's rhythm lane will live there, and it shares Jam's dock (transport, Enter, Groove options) so nothing new is learnt. It shows the chord sounding at prompt size with its numeral, the next chord and "in N beats", over a canvas lane 16 beats wide (2 behind the playhead) that scrolls each frame while playing; the lane and the countdown run on the player's own ticks, while the keyboard's voicing changes half a beat early with the tags, so the hand is ready for the change. The lane model (`src/grooves/lane.ts`) takes one loop of P3-T2's `ChordSpan`s, so P3-T11 can feed it a `prog:` item's; today it follows the groove's progression (a `shortcut:`). With Loop off, even turned off mid-run, the pass playing is the last (the player ends there), so its last chord shows no next and the lane ends with it. The suggested voicing (`src/music/voicing.ts`) is close position in F3–F5 (or from the split), a 9th chord rootless, each chord moving the fewest semitones from the last around the loop; a unit test holds every groove and every progression in all 12 keys to P3-T2's `checkVoicing` and `bigLeap`, so the ghost never teaches what scoring marks down. Close position only (a `shortcut:`: drop-2 and spread shapes when P3-T3's voicing items want them). The fade uses Help on the keys, the only level this task has: whole voicing with names at 3, without at 2, guide tones (the 3rd and 7th, scoring's required tones) at 1, nothing at 0; its description says so in Comp. Shown by default (the saved level starts at 3); P3-T11 can drive the level from the `prog:` item's stability, as drill hints fade. The ghost reuses the hint path's tags, since Comp turns the groove highlighting off, so there's no clash. `moves` in `comping.ts` is now exported. No schema change. Automated: the lane and voicing unit tests and `tests/e2e/comp.spec.ts` (the stopped view and the fade; while playing, the count-in, each chord counting 4 to 1 in order, the voicing moving on and the lane redrawing; the view fits at both sizes).

### P3-T9: Learn's "This groove" row (from Phase 2, review D8) [built 2026-12-03, manual check pending]
**Depends on:** none. **Model:** Opus.

From the review (D8, accepted 2026-11-30): a row in Learn with the current groove's own chords at their roots, without moving Learn's key; diatonic 7ths when a 7th is shown. It belongs with comping.

**Built:** `grooveChords(key, rns)` in `src/practice/library.ts` (pure) lists the groove's chords once each, in progression order, numbered in the groove's key as transposed (the store's tonic), each a root-position pick. One helper (`chordsInKey`) now makes the key's triads, its diatonic 7ths and the groove's chords, so every row takes its spelling from `drillOf('rn:…')` and `chordOf`, with the quality id read off `CHORDS`. A chip shows its chord and leaves Learn's key alone; the title says "the i7 chord in D minor" only when the chord is one of Learn's key's. While a chord with a 7th (or a 9th) is shown, the key's row is its seven diatonic 7ths (natural minor, like the triads: iiø7, ♭IIImaj7, ♭VII7), and changing key keeps the 7th's degree. The row sits in the right column under Hear it and Drill this, where the card has room; in the left column it overflowed by 78px at 1280×720. The key row's "In D minor" moved inline into its chip row as a `.chips-label` (the label Key and Inversion already use), so the 7ths row, wider than 640px, wraps once and Learn still fits at both sizes. Qualities outside the select (m9, 9 and maj9 from the grooves, m7♭5 from the 7ths row) get one extra option in the 7th chords group while shown; `LIBRARY` stays the curriculum's. Drill this on them takes the path Learn already uses for 7th inversions (an item outside the curriculum). A 9th shows four inversion chips, since the labels stop at 3rd. Built from the key row's own chip pattern, so no new component design. Manual check: one taste step, the row's place.

### P3-T3: Voicing items [done 2026-12-04]
**Depends on:** P3-T4 (both add items to `items.ts` and `curriculum.ts`). **Model:** Opus.

Add to the Phase 2 curriculum:
- guide tones (3rd plus 7th) for m7, dom7 and maj7
- 9th voicings: m9, maj9, dom9; sus voicings
- inversions chosen for smooth voice leading through progressions

**Built:** Two new chord variants in `drillOf`: `guide` (the 3rd and 7th of `m7`, `7`, `maj7`) and `rootless` (the 3rd, 5th, 7th and 9th of `m9`, `9`, `maj9`), checked by a new `ChordMode` `rootless` in `recognize.ts`: the root may be added (a left-hand root counts) or left out, and nothing else may sound. Their answer is the voicing without its root, stacked from E3, and the hint ladder anchors on the root just below it. The prompt is "Dm7 guide tones" or "Dm9, rootless", with "The 3rd and 7th. The root is optional." underneath. Sus voicings are a new quality, `7sus4` (root, 4th, 5th, ♭7), drilled as `any`, so a new one is built from its formula like the other 7ths. Inversions: from root position, a root moving up a 4th (all three two-chord progressions, and ii–V–I) lands smoothest on the 2nd inversion and back (checked by a greedy voice-leading pass over `PROGRESSIONS`), so the 7ths get a `sevenths-inv2` unit (m7, 7, maj7 in `inv2`). 1st and 3rd inversions are a `shortcut:` until P3-T11's runs show leaps in the turnaround or the descent. Curriculum: a new track and stage, `voicings`, between the variations and the progressions (stage 7 of 8): guide tones after each 7th, the 2nd inversions (track `sevenths`), rootless 9ths after their guide tones, then `7sus4` after the dominant 7ths and the sus triads. That is 120 items, about 40 sessions of new items before the progressions stage opens. If comping runs (P3-T11) should come sooner, P3-T11 can move the progressions ahead of this stage. Learn doesn't list the voicings: its groups read only the triads, 7ths and scales tracks, and the 7ths' qualities are unchanged. The heatmap gets a fourth table, Voicings, plus three 2nd-inversion rows under 7th chords. With every type open at 1280×720 it still fits, but long labels such as "Dominant 7th, 2nd inversion" are cut short (the full label shows on hover), which is left to P3-T10's design round. No schema change, no manual check: every voicing is drilled through the simulated source (unit tests and `practice.spec`).

### P3-T11: Comping run (added 2026-12-04) [built 2026-12-03, manual check pending]
**Depends on:** P3-T1, P3-T2, P3-T4. **Model:** Opus.

Play a `prog:` item over a groove in the chord-along view: P3-T2 scores each span live, the run ends with one suggestion (the chord, the timing, the leaps or the rhythm, whichever is weakest), and the attempt is logged and rated on its `prog:` item like a drill. **Automated:** a whole run through the simulated source, good and late.

**Built:** Comp serves the runs: a **Chords** picker over the lane offers the groove's own chords (free comping, unscored, as before) or one of the six progressions in the transport's key (`progItem`), and with a progression chosen Play is a scored run. A progression due for review is marked "(due in B♭)" and opens in its due key, so FSRS's schedule shows where comping happens. Sessions still skip `prog:` items, so the progressions stage stays last: moved ahead of the voicings it would only hold the voicings back behind items Practice can't serve. A run (`src/practice/comprun.ts`, pure) is the item's chords a bar each, repeated to at least 8 bars (`RUN.minBars`: the vamps four times, ii–V–I three, the four-chord ones twice), over the chosen groove's drums, bass and chord patterns (`runGroove`, a derived groove with its own id so the keyboard's voicing cache follows), always with a count-in and Loop off (both shown checked and dimmed in Groove options), so the player ends the run itself and the lane shows the whole run. `Progression` gained `mode`, so a minor progression's key reads minor (D♭ minor is spelled C♯ minor, as the app's key table spells it). The groove store holds the choice (`prog`) and `shownGroove()` and the player's settings read it, so the lane, the readout, the voicing and the backing follow from one place. `src/state/comprun.ts` records input into a take from the transport start (the Takes card's header, so the calibration offset applies through `heard`), scores the take so far every 100 ms (the recorder gained `snapshot`), and marks a span once P3-T2's finality rule says its score is final; the bus subscriber only appends. The run's end scores the whole take, since the last span never meets the live rule before the player ends; a run is finished only when the player ended it by itself (`groove.endedByItself()`), not by a clock test, which a large output lead could fail. The dock's readout spells notes by the run's key mode too. **Marks** (DESIGN.md's No Red and Shape Too rules): right chord on the change a filled `done` dot, right chord early or late a `done` ring, wrong or missing a `line` dash, in each block's top-right corner; a finished run, stopped, shows the whole run in the lane at once, marked. **Rating** (`RUN`, starting values): Again under half the chords right; Easy with every chord right, 90% of the changes on time and no big leap; Good with 7 in 8 chords right and 75% on time; else Hard. Help on the keys is the hint level (the highest during the run): any help caps it at Hard but never makes it Again, since playing the shown voicing in time is still the skill; a clean run with help on suggests less help, which is how the ghost fades (a `shortcut:`: driving the level from the item's stability, as P3-T1 offered, waits until logged runs show the help never fades). **Logged:** `ms` is the mean distance of each change's first hit from it, `wrongNotes` the spans without their chord. **Suggestion:** the weakest share of chord, timing, leaps and rhythm (rhythm only with a P3-T5 pattern; ties go in that order): the chord most often wrong and the tones it lacked ("Check G7: it needs B."), or one that went by unplayed; late or early, whichever is commoner, with that side's mean offset; the big leap that moved most; or "Clean run" with the next step. A run stopped before its end (Stop, Enter, leaving Comp, sound stopping) isn't rated or logged: stopping is how you start again. While a run plays the groove, key, tempo and Record are locked as for a take; leaving Comp stops a run and puts the groove's own chords back. Not kept as a take (a `shortcut:`). The run line in the top bar reads "Press Play, then comp ii–V–I as a scored run." The row and marks follow DESIGN.md directly (no separate Impeccable pass): P3-T10's design round covers them. Automated: `comprun.test.ts` (every one of the 72 items' grooves, spelling, each rating and suggestion), the recorder's snapshot, and `comp.spec.ts`'s run (live marks before the end, a good run Easy and logged, a late one Hard with the timing line, leaving Comp clears the choice) in Chromium and Firefox. No schema change.

### P3-T5: Rhythm patterns
**Depends on:** P3-T11. **Model:** Opus.
- Funk: 16th-note stabs, anticipations (pushes ahead of the beat), and ghost-note patterns.
- Soul: sustained chords with pushes.
- Each pattern is data in P3-T2's onset shape. Show it as a simple rhythm lane, not notation.

### P3-T6: Tempo ramp
**Depends on:** P3-T5 (both edit the run in `src/practice/comprun.ts` and `src/state/comprun.ts`). **Model:** Opus.
- Start at 60–70% of the groove tempo. After a clean pass (thresholds in config), speed up by 5% until reaching full tempo.

### P3-T7: Two-hand mode
**Depends on:** P3-T6 (same files). **Model:** Opus.
- Left zone plays the bass root (or a bassline pattern), right zone plays the voicings. Both are scored.

### P3-T10: Visual refresh and design round (moved from Phase 2's P2-T14)
**Depends on:** every other Phase 3 task (it covers comping's screens too). **Model:** Opus.

Moved here on 2026-12-03 (review D11). The theme round as P2-T14 specified it in [`phase-2-drills-curriculum.md`](phase-2-drills-curriculum.md): its first step is that the two canvases read the theme's tokens; it also decides P2-T28's D11 (Takes · Mix as kraft tabs) and takes P2-T28's colour notes ([`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) section 5). The review's other later items (section 10) are candidates for it. It is also the phase's one Impeccable audit: at most three fix tasks, the rest to `docs/backlog.md`. Theme changes go to the user as one taste round.

## Open questions
- Rhythm-match tolerance: how strict for 16th-note funk? (Default ±40 ms after calibration, in P3-T2; tune from real use.)
- Show a suggested voicing by default, or only after a miss? (Default in P3-T1: shown while the hint level is high.)
- From Phase 2: should scale drills require a set fingering? (MIDI can't see fingers, so the app can only suggest one.)
- From Phase 2: should strict inversion mode be on by default once the root positions are stable?

## Done when
The user can comp a ii–V–I and a Dorian funk vamp in several keys over a groove, using smooth 7th and 9th voicings and a funk rhythm. The app shows exactly what to tighten: the chord, the timing, the leaps or the rhythm.

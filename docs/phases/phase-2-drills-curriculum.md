# Phase 2: Drills and Curriculum

**Status:** see `PLAN.md`. **Depends on:** Phase 0 (input, audio, storage); Phase 1 for "apply in jam". **Read first:** `CLAUDE.md`, [`../learning-design.md`](../learning-design.md) (required: items, grading, hint ladder, sessions), [`../architecture.md`](../architecture.md).

## Goal

Turn fragmented theory into automatic, on-the-keys knowledge. The user should be able to play any triad or scale they need **without thinking**, and **work out** anything they don't know yet. This is delivered as short, spaced, interleaved daily sessions.

## In scope
Skill item model, curriculum graph, drill types, grading, hint ladder, FSRS scheduling, session builder, progress view, data export and import.

## Out of scope
Comping and voicing drills in time (Phase 3), ear training (Phase 4), licks (Phase 6). Phase 2 builds the **engine** they all plug into.

---

## Tasks

Each task names the tasks it needs. Tasks whose dependencies are done can run at the same time (see "Parallel tasks" in `CLAUDE.md`): first P2-T1 and P2-T2, then P2-T3, P2-T5 and P2-T8, then P2-T4 and P2-T7, then P2-T6. The follow-ups run P2-T12 alone, then P2-T9, P2-T11 and P2-T13, then P2-T10. After the audit (P2-T15): P2-T16, P2-T20 and P2-T21 at once, then P2-T17 and P2-T19, then P2-T18. Then P2-T22, then P2-T23, then P2-T24, then P2-T25, P2-T26 and P2-T27 at once, then P2-T28, then P2-T29 and P2-T30 at once, then P2-T31. Then P2-T33 and P2-T34 at once, then P2-T35. Then P2-T36 and P2-T37 at once, then P2-T38; with P2-T19's check passing, Phase 2 closes. P2-T14 moved to after Phase 3. **Model** is the session's: Sonnet for pure, spec-driven logic with table-driven tests; Opus for UI, storage, audio, grading and learning design.

### P2-T1: Item model and FSRS [done 2026-11-27]
**Depends on:** none. Adds the Dexie schema version for this phase; no other Phase 2 task changes the schema. **Model:** Opus.

- Item IDs as defined in `learning-design.md`. Each item stores its FSRS card state (`ts-fsrs`) and creation and unlock dates.
- Dexie tables `items` and `reviewLogs`. Every attempt is logged: item, rating, response time, hint level, wrong notes.
- **Automated:** rating → schedule round trip; persistence survives reload.
- **Built:** 2026-11-27. `src/practice/items.ts` (pure) and Dexie version 3 in `src/storage/db.ts` (see "Items and FSRS (P2-T1)" in `docs/architecture.md`). Cards are ts-fsrs 6's `DefaultScheduler` (FSRS-7, no fuzz), stored as returned. `items` is indexed by `card.dueAt` for the session builder, `reviewLogs` by `item` and `at` for the progress view. `recordAttempt(id, rating, attempt)` in `src/state/items.ts` is what P2-T4 calls once it grades; an item drilled before it has a row gets one, and a practised item counts as unlocked from then on. Unit tests in `src/practice/items.test.ts`; the reload and the version 2 → 3 upgrade in `tests/e2e/items.spec.ts`. There is no manual check.

### P2-T2: Chord and scale recognition from input [done 2026-11-27]
**Depends on:** none. **Model:** Sonnet.

- From held notes (sustain counted when the pedal is in Sustain mode), produce the set of pitch classes being played, then check it against the target:
  - triad or chord match by pitch-class set, octave-agnostic by default
  - optional strict modes: exact inversion (lowest note), exact register
  - scale drills: an ordered sequence of notes, checking order and, optionally, tempo
- Use `tonal` chord detection for display ("you played G6").
- **Automated:** table-driven tests covering every triad quality and inversion in all 12 keys, plus extra-note and missing-note cases.
- **Built:** 2026-11-27, `src/analysis/recognize.ts` (see "Recognition (P2-T2)" in `docs/architecture.md`). The table covers triads, sus2/sus4, aug, dim and four 7th qualities, every inversion, 12 roots, in all three chord modes. Scale drills take MIDI targets and compare in any octave by default; timing is per gap, with the tolerance in `SCALE_TIMING`.

### P2-T3: Drill types [done 2026-11-27]
**Depends on:** P2-T2. **Model:** Opus.

| Drill | Prompt | Correct when |
|---|---|---|
| Find the note | "F♯" | Any F♯ pressed |
| Play the chord | "E minor" / "Fm7, 1st inversion" | Pitch-class set (plus inversion if strict) matches |
| Play the scale | "A minor pentatonic, up one octave, at 70 BPM" | Ordered notes match, in time if a tempo is set |
| Chord in key | "The vi chord in G" | Plays E minor |
| Build it | "Build D minor from its formula" | As "play the chord", but the hint ladder starts at step 2 (method) |

- Prompts show **names and Roman numerals only**, never notation.
- **Automated:** each drill type end-to-end through the simulated source (Playwright).
- **Built:** 2026-11-27. The drills live in `src/practice/drills.ts` and the card in `src/ui/DrillPanel.tsx` (see "Drills (P2-T3)" in `docs/architecture.md`). Chord in key uses the new item type `rn:<key>:<major|minor>:<numeral>`. Build it shows the formula under the prompt from the start. Scale drills pick 70 BPM, with no click track. Drills are picked at random until P2-T6. The keyboard's highlighting is off while a drill is open. Each attempt reports its time, wrong notes and one feedback line for P2-T4. The e2e spec is `tests/e2e/drills.spec.ts`. There is no manual check, since every drill is driven by the simulated source.

### P2-T4: Grading and hint ladder [done 2026-11-27]
**Depends on:** P2-T1, P2-T3. **Model:** Opus.

- Implement the rating table and the hint ladder from `learning-design.md`. The delay before the first hint scales with FSRS stability.
- Target times live in config.
- **Automated:** grading unit tests; the hint delay increases with stability.
- **Manual:** hints feel helpful, not naggy.
- **Built:** 2026-11-27. `src/practice/grading.ts` (pure): `GRADING` holds the target times, the scale reaction allowance and three hint-pace profiles; `rate`, `targetOf`, `hintDelays` and `hintsFor`. The drill store (`src/state/drills.ts`) runs the hint timers from the item's stored stability, rates each finished or abandoned attempt and calls `recordAttempt` once. After the step-3 answer it asks once more, unaided and unrecorded. Hint keys are drawn on the canvas keyboard in place of the (drill-off) jam highlighting. The card shows the hint, the rating and one tip, with temporary **Hints: Quick / Steady / Patient** chips for the audition (Steady is the default until then). Unit tests in `src/practice/grading.test.ts`; e2e (the ladder under a fake clock, the retry, a saved rating, skip as Again) in `tests/e2e/drills.spec.ts`. Manual check: [`docs/manual-tests/P2-T4.md`](../manual-tests/P2-T4.md).

_Manual check results (2026-11-27, Chrome, YPT-380): step 1 pass. Hint pace taste: **Steady**, now the default; the pace chips are removed with the drills layout work. Step 3 pass, with one finding: the user doesn't yet know most chords, scales or inversions, so "Play the chord" and "Play the scale" have nothing to work it out from. That led to P2-T9 (played-chord indicator) and P2-T10 (chord and scale library)._

### P2-T5: Curriculum graph [done 2026-11-27]
**Depends on:** P2-T1. **Model:** Sonnet.

Tracks, each a sequence of units with prerequisites. Starting version, open to change:

1. **Geography:** white keys, then black keys with sharp and flat names.
2. **Soloing scales:** minor pentatonic (keys commonly used in the grooves first, then all 12), blues scale, Dorian, major pentatonic, Mixolydian.
3. **Triads:** major and minor in all 12 keys (fixes "C major yes, E minor no"), then diminished and sus, then inversions.
4. **7th chords:** m7, dom7, maj7 (this unlocks Phase 3 comping).
5. **Chords in key:** diatonic triads and 7ths by Roman numeral in common keys.

- An item unlocks when its prerequisites reach a stability threshold. At most 2–4 new items per session.
- Curriculum is data (a JSON or TS graph), not code.
- **Automated:** graph validation (no cycles, every prerequisite exists).
- **Built:** 2026-11-27. `src/practice/curriculum.ts` (see "Curriculum (P2-T5)" in `docs/architecture.md`): 19 units in the five tracks, as a TS list. A unit opens when each prerequisite has half its items stable (FSRS stability of 7 days or more, in `UNLOCK`), so 7th chords unlock once minor triads are stable in six keys. `unlockNext` returns up to 3 item IDs, mixing tracks; scale units use the `asc1` item only. Unit tests in `src/practice/curriculum.test.ts` (graph validation, every item makes a drill, unlock rules). There is no manual check.

### P2-T6: Session builder [done 2026-11-27]
**Depends on:** P2-T1, P2-T3, P2-T4, P2-T5. **Model:** Opus.

- **Core session (about 5 min):** due items first, **interleaved** (no item twice in a row; mixed types and keys), then new items.
- **Apply:** after the core, offer "jam with what you practiced", e.g. load a groove with today's scale selected.
- Adaptive difficulty: if the rolling success rate is above about 90%, add new items or strict modes; below about 70%, slow down new items. Both thresholds are config.
- **Automated:** session composition tests (interleaving, due-first, new-item cap).
- **Built:** 2026-11-27. `src/practice/session.ts` (pure) and the store `src/state/session.ts` (see "Session builder (P2-T6)" in `docs/architecture.md`). The Drills card's **Start today’s session** runs at most 20 due reviews, most overdue first, then `unlockNext`'s new items, each part interleaved by type, then key. `SESSION` holds the starting values: 4 new items above a 90% success rate (not Again, over the last 20 ratings), 2 below 70%, else 3. New items are unlocked when first practised, so one left unplayed comes back next session. A new chord is drilled as Build it. After the last drill, **Jam** sets the groove, key and solo scale from the last scale practised; sessions without a scale offer none. The type chips stay for practice by type until P2-T4's manual check, which uses them, is done. Strict modes don't adapt yet (a `shortcut:`). Unit tests in `src/practice/session.test.ts`; e2e in `tests/e2e/session.spec.ts`. There is no manual check.

### P2-T7: Progress view [done 2026-11-27]
**Depends on:** P2-T1, P2-T5. **Model:** Opus.

- Heatmap of keys × chord or scale types, colored by FSRS stability, showing what you know cold, what's shaky and what's new.
- Streak and consistency shown gently (see the feedback tone in `learning-design.md`).
- **Built:** 2026-11-27. The Progress card (`src/ui/ProgressPanel.tsx`) over `src/practice/progress.ts` (see "Progress view (P2-T7)" in `docs/architecture.md`, and "Progress (P2-T7)" in `DESIGN.md`). The heatmap is the curriculum's chord and scale items: 17 rows (type and inversion) under three tracks, 12 key columns. A cell is not open yet, new, shaky or known cold, and known cold is the curriculum's own stable line (`UNLOCK.stableDays`), so what reads as known is what unlocks the next unit. Every level is a shape as well as a tone of `bone`. Geography and chords in key have no keys × types grid, so they aren't shown. Practice days are the last 14 local days as dots and one line ("You practised on 5 of the last 14 days, 3 days in a row."), with no streak to lose. The card updates after each recorded attempt through Dexie's `liveQuery`. Three cell looks (Fill, Stickers, Tint) wait for one taste pick in [`docs/manual-tests/P2-T7.md`](../manual-tests/P2-T7.md). Unit tests in `src/practice/progress.test.ts`, the live update in `tests/e2e/progress.spec.ts`.

_Manual check results (2026-11-27, Chrome): the idea and the grid pass. Look taste: no preference, so **Fill** (the current default) stays and the look chips are removed with the layout work. The user finds the card, like the page, visually bland and wants it revisited together with navigation._

### P2-T8: Data export and import [done 2026-11-27]
**Depends on:** P2-T1. **Model:** Opus.

- Export all user data (settings, items, logs, takes) as a single JSON file. Import with a schema-version check.
- **Automated:** export → wipe → import round trip.
- **Built:** 2026-11-27. The "Your data" card (`src/ui/DataPanel.tsx`) has Export backup and Import backup; the format and its checks are in `src/storage/backup.ts` (see "Export and import (P2-T8)" in `docs/architecture.md`). The file carries the database version, and one from a newer version is refused. Every imported row is checked before anything is written, and one bad row rejects the whole file. The import asks before replacing, writes all four tables in one transaction, then reloads the page. Unit tests in `src/storage/backup.test.ts`; the round trip and the refused files in `tests/e2e/backup.spec.ts`. There is no manual check.

### P2-T9: Played-chord indicator, on by default [done 2026-11-27]
**Depends on:** P2-T12 (the label lives in the readout line above the pinned keyboard). **Model:** Opus.

Added 2026-11-27 from the P2-T4 check: the user can't yet name what they play, so the app names it for them.
- Whatever is held (pedal-sustained notes included, as `createHeldNotes` counts them) is named live beside the keyboard: the chord symbol with its inversion as a slash chord (`Em/G`), or the note name for one note, or the interval for two. Spelled by key. When a groove key is set, the Roman numeral in that key shows too (`vi`).
- Uses `detectChord` (`src/analysis/recognize.ts`, P2-T2). Updates on note changes through the store at most once per change, never per frame; the hot path rules hold.
- On by default, everywhere the keyboard is, drills included (it names what you played, not the target). One setting turns it off, saved with the settings.
- **Automated:** inject a chord, an inversion, a single note and a pedal-held chord through the simulated source; the label matches. Off setting hides it.
- **Manual:** none (the label is checked by e2e).
- **Built:** 2026-11-27. `nameHeld` in `src/analysis/recognize.ts` (pure, table-tested): one pitch class is its name, two an interval (lowest up, within the octave), three or more `detectChord`'s first candidate, a plain major triad shown as its root (`G/B`). The numeral is the root's degree from the major scale with the triad's case (`vi`, `vii°`, `♭VII`, no extensions), in the groove's key, and left out while a drill is open (it has its own key). The label leads the readout (`LiveInput`, written to the DOM in its frame after an input event, like the held notes). The setting `chordName` is in Setup's Computer keys card and saved with the settings. e2e in `tests/e2e/input.spec.ts` and `settings.spec.ts`.

### P2-T10: Chord and scale library [done 2026-11-27]
**Depends on:** P2-T9, P2-T12 (the library is the Learn view). **Model:** Opus.

Added 2026-11-27 from the P2-T4 check: something to look a chord or scale up in, so drills can be worked out rather than known.
- Pick a key and a chord type (the curriculum's triads and 7ths, plus sus and diminished) or a scale (the curriculum's soloing scales and modes). The keyboard shows it: chord tones labelled R, 3, 5 (b3, 7…) and note names, and for chords each inversion (root position, 1st, 2nd, and 3rd for 7ths), stepped with buttons or arrow keys.
- Shows the formula in half-steps (the same words "Build it" uses) and, for a key, its diatonic chords as Roman numerals, each one clickable.
- **Hear it:** plays the chord (block, then broken) or the scale up and down through the audio engine at a set tempo, using `Tone.immediate()` rules like every other trigger.
- **Drill this:** opens the matching drill for the item shown, in Practice. This is "practice by type" from now on: remove the drill-type chips (`pickDrill`) that P2-T12 kept.
- No notation. Content is generated from `tonal` and the curriculum's vocabulary, not hand-typed tables.
- **Automated:** for a sample of keys, types and inversions, the highlighted MIDI notes match `tonal`; Hear it schedules the right notes (dev inspector or the engine's test hook); Drill this opens the right item.
- **Manual:** taste only, if the layout has real alternatives (Taste in one round).
- **Built:** 2026-11-27. `src/practice/library.ts` (pure, see "Library (P2-T10)" in `docs/architecture.md`): the curriculum's triads (min, maj, dim, sus2, sus4), 7ths (m7, 7, maj7) and soloing scales, every root position the curriculum's own item ID. The Learn card (`src/ui/LearnPanel.tsx`) marks the notes on the keys, name in the tag and degree above it, lifted above the split; the key is the root's minor key for a minor chord or scale, else major, with its seven diatonic triads; a chip keeps the key's spelling (C♭ in E♭ minor) and drills the curriculum's item for that pitch class. The pick is kept across Drill this and back. Hear it plays at 100 BPM in eighths through the input bus. Drill this opens the item in Practice; outside a session, Skip and Next go back to Learn. `pickDrill` and the drill-type chips are gone. Unit tests in `src/practice/library.test.ts` (notes against tonal, degrees, curriculum IDs, diatonic spelling); e2e in `tests/e2e/learn.spec.ts` (marks and inversions, the card and keys in view at 1280×720, Hear it's notes and nothing held after leaving, Drill this). No manual check: the layout had no real alternative worth an audition.

### P2-T11: Take feedback on the piano roll [done 2026-11-28]
**Depends on:** P2-T12 (it moves the Takes card; waiting avoids a conflict). **Model:** Opus.

Added 2026-11-27 from the P1-T8 check: show the take stats on the roll, not only as numbers.
- Each note on the take's piano roll is marked by what the stats count: a chord tone on beat 1 or 3, in the scale, or out of the scale (dimmed, never red). The strong beats and bar lines are visible behind the notes, and the longest rest is shaded.
- The one suggestion points at its evidence on the roll where it has some (the bar with no space, the first unused blue note's place).
- Hovering or tapping a stat highlights the notes it counts. The roll stays a canvas that reads state each frame.
- The categories come from `src/analysis/stats.ts` (pure), one source for the numbers and the marks.
- **Automated:** unit tests that every note gets exactly the category the stats count it under; an e2e take recorded through the simulated source shows the expected count per category.
- **Manual:** taste: the marking look (3 or 4 candidates, Taste in one round).
- **Built:** 2026-11-27. `noteMarks` in `src/analysis/stats.ts` flags each note (in the scale, on 1 or 3, chord tone) and `takeStats` counts from those flags, so the numbers and the marks share one source; the flags overlap (B over G7 in D minor pentatonic is a chord tone on 1 outside the scale). The roll (`src/ui/canvas/roll.ts`) draws notes at the time heard (the calibration shift the strong-beat stat uses), so a note marked on beat 1 sits on its line: notes outside the scale hollow in `line`, scale tones `bone-muted`, chord tones on 1 and 3 brightest, a tick at the head of other notes on 1 or 3; bar lines and beat 3 behind them, the longest rest shaded. Evidence (`evidence()`, pure): **space** outlines the busiest bar (most presses, the first on a tie); **blueNote** draws a dashed ghost at the blue note halfway between the first whole-tone step between the 4th and 5th, none if there is no such step; **land** and **scale** ring the notes they count; the others have none. Hovering, tapping or tabbing to a stat fades the notes it doesn't count; the roll reads the focus, look and size each frame and redraws only on a change. Four looks behind temporary chips (Fill, Dot, Ring, Kraft; default Fill), kept for the visit only. Unit tests in `src/analysis/stats.test.ts`; e2e in `tests/e2e/takes.spec.ts`. Manual check: [`docs/manual-tests/P2-T11.md`](../manual-tests/P2-T11.md).

_Manual check results (2026-11-28, Chrome, YPT-380): a great improvement, but the roll is still hard to look at, probably the sizes and the colours; no look was picked, so Fill stays until the polish pass settles legibility and the look chips go then. Step 3 (a stat lights its notes) is "absolutely amazing" and stays as it is. The user doesn't see the value of marking chord tones on beats 1 and 3: the polish pass must make that stat explain itself or propose dropping it._

### P2-T12: Views and navigation [done 2026-11-28]
**Depends on:** none. Runs alone: it rearranges `src/App.tsx` and every card. **Model:** Opus.

Added 2026-11-27 from the user's review and an Impeccable critique: one 4,700 px page of 11 cards, set-once settings among daily tools, drills fused to Play, and drill hints drawn on a keyboard scrolled off screen.
- **Three views** in a slim top bar: **Jam · Practice · Learn**, plus a gear for **Setup** and a setup sticker that shows only while setup is unfinished. Hash routes (`#/jam`…), so the back button works without a router dependency. A view-switch shortcut, if any, must not use Space (the bend key) or the computer-piano letters.
- **The keyboard is mounted once in the shell, pinned at the bottom of every view,** never remounted, still reading state each frame. One readout line above it (held notes, pedal; P2-T9 adds the chord name). Its zone strip opens that zone's sounds in a drawer.
- **Jam:** a transport strip (Play, Record, groove, key, tempo) right above the readout; "Training wheels" and "Look" merged into one control named "Help on the keys"; Mix and Takes in drawers. The groove keeps playing across views, with a small stop button in the top bar.
- **Practice:** a placeholder that holds today's Drills card as it is (P2-T13 designs it), with the hint-pace chips removed (Steady) and the drill-type chips tucked behind "Practice by type" until P2-T10's Drill this replaces them.
- **Learn:** a placeholder for P2-T10.
- **Setup (gear):** Keyboard, Sounds (the full sleeves and sliders), Pedal & bend, Timing, Your data, the split and the computer-key help (shown open only while no MIDI device is connected).
- **First visit:** a short full-screen walk-through, Keyboard then Sound, one yellow action per screen, landing on Jam. Timing is offered before the first timed drill instead. Whether one gesture can both start audio and request MIDI in Firefox is unverified: check it, don't assume.
- Progress's look chips go (Fill stays). Progress moves to Practice's start screen in P2-T13; until then it sits in Practice under the Drills card.
- Design it with the `impeccable` skill in the current theme; the visual refresh is P2-T14, so no theme changes here.
- **Automated:** update the e2e specs to navigate by view; one spec walks every view and checks the keyboard canvas is the same element throughout, and that a playing groove survives a view switch; the first-visit flow reaches Jam.
- **Manual:** must-pass: on the user's laptop, in Jam and Practice, the whole keyboard and the controls in use fit on screen together without scrolling. Taste: none.
- **Built:** 2026-11-27. Hash routes in `src/state/route.ts` (an empty hash opens the walk-through until sound has run here, else Jam; leaving Practice closes an open drill, leaving Setup cancels split learning and a tap test). The shell (`src/App.tsx`): top bar, the view, and the dock (`src/ui/Dock.tsx`: Jam's transport, the readout line, the one keyboard, the sound drawer). Walk-through in `src/ui/Welcome.tsx`: the press on Connect also starts audio (the page-wide unlock); whether Firefox allows both from that one press is manual step 4, and the Sound screen's Start audio covers it if not. Help on the keys is one select over the saved wheels and look. Pace and Progress look chips removed; drill-type chips behind Practice by type; a timed scale drill opened before calibration offers Timing. No view-switch shortcut. e2e: `tests/e2e/views.spec.ts` plus every spec navigating by view. Manual check: [`docs/manual-tests/P2-T12.md`](../manual-tests/P2-T12.md).

_Manual check results (2026-11-28, the user's laptop, Chrome and Firefox, YPT-380): all four steps pass, "an amazing step forward". Usability and visibility notes, handed to the Impeccable audit (P2-T15): (1) contrast: the pinned keyboard's edges aren't visible and it can overlay other parts of the page; (2) the sound drawer works but looks clunky; (3) Jam's Mix and Takes look rushed; (4) opening Mix pushes Takes down, so you have to scroll; (5) Practice has a lot of unused space, and after a right answer you have to move a hand from the keys to the mouse to press Skip or Next; (6) Learn is counter-intuitive: shown "in C minor", clicking one of the key's chords changes the whole context instead of browsing C minor's chords. The first draft is liked, but it needs usability design._

### P2-T13: Practice screen [done 2026-11-27]
**Depends on:** P2-T12. **Model:** Opus.

- **Start screen:** the practice days, the progress grid (an empty state that invites a first session instead of 204 dashed squares) and one yellow "Start today's session".
- **During a drill:** the prompt in large type directly above the pinned keyboard, the hint and result lines under it, Skip and Close, and the session's progress as dots. Only one yellow action on screen at a time: "Start today's session" hides while a drill is open.
- Hints drawn on the keyboard are always visible while a drill is open (the reason this task exists).
- After the session, the Jam offer from P2-T6 sits where the prompt was.
- **Automated:** e2e: a session through the simulated source; the prompt and the keyboard are both in the viewport at 1280×720 and at the user's laptop size; hint marks appear on the visible keyboard.
- **Manual:** taste only, if the layout has real alternatives (Taste in one round).
- **Built:** 2026-11-27. Practice has two states (see "Practice" and "Drills" in `DESIGN.md`). The start screen is the Drills card (Start today’s session, a line on what a session is, Practice by type), then Progress. Until a chord or scale cell is open, Progress replaces its legend and grid with one line; it waits for the first database read, so a returning learner never sees that line flash. A drill, or the session’s end, replaces the start screen with the drill stage, pushed to the bottom of the view right above the pinned keys. Its top row holds the session’s dots (or the type chips) with Skip and Close; the prompt, result and hint stack down to the keys. After the last drill, the Jam offer and Back to progress sit where the prompt was. `useDrillStage` is in `src/state/session.ts`. No taste round: the spec fixes the layout, and the one real choice (Skip and Close in the top row, so the tallest drill fits at 720 px high) is a fit, not a taste. e2e: `tests/e2e/practice.spec.ts` runs a session through the simulated source. At 1280×720 and 1536×730 (a stand-in for a 1080p laptop at 125%; the real screen is P2-T12’s manual check), it checks the prompt, the hint, the timing offer and the keyboard are in the viewport for the tallest stage, an uncalibrated timed scale at hint 3, and that the hint redraws the canvas. `progress.spec.ts` covers the empty state. There is no manual check.

### P2-T14: Visual refresh [moved later 2026-11-30]
_Moved out of Phase 2 (2026-11-30, the user, P2-T35's D11): a polish pass after Phase 3, where comping adds screens it should cover. It takes its first step (the canvases read the theme's tokens), P2-T28's D11 (Takes · Mix as kraft tabs) and P2-T28's colour notes with it. The Main Agent moves it into a later phase file when Phase 2 closes._

**Depends on:** P2-T16 to P2-T21 (the audit's fixes; the theme round comes after them, as the audit recommends), P2-T28 (the fit and its polish settle before the theme), and P2-T29 to P2-T31 (its accepted decisions). It also decides polish D11: Takes · Mix as kraft tabs on Jam's card, as part of the directions. Its first step: the two canvases read the theme's tokens. **Model:** Opus.

- Taste in one round on the real screens: 3 directions, selectable in the app. (1) **Crate Dig pushed:** the keyboard as a full-width stage, the active sound's colour as a field behind it, the display face on the drill prompt and the chord name, Progress as a crate of sleeves. (2) **After hours:** full-bleed black, colour only as light. (3) **Liner notes:** large editorial type, sparse. All stay dark.
- Rule changes in `DESIGN.md` (the display face beyond card tabs; new colours for progress states, since sound colours are reserved) are the user's call and are part of the pick.
- The pick becomes the theme, `DESIGN.md` is updated, and the other directions are removed in the same task.
- **Manual:** taste: the pick.

### P2-T15: Impeccable audit of every view [done 2026-11-28]
**Depends on:** none. **Model:** Opus.

Added 2026-11-28 from the P2-T11 and P2-T12 checks: the user wants the `impeccable` skill used extensively to fix the issues they found and to find the ones they missed.
- Run the `impeccable` skill's audit and critique on every view and state: first visit, Jam (transport, the readout, the sound drawer, Mix and Takes drawers, the take's roll), Practice (start screen, a drill at each hint step, the session's end), Learn (a chord, an inversion, a scale, the key's chords), Setup, and the pinned keyboard dock over each. Screenshots come from Playwright only (no other browser, no audio), at 1280×720 and 1536×730, the stand-in for the user's laptop.
- Start from the user's notes in the P2-T11 and P2-T12 results (contrast and the dock's edges, the clunky sound drawer, rushed Mix and Takes, Mix pushing Takes down, Practice's empty space and mouse-only Skip/Next, Learn's key context, the roll's legibility, the unclear "chord tones on 1 and 3"). Confirm each with evidence and find what they missed: accessibility, contrast ratios, keyboard and hands-on-the-keys flows, empty and error states, consistency across views, hierarchy, density.
- Hands on the keys matter most: for each flow, say what could be done from the MIDI keyboard or the computer keys instead of the mouse, without clashing with notes, Space (bend) or the computer-piano letters.
- **Output:** `docs/design/audit-2026-11-28.md`: findings ranked by severity, each with evidence (screenshot or `file:line`), grouped into fix tasks by the files they touch (so several can run in parallel without sharing a component), each task with a one-paragraph spec and the hard rules it must respect; plus a recommendation on whether the theme round (P2-T14) comes before or after the fixes, and on what to do with the "chord tones on 1 and 3" stat. Commit the screenshots it cites under `docs/design/audit-2026-11-28/`, small (JPEG, at most about 150 KB each).
- No product code changes. The Main Agent writes the fix tasks from the report.
- **Automated / manual:** none.
- **Built:** 2026-11-28. [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md), with 20 screenshots in `docs/design/audit-2026-11-28/`. A dual-agent Impeccable critique (design review 21/40; detector over CDP) plus the technical audit (8/16, performance not scored) and in-page measurements. All eight of the user's notes are confirmed with causes; the dock "overlaying" the page is partly refuted (it clips the view; only the sound drawer overlays). New: at 200% zoom the view shrinks to 76 px; the sound drawer stays open across views and hides a drill's prompt; leaving Practice, even by the timing hint's own link, discards the session; drill hints straddle the split; the grade pill reads as a score; held notes show MIDI numbers; links use the browser's colour. 31 findings in six fix tasks grouped by file (A dock and drawer, B Jam transport and panel, C the take's roll and stat, D Practice flow, E Learn's key, F Setup and first visit; waves A E F, then B D, then C), seven decisions for the user before they are built (auto-advance, sessions surviving a view switch, the stat, the grade pill, jam marks only in Jam, the dock edge as a `line` rule, one Takes · Mix switcher), and the recommendation to run P2-T14 after the fixes. No manual check.

### P2-T16: Dock frame, readout and sound drawer (audit A) [done 2026-11-29]
**Depends on:** none. **Model:** Opus.

- **Spec:** audit task A in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- The user's decisions (2026-11-28): the dock gets a 1px `line` edge, extending `DESIGN.md`'s border rule to this one structural edge (update the rule); Jam's key highlighting shows only in Jam; held notes drop the MIDI numbers.
- **Manual check:** as the audit's task A states it.
- **Built:** 2026-11-28. Covers F1 (the readout's share), F2, F3, F4, F5, F12, F18, F19 and F26.

_Manual check results (2026-11-29, Chrome, YPT-380): passes, "a good improvement", but it needs another round. The user hates that the view in the middle scrolls: every view should fit the screen exactly, with a larger keyboard and tighter components. Handed to P2-T23._
  - **Edge:** the dock and the sound drawer have a 1px `line` top edge (3.6:1 on `card`, 4.1:1 on `bin`). `DESIGN.md`'s Hairline, Control Line, Elevation and Don'ts lines now name it as the one structural border.
  - **Readout:** one 44px line. The playing chord leads at 22px; held notes read "D4 F4 A4", spelled by the groove's key; Start audio is yellow only in Jam; the sound-off line replaces the live items.
  - **Sound drawer:** no inner card. The zone's tab, with the sound's dot, its name and Done on the right; the sleeves on the left; Octave and the knobs on the right, two to a row. It fits without scrolling in Jam at 1280×720 and 1536×730 for every sound. It closes on Done, on Escape (capture phase, ahead of any view's Escape), on a view switch (handled in `Dock`; `route.ts` is untouched) and on a press outside the dock.
  - **Keyboard:** `OnscreenPiano` takes `jam`, so the groove's highlighting draws only in Jam, and the dev API's `pianoKey` agrees. A key with a hint's or Learn's label drops its computer letter. Jam's tags keep theirs, since F26 is about Learn's stacked labels.
  - **Zoom:** under 540px tall the page scrolls as a whole.
  - **Tests:** e2e in `views.spec.ts` (the drawer fits, it closes, highlighting shows only in Jam, 640×360) and `input.spec.ts` (the dock keeps its height with the sound-off line and ten held notes).
  - **Manual:** [`docs/manual-tests/P2-T16.md`](../manual-tests/P2-T16.md).

### P2-T17: Jam transport and one Takes · Mix switcher (audit B) [done 2026-11-28]
**Depends on:** P2-T16 (the dock budget), P2-T21 (both change `settings.spec.ts`). **Model:** Opus.

- **Spec:** audit task B in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- The user's decision (2026-11-28): one Takes · Mix switcher replaces P2-T12's two drawers.
- **Manual check:** as the audit's task B states it.
- **Built:** 2026-11-28. Covers F1 (the transport's share), F7, F15 and F30.
  - **Transport:** one row from 1280px wide, idle, playing and recording: Play, Record, Groove, Key, then Tempo, whose value sits beside the slider and whose slider takes what the row leaves. A "Groove options" pill at the right end is a native `details` holding Scale, Help on the keys (its description beside it), Loop and Count-in. Open, they rise over the view from the dock's top edge like the sound drawer. They close on Escape, on a press outside, or when a sound drawer opens. The dock is 336px in Jam at 1280×720, down from 382, and the view is 321px, up from 275.
  - **Switcher:** the Jam view's top line, with Takes · Mix at its right as native radio chips. Under them one panel, a divider card filling the rest of the view, so neither pushes the other and the chips never move. Takes shows first and again when a recording ends; the choice isn't saved. Mix is a card with a tab: four rows, with You play bass and its note on a plain line beside them (under them on a narrow window), so Mix fits without a scroll at both sizes.
  - **Top line:** one ellipsised line naming what's playing ("Electro-funk vamp in D minor: solo in D minor pentatonic.") or the next step ("Press Play, then…", "Start audio, then press Play and…").
  - **Stop groove** in the top bar hides in Jam, since the transport has its own Stop.
  - **Tests:** e2e in `groove.spec.ts`: one row idle, playing and recording; the first row of Takes and of Mix in view with no scroll, at 1280×720 and 1536×730; Escape and a keyboard-opened sound drawer close the options. `takes.spec.ts`: a take recorded from Mix brings Takes back. `mixer`, `highlight`, `settings`, `takes`, `views` and `session` specs open Groove options (or pick a panel) without a pointer. `views.spec.ts` now expects no Stop groove in Jam.
  - **DESIGN.md:** Views → Jam and Takes → Record, plus one-phrase fixes to Top bar (Stop groove), Mix rows, Drawers, Help on the keys and Takes card.
  - No manual check (audit: none beyond A's).

### P2-T18: The take's roll and the landing stat (audit C) [done 2026-11-29]
**Depends on:** P2-T17 (its Jam panel). **Model:** Opus.

- **Spec:** audit task C in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- The user's decision (2026-11-28): "Chord tones on 1 and 3" becomes **"Landed on a tag"**, a count, hidden below 4 notes on beats 1 and 3 (audit section 6). The look chips go; notes are marked by shape so the roll reads without colour.
- **Manual check:** as the audit's task C states it.
- **Built:** 2026-11-28. The roll (`src/ui/canvas/roll.ts`) marks notes by shape as well as tone from `noteMarks`' flags: a chord tone on 1 or 3 is a `bone` bar in a ring, another scale tone a solid `bone-muted` bar, a note outside the scale a 2px hollow `line` outline. An outside note is 8px wide at least, so a short one keeps its hole. Velocity is no longer drawn (a soft chord tone looked like a lesser note), and the tick on other notes on 1 or 3 is gone. Rows fit the notes played plus a row each side, an octave at least, at 13px squeezed to fit 189px of rows (12.6px for a one-octave take) and never under 12px: a wider take scrolls in its well, chord strip included (a `shortcut:`). `rollHeight` sets the canvas's height. Every row played is named in the gutter, and the Cs with their octave, spelled by the key (`noteLabel`, shared with the Range stat). The look chips are gone; Fill's tones stay until P2-T14. The Takes card (`src/ui/TakesPanel.tsx`) is a head row (the take as a native select, Replay, Export .mid), the stats in one row, the roll, then the tip, so at 1280×720 and 1536×730 the stats, the roll and the tip (or the line that swaps in for it) fit the view together once the tip is scrolled into view; the tip spans the card's width so both stay one line. The take list is a select at every size, so the roll gets the card's width. "Chord tones on 1 and 3" is "Landed on a tag": "6 of 8 notes on beats 1 and 3", or "Too few notes on 1 and 3 yet" below `SUGGEST.minStrongBeatNotes` (`landed` in `stats.ts`, unit-tested); pointing at it puts the line saying what it counts in the tip's place (CSS `:has`, no re-render) and it is the stat's accessible description. Pointable stats have a dotted underline. `noteMarks` and the counts are unchanged. Unit tests in `src/ui/canvas/roll.test.ts` and `src/analysis/stats.test.ts`; e2e in `tests/e2e/takes.spec.ts` (stats, roll and the Landed line fit at both sizes, one stats row, the Landed value and its line). Manual check: [`docs/manual-tests/P2-T18.md`](../manual-tests/P2-T18.md).

_Manual check results (2026-11-29, Chrome, YPT-380): passes, "a good improvement". The contrast changes are more noticeable now, and "Landed on a tag" works and stays. Having to scroll the panel, and the roll itself, to see it all still looks bad. Handed to P2-T23._

### P2-T19: Practice on the keys (audit D) [built 2026-11-28, manual check pending]
**Depends on:** P2-T16 (Escape order, mark condition, `views.spec.ts`), P2-T20 (both change `learn.spec.ts`). **Model:** Opus.

- **Spec:** audit task D in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- The user's decisions (2026-11-28): after a right answer the next drill comes on its own after a short beat that shows the result, and Enter or a pedal tap moves on sooner; a session pauses when you leave Practice and resumes when you return (reverses the 2026-11-27 "Leaving a view ends its modes" for Practice); the grade pill goes (the rating still schedules, unseen). Hints never mark a chord across the split.
- **Manual check:** as the audit's task D states it.
- **Built:** 2026-11-28. Covers F6, F8, F11, F13, F16, F17, F20, F21, F22, F23 and F27.

_Manual check (2026-11-29): could not be finished. After one session, Practice leaves nothing to do (the user: it "disallows me to do anything after I've practiced once"). P2-T22 fixes that, then the check runs again._

_Manual check results (2026-11-29, Chrome, YPT-380): step 1 fails: the pedal does nothing in Practice. Step 2 and the taste step weren't reached. P2-T33 fixes it, and the user also wants the drill centred, since it sits low in the view; then this check runs again._
  - **Moving on:** in `src/state/drills.ts`, once the answer is right, Next, Enter or a pedal tap moves on. A tap is a press and release within 400 ms with no key down, and it never counts toward an answer. In a session the next drill also comes by itself, a beat after every key is up; a held key holds the result. Before the answer, only Skip moves on. Escape closes. Next turns yellow while it waits, and the buttons show `Enter` and `Esc`. Enter is handled in `DrillPanel`: in a drill it overrides the stage's focused buttons, so a fat finger never skips, but links and the rest of the page keep their own Enter; on the start and end screens it takes the yellow step when nothing has focus. A late Enter within 1 s of the session's end isn't read as Jam. Temporary chips choose the beat (0.6, 1 or 1.5 s; 1 s until the taste pick). The audit's "automatic, pedal or by hand" setting was left out, since the user's decision names none (a `shortcut:`).
  - **Pause:** leaving Practice during a session calls `drills.pause()`. The drill's state is stashed and the store reads as closed, so the keyboard's marks, Jam's highlighting and the readout behave as with no drill. Hints, the beat and grading stop. Coming back resumes the drill (`route.ts`), with the time away left out of its time (`Attempt.pauseFor`); a run or chord in progress starts again. A one-off drill from Learn still closes on leaving. Learn's Drill this over a paused session records the paused drill if it was tried, then ends the session.
  - **Hints:** `liftOver` (`src/practice/drills.ts`, pure) lifts the whole ladder by octaves above the split, so E minor's hint 3 marks E4 G4 B4. Learn keeps its inline lift until it adopts the helper.
  - **Card:** the grade pill is gone (ratings still schedule). Note prompts read "The note C"; a one-off's Skip reads "Back to Learn"; `.drill-step` is 14px.
  - **Start and end:** the Drills card is one row: Start, then one line with the due count. Progress's grid starts on screen at 1280×720. A failed build says so, and Reload becomes the yellow step. The end says how it went ("3 drills: 3 right on your own.") and its next step is yellow. "What comes back tomorrow" was left out, since the due dates are saved after the screen shows.
  - **Links:** `bone`, underlined in `line` (a global `a` rule; `DESIGN.md` Colors).
  - **Tests:** unit tests for `liftOver`, `pauseFor` and the note prompt. e2e: `practice.spec.ts` (Enter and a pedal tap only after a right answer, the beat under a fake clock, Escape, hint 3 above the split, the grid in view), `views.spec.ts` (a session pauses and resumes, time away not counted, a beat left mid-way moves on once), `learn.spec.ts` (Back to Learn; Drill this over a paused session), and `session.spec.ts` and `drills.spec.ts` updated.
  - **Manual:** [`docs/manual-tests/P2-T19.md`](../manual-tests/P2-T19.md).

### P2-T20: Learn keeps its key (audit E) [done 2026-11-28]
**Depends on:** none. **Model:** Opus.

- **Spec:** audit task E in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- **Manual check:** as the audit's task E states it.
- **Built:** 2026-11-28. Learn holds its own key (`key` in `src/state/library.ts`): the groove's key until one is picked, then kept across views. `libraryEntry(pick, key)` (`src/practice/library.ts`, pure) gives the key's seven triads and which one is shown, the tonic spelled as Jam spells it (C♯ minor, not D♭ minor); a chord of the key is titled "Fm, the iv chord in C minor", anything else keeps its own name. The root chips and Major/Minor chips set the key, and a new key keeps the degree shown (iv stays iv, inversion too); a chord outside the key moves to the new root, and a scale sits on the key's tonic, so the key's chips always say where it is. The key's chords are native radio chips under "In C minor", so arrows walk them, and digits 1–7 pick by degree while the row has focus; choosing one changes only what's shown. A scale shows no key-chords row (F28). "Show what I play" was left out (optional). Unit tests: the key kept while its chords are chosen, the inversion title, chords outside the key, and all seven chords of all 24 keys as curriculum items. e2e (`learn.spec.ts`): iv in C minor keeps the key and its seven chords, arrows and digits, a key change keeping the degree, a scale on the tonic with no row, Drill this opens the curriculum's item. No manual check (audit: none).

### P2-T21: Setup and the first visit (audit F) [done 2026-11-28]
**Depends on:** none. **Model:** Opus.

- **Spec:** audit task F in [`docs/design/audit-2026-11-28.md`](../design/audit-2026-11-28.md) (section 5), with the findings it cites, its owned files, `index.css` selectors, `DESIGN.md` sections and e2e specs, and the hard rules listed there. Design with the `impeccable` skill in the current Crate Dig theme; colours and surfaces the audit defers belong to P2-T14.
- **Manual check:** as the audit's task F states it.
- **Built:** 2026-11-28. One yellow at a time: on Setup the top bar's sticker gets `aria-current` and drops its ring, and the walk-through's step pills drop theirs, since the screen's card carries it. Setup is now the Keyboard and Sound cards, the set-once shelf (Split, Computer keys, Timing, Your data), then the sound crate in three columns from 1224px wide. Once a keyboard is connected and sound has run here (`useSettled`, `src/state/setup.ts`), the shelf's cards fold to a state line over a native disclosure holding the same controls (`Fold`, `src/ui/SetupSteps.tsx`): "Split at G3", "Letters and chord names on", "Calibrated, +40 ms" (Timing only once calibrated, and open while a run or its fresh result shows), "Only in this browser" with Export or import. Four to a row from 1208px; a card opened to change it takes two columns. A finished Setup's cards span under 1,200px at 1280 wide (was about 1,570). The walk-through's tagline spans the card ("Solo and comp over funk and soul grooves, with your MIDI keyboard."); the browser's raw error sits behind a Details disclosure; "Choose Allow." is joined by a no-break space. Headless browsers refuse MIDI, so nothing folds in the other specs; `tests/e2e/setup.spec.ts` fakes a connected keyboard and a refusal: the fold and the 1,200px span, one yellow fill and one yellow ring with keyboard, sound or timing next and on both walk-through screens, the Details disclosure, and the walk-through reaching Jam. No manual check.

### P2-T22: Practice never dead-ends after today's session [done 2026-11-29]
**Depends on:** none. **Model:** Opus.

Added 2026-11-29 from the P2-T19 check: after one session the user could do nothing more in Practice, so the check couldn't be finished. The likely cause: with nothing due and today's new items used, `buildSession` returns an empty queue, so Start goes straight to an empty "That's today's session." Reproduce it first, as an e2e test with two sessions in a row through the simulated source.
- Practice is never a dead end. Once nothing is due, the Drills card says so in one line (with when the next item is due) and its one yellow action becomes **Practice more**: a short extra session of the items least known (lowest stability first), interleaved as usual, rated and scheduled as usual. Today's cap on new items stays. A learner with nothing at all to review still gets new items, as now.
- Check this against `docs/learning-design.md`, and say in the report if early reviews conflict with it.
- The session's end keeps its next step (the Jam offer, or Back to progress), and Back to progress leads to a start screen with an action on it.
- **Automated:** e2e: two sessions in a row, and the second offers drills. Unit tests for the extra session's queue.
- **Manual:** none of its own. P2-T19's check runs again after it.
- **Built:** 2026-11-29. Reproduced first in `tests/e2e/session.spec.ts`: with every white key unlocked and one due, the first session plays it, and the second Start went straight to "Nothing is due right now." (other units wait for 7-day stability). `planSession` (`src/practice/session.ts`, pure) returns the core session, or, when it is empty, a Practice more session: up to `SESSION.extra` (8) unlocked items, lowest stability first, interleaved, rated and scheduled as usual, never new items or Build it. The cap on new items is per session, as before (there was no daily cap; repeat Starts still unlock until the open units run out). The start row reads the same plan (`session.plan()`) every time it shows, so after Back to progress it reads "Nothing is due; the next review is tomorrow." (`dueWhen`: minutes, hours, tomorrow, days) with **Practice more** as its yellow step; the end of an extra round reads "That’s the extra round." and keeps its Jam or Back to progress step. Unit tests for the plan and `dueWhen`; e2e: two sessions in a row, the second Practice more. No manual check; P2-T19's runs again.

### P2-T23: Every view fits the screen: an Impeccable re-evaluation of `DESIGN.md`'s layout [done 2026-11-29]
**Depends on:** P2-T22 (it changes Practice's start screen). **Model:** Opus.

Added 2026-11-29 from the P2-T16 and P2-T18 checks: the user hates that the view in the middle scrolls (Jam's Takes panel, and the roll inside it), wants every view to fit the screen exactly with a larger keyboard and tighter components, and asks whether the design document itself causes this. It does at least in part: `DESIGN.md`'s Layout section says the view "scrolls on its own", with 48px between cards for their tabs, 48px side gutters, and cards in one column.
- Run the `impeccable` skill's critique on `DESIGN.md` itself (layout, spacing, density, the card-and-tab system, type sizes), judged against the real screens through Playwright screenshots at 1280×720 and 1536×730 (no other browser, no audio). Say which rules waste space and what should replace them.
- **Goal:** no view scrolls at 1280×720 or 1536×730: Jam (with Takes or Mix open), Practice (start screen, a drill at each hint step, the end), Learn, and Setup if it can; the take's roll shows any take without scrolling inside it. The keyboard gets larger. Find the space by tightening the views (gutters, gaps, tabs, padding, type that isn't read from the stand), not by shrinking what is read from the stand.
- **Be bold** (the user, 2026-11-29: we're still experimenting). Tightening isn't the only option: propose scrapping a rule, a card, a panel or a feature, or rebuilding a whole component or view, wherever that uses the space better. Rank the proposals by gain, and say what each one removes.
- **Output:** a revised `DESIGN.md` Layout and spacing section, proposed as a diff in `docs/design/space-2026-11-29.md` with a space budget per view at both sizes (top bar, view, dock, keyboard heights), before and after screenshots of each view (JPEG, about 150 KB at most, under `docs/design/space-2026-11-29/`), and fix tasks grouped by the files they touch, as the audit did. If the keyboard's size is a matter of taste, give 3 heights to try in one taste round.
- No product code and no `DESIGN.md` change here: the rule changes are the user's call. The Main Agent puts them to the user, then writes the fix tasks.
- **Automated / manual:** none.
- **Built:** 2026-11-29. [`docs/design/space-2026-11-29.md`](../design/space-2026-11-29.md), with 26 before and after screenshots and the prototype stylesheet in `docs/design/space-2026-11-29/`. The after shots are the shipped build with [`prototype.css`](../design/space-2026-11-29/prototype.css) injected, measured, not estimated; the three proposals CSS can't reach (scale rows, the heatmap by track, Pedal & bend folded) are marked as estimates. `DESIGN.md` does cause it: "View: scrolls on its own", 48px tab gaps with 36px card padding (about 84px a tab), 48px gutters with a 1360px cap, and a fixed 180px keyboard. With the proposed rules and a 220px keyboard (29–35% more key area, white keys 34px at 1280 and 41px at 1536), every view fits at both sizes, Jam with any take included, except Practice's populated heatmap (184px over until it is rebuilt by track). A dual-agent Impeccable critique (design review 28/40; the detector finds nothing on fit) agrees independently on the big moves. Nine proposals ranked by gain, five of them bold: rebuild the roll to fit any take (scale rows, plus a Full roll overlay), rebuild the heatmap, scrap Setup's sound crate (it repeats the sound drawer), give Jam no row above its panel, and move three stats beside the roll (Notes and Range go). Nine decisions for the user (the 12px roll floor, Notes and Range, tabs, the crate, the heatmap's place, the 1360px cap, and a taste round of 200, 220 or 240px keys), the `DESIGN.md` diff, and five fix tasks by file: S1 (frame) first, then S2 (Jam), S3 (Practice), S4 (Setup) and S5 (Learn) in parallel. No manual check.

### P2-T24: The frame: top bar, dock, keyboard height, gutters, cards and Learn (space S1 and S5) [done 2026-11-30]
**Depends on:** none. **Model:** Opus.

- **Spec:** fix task S1 in [`docs/design/space-2026-11-29.md`](../design/space-2026-11-29.md) (section 8): its owned files, `index.css` selectors, `DESIGN.md` sections (apply section 7's diff for them), e2e specs and the rules that bite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Bold moves are welcome (2026-11-29): rebuild a component rather than patch it when that serves the fit better.
- Also S5 (Learn without its tab), folded in as the doc suggests, so `src/ui/LearnPanel.tsx` and the `.learn*` rules are this task's too.
- Also the critique's two-yellows follow-up: in Jam with sound off, the top bar's setup sticker drops its yellow ring while the dock's Start audio is the yellow step (`SetupSticker`, `src/ui/SetupSteps.tsx`).
- Adds the shared e2e helper "the view does not scroll" that P2-T25 to P2-T27 use.
- **Manual (taste):** the keyboard's height from the stand: 200, 220 or 240px on temporary chips. The pick stays and the chips go.
- **Built:** 2026-11-29. The frame follows section 7's rules, measured: the top bar is 45px (49 with the setup sticker: 24px wordmark, 20px view tabs, a 36px gear) with an empty `.topbar-line` slot in its middle for P2-T25; 24px gutters with no content cap; the view is padded 30px above and 16px below, with 28px between cards; cards are padded 26/20/18px with 18px tabs 14px proud. The dock is 127px plus the keys in Jam and 77px plus the keys elsewhere (a 44px transport row, a 36px readout whose Start audio is padded to fit), and the keyboard is `--keys-height`, 220px until the taste pick; three temporary chips (200, 220, 240px, not saved) sit at the foot of Setup's Computer keys card. Learn's card has no visible tab (its `h2` stays, visually hidden, for its name). In Jam with sound off, the top bar's sticker drops its yellow ring while the dock's Start audio is yellow (a CSS `:has` rule beside Setup's), whichever step it names. The drill stage's view padding is 16px above and below, so the tallest stage fits at 240px keys. `tests/e2e/fit.ts` is the shared "the view does not scroll" helper, at both sizes and every taste height; it runs on Jam (no takes, Mix, the sound drawer), Practice (the empty start, drills, the tallest stage, the end) and Learn (a triad and a 7th); Jam with a take, the populated heatmap and Setup still overflow until P2-T25 to P2-T27, so `.view` keeps its scroll as a marked shortcut. `views.spec.ts` checks the top bar, readout and dock budget at both sizes and heights; `setup.spec.ts` the one yellow in Jam. `DESIGN.md` gets the S1 and S5 parts of section 7's diff (Layout and its budget, Tabs, Headline and Tab, card padding, Learn, the Step pills' ring, and the tokens). The Impeccable polish pass found nothing more in the frame; the leftover 48px gaps are in `.takes`, `.progress` and Jam's card, which P2-T25 and P2-T26 own. Manual check: [`docs/manual-tests/P2-T24.md`](../manual-tests/P2-T24.md) (taste only).

_Taste check dropped (2026-11-30, the user, P2-T35's D5): the keyboard stays at 220px, the height every stand check passed at. P2-T38 removes the chips and `fit.ts`'s height loop._

### P2-T25: Jam fits: the top line, the panel, the stats column and the roll (space S2) [done 2026-11-29]
**Depends on:** P2-T24. **Model:** Opus.

- **Spec:** fix task S2 in [`docs/design/space-2026-11-29.md`](../design/space-2026-11-29.md) (section 8): its owned files, `index.css` selectors, `DESIGN.md` sections (apply section 7's diff for them), e2e specs and the rules that bite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Bold moves are welcome (2026-11-29): rebuild a component rather than patch it when that serves the fit better.
- The user's decisions (2026-11-29): rows scale to fit with a Full roll overlay at 12px or more (option a); Notes and Range leave the stats; Jam's top line moves into the top bar and the Takes · Mix chips replace the panel's tab.
- **Manual (must-pass):** from the stand, the panel's roll shows the take's shape, and the Full roll reads note by note.
- **Built:** 2026-11-29. Jam spends no row above its panel: its line is the top bar's middle (`GrooveNote` in P2-T24's `.topbar-line` slot), and the Takes · Mix chips stand over the panel's top right corner, the same place for both panels (Mix's You play bass sits 48px down under them); neither card has a tab. The take's roll (`src/ui/canvas/roll.ts`) draws one row per scale note across the range played, reaching a scale note each side, plus a row per outside note played and for the blue note's ghost (`rollRows`, `takeRows`, unit-tested), squeezed to whatever height the panel gives with no floor and no scroll: about 8px rows for a 2½-octave take and 5px for 36–96 at 1280×720; the canvas sits out of flow so its pixels never size the panel. Under 10px rows the gutter names the lowest and highest notes played (Range left the stats; the roll's accessible name says it too), then roots, then Cs, skipping crowded ones. The head row is one line: the take select gives way, then Replay (its replay note is now its description and tooltip), Export .mid and **Full roll**. Three stats (In the scale, Landed on a tag, Longest rest) stand in a 230px column beside the roll; Notes and Range are gone. Full roll is a native modal `dialog` from the top bar's foot to the window's, styled like the sound drawer (a kraft tab, the take and Done at the right), with the same roll, stats and tip: rows grow to 24px and squeeze under that, never scroll (a 36–96 take gets 12px or more at both sizes); Escape, Done or a press on the top bar close it, focus returns to the button, Space keeps its bend job when it was opened by a click, and opening it closes the sound drawer and Groove options. Pointing at a stat fades notes in both rolls (one shared focus). `takes.spec.ts` checks a one-octave and a 36–96 take fit at both sizes and every keyboard height with three stats in a column beside the roll, and Full roll's rows, no scroll, closing and Space; `groove.spec.ts` the line in the top bar and the chips' place. `DESIGN.md` gets section 7's Jam, Takes, Full roll, Piano roll and Take stats lines. Designed with Impeccable (Operate mode): Full roll mirrors the sound drawer so the two overlays read as one family. Manual check: [`docs/manual-tests/P2-T25.md`](../manual-tests/P2-T25.md).

_Manual check results (2026-11-29, Chrome, YPT-380): step 1 passes, the panel's roll shows the take's shape. The Full roll is useless, since the panel's roll already fits the screen: P2-T34 removes it. A slider to scrub through a replay is an idea for later, not a priority._

### P2-T26: Practice fits: the heatmap by track and a readable hint line (space S3) [done 2026-11-29]
**Depends on:** P2-T24. **Model:** Opus.

- **Spec:** fix task S3 in [`docs/design/space-2026-11-29.md`](../design/space-2026-11-29.md) (section 8): its owned files, `index.css` selectors, `DESIGN.md` sections (apply section 7's diff for them), e2e specs and the rules that bite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Bold moves are welcome (2026-11-29): rebuild a component rather than patch it when that serves the fit better.
- The user's decision (2026-11-29): the heatmap stays on Practice's start, rebuilt by track with only the rows that have something open (option a).
- Also the critique's hint-line follow-up: the drill's hint line grows to the result line's 18px in `bone`, since it is read from the stand.
- **Manual:** none.
- **Built:** 2026-11-29. S3 as written could not fit: the triads track has 9 rows (S3 assumed 6), and its budget left out the Drills card. So Practice's start is one card without a tab (`.practice-start` in `PracticeView`): the Drills row, then Progress, whose days dots, line and legend share one row (one line at 1280px even in a wide fallback font, so the days line is now "Practised on 5 of the last 14 days, 3 in a row."). The heatmap is a native table per track, the three side by side, with only the rows that have an open cell (`openRows` in `src/practice/progress.ts`, pure and unit-tested) and one line counting the types still to open ("14 more types open as you go."); the legend still counts every cell. Cells are 30px with 22px marks while they fit and shrink to fit the room left, never under 16px: CSS container query units on `.heatmaps`, from `--rows`, `--tracks` and `--more` set by `ProgressPanel`, with no measuring in JS. Measured at 1280×720: 16 items keep 30px cells at every keyboard height; with every type open, three tracks across 1280px make it about 18px, and every triad and scale open with the count line makes it 17px at 240px keys, and 19–23px at 1536×730. Under 720px tall or 1208px wide nothing is fitted (30px cells, tracks wrap, the card stays whole, the view scrolls). The hint line is `bone` (it was already 18px, in kraft); its "Hint 2" label stays kraft. `practice.spec.ts` checks the whole start at both sizes and every keyboard height in three states (16 items; every triad and scale with the count line and nine days in a row; every type), in Verdana as Linux CI's wide fallback font, and that no table spills out of its box down or sideways; `progress.spec.ts` checks the hidden rows, the count line and the legend count; the hint matches the result line's size and colour. `DESIGN.md` Practice, Drills row, Drill stage and Progress, and `docs/architecture.md`, describe it. No manual check.

### P2-T27: Setup fits: no sound crate, Pedal & bend on the shelf (space S4) [done 2026-11-29]
**Depends on:** P2-T24. **Model:** Opus.

- **Spec:** fix task S4 in [`docs/design/space-2026-11-29.md`](../design/space-2026-11-29.md) (section 8): its owned files, `index.css` selectors, `DESIGN.md` sections (apply section 7's diff for them), e2e specs and the rules that bite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Bold moves are welcome (2026-11-29): rebuild a component rather than patch it when that serves the fit better.
- The user's decision (2026-11-29): Setup's sound crate goes; sounds are chosen only in the sound drawer.
- **Manual:** none.
- **Built:** 2026-11-29. Setup's sound crate is gone (`SoundCrate`); sounds are chosen only in the dock's drawer, whose zone pills and drawer now show on Setup too (only Start audio stays hidden there, since the Sound card has its own). Pedal & bend is a shelf card (`PedalCard` in `src/ui/SoundPanel.tsx`) that folds like the others once settled. Its state line is short enough for five to a row: "Sustain · Space bends a scale step", "Bend · Space bends 2 semitones", "… · bend 1 semitone, no key". Invert pedal is left out of it (a one-time hardware fix, and the readout shows the pedal live), since Linux CI's wide fallback font wrapped the longest line with it to four lines and overflowed by 22px. The shelf is five to a row from 1208px. A folded card's state line sits 12px over its pill (was 20) and wraps balanced. P2-T24's temporary keyboard-height chips moved inside Computer keys' fold, as its manual check already says ("open Change if the card is folded"), since outside it they made the shelf 276px tall. A settled Setup is 148px of shelf and doesn't scroll at 1280×720 or 1536×730 at 200, 220 or 240px keys, nor with the longest pedal state line at 240px (`setup.spec.ts`, the dev Inspector hidden, in Verdana as a stand-in for CI's wide fallback font). One opened to change a card, or not yet settled (no keyboard, Timing still to do), may still scroll; its open cards are the walk-through's job, as `DESIGN.md` now says, so `.view`'s `overflow-y: auto` shortcut must stay for Setup. `audio`, `settings` and `pedal.spec.ts` pick sounds in the drawer through `tests/e2e/sound.ts`. The Impeccable polish pass found only the unbalanced wrap. `DESIGN.md` gets Views → Setup and the readout's Setup line; `docs/architecture.md` the drawer line. No manual check.

### P2-T28: Impeccable diagnose and polish, after the fit [done 2026-11-29]
**Depends on:** P2-T25, P2-T26, P2-T27. **Model:** Opus.

Added 2026-11-29: the user asked for the `impeccable` skill to be run again once the fit is built, both to diagnose and to polish.
- **Diagnose:** run its audit and critique on every view and state (as P2-T15 did, through Playwright screenshots at 1280×720 and 1536×730, no other browser, no audio), checking the fit (no view scrolls), hierarchy, contrast, consistency across views and hands-on-the-keys flows, plus the detector notes the space doc left (type ramp steps, `text-wrap: pretty` for Setup's blurbs).
- **Polish:** fix what it finds within `DESIGN.md`'s rules in this same task; bold moves welcome. A finding that needs a `DESIGN.md` rule change, or that belongs to the theme (colours, P2-T14), goes in the report for the user instead.
- **Output:** `docs/design/polish-<date>.md` with the findings, what was fixed, and what waits for the user or P2-T14; the screenshots it cites under the matching folder (JPEG, about 150 KB at most).
- **Automated:** the no-scroll checks stay green at both sizes. **Manual:** taste only, if the polish leaves real alternatives.
- **Built:** 2026-11-29. [`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md), with the shots it cites in `docs/design/polish-2026-11-29/`. Diagnosed with Impeccable on 31 states at both sizes: a dual-agent critique (28/40), the detector, and a technical audit (17/20). The fit holds everywhere it was promised (only Setup opened or unsettled overflows, as P2-T27 allows), and Jam, Learn and the tallest stage also fit in Verdana. Fixed inside `DESIGN.md`'s rules: the readout spells held notes and the chord by an open drill's names or Learn's key (E major in an E minor drill read A♭), Learn's scale formula is one line ("root, +3, +2, … half-steps"), no one-word last lines in help text, checkboxes centred on their labels, Learn's card level with Jam's and Practice's, dead drill-prompt rules gone, `.view`'s scroll stays as a net, with its stale `shortcut:` replaced and the last Don't made true (clipping Jam, Practice and Learn was tried and reverted after review, so a missed overflow never hides a control), the sound drawer focuses Done when opened from the keyboard, and sliders are 24px targets. `drills.spec.ts`, `learn.spec.ts` and `views.spec.ts` check the spelling and the drawer's focus. Thirteen decisions wait for the user (section 4: Jam's Play and Enter, the groove's chord named, the stage's top row pinned, the sticker's second yellow, the idle room, wide takes, the dock's sides, 55% disabled, "You played E major", the type ramp, kraft tabs in Jam, deleting a take, the canvas's a11y), and four colour notes for P2-T14 (section 5). No manual check.

### P2-T29: Jam on the keys and the frame (polish D1, D2, D4, D7, D8, D10, D13) [done 2026-11-29]
**Depends on:** none. **Model:** Opus.

Spec: the decisions named below in [`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) (section 4), accepted by the user on 2026-11-29 as recommended. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Update the `DESIGN.md` rules each decision changes. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes and all three keyboard heights. Bold moves are welcome.
- **D1:** while the groove is stopped and sound is on, Play is the view's yellow step with an `Enter` `kbd`, and Enter plays and stops the groove (not while typing in a field, and never clashing with Space or the computer-piano letters). The Next Step Rule becomes "the view's one next step".
- **D2:** the readout names the groove's current chord ("Dm7 → G7") in its empty middle at the readout chord's size, changing once per chord, announced through `aria-live`, never per frame and never a React re-render per note. "Nothing moves while you play" gains this one exception.
- **D4:** the setup sticker hides while the dock's Start audio is the step.
- **D7:** the dock's sides are 24px, with the keyboard's well pulled out 8px each side so the keys keep their width.
- **D8:** disabled controls at 55% (about 4.6:1), and the Shape Too Rule says so.
- **D10:** the type ramp diff in `DESIGN.md` Typography → Hierarchy, folding 17px into 18px.
- **D13:** `DESIGN.md` writes down the piano canvas's accessibility policy: `aria-hidden`, played through MIDI or the computer keys.
- **Manual (must-pass):** from the stand, Enter plays and stops the groove, and the groove's chord name reads and keeps time with the groove.
- **Built:** 2026-11-29.

_Manual check results (2026-11-29, Chrome, YPT-380): passes._
  - **D1:** Jam's Play is the yellow step with an `Enter` `kbd` while the groove is stopped and sound is on. Enter plays and stops it (a window listener in `Transport`), unless the sound drawer is open (as in Practice) or a link, button, disclosure or field has focus; with sound off the press only starts sound (`attachAudioUnlock`), and Play comes next.
  - **D2:** `GrooveChord` in the readout, Jam only: "Groove Dm7 → G7" at 22px in a fixed 16.5em box (the longest pair in any key, D♭maj7 → G♭maj7, fits), half a beat ahead with the keyboard's tags, written to the DOM only when the chord moves on, polite `aria-live`. `nextChangeAt` in `src/grooves/groove.ts` (unit-tested) finds the next chord. The readout chord no longer shrinks, so a long name never runs into the held notes, which ellipsise instead.
  - **D4:** the sticker hides in place (the top bar keeps its height) while the dock's Start audio is the yellow step, and on Setup while the Sound card's is. Under Jam's yellow Play (no keyboard connected) it keeps its place, so the top bar's line never moves on Play or Stop, drops its ring, and its disc turns to the dashed "to do" look.
  - **D7, D8, D10, D13:** the dock's sides are the 24px gutter and the well is pulled out 8px, so the keys keep the window's width less 48px. Disabled controls are at 55%. The top bar's line is 18px. `DESIGN.md` has the type ramp (Prompt, Name, Lead, the 15px step) and the canvas's accessibility policy, and the Next Step, Shape Too and Redraw On Change rules are updated.
  - **Tests:** e2e in `groove.spec.ts` (Enter with sound off, Enter plays and stops, each chord written once and in order over a few bars), `setup.spec.ts` (the sticker in Jam and on Setup) and `views.spec.ts` (the readout at 24px, the keys' width).
  - **Manual:** [`docs/manual-tests/P2-T29.md`](../manual-tests/P2-T29.md).

### P2-T30: The drill stage holds still (polish D3, D9) [done 2026-11-29]
**Depends on:** none. **Model:** Opus.

Spec: the decisions named below in [`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) (section 4), accepted by the user on 2026-11-29 as recommended. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Update the `DESIGN.md` rules each decision changes. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes and all three keyboard heights. Bold moves are welcome.
- **D3:** the drill stage's top row (the session's dots, Skip, Close, the beat chips) is pinned to the top of the view; the prompt, result and hint stack down to the keys as now.
- **D9:** a held chord's feedback names its quality in full next to a prompt ("You played E major."); the readout's chord symbol stays as P2-T9 has it.
- **Automated:** e2e: Skip and Close keep one position across drills of different heights; the feedback wording (unit-tested where the text is built).
- **Manual:** none.
- **Built:** 2026-11-29. D3 in CSS only: `.drill-stage` fills the view as a column, its top row at the view's top, and the drill below it takes `margin-top: auto`, so the prompt still lands over the keys and a stage taller than a short screen still scrolls from its top; the session's end, with no row, stays over the keys. D9 in `heardLabel` (`src/practice/drills.ts`), which reuses the prompts' `chordLabel`: triads read in full ("You played E major.", "C diminished"), other chords keep their symbol ("Cmaj7"), and a slash chord reads "C major over E" (it read "C/E"). The readout's symbol is unchanged. Impeccable polish on the stage at 1280, 700 and 640px wide found nothing to fix. `DESIGN.md`'s Practice, Drill stage and Result line rules say so. Tests: the `it.each` table in `drills.test.ts`, "the stage's top row holds still" in `practice.spec.ts` (failed before the CSS change), and `drills.spec.ts`'s wording. No manual check.

### P2-T31: Delete a take (polish D12) [done 2026-11-29]
**Depends on:** P2-T30 (it keeps no more than two sessions building at once). **Model:** Opus.

Spec: the decisions named below in [`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) (section 4), accepted by the user on 2026-11-29 as recommended. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Update the `DESIGN.md` rules each decision changes. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes and all three keyboard heights. Bold moves are welcome.
- **D12:** a Delete pill on the take's head row, with a confirm, never on the keys (no shortcut). Deleting removes the take from storage with no schema change, then shows the next newest take or the empty state.
- **Automated:** e2e: delete a take, confirm, it's gone after a reload; cancel keeps it.
- **Manual:** none.
- **Built:** 2026-11-29. A Delete pill after Full roll on the Takes head row; pressing it puts "Delete this take for good?" with Delete and Keep pills in the action pills' place on the same row. The confirm is inline rather than `window.confirm`, which blocks the page's scripts while it's open. There is no shortcut. Asked from the keyboard, Keep takes focus and Escape keeps; answered, focus returns to Delete, and an Enter held through the answer doesn't ask again (the drawer's held-Enter guard). Delete is dimmed while recording or while its take replays, and a new pick or a recording landing drops the question. `takes.remove` (`src/state/takes.ts`) deletes from storage first (`deleteTake` in `db.ts`, no schema change; a take whose save failed lives only in memory and skips it); if storage refuses, the take stays listed with a hint. It then shows the next take in the list (the one before, if it was last) or the empty line, and re-reads storage so a take past the 20-take limit moves up. Impeccable: in the Crate Dig pills, no new colour; it fits at 1280×720 with both rows. `DESIGN.md`'s Takes card line says so. Tests: "a take is deleted only once confirmed…" in `takes.spec.ts`: Keep, a refused delete, the newest deleted with the other left in storage event by event, after a reload, the keyboard path with a held Enter (it fails without the guard), and the last take to the empty state. No manual check.

### P2-T32: Very wide takes keep their shapes (polish D6) [dropped 2026-11-29]
**Depends on:** P2-T25's manual check from the stand. **Model:** Opus.

Spec: the decisions named below in [`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) (section 4), accepted by the user on 2026-11-29 as recommended. Design with the `impeccable` skill in the current Crate Dig theme; colours stay P2-T14's. Update the `DESIGN.md` rules each decision changes. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes and all three keyboard heights. Bold moves are welcome.
- **D6:** in the panel's roll only, octaves with no note played fold into a 6px gap, so rows stay at 8px or more; the Full roll stays as it is. Run it only if P2-T25's check doesn't settle the problem another way; the Main Agent starts it after that check.

_Dropped 2026-11-29: P2-T25's check found the panel's roll reads fine from the stand, so there is nothing to fold._
- **Manual (must-pass):** a 36–96 take reads ringed, solid and hollow notes apart in the panel from the stand.

### P2-T33: The pedal moves a drill on, and the drill sits centred [built 2026-11-29, manual check pending]
**Depends on:** none. **Model:** Opus.

Added 2026-11-29 from P2-T19's check: on the YPT-380 a pedal tap did nothing in Practice (Pedal mode Sustain), and the drill sits too low in the view.
- **Reproduce first**, as an automated test through the simulated source, with the pedal as the YPT-380 sends it: CC64 on channels 1 to 3, channel 3 always 0, the pedal down if any channel is down (`CLAUDE.md`, Hardware). Check the tap's 400 ms window and its "no key down" condition against that, the session's own beat racing the tap, and both Sustain and Bend modes. If the simulated source can't reproduce it, record a fixture with the dev inspector's notes and say what's missing in the report. Then fix the cause once, in the shared code.
- **Centre the drill:** the prompt, result and hint stand centred in the room between P2-T30's pinned top row and the keyboard, rather than stacking down onto the keys; the top row stays pinned. Design with the `impeccable` skill in the current Crate Dig theme; every view keeps fitting (`tests/e2e/fit.ts`) at both sizes and all three keyboard heights.
- **Automated:** the repro test, and e2e: the stage's centre sits near the room's centre for drills of different heights.
- **Manual:** P2-T19's check runs again (its file stays, updated if the steps change).
- **Built:** 2026-11-29. Reproduced first in `tests/e2e/drill-pedal.spec.ts`: raw YPT-380 bytes (CC64 on channels 1 to 3, channel 3 always 0, velocity-0 note-offs) replayed through the real parser with audio on, in Sustain and Bend. A quick tap once every key was up already worked, so the parser, the bus and the engine weren't the cause; two human timings failed: the foot landing before the last finger lifts (P2-T19 judged "no key down" at the press) and a 550 ms tap (the window was 400 ms). The fix, in `drills.handle` (`src/state/drills.ts`): a tap is the pedal pressed after the right answer and lifted within 600 ms with every key up by the lift (judged after the lift, so notes the pedal sustained don't count). Still held by the tests: no tap before the answer or with the pedal already down while answering, none with the chord held through it or a note played under it, none for a 900 ms hold, and one tap moves on one drill with the session's beat around it (a fake clock). 600 ms is a guess with no real taps recorded (a `shortcut:`): a dev-inspector fixture of real taps would settle it, and the sim can't say which of the two timings the user hit, so the fix covers both. The drill now stands centred in the room between the pinned top row and the keys (`margin-block: auto`, so a too-tall stage still scrolls from its top), for drills and the session's end alike; the timing offer keeps its room, hidden, once answered, so the centred prompt doesn't drop. e2e (`practice.spec.ts`): the drill's box within 2px of the room's centre for a one-line drill and the tallest, at both sizes and all three keyboard heights, and the tallest's prompt holding still when answered; the fit checks still pass. `DESIGN.md` (Practice, Drill stage) and `docs/architecture.md` (the tap rule) updated. Manual: [`docs/manual-tests/P2-T19.md`](../manual-tests/P2-T19.md), rewritten so a working tap is unmistakable (a drill from Learn has no beat; in a session, the 1.5 s beat).

### P2-T34: Scrap the Full roll [done 2026-11-29]
**Depends on:** none. **Model:** Sonnet.

Added 2026-11-29 from P2-T25's check: the panel's roll already fits the screen, so the Full roll overlay is useless. Remove its button, dialog, styles and tests, and `DESIGN.md`'s Full roll lines; keep everything the panel's roll and the stats use (one shared focus stays for the one roll). Every view keeps fitting.
- **Automated:** the remaining `takes.spec.ts` checks stay green. **Manual:** none.
- **Built:** 2026-11-29. Gone: the button, the `dialog`, its state and effect and `FULL_ROW_MAX` in `TakesPanel.tsx`, the `.full-roll*` rules in `index.css`, the Full roll test in `takes.spec.ts`, and `DESIGN.md`'s Full roll entry and mentions. `Roll`, `Stats` and `Tip` keep their one shared focus. No decisions-log line needed.

### P2-T35: One last Impeccable run: the whole app, each view, and the piano [done 2026-11-30]
**Depends on:** P2-T33 and P2-T34 (it judges the app as it will ship). **Model:** Opus.

Added 2026-11-29 at the user's request: one last, targeted Impeccable run before the phase closes.
- **Set up first:** run `/impeccable doctor` and fix what it reports in Impeccable's own setup. Then run `/impeccable document` so `DESIGN.md`'s sidecar (`.impeccable/design.json`) and `DESIGN.md` record what ships now; where the shipped app and a `DESIGN.md` rule disagree, list it for the user rather than picking one.
- **Then the runs**, each its own section in the report, through Playwright screenshots at 1280×720 and 1536×730 (no other browser, no audio), critique and audit:
  1. **The whole app:** consistency across views, hierarchy, the one next step, type, spacing and the frame (top bar, readout, dock).
  2. **Jam:** the transport and Groove options, the Takes panel and its roll and stats, Mix.
  3. **Practice:** the start screen and heatmap, every drill type at each hint step, the result and feedback lines, the session's end.
  4. **Learn:** the key, the chord and scale pickers, the keyboard labels.
  5. **The bottom piano and its settings, the most important and the deepest run:** the on-screen keyboard (marks, tags, letters, labels, the split, the height), the dock and the sound drawer, and every setting that shapes the keyboard wherever it lives now (split, octave, keyboard height, pedal mode, computer keys).
- **The user's findings to answer** (2026-11-29): buttons lack context, so Skip looks the same as Close drills: propose a button system that tells actions apart (the next step, a move inside the task, leaving the task, destructive) by shape, label or icon, across every view. Setup's Change folds are weird to use, and the keyboard height chips weren't found behind them: propose what replaces the folds, and where the keyboard's own settings belong (next to the piano is the first idea to test).
- **Be bold** (2026-11-29): propose scrapping or rebuilding where it serves better, ranked by gain.
- **Finish the phase:** the user wants Phase 2 to end. Tag every fix **MVP** (Phase 2 can't close without it) or **later** (a later phase), and say the same of P2-T14 (the theme round) and anything else still open in this phase. Keep the MVP set small.
- **Output:** `docs/design/review-2026-11-29.md` with the findings by run, the decisions for the user (each with a recommendation), and fix tasks grouped by the files they touch so they can run in parallel; screenshots under `docs/design/review-2026-11-29/` (JPEG, about 150 KB at most). No product code: the fixes are the user's call, then the Main Agent writes the tasks. The doctor and document outputs are committed.
- **Automated / manual:** none.
- **Built:** 2026-11-30. `docs/design/review-2026-11-29.md` (scores 26–30/40, audit 16/20, no P0), 17 JPEGs, a refreshed `.impeccable/design.json`. MVP: three fix tasks, R1 buttons and labels with R3 letters and the saved Help level beside it, then R2 the keyboard's settings at the piano; P2-T14 tagged later. Decisions D1–D11 wait for the user.

### P2-T36: Buttons and labels (review R1: D1, D3, D4)
**Depends on:** none. **Model:** Opus.

Spec: fix task R1 in [`docs/design/review-2026-11-29.md`](../design/review-2026-11-29.md) (section 10's table: contents, files, e2e specs), with the decisions it names in section 9, accepted by the user on 2026-11-30 as recommended, and the findings they cite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay as they are (P2-T14 moved later). Update the `DESIGN.md` sections the task names. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes. Bold moves are welcome. This task is part of Phase 2's MVP: build what the table lists and leave section 10's "later" items alone.
- **D1 (option A):** the Do, Leave and Remove roles by shape, icon and place, and the Role Shape Rule in `DESIGN.md`. Open and Run are later (D9).
- **D3:** the drill stage's actions: Skip this one and Next on the left with the session count; one exit on the right named for where it goes ("× End session", or "← Back to Learn" for a drill from Learn) with `Esc`; Escape from a Learn drill goes back to Learn.
- **D4:** Skip → Skip this one, Close drills → End session, the ask's Delete → Delete take; the ask reads Keep (first, focused) then Delete take. Update the e2e specs that find buttons by these names.
- Also the audit's A1 to A3 (`aria-pressed` dropped where the label flips, names that say what a button acts on, the "not open yet" marks at full `line`).
- **Automated:** the e2e specs the table lists. **Manual:** none.

### P2-T37: Letters follow the keyboard, and the Help level is saved (review R3: D6) [done 2026-12-03]
**Depends on:** none (it runs beside P2-T36; the two share only `DESIGN.md`, in different sections). **Model:** Opus.

Spec: fix task R3 in [`docs/design/review-2026-11-29.md`](../design/review-2026-11-29.md) (section 10's table: contents, files, e2e specs), with the decisions it names in section 9, accepted by the user on 2026-11-30 as recommended, and the findings they cite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay as they are (P2-T14 moved later). Update the `DESIGN.md` sections the task names. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes. Bold moves are welcome. This task is part of Phase 2's MVP: build what the table lists and leave section 10's "later" items alone.
- **D6:** computer-key letters show only while no MIDI keyboard is connected; the checkbox stays as an override (its wording and place stay for P2-T38).
- The Help level (`wheels`) is saved as a settings row with a parse check (0 to 3) and survives the backup round trip. No Dexie schema change if a settings row is enough; otherwise a versioned migration.
- **Automated:** unit `settings.test.ts`, `backup.test.ts`; e2e `highlight`, `settings`. **Manual:** none.
- **Built:** 2026-12-03. `OnscreenPiano` draws the letters only while `keyboardConnected` (new in `src/state/midi.ts`: granted with an input) is false and the checkbox is on, and redraws when a keyboard is plugged or unplugged. With a keyboard connected they can't be forced on (a `shortcut:`; P2-T38 owns the checkbox). `wheels` is a settings key row (default 3, any value but 0–3 falls back), saved only when it changes, so play, stop and tempo write nothing; no Dexie version. Old settings and backups without it load as 3. Unit tests in `settings.test.ts` and `backup.test.ts`; e2e: a fake keyboard hides the letters and unplugging brings them back (`highlight`), and the Help level survives a reload (`settings`). No new UI, so no `impeccable` run. There is no manual check.

### P2-T38: The keyboard's settings at the piano (review R2: D2, D5)
**Depends on:** P2-T36 and P2-T37 (they share `index.css`, `Dock.tsx`, `SoundPanel.tsx` and `CalibrationPanel.tsx`). **Model:** Opus.

Spec: fix task R2 in [`docs/design/review-2026-11-29.md`](../design/review-2026-11-29.md) (section 10's table: contents, files, e2e specs), with the decisions it names in section 9, accepted by the user on 2026-11-30 as recommended, and the findings they cite. Design with the `impeccable` skill in the current Crate Dig theme; colours stay as they are (P2-T14 moved later). Update the `DESIGN.md` sections the task names. Every view keeps fitting (`tests/e2e/fit.ts`) at both sizes. Bold moves are welcome. This task is part of Phase 2's MVP: build what the table lists and leave section 10's "later" items alone.
- **D2 (option B):** each setting where its effect is: the split in the sound drawer's top row (learning included), a Pedal pill and a pedal drawer, one overlay at a time; Setup as Keyboard (with the letters and chord-name checkboxes, reworded), Sound, Timing and Your data with inline actions, and no folds (`Fold` and its CSS go). The groove-chord box hides while Start audio shows.
- **D5 (option b):** the keyboard stays at 220px: the height chips and `fit.ts`'s height loop go.
- Setup settled is checked in Verdana too.
- **Manual (must-pass):** from the stand, the Pedal pill's dot follows the YPT-380's pedal, and the split and the pedal mode change from the drawers without leaving Jam.

---

## Open questions
- Should scale drills require a set fingering? (MIDI can't see fingers, so the app can only suggest one.)
- Order of keys for new items: circle of fifths, or the keys the grooves use first? (Recommended: groove keys first, for immediate payoff in jam mode.)
- Should strict inversion mode be on by default once the root positions are stable?

## Done when
The user does a daily 5-minute session that serves due chords and scales interleaved, grades speed and accuracy, fades hints over days, and shows visible progress. Asked "E minor?", they play it instantly.

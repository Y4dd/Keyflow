# Phase 13: One Groove at a Time

**Status:** see `PLAN.md`. Approved by the user 2026-12-22, the pause under "Done when" included. **Depends on:** Phase 2 (the curriculum's stages), Phase 7 (Today), Phase 11 (Comp's ladder), Phase 12 (practice in the dark, Answer the groove). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the curriculum's stages and the Instructional-design checklist).

## Goal

The learner solos and comps over **one** groove, the Electro-funk vamp in D minor, from memory with the keys dark. Then a second groove.

The [project review of 2026-12-22](../design/review-2026-12-22.md) found that Today doesn't lead to the learner's own priorities (solo, then comping):
- **Breadth before use.** After the note names, the curriculum opens major and minor scales in all 12 keys, then triads in all 12. Replaying the learner's saved progress through the real planner (a simulation: Core's ratings are assumed, 30-minute days), Today first offers comping after about 40 to 60 practice days. 7th chords, which every groove needs, come after about 60. Progressions come after 150 or more.
- **A new key every day.** The day's solo block follows the last scale drilled, so for the first weeks it moves through D, D♭, A, E, C, A♭ and B major. No groove or key is kept long enough to learn.
- **Today can't introduce a progression.** Only a rated run in Comp opens a `prog:` item, and Today offers only open ones. So its Comp block falls back to "the groove's own chords", which has no ladder (P11-T3) and is never rated.
- **Answer the groove would vanish.** It fills a slot nothing else takes, so it leaves a 30-minute day as soon as comping opens.
- **Decisions ran ahead of use.** The one backup export (2026-12-09) showed practice still in the first stage, the note names. Phase 12's research looked only in `local/`, reported no export, and planned without it.

The [2026-12-10 research](../design/research-2026-12-10-curriculum.md) already describes this path: its stages B to E (the pentatonic, chord tones, licks, guide tones to comping) all fit on this one vamp. The drill stages were never reordered to feed them. This phase does that. It adds no third scheme.

## In scope
- Two groove sets ahead of the 12-key stages.
- Today's Comp block on the ladder, rated.
- Reading the real use in one command, and counting the playing nothing grades.
- Removing the auditions whose checks expired.
- What the first [critique round](../design/critique-2026-12-22.md) found on the daily path (P13-T6 to T8, added 2026-12-22 under the user's critique loop): changes to what exists, nothing new. Round 2 added P13-T9 and T10, and round 3 T11 and T12, which leave the daily path alone (2026-12-23).

## Out of scope
- New grooves, sounds, licks, chords, exercises, screens or song features.
- Sets for the Slow jam and Neo-soul drift: planned only if the first two work in real use.
- The 12-10 research's ranks 4 and 6 to 9: they stay in `docs/backlog.md`.
- A design round: the phase adds no screen.

---

## Tasks

**Order** (planned 2026-12-22): P13-T1, P13-T2 and P13-T4 share no file and can run at once. P13-T3 follows P13-T2 (both change `today.ts`), and P13-T5 follows P13-T4 (its report shows the new log).

### P13-T1: Drop the auditions nobody picked [done 2026-12-22]
**Depends on:** none. **Model:** Opus.

The checks of P7-T5 and P12-T5 expired, so their defaults ship and the menus go.
- Remove Groove options' **Kit set** (Dry Room stays) and **Brushes** (Felt stays), with their candidates, state, tests and `shortcut:` comments. P7-T10's style stays Broken (soul): only its comment goes.
- **Room** (P12-T6) and **Call** (P12-T2) stay until the user answers those checks.
- `BAND_MIXES` and `TARGET.drums.at` were tuned with these candidates in place: keep the kept sounds' numbers, and update P12-T6's script if a name it uses changes.
- **Automated:** the sound audit's numbers for Dry Room and Felt are the same before and after, within the noise voices' spread; a saved setting naming a removed set loads the default.
- **Manual:** none.

**Built:**
- **Gone:** the **Kit set** and **Brushes** menus, Night Machine, Warm Tape, the Soft, Dark and Today's brushes, their state fields, `GrooveSettings` and audit parameters, and their two groups of audit tests. `KIT_SPECS` in `drums.ts` is now one table of four kits (`kitSpec` is gone), with Felt folded into `brushes`. The dev probe `groove.kit()` returns the kit's id alone.
- **The sounds are the same.** The four specs deep-equal the old defaults. In the audit before and after (Chromium, all four Rooms), the kicks, rims and metal hats match to 0.000 dB, the noise voices land within 0.3 dB of the old renders' range, and under Club room every groove's drums stem and loudness are within 0.1 dB.
- **The brushes' own room** now follows the Room pick alone. The exception for other kits was for the removed sets, the only other kits with a room.
- **`TARGET.brushesTiltDb` 28 → 26.3**, as its `shortcut:` asked once a voicing was picked: Felt's darkest mix plus a dB (Medium swing, 25.2–25.3 dB in Club, Close and Warm room, 24.7 in Today's). `BAND_MIXES` and `TARGET.drums.at` are unchanged.
- **Saved settings:** neither pick was ever saved, so there is nothing to migrate; a `parseSettings` test holds that a stored `kitSet` or `brushes` loads the defaults.
- P12-T6's script no longer points at the Brushes menu.

### P13-T2: One groove at a time [done 2026-12-22]
**Depends on:** none. **Model:** Opus.

Two groove sets open before the 12-key stages. This reverses part of the user's staging decision of 2026-12-03 (P2-T40, P2-T41): it keeps "one area at a time", but the area becomes a groove instead of a type of item in 12 keys.
- **Set 1, the Electro-funk vamp in D minor (i7–IV7):** D minor pentatonic, D minor and G major triads, Dm7 and G7, the D blues scale, the guide tones of Dm7 and G7, D Dorian.
- **Set 2, the Soul groove in E♭ major (Imaj7–vi7–ii7–V7):** E♭ major pentatonic, the four triads, E♭maj7, Cm7, Fm7 and B♭7, the E♭ major scale.
- Every one is an existing item ID, moved from its 12-key unit: no new drill, no schema change. Items already open stay open with their schedules.
- Set 1 opens once the white keys are stable. Black-key names carry on beside it.
- **A set is one gate.** Set 2 opens when half of set 1's items are stable. One gate per small unit stalled in the simulation: nothing new opened after the third day.
- **No starving:** when ratings are poor, new items must not stop for weeks (in the simulation they did, for up to 37 practice days, with a quarter rated Again). The builder picks the rule and records it.
- **Today:** the solo block stays on the set's groove and key. For set 1 it offers only **Three-note solo** and **Target the 3rd**, the research's stages B and C; the other exercises wait for set 2 (its rank 9, in part) and stay open in Jam. Answer the groove keeps a regular turn on a 30-minute day after comping opens.
- After set 2 the 12-key stages run as now, so the long scales stage comes back after about 12 to 25 practice days, and 12-key triads are still about 50 days in. That is this phase's known limit: whether more sets should replace those stages is decided from the ten days' export. Update `learning-design.md`'s stages and Practice's first-visit line.
- **Automated:** a test replays 30 practice days through `planSession` and `planToday`, once with mostly Good and once with a quarter Again: comping is offered by the third day, set 1's solo blocks stay in D minor on those two exercises, Answer the groove appears at least once in every four days, and no more than five sessions in a row open nothing new outside the ear track while a set has items left to open or the next set is waiting.
- **Manual:** none of its own (the ten days below).

**Built:** `src/practice/curriculum.ts` holds each set as units with a `set` (their groove's id), still in their own tracks, so Learn and the progress grid show the same items in the same order as before (the item IDs were compared with the old curriculum's: identical).
- **Order:** the white keys, set 1, set 2, then the 12-key stages. The black keys' names fill the session places a set leaves, so set 1's nine items come first and the names follow while the set settles.
- **No starving:** an item counts toward a set's gate once it is stable *or* has been practised 4 times over more than two days (`UNLOCK.tries`; without the days, four misses in one evening passed it). The white keys count that way for the sets too, or a lapse in them would stop a set already begun. In 180 simulated runs (both rating mixes, a session every 1, 2 or 2.5 days) the longest stretch with nothing new was 5 sessions, and the review found 6 in about 1 run of 50; without the rule it was 17, and the groove switched back and forth. A count of sessions was chosen over a wait in calendar days, which would skip the gate for someone practising every second or third day. Two side effects are accepted: an item missed every day can pass the gate a day or two sooner than one rated Good, and an item that passed by being stable and is then forgotten can send the day back to the earlier groove until it has been practised 4 times.
- **After the sets** the 12-key stages keep their old rule, as planned, so they can still stall: up to 20 daily sessions with nothing new with a quarter rated Again. They open at about practice day 10 to 17, counted from white keys already known. First and second inversions still wait for major and minor in all 12 keys, the sets' six included. The one-key unit that was left of "the groove minors" joined the other minor pentatonics.
- **Today's solo** uses the set's groove and key, in the last of its scales the session drills, else the groove's own. A due exercise still comes before a new one, so a learner who keeps missing Three-note solo gets it again before Target the 3rd. The session's end also offers its Jam over the set's groove for a set's new item (`freshOf`): G major used to send the first day to the soul groove in G.
- **Progress** opens on the last opened item's track when today's new items have no grid; it opened on Voicings while the black keys' names came in.
- **Answer the groove's turn** is a third, shorter Apply block (about 8 minutes each on a 30-minute day) unless it was rated on one of the last three practice days. It takes nothing from comping, and skipped, it is offered again the next day. The hour's plan is then five blocks, checked to fit at both sizes.
- **Tests:** `replay.test.ts` replays the 30 days 12 times per rating mix (three seeds, practising every day and every second day, with three or all ten black keys' names open). With the no-starving rule off, it fails.

### P13-T3: Today's Comp block climbs the ladder [done 2026-12-22]
**Depends on:** P13-T2. **Model:** Opus.

When today's groove plays a progression whose chords are all open, the Comp block opens that progression, not "the groove's own chords": the Dorian funk vamp in D for set 1, the I–vi–ii–V turnaround in E♭ for set 2. A progression never rated opens at Roots, as P11-T3 meant it to. The In time run rates it, so it comes back spaced.
- Fix it where Today picks (`comping()` in `src/practice/today.ts`). A groove with no matching progression keeps its own chords.
- **Automated:** `today.test`: with set 1's chords open and no `prog:` item, the block is `prog: 'dorian-vamp'` in D; e2e: that block opens at Roots, and an In time run logs `prog:dorian-vamp:D`.
- **Manual:** none.

**Built:** `comping()` in `src/practice/today.ts` matches a groove's chords, in order, with a progression's (`progressionOf`), so the block has the ladder and, In time, a rating.
- **Order:** today's groove's progression while it has never been rated in any key, then a due one, then today's groove's again, then one in the session's key. New comes before due so that a run due elsewhere can't hold up the set's own progression; after its first rating a due one goes first, so the vamp comes back during set 2. "In any key", because after the sets the key moves daily, and each new key would otherwise push the due runs back.
- **Any groove Today falls back to** gets the same match, not only today's: the vamp in E on open E minor and A triads is the Dorian funk vamp in E too. Own chords, unscored, are left for the Neo-soul drift, the Brushes ballad and the Minor walk, whose changes only a shells progression has: a jazz shape is a step of its own, so it isn't offered as the groove's.
- **Graded only on what's open:** a progression rated in another key opens In time, so in a new key its 7ths must be open, not just their triads (weeks later, in the 12-key stages); until then the block is a set's progression in its own key, or, on a day drilling one of the triads, the groove's own chords, unscored. Never rated, it needs only the triads: the ladder teaches the 7ths.
- **Practice's start card overflowed** by up to 66px once the first set's items spanned three tracks (P13-T2's fit check had only two open, so no track chips). The chips' column was a fixed height and the line under it wasn't counted. From the second block on, the chips stand three to a column; under 820px tall, a fourth block takes the "more types open" line's room, and a fifth (an hour with Answer the groove's turn) the heatmap's, which a shorter day shows again. Hidden rather than shrunk: five rows need 102px and that day leaves 74. The fit tests now run every day length with the first set open, with five tracks begun and with every type open. A track of more than five rows a table (Jazz shapes) keeps only its chips from the third block on. Not covered: a result of three lines beside Next still overflows a three- or four-block day; P13-T6 moves results into the mode.
- **Known limit:** the ladder's step isn't saved (P11-T3), and a Roots pass ends the block (P11-T7). A progression that's never played In time opens at Roots again the next day, stays "New to you", and keeps a due run waiting behind it. P13-T6 takes the block up the ladder, which is when this should stop mattering.

### P13-T4: Read the real use in one command [done 2026-12-22]
**Depends on:** none. **Model:** Sonnet.

`npm run usage [file]` reads a backup export and prints one screen, so a phase is never again planned without looking.
- With no file it takes the newest `keyflow-backup-*.json` in `local/`, then in the user's Downloads folder, where the app's export lands. It says which file it read and how old it is.
- It prints practice days and sittings, items open and stable by stage, each item type's attempts, ratings, median time and hint levels, the features never logged, and what the planner would open over the next 10 practice days.
- It reads only, and writes nothing. Its test uses a made-up export, never the user's.
- Update "Real use" in `CLAUDE.md` and "Closing a phase" in the `main-agent` skill to use it.
- Plain Node can't import `src/practice/today.ts` (it reaches `@tonejs/midi` through `analysis/take.ts`, which has no named ESM export there), so print Core's plan from `session.ts`, which does import, or move the type that pulls it in.
- **Automated:** unit tests on the made-up export; a file that isn't a Keyflow backup gives a plain error.
- **Manual:** none.

**Built:** `scripts/usage.ts`. It checks rows with `parseItem` and `parseReviewLog` and counts damaged ones rather than rejecting the file, because `parseBackup` can't load under plain Node. It takes `local/` before Downloads, as this task says, and prints the file and its export date so a stale one shows. A sitting ends after 30 minutes with no attempt or take. The next ten days assume one session a day with every drill Good, so they are the fastest case. Solo and Comp rows are per item with the days Good with no help; a `solo:` log holds no groove or key, so those days count any.

### P13-T5: Count the playing nothing grades [done 2026-12-22]
**Depends on:** P13-T4. **Model:** Opus.

Free jams, Comp on a groove's own chords, song play and blocks left early log nothing, so an export can't tell an hour of jamming from none.
- One row for each stretch of play over 20 seconds: when, the view, the groove or "song", the exercise or progression, the seconds played with notes sounding, and whether the keys were dark. No song name.
- A new table through a versioned Dexie migration, included in the backup. An older backup still imports.
- `npm run usage` prints the minutes by view. The app shows nothing new.
- **Automated:** the migration keeps existing data; e2e through the simulated source: a 30-second jam logs one row, and a groove left playing with no notes logs none.
- **Manual:** none.

**Built:** `src/practice/plays.ts` (pure) turns play into rows, `src/state/plays.ts` watches the groove, song, takes and route stores from outside, and Dexie version 7 adds `plays`.
- **The 20 seconds are the play's, not the notes':** a jam of short phrases sounds for half its time, so the length decides whether there is a row, and the row holds the seconds with notes sounding (keys down, or held by the pedal in Sustain mode). A row needs at least one of those.
- **A stretch joins restarts:** plays of the same view, groove, run and help level less than a minute apart are one row. A run is about 20 s at 108 BPM, so one left early could never have made a row by itself, however often it was started again. Changing the view or the groove starts another row, and so does Record over a playing groove, or a rated run there would count as jamming too.
- **What a row leaves out:** a run played to its rated end (its own log has it), a take's replay, a lick's Listen and the chart editor's Hear it (the app plays those), and a groove left on under Practice, Learn or Setup, where the keys answer drills. A lick's unrated passes and Comp's waiting steps do count, under their item.
- **Dark** means Help on the keys was off all through, so one Show the keys makes the row not dark, as it does a run's hint level. In Song the keys light only over a chart, and in the Sound lab never, so there it reads dark.
- **Saved as it goes,** every 21 s on the row's own key (its start), so closing the tab mid-jam loses at most that. Two saves can't make two rows.
- **`npm run usage`** prints each view's minutes and how many were with help off, and says so when an export is from before the count. Ungraded play now also counts as a practice day and in the sittings, or a day of only jamming would not have been one of the ten.
- **The backup reads every table at once** instead of one after another: once in a full Firefox run the read's transaction closed between two tables. It didn't come back in 80 repeats of that test, so the cause is a best guess.
- **Known limits:** keys played with no groove or song running aren't counted. A rated `solo:` run still leaves no groove or key anywhere, so "Done when" line 2 counts any groove.

### P13-T6: A Today block lasts until you've practised [built 2026-12-23, manual check pending]
**Depends on:** P13-T3. **Model:** Opus.

Today ends an Apply block at its first logged run, about 20 seconds into a block planned for 8 to 14 minutes, and a missed goal gets the same tick as a met one. The learner gets one attempt and no correction. This reverses P7-T2's return to Practice after one run.
- After a run the block stays in its mode. The result shows at prompt size with **Again** and **Next: …** beside it. Again is the yellow button (Enter) until the goal is met or the block's planned minutes are up; then Next is. Both are always there. A run in progress is never cut off.
- **Goal met:** an exercise or Answer the groove met; a Comp In time run or a lick from memory rated Good. A ladder step (Roots, Shells, Full voicing) with no wait moves to its next step inside the block, as Comp already does. Unscored blocks stay as they are.
- The keys stay dark until the block ends. It ends at Next, or when the view is left after a logged run. Left with nothing logged, the day waits at it, as now.
- **The schedule:** the block's first run is rated as now. Later runs are logged as repeats (P11-T2), which move no card. `npm run usage` counts a goal met with no help on a repeat toward its "Good with no help" days, so "Done when" below keeps its meaning.
- One suggestion per run, not a report card. P12-T3's question after a run still comes first.
- Update `docs/manual-tests/P12-T1.md` if its step no longer matches.
- **Automated:** e2e through the simulated source: a missed Three-note solo stays in Jam with its advice and Again on Enter; a met one puts Next on Enter; a second run adds a repeat and leaves the card's due date alone; leaving after a run ticks the block; the keys stay dark across runs.
- **Manual:** one taste step: the result and its two buttons, read from the stand.

**Built:** `apply.open` (`src/state/apply.ts`) now reports each run (`onRun`, met or not) apart from the block's end, and `src/state/today.ts` keeps the block open with its step, `again` or `next` (`nextIsStep` in `src/practice/blockStep.ts`). `BlockStep` (`src/ui/DayNote.tsx`) is the two buttons in all three panels; `today.enter(route)` is the one place that says what Enter does for the day.
- **The minutes are read as a run ends,** not by a timer, so the yellow button never changes while you read it. Once Next is the step it stays, even if a later run misses.
- **Rated once per item, not once per block:** a run of the same item is a repeat, but another key or exercise picked inside the block gets its own rating, or it would have a log with no card (`src/state/blockRuns.ts`).
- **A run's repeat is marked `run`** in its log, because Answer the groove already logs each answer as a `repeat`: without it one good answer would count as a met goal in `npm run usage`, and a whole run as one answer when the next call's length is chosen.
- **A Comp ladder step played to its end counts as practice,** as in P11-T7: leaving after one ticks the block. A clean one moves the ladder on and the button names the step it plays ("Play Shells"); In time is where the goal is.
- **The question first:** the two buttons come once Three-note solo's question is answered or has gone, and Enter skips it. The answer stays with the result instead of going after 2.5 seconds.
- **The result takes the take's place** in Jam (no roll or stats in a block), the head row in Comp and the foot in Licks, its first words at prompt size and the suggestion at result size: a whole verdict at prompt size would run to five lines. Comp and Licks share the view with a lane or a grid, so theirs is 36px at 1280×720. A lick's Again is its ladder's next pass, in the pass button's place. Comp's "Again in E♭ minor" is hidden in a block, so there are two buttons, not three.
- **On the last block Next reads "Finish today"** and goes to Practice. Practice no longer repeats a block's verdict, which also ends P13-T3's leftover overflow.
- **Known limit:** a run stopped early, or a groove only played along to, starts no buttons before the block's first run; P13-T7 gives the first start its yellow button.

### P13-T7: The yellow button starts the exercise [built 2026-12-23, manual check pending]
**Depends on:** P13-T6. **Model:** Opus.

With an exercise chosen in Jam, the top line says "Press Record", but the yellow button and Enter are Play, which loops the groove and checks nothing. What to do sits behind "?" until the count-in.
- With an exercise chosen, its goal shows in the panel at prompt size before the start, and the yellow button (Enter) starts it, named for it. Play becomes an outlined warm-up. Licks already takes the yellow button this way.
- During a Today block, the panel chips, old takes and the Groove, Key and Exercise pickers are hidden. Tempo and Show the keys stay.
- Free Jam with no exercise is unchanged.
- **Automated:** e2e: Enter in a Three-note solo block starts the checked run; the goal is on screen before it; free Jam's Enter still plays the groove.
- **Manual:** one taste step, joined to P13-T6's.

**Built:** `takes.step()` (`src/state/takes.ts`) is the one place that says Enter is the exercise's, and Play, the new Start button and the Enter key all read it. `today.blockIn(route)` is the practice block open there, which is what hides things.
- **The goal is a few new words per exercise** ("Solo on three notes.", `goal` in `src/practice/exercises.ts`) at prompt size, with the old "?" text under it at result size: that text at prompt size would run to six lines.
- **Start stands where Again will be,** so the yellow button holds its place through a block. In free Jam the take comes back once one is recorded, and Start moves up beside the Exercise picker; picking an exercise shows its goal again. Old takes wait behind the goal until then.
- **Enter waits for the verdict and skips Three-note solo's question** in free Jam too, as in a block: before, it started the groove over them.
- **The groove and key are named where their menus were** ("Electro-funk vamp in D minor"): with the keys dark, nothing else said the key. Comp's blocks hide those two menus too, but keep Chords, Rhythm and the ladder's steps, which are the block's material.
- **Free play hides nothing:** it's the learner's own time, as with its lit keys (P12-T1).
- **A block keeps to its own panel:** a free take recorded in a lick block used to switch to Takes, and with the panel chips hidden there would be no way back. It is saved, and shows in free Jam.
- **An ungraded jam block** (a swing-8 groove, where Answer the groove doesn't run) says what it is in the goal's place, and Play stays yellow.
- **Record starts the exercise too, from the Takes panel only.** On Mix, Chart or Licks, where nothing names the exercise, it's a free take.
- **A block takes its exercise with it when it ends.** Left chosen, it would make Enter in free Jam start a rated run nobody asked for. Leaving part way through a run stops it, unrated, as Comp and Licks already did.
- **After a run in a block the top line asks for nothing** ("Three-note solo: 8 bars, checked."): Again and Next have the step.
- **Known limit:** in free Jam with an exercise chosen, Enter pressed while bars of a take are being cut as a lick, with nothing in that row focused, starts the exercise and drops the cut.

### P13-T8: The app opens where today's plan is [done 2026-12-23]
**Depends on:** none. **Model:** Sonnet.

Anyone who has started sound here before lands on Jam, which never mentions the plan. `startRoute()` in `src/state/route.ts` opens Practice for them instead (P2-T12 chose Jam before Today existed). A link to a view still opens that view, and a first visit still opens the walk-through.
- **Automated:** e2e: a returning visit to the bare address opens Practice; specs that relied on Jam ask for it.
- **Manual:** none.

**Built:** `startRoute()` sends a returning visit with an empty hash to Practice. A mistyped link loaded afresh still goes to Jam, as before, so only the bare address moved. Sound started while the settings load counts as returning, as it did.

### P13-T9: The first groove asks for a phrase and a rhythm [done 2026-12-23]
**Depends on:** P13-T7. **Model:** Opus.

[Critique round 2](../design/critique-2026-12-23.md) read the first ten days as a teacher would. The notes and the order suit the learner, but nothing on the path asks for a funk rhythm, and one goal can't be met. Everything below moves or corrects what the app already has.
- **Target the 3rd names a scale that holds every chord's 3rd.** Over the vamp the 3rds are F (Dm7) and B (G7). D minor pentatonic and D minor blues have no B, so staying in the scale lands 2 of the 4 changes, and the goal is 3. Today opens this exercise in the first of the session's scale, the groove's own scale and its `altScales` that has them all: D Dorian here, E♭ major for the soul groove.
- **Set 1's solo block offers, in this order when new:** Three-note solo, **Pocket pickup** in D minor, **Rhythm motif**, Target the 3rd. What's due comes first, but while a new one waits, never the one just played and never due ones two days running; a phrase left unrated lets the next new one go ahead of it. This replaces P13-T2's "only Three-note solo and Target the 3rd".
- **Pocket pickup** (`src/grooves/licks.ts`) is A C D, rest, A C D, rest, C A: one syncopated cell on three notes, played from memory and graded for its rhythm. Its item is spaced like the others once rated. The same lick is never both the solo and the leads block of one day. A learner stuck on it can always go on to the next block (P13-T6's Next, or the day's Skip), without having to leave the view.
- **Feedback says only what was measured.** Three-note solo's "the rhythm carried it" (`exercises.ts`) becomes the three degrees it was played on: rhythm isn't checked there. Comp's In time run with no Rhythm chosen says it checks beat 1 of each change, so playing the groove's own offbeat stabs isn't just called late.
- Update `replay.test.ts` and `learning-design.md`'s line on set 1.
- **Automated:** for every groove and progression Today can pick, Target the 3rd's scale has each chord's 3rd; the 30-day replay offers Pocket pickup and Rhythm motif in set 1 and all four within its first ten practice days, for a learner who never rates the phrase too, and keeps P13-T2's other promises; e2e: a day whose solo block is Pocket pickup opens Licks on it in D, dark, and Next goes on without a rated pass once the block's minutes are up.
- **Manual:** none.

**Built:** `soloOffers` in `src/practice/today.ts` lists what the solo block can open, exercises and the phrase alike, and `solo` picks from it.
- **New and due take turns** (agreed with the Main Agent, 2026-12-23). The task first said "what's due still comes first", but set 1 lasts only 4 to 8 practice days, so all four came within ten days in 212 of 320 simulated learners, and never in set 1 for one who doesn't get the phrase to its rated pass (0 of 160). Now all four come within ten days in 160 of 160, for that learner too, with Pocket pickup and Rhythm motif always in set 1. Target the 3rd first comes in set 2, in E♭ major, in 36 of 160 (62 of 160 for that learner). The rule holds after set 1 too.
- **Today remembers its last solo block** (`lastSolo`, a saved setting, so it is in the backup and needs no migration), opened or skipped, rated or not. The logs alone can't tell a phrase left unrated from a 5-minute day, which has no solo block. "Two days running" therefore means two solo blocks: every other day at 5 minutes, the learner has only five in ten days, so not all four, but the phrase is always one of them.
- **The reason line stays true:** a new exercise is "New to you", ahead of a due one or not. The phrase says "Not yet played from memory", since it may have been played along for days.
- **Two grooves have no scale with every 3rd:** Neo-soul drift (Dorian holds 3 of 4) and Minor walk (2 of 3). Today doesn't offer Target the 3rd over them. Jam's picker still does, in the scale you chose.
- **Pocket pickup counts as solo when Today ranks what was hardest lately.** Counted as a lead, a few misses put a block of that one lick in place of solo, in some runs for more than ten days in a row. So missing it never brings a leads block. Once set 1 has passed it comes back in the Licks picker, marked due, and in a leads block when other licks earn one or no comping is open yet.
- **A lick's play-along pass is a run** (`src/state/apply.ts`), as a Comp ladder step is: Again names the ladder's next pass and Next stands beside it from the first one, yellow once the minutes are up. Leaving after one ticks the block. Listen isn't a run: nothing was played.
- **Comp's line** with no Rhythm chosen: "You came in late on every change, about 120 ms: with no Rhythm chosen, only beat 1 is timed, so land there." The two-hands bass keeps its old line, as a bass note belongs on the change.
- **Three-note solo's line** when met: "Only your three: 1, ♭3 and 5." It no longer says "for 8 bars" either: eight notes in all are checked, not a note in each bar.
- **The Licks panel shows the day's place** ("Today, block 2 of 4") in a block, as Jam and Comp do: with the phrase, every learner meets a lick block on the second day.

### P13-T10: The ten days stay on the vamp, with time to play [done 2026-12-23]
**Depends on:** P13-T9. **Model:** Opus.

[Critique round 2](../design/critique-2026-12-23.md) played several simulated days. Nothing breaks, but the days are thin, and soloing leaves the first groove too early. This is the last change to the daily path before the ten days.
- **Soloing and comping stay on the first groove until it's learned.** Now Today's groove follows `currentSet`, so ratings on the drills alone move it to the soul groove in E♭ around practice day 6 to 9, even when no goal over the vamp was ever met. Instead Today's solo, comp and Answer blocks stay on the vamp until Target the 3rd and the vamp's progression (`prog:dorian-vamp:D`) have each been rated Good or better once. The drills go on to set 2 as they do now. This is the phase's own goal: one groove, then a second.
- **A block gives time to play.** Next becomes the yellow button once the goal is met **and** a third of the block's planned minutes have passed, or when the minutes are up. One good 20-second run used to be enough, so a 30-minute day took 6 to 16 minutes. Next can still be pressed at any time.
- **Comp keeps its tempo from day to day.** A Today block that opens at In time turns the tempo ramp on and starts where the last passing run left it, or at the ramp's start. Now it opens at full tempo with the ramp off, the day after a pass at 76 of 108 BPM. This closes the ramp's `shortcut:` in `src/state/groove.ts`. A setting is enough: no Dexie change.
- **Bug: Comp's advice can hide why a run failed.** With every chord right, one large leap and three changes over 40 ms off, it says "Move less from Dm7 to G7" and never mentions the timing. A missed run names what made it miss.
- **Automated:** the 30-day replay keeps every solo and comp block on the vamp until both ratings exist, with a learner who never gets them staying there, and keeps P13-T2's and T9's other promises; `blockStep`'s table covers met early, met late and time up; e2e: an In time block opens at the last day's tempo; a unit test reproduces the advice bug.
- **Manual:** none.

**Built:** `planToday` takes every log of the two goals (`FIRST_GOALS`), however old: the 14 days of logs it ranks by would send the learner back to the vamp two weeks later. A Good on a block's later run counts, as `npm run usage` counts it. A run with help on the keys doesn't: it is rated Hard at best, and the phase's goal is dark keys. So a block can say its goal is met while the vamp still holds.
- **Until both are Good,** solo, Comp, Answer the groove and the hour's free jam are over the vamp in D minor. Comp takes no other progression meanwhile, not even a due one, and there is no Comp block before the vamp's chords are open (Answer the groove fills it). A leads block still follows the licks you've rated, but only in a place solo and Comp leave: ranked by what was hardest, one practised lick kept Comp or solo out for up to 27 days (found in review). The session's end link is unchanged: it shows a new drill's own groove, and isn't a block.
- **When that is:** of 80 simulated learners on 30-minute days, half have both by practice day 5, nine in ten by day 10 and all by day 15.
- **Never the same solo exercise twice running** while there's another. T9's rule covered only the time a new one waits, and set 1 no longer ends by itself: a learner stuck on Target the 3rd got it up to 23 blocks in a row, and one who never rates the phrase got that. Now a due exercise waits at most three solo blocks (five with the phrase never rated). With nothing due, the longest unplayed comes ("Its turn again"), not the least settled, which kept picking the same one.
- **15-minute days** have one block, and it went to the harder of solo and Comp, so some learners got no Comp in 30 days and could never have left the vamp. Until the goals are met the two take turns (`lastSolo.comped`): Comp comes by the third day, and half have both goals by practice day 11, nine in ten by day 19. A 5-minute day is drills only, so it brings the goals no closer.
- **Known limit:** the drills can pass set 2 before the goals are met (about 1 learner in 20 on 30-minute days, half on 15). The blocks then go from the vamp to the 12-key stages' material, past the soul groove.
- **Time to play:** the button is chosen as a run ends, never while you read a result, so Enter can't change meaning under your hand. A goal met early is remembered for the block. A third of the shortest block (5 minutes) is 100 seconds, over three runs at the ramp's slowest.
- **Comp's tempo** is a saved setting, each progression's next BPM after its last passing run (`ramps`), so it is in the backup. Any passing run sets it, in free Comp too. A block that closes turns its ramp off, also when another opening replaces it inside Comp. In free Comp the Ramp tempo box still starts at 70%, as its "?" says.
- **Follow-up from the acceptance check:**
  - After a phrase block, Comp opened at 108 BPM about half the time, not at its kept tempo. React closes the Licks panel after Next has opened Comp, and closing it set the groove's own tempo whatever had happened since. It now gives back only a tempo its own last pass set, if nothing else has set one since: a flag, not a comparison, as the slow pass and the ramp's start are both 76 BPM. So a tempo set by hand in Licks after a pass now stays on leaving. The unit test plays both orders, and an e2e holds the panel's closing back until Comp is set up. No other mode's leaving touches the tempo after the next one opens: Comp's runs before the new view shows, and the lab's and Match's put back only sounds and the split.
  - In the Licks panel the top line names the panel's step ("Listen: a lick in D minor pentatonic."), and the transport shows Enter only while something plays (Enter stops it) or when no lick fits. The panel's own button gives up its yellow and its Enter while anything plays, its "Jam with it" included, and to the day's next block.
  - A top bar tab clicked with the pointer lets go of focus, so Enter is the view's step. Opened by key, it keeps the focus.
- **Comp's advice:** a missed run's line is chosen only from what kept it from Good: the chords or roots under 7 in 8, or the timing or rhythm under 3 in 4. Leaps never cost a Good, so only a passing run hears about them. The same fix covers a chord shortfall hidden by a lower but passing timing share.

### P13-T11: Day 1's take is there on day 10 [done 2026-12-23]
**Depends on:** P13-T10. **Model:** Opus.

[Critique round 3](../design/critique-2026-12-23-round-3.md). "Done when" compares a one-minute take from day 1 with one from day 10, but the first drops off the list within days.
- **Every saved take can be found.** Runs of an exercise never push a free take out of sight. A take says which exercise it came from, and free takes come first. Takes saved before this have no exercise recorded and must all stay reachable, day 1's among them. An optional field needs no Dexie version; backups with and without it import.
- **A take shows its date,** so two Mondays differ.
- **Recording shows the time passing** in place of "No takes yet".
- **Replay gives Jam back** its groove, key, tempo, scale and count-in, as it already does Loop.
- **Song says where its take went,** with a way to it.
- **Automated:** a free take followed by 21 exercise takes is listed, dated and replays after a reload; the same for takes with no exercise recorded; the time advances while recording; Jam's settings return after a replay stops or ends; a backup round trip keeps the new field.
- **Manual:** none.

**Built:** a take's optional `exercise` is the exercise's id, null for a free take, and absent on takes saved before this. `parseTake` keeps it, and drops one it can't read rather than the take, so one odd row can't reject a backup.
- **The list** has no limit. It is grouped: free takes, then "Earlier takes, free or an exercise" for those that don't say, then exercise runs, the newest first in each. Jam opens on the first, so on day 10 that is your newest free take and not the last exercise run. A day 1 take recorded before this ships is an earlier one, found by its date and its length. After a run, its own take still shows with the verdict.
- **Every take loads at start,** notes and all: 200 takes of 500 events read in about 60 ms and 1,000 in 0.3 s, in both browsers. The `shortcut:` in `src/storage/db.ts` says when to read the notes on demand.
- **The label** starts with the date in place of the weekday, with no year. It has to show whole beside Save as lick's row at 1280, so an exercise's run names the exercise and the groove but not the key and tempo, and that row's gaps went from 16 to 12 px and its name box from 11 to 10 characters.
- **The time** shows in the Takes panel whenever a free take records, not only the first, and matches the length the take is listed with (the count-in included). It takes the place of the last take's roll, whose buttons were dimmed then. An exercise's run keeps its goal there, as its length is fixed. Comp, Song and Jam's other panels show no time.
- **After a replay** Jam gets its groove, key, tempo, scale, count-in and Loop back, and your chart its own key, as the groove stops. That is before a Today block sets its own, so a block's groove and Comp's kept tempo are safe. What you set during a replay stays, except a scale picked for the take's groove when Jam's is another. A replay still plays on into another view, as before, so Comp's Chords menu now stops it before it reads the groove and key. **Fixed 2026-12-23** ([critique round 4](../design/critique-2026-12-23-round-4.md)): over your chart, the take's key was saved as the chart's own while it replayed, and a reload or a backup then kept it. The settings now take `ownChart()`, the chart the replay will give back; what you change meanwhile, such as the help level, is saved as ever. Jam's groove, key and tempo were never saved: any reload, with a replay or without, opens Jam on the vamp in D minor at 108.
- **Song's line** is in the top bar, which was empty there: "Your take is in Jam's Takes.", its link opening that take. It stays until the next recording over a song.

### P13-T12: Learn opens on this groove [built 2026-12-23, manual check pending]
**Depends on:** P13-T10. **Model:** Opus.

[Critique round 3](../design/critique-2026-12-23-round-3.md). Learn opens on a D minor triad among 30 chips, two menus and four buttons, with the groove's own chords last and its solo scale missing.
- **Learn opens on the groove being practised:** its chords and its solo scale come first, with the first of them shown.
- **The rest folds away:** the 12 roots and "Their own V7s" stay one click off. Nothing is removed.
- **Automated:** on a fresh open, Dm7, G7 and D minor pentatonic are each one click away; every chord and scale reachable today still is.
- **Manual:** one taste step, the screen read from the stand.

**Built:** Learn opens on the groove's name, its chords and its solo scale as chips, the first chord shown at prompt size with its notes, how it's built, Hear it and Drill this. One button, "All keys and voicings", unfolds everything the screen had; "Just this groove" folds it again. That is 3 chips, no menu and 3 buttons, from 30 chips, two menus and four buttons.
- **The groove being practised** is Today's, by P13-T10's own rule (`blockSet` in `today.ts`, now exported): the vamp in D minor until both of its goals are Good, then the set the drills are on. After the vamp, a running day keeps the groove of the block it is at, so a goal met halfway doesn't change it. Before, not even a leads block on a lick rated in another key moves Learn off the vamp. Past the sets it is Jam's. The vamp shows until that is read, and is what a new learner or an unreadable database gets.
- **Learn's groove is its own.** Its picker used to change Jam's groove, key and tempo too (P3-T14). Now nothing picked in Learn changes another view, so it isn't locked during a take either. A groove transposed in Jam is on the list under its key ("Neo-soul drift in E minor"). Comp it still opens Comp, over Learn's groove when the progression fits it.
- **Folding goes back to the groove:** its chord or scale stays, in root position, and anything else gives way to its first chord. Drilling a chord from outside the groove and coming back finds Learn still unfolded, on that chord.
- **A pick goes with its groove:** when Learn moves to another groove, its first chord shows, unless a key was picked in Learn, which stays with what was picked. (Found in review: "D minor pentatonic" stayed up under the soul groove's E♭ major.)
- **"Their own V7s" now show under a key's 7ths too,** with slimmer chips to make the room (P8-T3 had left them out). They'd otherwise be two clicks from Dm7.
- **Folded, G7 is the vamp's own chord:** it doesn't say "It leads to C7", and Hear it plays only G7, as the vamp goes back to Dm7. Unfolded, both are there as before.
- **The readout spells by the key Learn shows,** also before one is picked, so Jam on a groove in another key doesn't change the names.
- **Known limit:** a groove, a key or a chord picked in Learn stays until the page reloads, as before. A tab left open overnight opens on what was last shown, with the groove's chips above it.

### P13-T13: Firefox times the first groove right [done 2026-12-23]
**Depends on:** P13-T10. **Model:** Opus.

A bug on the daily path, from [critique round 4](../design/critique-2026-12-23-round-4.md). In Firefox the first groove after every page load is mapped 46 to 91 ms late, so playing on the beat is scored early: a perfect Comp run was logged Hard, and a take recorded first is stored early.
- **The clocks are paired at one moment.** Every place that maps an audio start to performance time (Comp's runs and its steps, takes and their replay, licks, calibration) gets a pair that building the sounds can't skew.
- **Calibration too:** find out whether a calibration made as the first sound of a visit was skewed the same way, and say what a learner who has one should do.
- **Automated:** in both browsers, the first groove after a load scores notes on the beat as on time, to within 15 ms, for Comp, a solo run and a take's replay; the test fails on the old code in Firefox.
- **Manual:** none.

**Built:** `createClockReader` (`src/audio/latency.ts`), behind the engine's `clock()`, so no caller changed. The Main Agent's reading of the cause was right: the error was the length of the task that built the sounds (51 to 107 ms), plus 0 to 12 ms that Firefox's clock is behind between tasks.
- **The mapping:** the engine reads the clocks on each of Tone's context ticks (every 50 ms) and `clock()` gives the truest of the last second's. A held clock errs one way only, so that is the one putting a sound earliest. Ten loads each, against the browser's own clocks: Firefox's first groove is within 3 ms (was 58 to 118 late in my loads, 46 to 91 in the critic's), its later ones too (were 3 to 15 late), and Chromium's within 0.1 ms (was 0.8). Live notes and the input path are untouched.
- **The groove's start was wrong too.** It was one look-ahead (100 ms) after the held clock, so it came as little as 0 to 40 ms after the build, and was already past in the slowest. With the build slowed to 0.9 s, the first click sounded 0.8 s late and the second was lost. The start now counts from the end of the build.
- **Calibration wasn't skewed by a build,** first sound of a visit or not: it reads the clocks before it makes its click. It had the 0 to 12 ms (6 on average). So a saved Firefox offset can now read notes up to 12 ms late, against a 40 ms window: nothing needs doing, and calibrating again removes it. Saved offsets, takes and ratings are left as they are, so a take recorded first after a load in Firefox before this fix stays stored early.
- **Known limit:** in the first half second of sound there are few readings or none, so a run started then can be about 12 ms off in Firefox (Record was 58 to 70), and in Chromium, whose timestamps read early at first, such a take was 12 and 22 ms early in 2 of 28 tries. **Closed for licks** (2026-12-23, a side job after this task): a lick's step, the one graded start that works with sound off, waits for the clock to settle (`audio.hold`, [`architecture.md`](../architecture.md)), and 60 first passes in each browser were at most 7 ms late in Firefox and within 0.1 in Chromium. Play and Record are disabled until sound runs and still start at once, so the limit stays for a press on them in that half second: making them wait too was tried, and put a dead half second on buttons already lit.
- **Tests:** `tests/e2e/first-groove.spec.ts` times the beat from the browser's clocks, as the app's own origin can't show this bug. Three of this task's four tests fail on the old code in Firefox; the fourth starts a groove as sound comes back from a pause, and guards the engine's forgetting of old readings.

## Open questions
- Which browser and address does the learner practise in? Progress is kept per browser and per address, so days split between Chrome and Firefox, or between the live site and `localhost`, are two learners to the app. If they are split, the fix is to pick one and import the other's backup, not to build sync.

## Done when
**The user has practised on this path for ten days** and `npm run usage` on a fresh export shows, over the Electro-funk vamp in D minor:
1. the Dorian funk vamp's In time run rated Good with no help, on two different days;
2. Target the 3rd or Three-note solo met with no help, on two different days;
3. Answer the groove rated Good once.

The path is ready as of 2026-12-23 (180f3e0, P13-T10’s follow-up): the days start with the user’s next practice. From then on the daily path (Today, the drills, the exercises, Comp) changes only to fix a bug, so the first day and the tenth are the same app.

Record a one-minute take on the first day and another on the tenth, and compare them by ear.

**The user lifted this pause and the freeze on the daily path on 2026-12-23** ([Phase 14](phase-14-worth-coming-back-to.md)); the three lines above still say whether the path works. As first agreed: **No Phase 14 is planned before then.** Until the export is read, only bugs met while practising get built. If the ten days happen and a line above isn't met, the next plan works on that line only. If they don't happen, the next plan is about why, not about features.

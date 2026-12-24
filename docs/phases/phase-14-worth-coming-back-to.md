# Phase 14: Worth Coming Back To

**Status:** see `PLAN.md`. Approved by the user 2026-12-23, with [critique round 5](../design/critique-2026-12-23-round-5.md)'s six changes. **Depends on:** Phase 4 (soloing exercises), Phase 6 (licks), Phase 12 (Answer the groove), Phase 13 (Today on one groove). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (its Instructional-design checklist applies to every line below).

## Goal

The practice day works, but the music around the learner is thin: they are asked to solo without hearing a solo, over a band that never changes, without the slides and bends they came for, reaching for the laptop after every try. This phase makes the first groove sound and feel like playing.

Every change answers to the user's three questions (2026-12-23):
1. Is this going to be useful?
2. Does it benefit the learner and help what they learn stick?
3. Is it easy to use?

## How this phase runs
- **Little testing by the user.** No task adds a file to `docs/manual-tests/`. A task whose result is a matter of taste ends with at most one yes or no question under **Ask**, answerable by opening the app and listening once. The builder answers it first and says why. The Main Agent asks it.
- **One good version, not an audition.** Build the version you'd ship. No candidate menus.
- **A critique after each wave,** by someone who didn't build it, against the three questions. What it finds becomes the next tasks here, or goes to `docs/backlog.md`.

## Out of scope
- New grooves, sounds or screens; a change to the theme. (Song’s two tasks were added 2026-12-23, from [its critique](../design/critique-2026-12-23-song.md).)
- Removing Song: the user will play over their own songs (2026-12-23).

## Tasks

### P14-T1: The pedal goes again [done 2026-12-23]
**Depends on:** nothing. **Model:** Opus.

A pedal tap moves a drill on, but at Start, Again and Next in a solo, lick or comping block only Enter or a click works. A run lasts about 20 seconds, so a 14-minute block means reaching for the laptop dozens of times.
- While nothing plays, a pedal tap does what Enter does (the yellow button) in a Today block and for a chosen exercise: Jam's exercises, the lick ladder, Comp's ladder.
- The tap is the drills' own rule (`TAP_MS`, `src/state/drills.ts`): lifted within the time, no key down at the lift, no note under it. Share that code, don't copy it. It works in every pedal mode.
- **Never by accident.** A tap counts only if the foot goes down after the verdict or the Start button shows, so lifting off the last chord doesn't start a run. Nothing while a groove, count-in or replay plays, and nothing in free Jam or Comp with no exercise or run chosen: there the pedal is only a pedal.
- Once a pedal has been seen, the yellow button says so beside Enter.
- Hook in where Enter is decided (`src/ui/GroovePanel.tsx`'s key handler, `today.enter`, `takes.step`, `licks`), so the two can't disagree. P14-T3 is changing `src/ui/TakesPanel.tsx` at the same time: stay out of it if you can.
- **Automated:** e2e through the simulated source: a tap starts a run, starts another at Again and goes on at Next, in Jam, Licks and Comp; a pedal held across a run's end does nothing at the lift; a tap with a key down, in free Jam, and during a run does nothing.

**Built:** `src/state/step.ts` decides the step once: `nextStep`, which Enter's handler now calls, and `handlePedal`, which runs the same step on a tap. The tap rule moved out of `drills.ts` into `src/input/tap.ts` (pure, unit-tested in all three pedal modes), and the drills use it from there.
- **What counts as showing:** the step must be there when the foot goes down and again at the lift. A take still saving and a lick pass still being graded (0.3 s) have none, and neither has an open sound or pedal drawer, where the pedal gets tried out.
- **Stricter than a drill's tap in one way:** no key may be down when the foot goes down, either. A short bent or pedalled note between runs often ends key first, and would have started a run or left the block.
- **An unscored practice block** (a jam on a swing-8 groove, or Comp on a groove's own chords): a tap presses its Play, which is its Start. The day's closing Free play jam is free Jam, so there it doesn't. Once it has counted, its Next in the top line is Enter's alone, because you're playing freely there and a dab of the pedal shouldn't change the screen. That button names no pedal.
- **Three-note solo's question:** a tap skips it, as Enter does. Otherwise going again would mean 12 seconds' wait or the laptop.
- **The pedal never stops anything,** and it can't start sound (browsers want a click or a key), so the button names it only while sound is on.
- **The label:** `Pedal` beside `Enter`, from the first press of the visit. Again and Next went from 400 to 456px, so the pedal's key cuts no title that fitted before, and Comp's Play keeps the room for both keys.
- **`TakesPanel.tsx`:** one line and its import, for Start's label.
- **Left out:** the next block's button on Practice's end screen, once a day, is still Enter or a click.

### P14-T2: The band plays an arrangement [done 2026-12-23]
**Depends on:** nothing. **Model:** Opus.

Every groove's drums are one bar, repeated, with no fill. The Electro-funk vamp repeats exactly every 8.9 seconds, and it is the learner's only groove for the first weeks.
- The four funk and soul grooves (`src/grooves/library.ts`) play an 8-bar form: today's pattern, then a slightly fuller second half, and a short fill in bar 8 that leads back to the one. The bass and the chord stabs each get one small variation too. The vamp comes first and gets the most care.
- **As data.** Each pattern already loops on its own length (`Groove.drums`, `bass.steps`, `chords.steps`), so a longer pattern needs no new engine code.
- **The learner still finds the one.** The backbeat stays on 2 and 4 outside the fill, the bass plays the root on each chord change, and the fill is quieter than a solo over it. An 8-bar run starts at bar 1, so the fill closes it.
- **Nothing that reads the groove breaks:** Answer the groove's calls and gaps, Comp's timing and Roots step, licks' `fitsAt`, Learn, the chart editor, and replays of takes already saved.
- The jazz grooves stay as they are: their bass already varies.
- **Automated:** tests on the data for the rules above; the sound audit's targets still hold for each groove (`src/dev/audit.ts`, `soundTarget.ts`).
- **Ask:** "Play the Electro-funk vamp for a minute: is this good?"

**Built:** the four grooves in `src/grooves/library.ts` are longer patterns over the same loop: id, key, tempo, `bars` (4) and progression are unchanged, and bars 1 to 4 are note for note the old bar.
- **The form:** bars 5 to 7 add to the drums and take nothing away; in bar 6 one chord moves, none is added; bar 8 fills. The vamp gets a clap on 2 and 4, a kick under the bass's octave and a ghost snare; in bar 6 the kick, bass and stab land together on the "and" of 4, into the IV; in bar 8 the hats stop on beat 4, the snare climbs, the last stab rests and the bass goes G, B, C up into D. The others: running 16th hats (Soul groove), ghost snares and an open hat (Slow jam, Neo-soul drift), each with its own fill and bass lead-in.
- **The one:** the bass plays the root on the first beat of all eight bars, so it holds under a run or a chart with a chord a bar. New bass notes are chord tones plus the vamp's 4th, which its old bar played too: over a major 7th (Major I–IV run on the vamp) it is outside the key for one 16th, as before. Slow jam's backbeat is on 3 (half-time), so the test holds it there, not on 2 and 4.
- **The fill** is at most the last beat and a quarter of bar 8, softer than the backbeat, and always in a gap of Answer the groove, never under a call.
- **Sound audit:** it now measures each four-bar half by itself (`from` in `GrooveRenderSpec`: the vamp renders in 3.9 s for 4 bars and 16.5 s for 8). Every target holds unmoved: the drums gain 0.7 dB in the vamp's second half and 0.2 to 0.3 in the others, no mix moves more than 0.2 dB, and the vamp's fill bar measured 3.5 dB under a lead's level (the others 5 dB or more). No standing check for that: a lead is so far over the drums that none could fail; the data test holds the fill under the backbeat instead.
- **Known limits:** the form counts from the groove's start. With Loop off a groove still ends after its chords' 4 bars, before the fill (its help line now says so); a 9-bar Comp run has its fill in bar 8; a chart gets one every 8 bars whatever its length.
- **Not judged by ear:** whether the fuller half feels like a lift, and whether the fills feel good.

### P14-T3: Hear one before you solo [done 2026-12-23]
**Depends on:** nothing. **Model:** Opus.

The soloing exercises ask for music without playing any. Three-note solo says "make it move with rhythm alone" to someone who never has. Phrases and Answer the groove play first; these don't.
- **Hear one** plays a short example solo over the groove, on the learner's sound, the keys lighting as Listen does for a lick. It isn't a run: nothing is recorded, rated or logged, and it doesn't end a Today block.
- While an exercise has never been rated, Hear one is the yellow step, then Start is. After that Start is the step and Hear one stands beside it.
- After it, one line hands over: borrow its rhythm, choose your own notes. The learner should answer it, not copy it.
- **The examples** are original, written as data in tonic-relative semitones like `src/grooves/licks.ts`, so they play in any key. Two each for Three-note solo, Rhythm motif, Target the 3rd and Slide into it, played in turn; one each for Play two, rest two, Space and Blue note. Make them phrases a beginner could aim at: a clear rhythm, real rests, an ending.
- **Automated:** each example meets its own exercise's goal by the app's own check (`src/practice/exercises.ts`), in every key and over every groove Today offers it on; it stays in the keyboard's range; e2e: a new exercise opens on Hear one, then Start; hearing one logs nothing.
- **Ask:** "Press Hear one on Three-note solo: does this help you know what to play?"

**Built:** `src/practice/examples.ts` holds eleven original examples and `takes.hear()` plays them.
- An example lasts the whole run (8 bars, 12 over Medium swing), with the count-in, so the test checks it exactly as the learner's own run is checked. Three-note solo's examples play their three notes in the count-in, as the learner does.
- Target the 3rd and Slide into it are written as steps of the pentatonic from each bar's chord tone, not from the tonic: the grooves have seven progressions, and no fixed line lands on all their chords. The other lines carry a minor and a major value.
- Only the sounding keys light. Listen also marks a lick's next key, but this is to be answered, not copied.
- One stopped part way counts as heard, so Start is next and Enter can't loop. What was heard, and which example comes next, last until a reload: nothing new is stored.
- A pedal tap (P14-T1) takes it as Enter does, since both go through `takes.step`. A tap can't stop the example; Enter can.
- The hand-over ("Now you: borrow its rhythm, choose your own notes.") takes the place of the exercise's own line and of the last verdict, until the next run starts; an example stopped before its first note doesn't show it. In a Today block Hear one stands beside Again, and Next stays.
- Known limit: over Medium swing and Minor walk a pentatonic line holds a few notes a half step above a chord tone. They come only after both groove sets.

### P14-T4: Slides and bends on the first groove [done 2026-12-23]
**Depends on:** P14-T3, P14-T5. **Model:** Opus.

Smooth, pitch-bent synth leads are what the learner came for (`PLAN.md`). Slide into it waits until after the first groove, and no exercise asks for a bend.
- **Slide into it** joins the first groove's solo steps (`FIRST_SET`, `src/practice/today.ts`), early: within the first four practice days in the replay test. The steps already there still all come within ten, or say in `Built:` what gave way and why.
- **A new exercise, "Bend into it":** bend up into a note of the scale with the pedal, in at least two phrases. The keyboard has no bend wheel, so the exercise puts the pedal in Bend mode for its runs and gives back the learner's own mode after, however the run ends. Takes already store bends, and `src/analysis/solo.ts` already counts them.
- Today offers it only once a pedal has been seen; Jam's menu always has it, and there the laptop's bend works too.
- It comes with two Hear one examples (P14-T3) and one line that says what the foot does, before the run.
- `FIRST_GOALS` stays, so nobody's progress moves back.
- **Automated:** the check, met and missed; the pedal's mode is given back after a finished, stopped and left run; the replay test's days.
- **Ask:** "Try Bend into it: does it feel like the sound you want?"

**Built:** `FIRST_SET` is now Three-note solo, Slide into it, Pocket pickup, Rhythm motif, Target the 3rd, then Bend into it; `src/practice/exercises.ts` checks the bend and `src/state/takes.ts` borrows the pedal for its runs.
- **Days, in the replay test:** Slide into it comes on practice day 2 at 30 minutes a day, day 3 at 15 or 5. The steps already there still all come within ten at 30 minutes. What gave way is the short days, where solo gets every second block: Target the 3rd comes by day 15 there, not 11. It is one more step ahead of it, and moving the 3rds up instead put Rhythm motif as late as day 25. The first groove's two goals follow the 3rds, so they are met a few practice days later too.
- **Bend into it is last,** after the 3rds (day 9 to 12 at 30 minutes, with a pedal), so it holds none of the first groove's goals up. From the second groove on it follows Slide into it.
- **What counts:** a bend up that begins with the note or after it, goes all the way, and is held 100 ms (the default bend time) before the key lets go, in two phrases or more. A foot already down as the note starts isn't a bend into it.
- **The run borrows two settings:** the pedal bends, and a bend goes to the next scale tone, so a full bend is always in the scale. A mode or amount picked during the run is the learner's and stays. Only the learner's own is ever saved, so a reload mid-run loses nothing.
- **Leaving Jam stops the run,** unlike the other exercises, which play on under another view: the pedal would bend there.
- **Takes didn't store a pedal's bend:** they stored the press, and not what it did, so nothing counted it and a replay in Sustain sustained. A pedal bend is now stored as a bend, in every take over a groove or a song. No format change; older takes stay as they are.
- **The foot's line is the goal itself** ("Bend held notes up with the pedal."), as Hear one's hand-over takes the other line's place just before Start.
- **The pedal is remembered** (`pedalSeen`, a new setting, no migration), as the visit's own flag forgets it on a reload and Today plans before the first press.
- The two examples bend only from ♭3 and ♭7, or 2 and 5 over a major groove: the next note up is a whole tone away in every scale those grooves offer.
- Known limit: with a bend time set slower than 100 ms, a bend can count a moment before it has arrived.

### P14-T5: Every day has music in it [done 2026-12-23]
**Depends on:** nothing. **Model:** Opus.

A 5-minute day is only drills, and 5 is preselected, so the default day has no playing in it. "Today's session" names both the whole day and its first few minutes.
- 15 minutes is the default for someone who hasn't chosen. A saved choice stays.
- A 5-minute day is a few drills, what's due first, then one short solo or comping block on today's groove. Due items left over wait for the next day, and the plan says so only if it matters to the learner.
- The day and its first block get different names, everywhere they show.
- A pedal tap also takes the yellow button on the drills’ end screen (P14-T1 left it to Enter), so a day runs from its first drill to its last solo without the laptop. Use `nextStep` in `src/state/step.ts`.
- **Automated:** the replay test at 5, 15 and 30 minutes: every day has a playing block; at 5 minutes reviews don't pile up without end (say in `Built:` how far they run behind); a saved 5 stays 5.

**Built:** `TODAY.core` (`src/practice/today.ts`) says how many drills each day has time for, and `planSession` keeps to it (`places`): 8 on a 5-minute day, 40 on the others, so no day's drills can crowd out its playing.
- **A 5-minute day** is 2 minutes of drills, then 3 of playing. The most overdue come first, about a third of them ear items at most. A new item takes two places, its expected repeat included, so new items come only on days the reviews leave room.
- **How far reviews run behind** at 5 minutes, over 60 practice days, daily and every second day: a mostly-Good learner leaves at most 5 for another day, none over 3.4 days late. One who misses a quarter leaves at most 7, none over 4.0 days late. The price is the second learner's new items: up to 24 practice days in a row with none, and the second groove's set passed after 13 to 59 of them, against 10 to 13. Six drills were clearly slower.
- The plan mentions what's left over only when more wait than the next 5-minute day could take: "8 of the 17 due, oldest first. A 15-minute day gets through more."
- **The one block** alternates solo and Comp (solo until a chord is open), always on today's groove, even after the first groove's goals. Licks, Answer the groove and progressions due over other grooves need 15 minutes.
- **Names:** the day is "today's practice" and its first block is "Drills" everywhere: the button, the plan, "Drill 3 of 9", "End drills", "Drills done." Practice more is now only the button after a finished day.
- **The default:** only settings that differ from the defaults are saved, so a 5 picked while 5 was the default left no trace. Everyone on 5 moves to 15 once; a 5 picked from now on stays.
- **The pedal:** the end screen's step moved into `nextStep`, with Enter's one-second grace, so the tap that ends the last drill doesn't also leave the screen. The button names both keys. The day's first Start still needs Enter or a click, because browsers don't start sound from a pedal.
- With two blocks on every day, the start screen's grid is as small at 5 minutes as it was at 15 (17 px cells for the tallest track, 16 is the floor).

### P14-T6: This groove's choices first
**Depends on:** P14-T1, P14-T3. **Model:** Opus.

Comp's Chords menu offers 17 progressions and six rhythms to someone learning one, and Jam's Exercise menu nine exercises in one flat list.
- Comp's Chords and Rhythm, and Jam's Exercise, group what suits the groove playing first and the rest after. Nothing is removed, and every choice stays reachable.
- The dock's "Playing" and "Held notes" show only when they say something, without the row jumping.
- **Automated:** each menu's first group for each groove; every option still there.

### P14-T7: Answer the groove says whose turn it is [done 2026-12-23]
**Depends on:** P14-T1, P14-T3. **Model:** Sonnet.

Nothing on screen says when to listen and when to play, and a run with no notes ends with the last take's advice back (`docs/backlog.md`, critique round 1).
- "Listen" while the call plays and "Your turn" in the gap, readable from the stand and on time with the groove. Drawn as the other live lines are, with no React render per note.
- A run with nothing played says so, in one line that says what to do next.
- The reply separates its degrees ("5, then ♭3").
- **Automated:** the words change on the bar; a silent run's line; no stale advice.

**Built:** while the run plays, "Listen" or "Your turn" stands at prompt size where the goal stood, and changes on the bar by the groove's own clock.
- **The look:** "Listen" is muted and "Your turn" full bone. Neither is yellow, which is the next step's. "Listen" shows from the count-in.
- **The reply goes for your turn:** it shows from half a beat into the next call until your turn, about 3½ beats, because under "Your turn" it read as the notes to play now.
- **The reply:** "Right: 1, ♭3, then 5."
- **The long how-to** no longer shows during the run, only before it: its three lines moved the cue when a one-line reply replaced them.
- **A run with nothing played,** in any exercise: "No notes came in. Next time, play when it says Your turn." (the others: "… play over the groove."), with Start beside it in place of the last take. It names no button, since the yellow one can be Start, Hear one, Again or Next. A press of the pedal alone counts as nothing played, and saves no take. A silent run you stop yourself only asks again.

### P14-T8: Pick the key and play over the song [done 2026-12-23]
**Depends on:** nothing. **Model:** Opus.

The user will play over their own songs. Once they confirm the key, Song says "Playing in G minor." and the keys stay dark; help needs a chord chart, which takes 60 to 80 presses.
- **A key is enough.** With a key confirmed and no chart, the keys show that key's pentatonic for the whole song, with the help the learner chose for the keys, as if the chart were its home chord. The line names the scale ("Solo in G minor pentatonic."). A chart still takes over where it has a chord.
- **Opening bars can be empty.** A chart that starts at bar 5 is fine: before its first chord the keys show the key's scale. This lets the learner write only the section they loop.
- **Enter plays and pauses the song** wherever the focus is, as in Jam, except in a field that uses it.
- **Record goes round the loop.** It starts at the loop's start and keeps going until Save take, instead of stopping after one pass.
- **Automated:** the keys' harmony with a key and no chart, with a chart, and before its first chord; charts saved before this still read the same; e2e: Enter after picking a key and after dragging a loop; a take over two passes of a loop replays in time.

**Built:** "no chord" is a chart step with an empty numeral, not a separate offset, so one rule covers a song with only its key, a chart's empty opening bars and a loop over them: the keys show the home chord's tones over the key's pentatonic, while the readout ("Bar 2 → Cm7"), the roll and the take's stats claim no chord. A chart shorter than the song still starts again from its top, its empty bars included. Jam's own chart still needs a chord in bar 1, because its band has to play one. **Enter** shows on Play, as in Jam (the controls row's gaps went from 16 to 12px for it), and a pointer now lets go of the button it pressed in Song's card, so Enter is the song's after a key chip, a speed or a loop drag; a button reached by Tab keeps its own. Escape closes the Chords panel from anywhere, since a click in it no longer holds the focus. **Record** goes back to the loop's start wherever the playhead was. The player loses 60 to 110 ms at each wrap (measured in both browsers), so the take leaves that out and a replay times every round from its own start: three rounds replayed within 30 ms of each other (71 ms at worst, in Firefox on a busy machine). A loop set by `[` and `]` that isn't whole bars still keeps the song's bar lines, each round counted as whole bars. The loop is stored in the take as an optional field, only once it has gone round, so older takes and one-pass takes are unchanged. Known limit, as before: the song's clock reads up to about 45 ms off as it starts, the same when recording and replaying.

### P14-T9: Song gets the beat and the chords with fewer presses
**Depends on:** P14-T8. **Model:** Opus.

On two made-up test songs the app got the tempo wrong on one (128 for 96) and could not be put right without about 17 presses: eight good taps gave 96.0 but left every beat 158 ms off. The better chord guesses sit behind a button most people won't press, and each bar is accepted one Enter at a time.
- **After a tapped or typed tempo, find the beat again** at that tempo, instead of keeping the wrong guess's place. Nudging stays for the rest.
- **Offer the tempo as a guess:** the first line about it asks the learner to check it against the song, with the ways to fix it beside it.
- **Use all** writes every guess at once and can be undone in one press. Bars the learner wrote stay.
- **Sharper guesses first.** Where the guesses are offered, Sharper guesses is the first step, with its download size. The model still loads only when asked (the decision of 2026-12-08 stands).
- The empty Song tab says the app remembers a song's key, tempo, loop and chart when the same file is opened again, which it does today.
- **Automated:** the beat found again on synthesised songs, steady and drifting, from a wrong first tempo; Use all and its undo; what's remembered.
- **Ask:** "Open one of your own songs: do the lit keys fit it?"

### P14-T10: The third week keeps one groove at a time
**Depends on:** P14-T4, P14-T5. **Model:** Opus.

Phase 13 put two groove sets ahead of the 12-key stages. A 90-day run of the real planner for three made-up learners (30-minute days, 2026-12-23) shows what comes after: around day 22 the drills go back to all 12 keys for about six weeks, and the solo block changes key almost every day (34 to 40 changes in 41 blocks, across 11 or 12 keys) while about 75 new scales open. That is the fault Phase 13 fixed for the first three weeks.
- **More sets, the same shape.** After the soul groove come the Slow jam and Neo-soul drift, each with its own chords and scales, then the learner's first groove again in new keys, one key at a time (start with G minor and A minor, near the one they know). Playing something known in a new key is how it stops being one memorised shape.
- Each set has its own goals for Today's blocks, as the first has `FIRST_GOALS`, so the solo and comp blocks stay on it until it's learned, with a limit so nobody is stuck on one (`docs/backlog.md`: the soul groove can be skipped today).
- The 12-key stages stay after the sets, unchanged, for whoever gets there. Nothing the learner has opened or rated is lost or closed: due items keep coming back.
- Practice shows where they are: the groove they're on and the next one, in the words the screen already uses.
- **Automated:** the replay test over 90 days at 15 and 30 minutes: how long each set lasts, the key changes only with the set, every set's solo and comp come up, and a learner halfway through the old order carries on without losing a card.
- **Ask:** nothing.

### P14-T11: Design round
**Depends on:** P14-T1 to T10. **Model:** Opus.

One Impeccable audit of what this phase changed, with at most three fix tasks. The rest goes to `docs/backlog.md`.

## Done when
A critique round by a fresh critic, walking the live app as the learner from the first visit through a week of days, answers yes to all three questions for every screen, and nothing it finds would change an answer. The Main Agent then has the user's own answers to the **Ask** lines, and what they say no to is fixed.

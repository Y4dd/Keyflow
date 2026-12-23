# Phase 12: Learn by Ear

**Status:** see `PLAN.md`. **Depends on:** Phase 7 (Today), Phase 10 (the jazz sets), Phase 11 (the ladders and Apply from open material). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the Instructional-design checklist), and the research behind this phase: [`../design/research-2026-12-10-curriculum.md`](../design/research-2026-12-10-curriculum.md) and [`../design/research-2026-12-10-sound-coherence.md`](../design/research-2026-12-10-sound-coherence.md).

## Goal

After a 30-minute Today (2026-12-10), the user said: "I'm playing the music by looking at it but I'm not actually learning, understanding or retaining information. The only information I retain is during the start of the session where I'm quizzed." In Jam and Three-note solo the keys tag and name every chord tone half a beat early, so nothing has to come from memory; the opening quiz is the one part played dark. This phase makes the practice blocks work the way the quiz does — hear it, name it, play it with the keys dark — and makes the backing sound like one band, as the user asked after P10-T3 and P10-T4.

## In scope
- Today's practice blocks starting with the keys dark, with help asked for and counted (the user, 2026-12-10).
- "Answer the groove": call and response inside a groove.
- Three-note solo graded on three notes the learner names first.
- Hearing a comp before playing it (the user, P3-T17's check).
- Degree numerals on the keys you've played (the user, 2026-12-10).
- Softer brushes and a cleaner Club set; one shared room and a cleaner mix for the band.
- The phase's design round.

## Out of scope
- The microphone: singing stays an ungraded cue.
- The research's ranks 4, 6, 7, 8 and 9 (the carry-over check, the lick ladder by ear, the guide-tone exercise, the sing cue, moving the restriction exercises): they go to `docs/backlog.md` for the next phase.
- Free Jam's help level: it keeps the learner's saved level (the user, 2026-12-10).
- Bus compression on the groove (about 6 ms of latency would make the calibration stale).

---

## Tasks

**Order** (planned 2026-12-10): wave 1 is P12-T1, P12-T4 and P12-T5, which share no file (Today and the exercises; Comp; the jazz kit and keys). P12-T2 and P12-T3 follow P12-T1 (they build on its dark start and its hint argument), P12-T7 follows P12-T1 (both touch what the keys draw), and P12-T6 follows P12-T5 (both touch the jazz kit's sound). P12-T8 last. Every learner-facing line follows the Instructional-design checklist.

### P12-T1: Today's practice starts with the keys dark [built 2026-12-10, manual check pending]
**Depends on:** P11-T1. **Model:** Opus.

The research's rank 1. An Apply block in Today, and any soloing exercise it runs, starts with Help on the keys **Off**, whatever the saved level; free Jam keeps the saved level (the user's choice, 2026-12-10).
- A **Show the keys** button lights the saved level for one bar (or while held — the builder's call) and logs the run's hint level, which caps the rating at Hard, as Comp's help does.
- `exerciseResult` takes the hint level in place of 0, so an exercise gets a third rating (Hard) beside met and not yet. Today an exercise logs "no help used" whatever the keys showed; that ends.
- `learning-design.md` gets one line: practice blocks start dark, help is asked for and counted.
- **Automated:** unit tests for the hint level reaching the rating; e2e: a Today Apply block opens with no tags drawn, Show the keys draws them for a bar and the run logs a hint, free Jam still opens at the saved level.
- **Manual:** one must-pass step (a Today block from the stand: dark at the start, the button lights the keys, and the result says help was used).

**Built:** Today's Jam and Comp blocks open with the keys dark; Show the keys lights them for a bar, and an exercise run now logs the help it had.
- **Dark isn't saved:** `useGrooveStore` gains `dark` and `peek`, never written to the settings, so the saved level survives. Every reader of the shown level (the canvas, Comp's ghost and run hint, the dev `pianoKey`) goes through `shownWheels()`. `apply.open` takes a `dark` flag, which `today.run` and the dev `apply` pass, so Learn's "as Comp" stays at the saved level. Dark covers every Jam or Comp Apply block (solo, lick, comp, the ungraded jam) and ends when the block ends, however it ends; Today's Free play jam keeps the saved level, as free Jam does.
- **Show the keys:** a button in the transport, shown only while dark, lighting the keys for one bar at the tempo (works the same stopped or playing, with the hands left free). It lights the saved level, or full help when that is Off, since the button asked for help. While dark, the Help on the keys menu reads Off, and picking a level there (not `setWheels`, which the settings load also calls) ends the dark for the block. The button blurs after a press so Enter stays Play's. While dark, Groove options' help line says so instead of describing the saved level.
- **The hint level:** an exercise run's hint is the most help the keys showed from Record on, count-in included; a peek before Record doesn't count. `exerciseResult(check, hintLevel)` rates met with help Hard (as Comp caps a run) and adds Comp's line, "Help on the keys was on, so it comes back sooner.", only then; not yet stays Again with no line. Free Jam's runs now log the saved level too, so with Names on (the default) a met run is Hard: `exercises.spec` expects that.
- **Not covered:** a lick block's pass rating has its own help ladder and doesn't read a peek.

### P12-T2: Answer the groove [built 2026-12-10, manual check pending]
**Depends on:** P12-T1. **Model:** Opus.

The research's rank 2. An opt-in exercise in Jam, and an early learner's second Apply block in Today in place of the ungraded jam: the groove plays a 1–2 bar call from today's degrees in its key, then leaves the same length of gap for you to play it back, keys dark.
- Graded by `ear/phrase.ts`'s note matching; the call's length adapts as `phraseLength` does. Its pools are major-key only, so it gains a minor-pentatonic pool (1 ♭3 4 5 ♭7) for the funk and soul grooves.
- The call is scheduled on the groove's transport, as the lick's Listen is, and voiced on a sound that sits apart from the learner's lead.
- After each answer, the call's degrees are named ("1, ♭3, 5"), so the naming comes after the try.
- Runs on the 16th-swing grooves only (the swing-8 grooves have no phrase drills, P10-T4).
- **Automated:** pure tests for the pentatonic pool and the grading; e2e through the simulated source: a call plays, a correct answer rates, a wrong note is named.
- **Manual:** must-pass (the call and gap feel in time on the real keyboard, nothing hangs) and taste (the call's sound and length).

**Built:** "Answer the groove" is an eighth exercise in Jam's picker and Today's fill slot; the groove plays a call on the prompt sound and grades the answer in the gap that follows.
- **The run:** the exercise's 8 bars after the count-in alternate call and gap of the same length (four 1-bar calls, or two 2-bar ones). A call's notes sit on the beat, one or two beats apart (`callShape`), and a 5-note call takes 2 bars. A gap is graded half a beat after it ends, and presses half a beat either side of it count, from the presses as heard (calibrated, as a lick pass's). Notes stay on the beat, so swing needs no maths. The calls play on `engine.playCue`, timed from the run's transport start as Listen is, never through the input bus, so the take and the keys hold only the answers. The run plays with the keys dark: a Today block's dark, or its own in free Jam, ended with the run. Show the keys still counts, as P12-T1's hint.
- **Grading:** `phraseMatcher` is lifted out of `phraseDrill` and shared, so an answer is matched exactly as an ear phrase is, in any octave. An answer is Good when right first time, Hard when right after a slip, and Again when unfinished. After each answer the line names the call by degrees ("Right: ♭3 5 1.", "Right after a slip: …", "It was ♭3 1. You played 3."; the right note an octave out isn't named as wrong), with no note names, so no keys need marking (checklist rule 6). The run is rated once on `solo:answer`: Good when every call was clean, Again when under half were played back, else Hard. Help on the keys holds it at Hard and says so, as an exercise's does.
- **Length:** each answer is also logged as a repeat (practice, no card change) beside the run's rating, and the next run's note count is `phraseLength` over those answers, so it adapts four answers a run. Within a run it is fixed (`shortcut`). The item is `solo:answer`, not `ear:phrase:*`, so Core's phrase drills and their length don't change, and nothing joins a session.
- **Pool:** `MINOR_PENTATONIC` (1 ♭3 4 5 ♭7) is exported from `ear/phrase.ts`, not added to its drill `POOLS` (a drill's cadence is major). `phraseOf` takes the pool's own 3rd, so a minor phrase starts and ends on 1, ♭3 or 5. A minor-key groove calls from it and a major-key one from the major pentatonic. The pool follows the groove's key, not today's scale (`todayKey`), which keeps the pentatonic the research names.
- **Where it runs:** `exerciseFits` keeps it to 16th swing. The picker hides it on swing-8 grooves, and Record there is a free take. Today's fill slot (`fill`) is Answer the groove in today's key (title "Answer the groove: D minor"), or the ungraded jam on a swing-8 groove. Free play's jam is unchanged. The Solo block never offers it. `today.test`'s first-day plan now expects it.
- **Taste:** a temporary Call menu beside the exercise offers EP Keys with 1-bar calls (the default), EP Keys with 2-bar calls, and Grand Piano with 1-bar calls (`CALL_TRIES`, a `shortcut`). The pick stays and the rest go.
- **Not covered:** the run's end fires a look-ahead early, so the last gap loses its half-beat grace (a `shortcut`; manual step 1 judges it). The jam line and Record treat Answer the groove on a swing-8 groove as no exercise. A run with nothing played saves no take and so isn't rated, as other exercises behave. The call's rhythm isn't asked back (pitch only, as the ear phrases).

### P12-T3: Three-note solo: name your three, then play [built 2026-12-10, manual check pending]
**Depends on:** P12-T1. **Model:** Opus.

The research's rank 3. Before the run, the count-in asks you to play your three notes once, keys dark, and names them as degrees ("You chose 1, ♭3 and 5"). The run is graded on those three (`checkExercise('three')` takes the chosen set). After the run, one question answered on the keys: "Which did you land on most?"
- **Automated:** unit tests for the chosen-set grading and the question; e2e through the simulated source.
- **Manual:** one must-pass step (the choosing step reads from the stand and the grade matches what was played).

**Built:** The first three different notes you play in the count-in are your three. The run's goal line names them as degrees ("You chose 1, ♭3 and 5. Solo on them; then it stops and checks the take."), the run is graded on them, and the question comes after the verdict. Decisions:
- **Asked before Record:** a bar is too short to read a prompt and play three notes, so the exercise's sentence says it ("Play your three notes once in the count-in, keys dark, then solo on them…"). It reaches the "?", the goal line and Today's block.
- **Choosing:** the first three pitch classes pressed before a 32nd ahead of bar 1 (a pickup into it is the solo), right hand only with a split, as the grade. The store is written once, when the third lands. Choosing nothing, or fewer than three, grades as before (the three played most), so a run played without the step still works.
- **Graded on your three** (`checkExercise`'s `chosen`): a note outside them is a miss ("You chose 1, ♭3 and 5, and played ♭7 too: keep to your three, and let the rhythm do the work."); one of them never played isn't met ("…but never played 5: use all three."); met reads "Your three, 1, ♭3 and 5, for 8 bars: the rhythm carried it." Your three are named as degrees everywhere this task speaks of them (checklist 1); the older fallback lines keep letters.
- **Dark count-in:** free Jam goes dark for the count-in only and lifts at the choosing window's end, only if the run set it, so its saved help returns for the solo (the user's free-Jam choice). A Today block is already dark and stays so.
- **The question** (`landings`, `landingLine`): a landing is a phrase's last note in the run's bars. After the verdict, "Which did you land on most? Play it." on a line of its own, smaller and in `bone-muted` (its counts are numbers, checklist 11), asked only with two phrases or more; the first key pressed once it shows and a beat past the run's end (a solo resolving on the next downbeat isn't the answer) answers, any octave, any note tied for most right: "Yes: 6 of your 8 phrases ended on ♭3." or "Most of your phrases ended on ♭3: 6 of 8, and 2 on 1." The count only, no advice (checklist 11). Not asked with no phrase. **Fixed 2026-12-23** (it made `today.spec` fail now and then in Firefox): the question showed as the groove stopped but counted a key only from a beat past the run's end as heard, so a key pressed in its first 0.7 s at 108 BPM (1 s at 70) was dropped without a word, longer with a later sound output. It now shows once a key counts, its line's room kept, and its 12 s start then; until then Enter skips it as before.
- **Today:** a block ends on `saved`, which now waits for the answer and 2.5 s to read it, so the question is seen and answered in Jam before Today takes over; the attempt is logged at once. shortcut: unanswered, the question goes after 12 s and the block ends; tune it if it goes before it's answered. Leaving Jam, a replay or another exercise closes it and the block ends as recorded; Record again closes it without ending the block, whose new run's verdict then ends it.
- Automated: `exercises.test.ts` (the line, met on your three in any octave, a fourth note graded against your three where the old rule kept it, one never played, the landings in the run's bars, yes in any octave, the count, none, a tie); `exercises.spec` (the count-in dark, the three named, graded on them, the question answered an octave down, logged Again with one miss) `today.spec` (a Today three-note block ends once the question is answered) and `apply.spec` (left unanswered, it still ends) in Chromium and Firefox. No schema change: the choice lives for the visit, as the verdict does. Not done: the goal line and verdict name degrees with the keys dark (checklist 6), by the phase's design; a question hidden by picking another take still takes the next key.

### P12-T4: Hear it before you comp (the user, P3-T17's check) [built 2026-12-10, manual check pending]
**Depends on:** P11-T3. **Model:** Opus.

"We should include a hear-it run, because you might not be able to do a comp using strictly visualization." In Comp, a **Hear it** run in which the app plays the chosen progression in the chosen rhythm and voicing over the groove, once round, with each chord's block lighting as it sounds; then the learner's run starts. It's offered before a progression's first run on each rung of the ladder, and on request after. Hear it is never logged or graded.
- **Automated:** e2e: Hear it plays every change in the chosen rhythm (the audio engine's event log), then the learner's run starts; nothing is logged.
- **Manual:** must-pass (the hear-it run in time with the groove, no stuck chords on Stop) and taste (where the button sits).

**Built:** A **Hear it** button at the end of Comp's step row (after the Steps "?", 16px apart, the chips' 40px), outlined and never yellow, so Play stays the one next step; it reads **Hear it first** until the rung has been played or heard this visit, then **Hear it**. Decisions:
- **Offered, not forced:** Play and Enter still start the learner's run, so a press is never hijacked (the older specs, Apply and Today's Comp blocks rely on it). "First" is the rung (`<prog> <step>`) not yet played or heard this visit, or a rated progression's In time (`known`, read on choosing it). shortcut: kept for the visit, not saved; save it per item if Hear it is offered too often.
- **What it plays** (`hearEvents`, pure): what the keys suggest at the step, at full help (`ghostChord`, which the keys' ghost now uses too, so the two can't drift): the root alone on Roots, shells on Shells, the voicing on Full voicing and In time; a slash chord's or Roots' bass joins the chord with one hand, and with two hands the root is struck on each change below the split. In the rhythm as the run scores it: each onset the lane draws (`laneOnsets`: the first push a pickup in the count-in, none into the run's end), a push voicing the next chord, held as long as the pattern's hit; on the changes, struck on each change and held to a 16th before the next. Accents at 0.85, other hits 0.55, the bass 0.7. The test plays Hear it's events back as a take: every span of every rhythm, progression, groove (16th and 8th swing) and hand scores right, and each waiting step's chord is played.
- **How it plays:** on the groove's chords part (EP Keys, or the jazz set's), scheduled on the transport with the groove (`GrooveSettings.hear`), so it keeps the groove's timing and Stop releases it as it does the groove's own; the backing's own stabs drop out while it plays. Not the learner's sound or the input bus: the sim player's wall-clock timers drift, and the bus would feed the ladder's keys. The keys' ghost and the lane's sounding block show each chord as usual.
- **Then your run:** the hear pass ends by itself on its last bar line, and the run's count-in starts one beat later (`GroovePlayer.play`'s `at`, from the end time `onEnd` now gets), so the pulse goes on: a start on the bar line itself falls inside the clock's look-ahead and would come up to a clock update late. The run is started after the clock's callback returns, or the old transport's last window would fire the count-in's first click early (the review, from Tone's source). The e2e holds the gap to 37 beats from the hear pass's start, within 5 ms. Stop during Hear it stops both. The top line reads "Listen, then comp … in D minor." while it plays.
- **Never logged:** `compRun` starts no scored run or ladder pass while `hear` is set (no recorder, wait, `passes` or `saved`), and clears the last run's marks and result as it starts. `hear` is cleared on every stop (`groove.stop`, sound stopping, the hear pass ending).
- Automated: `comprun.test.ts` (Hear it scores right, each step's chord, `ghostChord`), `jamLine.test.ts`, `topbar-line.spec` (the new line fits), and `comp.spec` (Stop during Hear it leaves no note and no run; played through, the groove's chord log has exactly Funk pushes' onsets, the pickup included, then the run starts a beat after it, in time, and the button reads Hear it; nothing logged) in Chromium and Firefox. A capped chord log on the player and the transport's start are the e2e's probes (`__keyflow.groove.chordLog()`, `startedAt()`). The keys' ghost and Hear it leave out a bass under the lowest key (MIDI 36). No schema change.

### P12-T5: Softer brushes and a cleaner Club set [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept: **Felt** brushes. P13-T1 strips the other three._
**Depends on:** P10-T3. **Model:** Opus.

The user, P10-T3's check: "Sounds need to be a bit cleaner, the brushes are too harsh." The sound research finds the brush swish and tap are pink noise through wide band-passes centred at 2.2 and 3.2 kHz, inside the 2–5 kHz band the ear is most sensitive to, loud and with a click at the start; and the "mellow" EP sits at Brightness 1, the knob's maximum.
- Lower and narrow the brushes' band, soften their attack and level; darken the backing EP; measure each change offline (spectrum in 2–5 kHz, the attack's peak) before and after, and record the numbers.
- The brush voicing itself is a taste call: build 3 candidates beside today's (selectable for one audition step), the pick stays and the rest go.
- **Manual:** taste (the brushes and the EP over Medium swing and Brushes ballad).

**Built:** Manual check: [`docs/manual-tests/P12-T5.md`](../manual-tests/P12-T5.md).
- **Three brush candidates beside today's**, picked under Groove options → **Brushes** (`BRUSH_SETS`): **Felt** (the default, so it ships if the step expires), **Soft** (the smallest change) and **Dark** (the furthest), plus **Today's** as the control. Each moves the swish from 2.2 kHz Q 0.6 to 1.6/1.3/1.1 kHz at Q 0.9–1.2 and swells it in over 10/15/20 ms (was 4); the swirl goes down with it; the tap moves up to 5–6 kHz, about 3 dB quieter, with a 3–5 ms onset (was 1); one peaking cut of −3/−4.5/−6 dB at 3.5 kHz (Q 0.7) sits on the kit before its clip (`KitSpec.cut`); Felt and Dark take the ride 2–3 dB down with a darker resonance. The room is untouched: P12-T6 replaces it.
  - The pick is threaded like P7-T5's kit set (groove state → `GrooveSettings.brushes` → the kit's key `brushes <pick>`), so a switch swaps the kit live with its ring-out. Not saved, like the kit set: a reload plays Felt. `shortcut:` comments mark every piece that goes with the voicings not picked.
- **Levels:** `TARGET.kitUnderKick` sets how far the brushes could come down: the snare sits at its 6 dB limit under the feathered kick (today's was 4.8) and the tap about 19 under (limit 20), so the softening is mostly in band and onset, not level. The jazz grooves' drums stems came down about 1.5 dB; `TARGET.drums.at` moved to the three candidates' middle (ballad −39.4, Medium swing −36.4, Minor walk −37.3 dBFS), and every candidate sits within its spread.
- **Tilt:** the brushes were the jazz mixes' only 2–5 kHz source, so softened they fail the 18 dB tilt (Medium swing 16.8 → 21.8–26.5). Brushes grooves get their own `TARGET.brushesTiltDb` of 28: darker by design, as the user asked.
- **The backing EP:** Mellow EP's Brightness default 1 → 0.75 (peak FM index 6.5 → 5) and its 200 Hz body boost +4 → 0 dB. Brightness 0.5 (the research's figure) measured 13 dB under the keys' presence floor, dull; 0.75 is about 2 dB under it, listed in `KNOWN_MISSES` as `mellow-ep presence` (a backing-only sound; the taste step can move it). Its part level −10 → −9.4 dB keeps Medium swing's chords stem where it was.
- **Measured** offline (the sound audit, Chromium; octave bands: "2k" is 1.4–2.8 kHz, "4k" 2.8–5.7 kHz; dBFS before the limiter; onset = the peak in a hit's first 10 ms at full velocity; the noise voices vary by about 0.5 dB a render):

  | | Today's | Soft | Felt | Dark |
  |---|---|---|---|---|
  | Swish: 2k / 4k band, onset peak | −39.7 / −42.2, 0.155 | −42.0 / −48.2, 0.138 | −44.8 / −52.1, 0.08–0.10 | −46.2 / −55.5, 0.077 |
  | Tap: RMS, 4k band, onset peak | −47.1, −50.2, 0.102 | −49.4, −53.4, 0.077 | −50.4, −54.8, 0.063 | −49.9, −55.8, 0.074 |
  | Medium swing drums: RMS, 2k / 4k band | −35.2, −44.1 / −46.4 | −35.7, −45.7 / −51.3 | −36.6, −47.6 / −54.3 | −36.9, −49.2 / −56.4 |
  | Brushes ballad drums: RMS, 2k / 4k band | −38.0, −45.2 / −47.7 | −38.8, −46.8 / −52.9 | −39.5, −48.7 / −56.2 | −39.7, −50.4 / −59.0 |
  | Minor walk drums: RMS, 2k / 4k band | −36.0, −45.4 / −47.4 | −36.5, −46.7 / −52.4 | −37.7, −48.5 / −55.2 | −38.0, −50.2 / −57.1 |
  | Mix tilt (125 Hz − 4k): ballad, Medium swing, Minor walk | 9.8, 16.8, 14.3 | 14.3, 21.8, 18.4 | 16.9, 24.7, 20.8 | 18.4, 26.5, 22.1 |

  Mellow EP, at velocity 0.8: presence (2k band over RMS) −19.7 → −23.8 dB, peak 0.284 → 0.225; in Medium swing its chords stem's 2k band −56.3 → −62.0.

### P12-T6: One room for the band [built 2026-12-10, manual check pending]
**Depends on:** P12-T5. **Model:** Opus.

The sound research's ranks 2 to 5: the parts sit in separate spaces (the brushes' own Freeverb, the grand's own reverb, everything else dry), nothing is panned and nothing high-passes the keys.
- One shared short room on a send, with filtered returns, replacing the per-part rooms; a high-pass on the chords bus; light panning for keys and cymbals so the lead keeps the middle.
- The sound audit measures both channels before any panning (it reads only the left today) and gains K-weighted loudness; the backing keeps today's headroom for the live lead. Re-measure the jazz grooves' pinned drum levels.
- The amounts (room size, send levels, pan widths) are a taste call: 3 candidate mixes beside today's, one audition step across a funk, a soul and a jazz groove; the pick stays and the rest go.
- **Automated:** offline renders: no part clips, loudness and headroom hold, each part's level within its target.
- **Manual:** must-pass in Chrome and Firefox (no clicks or dropouts, the lead sits on top) and taste (the mix).

**Built:** Manual check: [`docs/manual-tests/P12-T6.md`](../manual-tests/P12-T6.md), run in the same sitting as P12-T5's.
- **The structure** is in `createMixBuses` (`src/audio/tone/mixer.ts`), which the engine and every render share. One `Tone.Reverb` (1 s, 15 ms pre-delay) sits on a send, and its return goes through a 200 Hz high-pass and a low-pass into the groove. The drums and chords buses send to it after their level and mute; the bass stays dry, so the audit's "your bass" subtraction stays exact. The chords bus gets a 12 dB/oct high-pass and a balance; the kit's hats and ride get their own balance. The dry path is the same nodes in every mix, so nothing adds delay.
- **Four mixes** under Groove options → **Room** (`BAND_MIXES`, threaded like P12-T5's Brushes): **Club room** (the default, so it ships if the step expires), **Close**, **Warm room** and **Today's** (the control). Each sets per genre (funk, or jazz for a jazz backing) the drums and chords sends (funk 0.06–0.22, jazz 0.18–0.42; about 0.3 matches the grand's old room), the chords' and cymbals' spread (funk 0.1–0.22, jazz 0.2–0.4, chords right and cymbals left), the chords' high-pass (100–130 Hz) and the return's top (5.5–3.8 kHz). One room size for all: a new decay rebuilds the impulse mid-play.
- **The parts' own rooms:** in every mix but Today's, the brushes' Freeverb and the comping grand's reverb go dry (their wet ramps to 0 over 20 ms, as every mix change does, so nothing rebuilds or clicks), and the shared room takes their place. The ear prompts' grand keeps its room. P7-T5's candidate kit sets keep theirs, since their audition is still pending. Your synth stays out of the room: its bus also carries the drills and the ear prompts (a `shortcut:`).
- **The balance law:** the far side comes down by |pan|, and the near side comes up so the power holds. At 0 it passes mono and stereo alike unchanged; a StereoPanner drops a mono source 3 dB a side. A plain balance (far side down, near side unchanged) made the band about 1.5 dB quieter as it spread, so your bass read too loud over Medium swing.
- **Today's control** matches today's renders to 0.0 dB, with one exception: a 10 Hz high-pass on the chords, in every mix, removes Mellow EP's DC offset. Its 1:1 FM puts a sideband at 0 Hz, which made up about 3 dB of its measured level in Medium swing and is inaudible. The tines sounds' own DC, which also inflates Mellow EP's audit numbers as your sound, goes to the backlog (in the task report).
- **The audit now reads both sides:** RMS and bands as the power average of left and right, peaks as the louder side's, kit voices, your bass's subtraction and the limiter check included. With the same sounds, levels hold within 0.2 dB, but the reverbs' and noise's right sides raised some peaks over the limiter by up to 4 dB (all still under its 3 dB limit). `renderGroove` checks peaks and dropouts on every side, and the dropout test renders in stereo. The kit voices are measured as the band mix plays them (the brushes dry under the shared room), and a `groove.spec` render checks that Today's leaves a jazz backing's chords centred while Warm room spreads them right.
- **Loudness:** `loudnessLufs` (BS.1770-4: K-weighting derived for the render's rate as libebur128 does, 400 ms blocks, both gates) is unit-tested against the standard's 48 kHz coefficients and its −3.01 LUFS one-sided sine. The new `TARGET.lufs` holds every groove's mix within 1 LU of today's mix, so the backing keeps its headroom.
- **Measured** (Today's → Club room; LUFS, drums and chords stems RMS dBFS):

  | Groove | Loudness | Drums | Chords |
  |---|---|---|---|
  | Electro-funk vamp | −23.6 → −23.6 | −31.5 → −31.5 | −29.7 → −29.1 |
  | Soul groove | −25.6 → −25.5 | −33.5 → −33.5 | −33.2 → −32.6 |
  | Slow jam | −26.6 → −26.4 | −34.6 → −34.6 | −35.4 → −34.6 |
  | Neo-soul drift | −26.5 → −26.4 | −34.2 → −34.2 | −34.9 → −34.1 |
  | Brushes ballad | −26.7 → −26.1 | −40.0 → −40.7 | −32.2 → −30.6 |
  | Medium swing | −24.4 → −24.4 | −37.1 → −37.8 | −35.3 → −34.9 |
  | Minor walk | −24.1 → −23.5 | −37.9 → −38.5 | −31.0 → −29.3 |

  The jazz drums came down about 0.7 dB because the brushes' own room is gone, so `TARGET.drums.at` moved to Club's values (−40.7, −37.8, −38.5). Every candidate's full audit passes, and so do P12-T5's brush candidates under Club. The largest push past the limiter's threshold went from 1.4 to 1.7 dB (the limit is 3).

### P12-T7: Degree numerals on the keys you play (the user, 2026-12-10) [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P12-T1. **Model:** Opus.

Each chord tone's tag keeps its colour; a key you've just played shows its degree in Roman numerals (root I, 3rd III, 5th V, 7th VII, as the user asked) for a bar, as feedback after the try (the user's choice, 2026-12-10, from the research's rank 5). Tags ahead of the play keep only their colour and note name.
- Roman numerals also name chords in this app (ii7, V7), so the numeral always sits with the key's note name, never alone; the builder decides how a ♭3 or ♭7 is written and records it.
- **Automated:** e2e: a played chord tone shows its numeral for a bar, an unplayed one doesn't.
- **Manual:** taste (readable from the stand, not mistaken for a chord numeral).

**Built:** a chord tone you play in Jam (or Song, over its chart) shows its numeral above its note name for a bar; tags ahead are unchanged, colour and name only.
- **How a ♭3 or ♭7 is written:** as the chord member, with no ♭ (`DEGREE_NUMERAL`: I, III, V, VII, IX for a 9th; none for an 11th or 13th, which share a degree). The note name under it says which pitch, and a ♭III would read as a chord in this app.
- **Never alone:** the numeral sits 22 px above the name's place (16 px with Spotlight), where Learn's second line goes. When the help level hides names (Off, the keys dark, or Chord tones), the played key's name is drawn with it.
- **What counts:** a note-on whose pitch class is a tone of the chord drawn in the last frame, while the jam's highlighting shows (Jam, or Song over its chart; never under a drill). It is shown for one bar at the groove's tempo (a `shortcut` in Song), or until the chord changes, since it named the note in the chord it was played on. It shows with the keys dark too: it is feedback after the press, as the user chose, and the sound has already told whether the note fits. The taste step plays it with help Off. The canvas keeps the played notes itself and redraws when the next one's bar is over, so there are no React re-renders. `data-played` on the canvas lists them for e2e.

### P12-T8: Design round (phase end) [done 2026-12-10]
**Depends on:** P12-T1 to P12-T7. **Model:** Opus.

One Impeccable audit of the phase's screens (a dark Today block with Show the keys, Answer the groove, Three-note solo's choosing step, Comp's Hear it, the played-key numerals), at most three fix tasks, the rest to `docs/backlog.md`.

**Built:** the audit is [design/audit-2026-12-10-p12.md](../design/audit-2026-12-10-p12.md), with its cited shots. It scored 15/20 (Good): on-theme, no red, no notation, the detector clean, and every state fits at 1536×730.
- **One fix task:** at 1280×720 a Today block keeps Show the keys in the transport, which wraps to two rows, so a two-line verdict and the landing question overflow Takes and the verdict goes under the roll.
- **One question for the user, at P12-T7's taste step:** a played key reads III while the words name it ♭3 (the three-note lines, the landing reply, Learn's keys). That breaks the checklist's rule 1, but I/III/V was the user's ask, so it isn't a fix task.
- **Learn's Compare in Slots** (7ba94f4) fits at both sizes with a 7th's two-line title. The plain chord's pin has no words when held, which went to the backlog with three other small findings.

### P12-T9: A Today block's result fits at 1280×720 (P12-T8's fix task 1) [done 2026-12-10]
**Depends on:** P12-T8. **Model:** Opus.

In a Today block, Show the keys stays in the transport, which at 1280 pushes Groove options to a second row. After a three-note run, the two-line verdict and the landing question then overflow the Takes card by 33 px, and the verdict sits under the take's roll, unreadable (the audit, [`design/audit-2026-12-10-p12.md`](../design/audit-2026-12-10-p12.md)). Make it fit at 1280×720 with the question showing; the builder picks how.
- **Automated:** `groove.spec`'s one-row test adds a Today block; a fit check on a Today three-note result with the question showing, and on Answer the groove's result in a Today block, at 1280×720 and 1536×730.
- **Manual:** none.

**Built:** the transport keeps one row with Show the keys, so the Takes card gets its room back. Show the keys takes 12 px side padding in place of 20, and while it shows, the tempo slider's least width drops from 64 to 32 px. At 1280 the row was 20 px short, and is now about 28 px to spare in Chromium and Firefox, with the slider about 60 px wide. Nothing moves out of the transport, and free Jam's row is unchanged. The fit checks (`apply.spec`) play each run with Show the keys pressed, so the verdict is its two-line longest, and also assert that the verdict lies inside Takes, on screen. With the CSS reverted, the Three-note check overflows by 21 px and the one-row check fails.

### P12-T10: Played-key degrees as numbers (the user, after P12-T8) [done 2026-12-22, taste expired]
_Manual check (2026-12-22): P12-T7’s check covered it, and that expired: default kept._
**Depends on:** P12-T7. **Model:** Opus.

The audit found one key with two names on a screen: Three-note solo says “You chose 1, ♭3 and 5” while the keys read I, III and V, and Learn’s keys say ♭3. The user chose numbers (2026-12-10): P12-T7’s played-key label reads the degree as the words do (1, ♭3, 5, ♭7, 9), so the minor third is ♭3, not III. Update P12-T7’s tests and its manual-test script to match; no new check.

**Built:** `degreeNamesOf` (`music/degrees.ts`) names each chord tone from its interval: the number, with the quality's ♭ or ♯ (1, ♭3, 5, ♭7, 9, ♯9, ♭5, ♭♭7 on a °7). It replaces `DEGREE_NUMERAL`, so P12-T7's Roman numerals and its "no ♭" rule no longer hold.
- **Still over the chord's root,** as P12-T7 and Learn's keys count. Over G7 in D minor, a played D reads 5, while the three-note lines count from the key's home. The chord-relative count is P12-T7's design; only the writing changed.
- **No label for an 11th or 13th,** as before: they share a tag.
- **The test:** `highlight.spec` reads `1` and `♭3` over Dm7. P12-T7's taste script now asks about degrees, so its one check covers this task too, and this task waits on it.

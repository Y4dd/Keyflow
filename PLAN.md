# Keyflow: Plan

Keyflow is a browser app that teaches piano to adults through a MIDI keyboard, aimed at one goal: **playing synth solos and chords over grooves**, in the spirit of electro-funk and soul synth playing. It teaches theory by doing (drills, jamming, comping), built on established learning and motor-skill principles, with a built-in synth that sounds good from the first note.

It is a personal tool first, released as open source (MIT) for others to enjoy.

> **This file holds the phases, the decisions that reach beyond one task, and open questions.** Phase details and each task's own decisions live in `docs/phases/`; `npm run status` prints each phase's open tasks and the manual checks waiting. Phases are open to discussion: to change one, propose the change, then update the phase file **and** add a line to the decisions log below.

---

## The learner (primary user)

- Adult, 6-year software developer, knows very general theory: can tell how C major is built but not E minor offhand, and knows how scales are constructed in principle. Knowledge is fragmented and memorized, not worked out or automatic.
- Can play a couple of chords from memory.
- Inspiration: playing by ear over songs with synths. Smooth melodic synth solos over soul and funk tracks; deep, heavy distorted bass with sub-bass; **pitch-bent leads**.
- Genres: everything, but especially **electro-funk synth solos and soul**.
- Practice time: 5 to 60 minutes a day. More if it is fun.
- **No sheet music.** Notation reading is out of scope.

### Priorities (ranked by the user)
1. **Solo:** improvising over a groove
2. **Comping:** rhythmic chord accompaniment
3. **Chords:** knowing and building chords and voicings
4. **Leads:** learning set melodic lines, riffs and licks
5. **Learn songs:** playing over real songs

### Hardware
- **Yamaha YPT-380**, 61 keys, velocity-sensitive, USB-to-host MIDI, **no pitch bend wheel**.
- **One sustain pedal**, the only pedal.
- Gaming laptop, Windows 11. Browsers: **Firefox and Chrome are both supported.**

---

## Product pillars

| Pillar | What it is |
|---|---|
| Play | Built-in synth (funk lead with glide, wobble bass plus sub, electric piano keys) and a split keyboard. Pitch-bend substitutes: legato glide, pedal-bend mode, laptop bend. |
| Jam | Original grooves built from pattern data, so the app always knows the current chord. It highlights chord tones and scale tones live and records and replays takes. |
| Learn | Spaced, interleaved drills for scales, chords and voicings, with hints that fade as you learn. Tracks speed, aiming for automaticity, not just correctness. |
| Comp | Play chord changes in time over grooves. Scored on chord accuracy, timing, voice leading and rhythm. |
| Ear | Call and response, scale-degree hearing, find-the-key and chord-quality games. |
| Songs | Import your own audio locally. Key and tempo detection, looping, slowdown, chord chart, then jam over it. |
| Sound | A guided sound-design lab and a library of original licks. |

Learning principles behind all of this: [`docs/learning-design.md`](docs/learning-design.md). Stack and code structure: [`docs/architecture.md`](docs/architecture.md).

---

## Phases

Each phase file stands alone: goal, scope, tasks with IDs and acceptance criteria, open questions and done-when. Each session takes **one task ID**. Tasks run in the order listed unless their `Depends on:` lines let several run at once (see "Parallel" in the `main-agent` skill).

**Task status** is tracked in each phase file by adding a marker after the task heading, e.g. `### P0-T3: Input bus and MIDI layer [done 2026-12-01]` or `[in progress]`, or `[built 2026-12-01, manual check pending]` when only the user's manual check is left. Headings with no marker are not started. This table tracks phase-level status only; `npm run status` gives the tasks.

| # | Phase | Status | File |
|---|---|---|---|
| 0 | Foundation: hardware check, MIDI, synth, split, pedal, latency | Done (2026-11-25) | [phase-0-foundation.md](docs/phases/phase-0-foundation.md) |
| 1 | Jam mode: grooves, highlighting, record and replay | Done (2026-11-27) | [phase-1-jam-mode.md](docs/phases/phase-1-jam-mode.md) |
| 2 | Drills and curriculum: spaced review, soloing scales, chords | Done (2026-12-04) | [phase-2-drills-curriculum.md](docs/phases/phase-2-drills-curriculum.md) |
| 3 | Comping mode | Done (2026-12-10) | [phase-3-comping.md](docs/phases/phase-3-comping.md) |
| 4 | Solo coaching and ear training | Done (2026-12-22, taste expired) | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | Done (2026-12-22, taste expired) | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads | Done (2026-12-22, taste expired) | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |
| 7 | Practice coach and sound set | Done (2026-12-22, taste expired) | [phase-7-practice-coach-sound-set.md](docs/phases/phase-7-practice-coach-sound-set.md) |
| 8 | Harmony for comping | Done (2026-12-22, taste expired) | [phase-8-harmony-for-comping.md](docs/phases/phase-8-harmony-for-comping.md) |
| 9 | Charts from the song | Done (2026-12-22, taste expired) | [phase-9-charts-from-the-song.md](docs/phases/phase-9-charts-from-the-song.md) |
| 10 | Cool jazz, voicings and grooves | Done (2026-12-10) | [phase-10-cool-jazz.md](docs/phases/phase-10-cool-jazz.md) |
| 11 | Smaller steps: open material only, items to criterion, a comping ladder, say the names | Done (2026-12-08) | [phase-11-smaller-steps.md](docs/phases/phase-11-smaller-steps.md) |
| 12 | Learn by ear: practice blocks start dark, call and response, named notes, Hear it, one room for the band | Built (2026-12-11): T1, T2, T3, T4 and T6 must-pass checks waiting; the rest done | [phase-12-learn-by-ear.md](docs/phases/phase-12-learn-by-ear.md) |
| 13 | One groove at a time: solo and comp one vamp from memory, then ten days of real use | In progress (approved 2026-12-22) | [phase-13-one-groove-at-a-time.md](docs/phases/phase-13-one-groove-at-a-time.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md), Phase 4's to its close (2026-12-05) in [`docs/decisions/phase-4.md`](docs/decisions/phase-4.md), Phase 5's in [`docs/decisions/phase-5.md`](docs/decisions/phase-5.md), Phase 6's (with the workflow review and the Fable decision) in [`docs/decisions/phase-6.md`](docs/decisions/phase-6.md), Phase 7's in [`docs/decisions/phase-7.md`](docs/decisions/phase-7.md), Phase 8's in [`docs/decisions/phase-8.md`](docs/decisions/phase-8.md), Phase 9's in [`docs/decisions/phase-9.md`](docs/decisions/phase-9.md), Phases 10 and 11's in [`docs/decisions/phase-10-11.md`](docs/decisions/phase-10-11.md), Phase 12's in [`docs/decisions/phase-12.md`](docs/decisions/phase-12.md), and Phase 13's so far (the review, critique rounds 1 to 3) in [`docs/decisions/phase-13.md`](docs/decisions/phase-13.md).

- 2026-12-22: **Phase 13 approved (the user):** (1) two groove sets open before the 12-key stages, which changes the staging of 2026-12-03 (P2-T40, P2-T41); (2) after Phase 13 nothing new is planned until an export shows ten practice days, so “With no export, work carries on” is gone from `CLAUDE.md`. Until then only bugs met while practising get built.
- 2026-12-22: **A standing critique loop (the user).** The Main Agent keeps critiquing the app, its viability and its UI, and has the changes built, bold ones included. It changes, joins or removes what exists so the path to soloing and comping gets shorter; the pause above still holds for new phases and new features. A theme change stays the user’s call.
- 2026-12-23: **Tone stays at 15.1.22 with a local patch.** It never disconnects ended oscillators, which put Firefox’s audio clock 6 s behind after a minute of groove. `src/audio/tone/oscillatorLeak.ts` fixes it in the live engine. When a stable Tone has the fix (`Oscillator._cleanUpConnections`), upgrade and delete the file; it throws at load if both are present.
- 2026-12-23: **Critique round 2, the days.** Today’s solo and comp blocks stay on the vamp until Target the 3rd and its comp run are each rated Good once (P13-T2 moved on with the drills), and a block’s Next waits for a third of its minutes (P13-T10). It’s the last change to the daily path: once it’s live the ten days start, and the critique loop works elsewhere until they’re done.
- 2026-12-23: **Critique round 4, Firefox.** The first groove after each load was scored 46 to 91 ms early there; fixed and re-checked on 7123a8f (P13-T13), so the ten days can run in either browser. [The critique](docs/design/critique-2026-12-23-round-4.md).
- 2026-12-23: **A press made while sound is starting waits for it.** In Jam and Comp the Enter that starts sound still does only that; one more Enter while sound is starting is Play's, and plays once sound runs. Any new control that plays something and works with sound off asks `audio.hold` first (`docs/architecture.md`).
- 2026-12-23: **The critique loop pauses after round 4** (a27072e). What it could check without the learner is checked, in both browsers. It resumes on a bug met while practising, or on the export after the ten days.
- 2026-12-23: **The user wants unsupervised building and little testing for now.** Taste questions reach them as simple yes or no ones, after the Main Agent has answered them itself. [Round 5](docs/design/critique-2026-12-23-round-5.md) waits for their next loop, which decides whether the ten-day freeze stays.
- 2026-12-23: **Song stays in the top bar.** The user expects to play over their own songs in the next month. Hiding the Sound lab and the swing grooves is still open (`docs/backlog.md`).

---

## Open questions

- Per-phase open questions are listed in each phase file.

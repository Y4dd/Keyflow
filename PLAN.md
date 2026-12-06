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
| 3 | Comping mode | Done (2026-12-04); P3-T16, T17 taste checks deferred | [phase-3-comping.md](docs/phases/phase-3-comping.md) |
| 4 | Solo coaching and ear training | Built (2026-12-05), P4-T15–T22 from the user's checks and the P4-T19 audit; 8 taste checks pending | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | Built (2026-12-04); 6 manual checks pending | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads library | In progress (P6-T3 done; P6-T3, T8 done; P6-T1, T2, T4, T5, T7 built; fixes P6-T9–T11 building) | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md), Phase 4's to its close (2026-12-05) in [`docs/decisions/phase-4.md`](docs/decisions/phase-4.md), and Phase 5's in [`docs/decisions/phase-5.md`](docs/decisions/phase-5.md).

- 2026-12-05: **Phase 6 planned (the user).** No community lick PRs yet: the library ships original licks written for the project. A "match this sound" lab game is in, as P6-T7. Phase 6 starts once P4-T15's must-pass passes (the one-phase-ahead cap); until then idle workers take check-free backlog fixes.
- 2026-12-05: **Lab Synth is the preset model for Phase 6 (P6-T1).** Every part the sound lab teaches is a `KnobSpec` on a sixth preset, `lab-synth`; its choice knobs are indices, so new choices are appended. P6-T2's editor and P6-T7's grading read these specs. The lab is `#/lab`, opened from the sound drawer, with no top-bar tab. New sound colour: Lab Orchid (`--lab`, #d27cff).
- 2026-12-05: **Saved sounds are Lab Synth patches; the sound file is a format (P6-T2).** A saved sound is a name plus every Lab Synth knob; the built-in presets' hidden params stay fixed. Knob ids, ranges and choice indices are now a file format (shared sound files and backups): a new Lab Synth knob only appends with a neutral default, never renames, re-ranges or reorders choices.
- 2026-12-05 (P6-T5): Dexie version 6 is `licks`, your licks cut from takes (a lick without `grooves`, plus `createdAt`); the next schema change is version 7. A personal lick's grooves are never stored: they're derived on load with `barStarts`. Lick ids starting `mine-` are personal; no shipped lick may use that prefix.
- 2026-12-05: **Sound matches are opt-in `sound:<knob>` items (P6-T7).** One per knob the lab teaches, judged by slider travel through the knob's curve (12% a match, 5% Easy), a guiding miss capping at Hard and Show me Again; never in a session, left out of drill pacing; a knob pairs once its item reaches 7 days' stability, as unlocks. A miss on a choice of two or three (Waveform, Sub path) says only "not this one", since any quality word would name the answer. A new Lab Synth knob joins the game only with targets and a context whose renders show it heard.
- 2026-12-05: **Workflow improvements (the user, from a workflow review).** (1) Sessions read only their own task via `npm run task <ID>` (phase intro, the task's section, its Depends-on sections), not whole phase files. (2) Taste expiry: a taste-only check unanswered for 7 days ships its default; the Main Agent deletes the script and records "expired, default kept" in the task's section. (3) Trial: the reviewer runs on Fable for diffs touching audio, storage, timing or grading; the first Fable review is compared with an Opus review of the same diff, then decided. (4) Nightly `/goal` runs on check-free work only: the Main Agent writes the condition (a numeric finish line and a turn cap), the user pastes it into one idle worker before leaving; one supervised trial first. (5) A second project starts with a `kickoff` skill that copies generic versions of the coordinator, task-session and reviewer skills; a shared plugin only after project 2's first phase. Side jobs: a CI queue (no cancelled runs), the workflow scripts and docs, then the kickoff skill.
- 2026-12-05: **Fable reviews audio, input, storage, timing and grading diffs; the trial ends (the user).** On P6-T2 both Fable and Opus said ship; Fable found two issues Opus missed (twin sounds, slider focus). Opus reviews other diffs over about 300 lines; Sonnet the rest.




---

## Open questions

- Per-phase open questions are listed in each phase file.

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
| 3 | Comping mode | In progress (P3-T12–T16; checks waiting) | [phase-3-comping.md](docs/phases/phase-3-comping.md) |
| 4 | Solo coaching and ear training | Not started | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | Not started | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads library | Not started | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md).

- 2026-12-04: **Workflow revision (the user: all nine changes from a workflow review).** (1) One Impeccable round per phase, at its end, with at most three fix tasks; the rest goes to `docs/backlog.md`. Reversible design calls inside a task are the builder's, and a new screen gets a look-from-the-stand taste step. (2) At each phase end the user's backup export, kept in the gitignored `local/`, shows what is actually hard; it yields at most three tasks. (3) P2-T42 bundles a text font, so fit checks lay out the same on Windows, CI and other systems. (4) `PLAN.md` holds only decisions that cross tasks, capped at 12 KB, and `CLAUDE.md` at 13 KB, both by `check:rules`; the session loops moved to the `task-session` and `main-agent` skills. (5) `npm run status` replaces the hand-kept queue table, reading a **Queue** line in each manual-test file. (6) `npm run check`, a pre-push hook (`.githooks`, set by `npm ci`) and a `reviewer` agent (`.claude/agents/`). (7) If `main` still goes red after P2-T42, gate it on a branch run (in the backlog). (8) Finished sessions' merged worktrees are removed at phase end. (9) Commit subjects are 72 characters at most. Reason: Phase 2 grew from 13 tasks to 41, mostly polish rounds; 8 of 35 CI runs on `main` failed between 11-28 and 12-03, most of them fit checks that depend on the font; and every session read about 40k tokens of docs.
- 2026-12-04: **Phase 3 planned (the user).** Added P3-T11, the comping run, which ties the chord-along view, comping scoring and `prog:` items into a played, rated run; P3-T5, T6 and T7 build on it. P3-T10 doubles as the phase's design round. P3-T8 runs first. Reason: no task wired scoring to a run the user can play.
- 2026-12-04: **P3-T3 voicing vocabulary.** New chord quality `7sus4` and variants `guide` (3rd+7th of m7/7/maj7) and `rootless` (3rd, 5th, 7th, 9th of m9/9/maj9), checked by `ChordMode` `rootless` (root optional, nothing else allowed). A new `voicings` stage (7 of 8) sits before the progressions and holds them back by about 120 items; P3-T11 may move the progressions earlier. P3-T1, T7 and T11 can reuse these IDs for suggested voicings.
- 2026-12-03: **Comp is a top-bar view (P3-T1).** `#/comp` sits after Jam and uses Jam's dock (transport, Enter, Groove options). P3-T11's run and P3-T5's rhythm lane go there. The lane reads one loop of `ChordSpan`s (`src/grooves/lane.ts`). The suggested voicing (`voiceLead`, `src/music/voicing.ts`) fades with Help on the keys; P3-T11 can drive that level from the `prog:` item's stability. Reason: comping is its own pillar, and later Phase 3 tasks build on this screen.
- 2026-12-03: **Comping runs live in Comp (P3-T11).** Comp's Chords picker plays a `prog:` item as a scored run and marks the due ones; Practice sessions still skip `prog:` items, so the progressions stage stays last (moved earlier, it would hold the voicings back behind items Practice can't serve). Reason: the run needs the groove and the lane, which only Comp has.
- 2026-12-03: **How a comping run is rated (P3-T11).** Again under half the chords right, Easy with every chord right, 90% on time and no big leap, Good with 7 in 8 right and 75% on time, else Hard (`RUN` in `src/practice/comprun.ts`). Help on the keys is the run's hint level and caps it at Hard, never Again; help fades by hand, prompted by a clean run's suggestion. Reason: playing the shown voicing in time is still the skill; P3-T5, T6 and T7 rate through this.
- 2026-12-03: **Tempo ramp's pass (P3-T6).** Comp's Ramp tempo starts a progression's runs at 70% of the groove's tempo (the slider's low end) and moves up 5% of it after each pass: Good or better by `RUN`'s thresholds before Help on the keys caps the rating (`RunResult.pass`); the logged rating is unchanged. Reason: help is on by default and fades only by hand, so the capped rating would never let the ramp climb; P3-T7 rates through the same `pass`.
- 2026-12-04: **Phase 3 checks, first run (the user).** P3-T1, T9 and T6 pass. P3-T11 and P3-T5 fail step 1: every chord marked green, yet the run read Hard for timing or an extra hit; P3-T12 fixes that, first as an automated test. Added at the user's request: P3-T13 (a "?" with one plain sentence beside Comp's options) and P3-T14 (Learn's "This groove" row picks its own groove). Chord tones coloured by degree went to the backlog, to discuss with the user. Reason: a run's result must agree with its marks and with what the player heard.
- 2026-12-04: **P3-T10's taste round.** Three looks (Crate Dig pushed with D11's kraft tabs, After hours, Liner notes) can be picked in Setup → Your data → Look; Crate Dig stays the default until the user picks. P3-T15 makes the pick the theme and removes the other looks and the picker (the list is in `docs/design/audit-2026-12-04.md`). The round's one fix task, F1 (Comp's finished run), is P3-T16, after P3-T12, T13 and T15; its "disabled options say why" item went to P3-T13. Reason: a theme change is the user's call, made once in the app.

---

## Open questions

- Per-phase open questions are listed in each phase file.
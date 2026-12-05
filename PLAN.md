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
| 4 | Solo coaching and ear training | Built (2026-12-04); 11 manual checks pending, real-use read awaits an export | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | In progress (T1–T7 built; P5-T7's fixes T8–T10 building; checks pending) | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads library | Not started | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md), and Phase 4's in [`docs/decisions/phase-4.md`](docs/decisions/phase-4.md).

- 2026-12-04: **A day of building without the user (the user).** Manual checks queue without stopping work: the three-must-pass and phase-end stops are waived for the day. Phase 4 finishes (P4-T5, T6, then P4-T9, which builds its own up to three fix tasks in its session, as nobody can start sessions today) and Phase 5 starts at once. No session can be started over Remote Control, so each task goes by message to an idle Phase 4 session, which rebases and takes it as a new task. Phase 4's real-use read waits for an export. Reason: the user can't test today and asked to finish Phase 4 and move into Phase 5.
- 2026-12-04: **Song formats (P5-T1).** WAV, MP3, M4A (AAC) and Ogg Vorbis decode in Chromium, Firefox and Chrome on Windows and in CI's Linux Chromium and Firefox; songs play through a media element with `preservesPitch`, outside the app's mixer, and nothing about a song is stored yet. Reason: the phase's open question, answered by `song.spec.ts`.
- 2026-12-04: **Song key (P5-T3).** An in-house chromagram against Krumhansl–Kessler profiles, the FFT in a module Web Worker; the panel sits under the waveform, and the confirmed key is `useSongKeyStore.confirmed`, which P5-T5 reads. Its check blocks nothing (the Main Agent): P5-T5 reads only the key the user confirms, never the estimate.
- 2026-12-04: **Song tempo (P5-T4).** The estimate can land an octave off: one drum pattern fits two tempos an octave apart, and no threshold handles both, so Half and Double buttons fix it in one press. Its check blocks nothing (the Main Agent): P5-T5's bars follow the grid as the user nudges it, so a grid that needs nudging doesn't change P5-T5's code.
- 2026-12-04: **Song charts reuse the grooves' timeline (P5-T5).** A chart is a key and a progression of numerals, so `harmonyAt` reads a song as it reads a groove. Nothing about a song is stored yet (key, grid, loop, chart). Reason: P5-T6 reuses Jam's highlighting unchanged.
- 2026-12-04: **Song takes (P5-T6).** A song take is a normal take on the song's own clock with an optional `song` field (file name and length, start time and speed, start tick, chart text, key mode), so no Dexie or `TAKE_FORMAT` change. Song takes keep the file's name and chart text in IndexedDB and backups, never the audio. Reason: the phase's privacy rule stores metadata only.



---

## Open questions

- Per-phase open questions are listed in each phase file.
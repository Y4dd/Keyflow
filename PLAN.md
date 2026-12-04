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
| 4 | Solo coaching and ear training | In progress (all built but P4-T9's fixes T12–T14, which are building; checks pending) | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | In progress (T1, T3 built; T2 in CI; T4, T5 waiting in their sessions) | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads library | Not started | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), and Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md).

- 2026-12-04: **Phase 4 planned (the user).** Chord tones coloured by degree come early (P4-T7), wherever a tag shows, the label text kept so colour is a second cue, no degree red. Ear items mix into the daily Practice session, capped at about a third of it. Ear prompts use the EP keys; a grand piano and a sound overhaul wait (backlog) unless research finds the piano easy. Added P4-T8 (inversion hints from the bass, from the backlog) and P4-T9 (the design round). Reason: the user's answers at planning.
- 2026-12-04: **A sampled grand piano (P4-T10).** Research found Splendid Grand Piano, public domain, its Mp layer about 1.3 MB as MP3; it is the app's first sampled sound (`Tone.Sampler`, files in `public/samples/`, lazy-loaded, the licence in `src/assets/LICENSES.md`). Salamander (CC BY 3.0) was passed over: it needs a licence decision. Reason: the user wants a grand piano if easy, and it is.
- 2026-12-04: **The ear track runs beside the stages (P4-T4).** Ear units wait only for their own prerequisites (the first for the white keys); `currentStage` ignores them, and ear ratings are left out of the rate that paces the drills' new items. Ear items fill at most half as many slots as the other drills (about a third of a session), at least 2. Reason: the user wants ear items in every session without slowing the stages.
- 2026-12-04: **Ear phrases (P4-T3).** They play in a random major key set by a cadence, not the groove's key (Practice plays no groove), and are scored on pitch only. Phrase length is one level shared by all `ear:phrase:` items, rebuilt from their review logs (no schema change). Its taste check has a single value to judge (pace or range), an exception to "taste in one round". Reason: FSRS spaces one item's reviews too far apart for its own staircase to move.
- 2026-12-04: **Soloing exercises are opt-in `solo:` items (P4-T2).** They sit in no curriculum unit or stage: a run in Jam creates the item, Jam's Exercise picker marks it due, and sessions never play it. Met is Good, not yet is Again, and `loadRecentRatings` leaves `solo:` out, as it does `ear:`. Reason: a curriculum unit would take a new-item slot that a session then drops, as happens with `prog:` items.
- 2026-12-04: **A day of building without the user (the user).** Manual checks queue without stopping work: the three-must-pass and phase-end stops are waived for the day. Phase 4 finishes (P4-T5, T6, then P4-T9, which builds its own up to three fix tasks in its session, as nobody can start sessions today) and Phase 5 starts at once. No session can be started over Remote Control, so each task goes by message to an idle Phase 4 session, which rebases and takes it as a new task. Phase 4's real-use read waits for an export. Reason: the user can't test today and asked to finish Phase 4 and move into Phase 5.
- 2026-12-04: **Find the key (P4-T5).** It loops a library groove of the item's mode (`ear:key:minor|major`) in a random key, straight on the engine's groove player (Jam and Comp untouched); a note played twice in a row is the answer, single notes are the hunt. Every ear game's right answer shows its tries. Reason: a first-touch answer would be found without listening.
- 2026-12-04: **Chord quality (P4-T6).** Any root, voicing or inversion of the quality is right; a wrong try counts only once a whole chord's worth of notes is down. Both chord units wait only for the white keys.
- 2026-12-04: **Song key (P5-T3).** An in-house chromagram against Krumhansl–Kessler profiles, the FFT in a module Web Worker; the panel sits under the waveform, and the confirmed key is `useSongKeyStore.confirmed`, which P5-T5 reads. Its check blocks nothing (the Main Agent): P5-T5 reads only the key the user confirms, never the estimate.



---

## Open questions

- Per-phase open questions are listed in each phase file.
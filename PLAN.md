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
| 5 | Song import | Checked (2026-12-08): every must-pass passed; P5-T12 open (readability, from the taste steps) | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads | Checked (2026-12-08): every must-pass passed; P6-T12 taste queued | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |
| 7 | Practice coach and sound set | Built (2026-12-08): T2, T5, T10, T12 checks queued; the rest done | [phase-7-practice-coach-sound-set.md](docs/phases/phase-7-practice-coach-sound-set.md) |
| 8 | Harmony for comping | Built (2026-12-08): T6, T7 taste checks queued; the rest done | [phase-8-harmony-for-comping.md](docs/phases/phase-8-harmony-for-comping.md) |
| 9 | Charts from the song | Built (2026-12-08): T2, T4, T8 taste queued; the rest done (T5: Beat This! measured, not adopted) | [phase-9-charts-from-the-song.md](docs/phases/phase-9-charts-from-the-song.md) |
| 10 | Cool jazz, voicings and grooves | Built (2026-12-08): T3–T5 taste queued; the rest done | [phase-10-cool-jazz.md](docs/phases/phase-10-cool-jazz.md) |
| 11 | Smaller steps: open material only, items to criterion, a comping ladder, say the names | Done (2026-12-08) | [phase-11-smaller-steps.md](docs/phases/phase-11-smaller-steps.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md), Phase 4's to its close (2026-12-05) in [`docs/decisions/phase-4.md`](docs/decisions/phase-4.md), Phase 5's in [`docs/decisions/phase-5.md`](docs/decisions/phase-5.md), Phase 6's (with the workflow review and the Fable decision) in [`docs/decisions/phase-6.md`](docs/decisions/phase-6.md), Phase 7's in [`docs/decisions/phase-7.md`](docs/decisions/phase-7.md), Phase 8's in [`docs/decisions/phase-8.md`](docs/decisions/phase-8.md), and Phase 9's in [`docs/decisions/phase-9.md`](docs/decisions/phase-9.md).

- 2026-12-08: **Phase 10, cool jazz (the user).** Jazz voicings (shells, rootless A/B) and three swing and ballad grooves with walking bass, brushes and a jazz comp style; Jam's scale follows each chord. A lead sound and licks in the style are out for now. Nothing is named after a real musician.
- 2026-12-08: **Grooves name their parts' sounds (P10-T3).** `Groove.parts` (funk, jazz-ep, jazz-grand); jazz grooves set it with `kit: 'brushes'`, whose ride and swirl reuse the open-hat and clap voices. P10-T4 removes the audition backing (`grooves/jazzAudition.ts`); a chart saved with it falls back to the default backing.
- 2026-12-08: **Licks stay on 16th swing (P10-T4).** Swing-8 grooves (the jazz set) get no licks or phrase drills until licks written in that style arrive.
- 2026-12-08: **Sound colours are held apart (backlog fix).** `palette.test` keeps every sound over 17 ΔE76 from the others and the theme tags, with luminance over 0.25 so a slider keeps its dark track. A new sound picks a colour that passes both.
- 2026-12-08: **Jam follows each chord's scale (P10-T6).** On a groove or chart with `Groove.chordScales`, Jam's keys and bend take the key's own scale when the chord is in the key, else the quality's; `harmonyAt` with no scale returns it. `setScale` (licks, sessions, the menu) picks one scale and turns following off. Takes record `chordScales`.
- 2026-12-08: **Phase 11, smaller steps (the user, after a first 15-minute day jumped from note drills to comping).** Today's Apply uses only opened material; a new or missed item comes back in its session until played once unaided (only the first try rated); Comp gets a ladder (roots, shells, full voicing with the backing waiting, then in time, the only rated step); new items carry a say-the-names cue (production effect), never graded. Evidence: `docs/design/research-2026-12-08-practice-granularity.md`.
- 2026-12-08: **Beat This! isn't adopted for the grid (P9-T5).** The user's songs don't drift (steady fits within 0.02 BPM of `tempo.ts`), so a tempo map isn't worth its format change. It may later place bar 1 only, on `tempo.ts`'s grid, if the user's `firstBeat` values show it beats `barPhase` (half a bar off on one song). Its checkpoint and venv stay in `local/beat-this/`, never committed.
- 2026-12-08: **Comp's ladder (P11-T3).** A progression in Comp opens at Roots (In time once rated in any key). Roots, Shells and Full voicing pause the backing on each unplayed chord's last beat and are never logged, so a Today Comp block on a new progression ends only once the learner reaches In time.
- 2026-12-09: **No AudioWorklet (P6-T6 dropped, measured).** Every voice renders offline at 16% of one core or less, and Lab Synth’s oscillators are band-limited (the residue at full Drive is the drive’s, already oversampled 4×). Reopen only if a voice crackles live; the numbers are in P6-T6’s section.

---

## Open questions

- Per-phase open questions are listed in each phase file.

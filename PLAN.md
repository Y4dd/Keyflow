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
| 4 | Solo coaching and ear training | Built (2026-12-05), P4-T15–T22 from the user's checks and the P4-T19 audit; 6 checks pending, 2 deferred | [phase-4-solo-coaching-ear-training.md](docs/phases/phase-4-solo-coaching-ear-training.md) |
| 5 | Song import | Built (2026-12-04); 6 manual checks pending | [phase-5-song-import.md](docs/phases/phase-5-song-import.md) |
| 6 | Sound lab and leads library | Not started | [phase-6-sound-lab-leads.md](docs/phases/phase-6-sound-lab-leads.md) |

Status values: `Not started`, `In progress (task X)`, `Done`, `Revised (see log)`.

---

## Manual checks waiting

Checks only the user can do (hands, ears, the real YPT-380). Work carries on past them until a stop rule in `CLAUDE.md` applies ("Manual checks" there says how they're written and reported). Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md), one file per waiting task, each with a **Queue** line (must-pass and taste steps, blocks, browsers, minutes). `npm run status` lists them. Reply with shorthand: `P0-T6 pass`, `P0-T6 3 fail: <what happened>`, `P0-T6 taste: <choice>`.

---

## Decisions log

Newest last. Format: `YYYY-MM-DD: decision. Reason.` This log holds only decisions that reach beyond one task: rules, the workflow, anything a later phase must know. A task's own decisions go in its phase-file section (`Built:` line). At each phase end, or sooner if this file nears its 12 KB cap (`check:rules` fails past it), the Main Agent moves the entries to `docs/decisions/phase-N.md`, where they stay in force: grep there for the area a task touches. Archived so far: [Phase 0 and the workflow before it](docs/decisions/phase-0.md), [Phase 1](docs/decisions/phase-1.md).

Phase 2's entries up to its close are in [`docs/decisions/phase-2.md`](docs/decisions/phase-2.md), Phase 3's in [`docs/decisions/phase-3.md`](docs/decisions/phase-3.md), Phase 4's in [`docs/decisions/phase-4.md`](docs/decisions/phase-4.md), and Phase 5's in [`docs/decisions/phase-5.md`](docs/decisions/phase-5.md).

- 2026-12-04: **A day of building without the user (the user).** Manual checks queue without stopping work: the three-must-pass and phase-end stops are waived for the day. Phase 4 finishes (P4-T5, T6, then P4-T9, which builds its own up to three fix tasks in its session, as nobody can start sessions today) and Phase 5 starts at once. No session can be started over Remote Control, so each task goes by message to an idle Phase 4 session, which rebases and takes it as a new task. Phase 4's real-use read waits for an export. Reason: the user can't test today and asked to finish Phase 4 and move into Phase 5.
- 2026-12-05: **No downtime waiting on the user (the user).** Manual checks never stop work: only a task named on a check's `blocks` line waits, and building runs at most one phase ahead of the oldest waiting must-pass check, with check-free work (backlog, test fixes) at that cap. The user tests in one daily slot of 20–30 minutes from a prepared run order. A pool of three worker sessions, started by the user once a week, takes tasks by message when the Main Agent can't start sessions. Replaces the three-must-pass and phase-end stops and the card-only starts. Reason: a day's building waited hours on the user.
- 2026-12-05: **Phase 4 reopens for three tasks (the user).** P4-T15 a natural grand piano for every hearing drill; P4-T16 chord drills say why (the half-step rule, the white-key map, what was played against what was asked); P4-T17 major and minor before inversions, with a contrast drill. Reason: the user's check of P4-T10 and their report that the chord drills move on before major and minor are sure.
- 2026-12-05: **A CC BY sample set is allowed with credit (the user).** Salamander Grand Piano (CC BY 3.0, Alexander Holm) may ship as a P4-T15 candidate: the samples are copied into the repo, credited in `src/assets/LICENSES.md` with the licence link and a note that they were trimmed and re-encoded, and credited in the app if picked. Reason: the user wants the most natural piano.
- 2026-12-05 (P4-T16): a miss line that names a fix does not cap the rating at Hard; learning-design.md's grading table stays. Revisit if the real-use logs show fixes standing in for recall.
- 2026-12-05: P4-T15 pick: Salamander Grand Piano (CC BY 3.0, Alexander Holm) plays every ear prompt, with a visible credit beside Hear it again; EP Keys stays only as the load/failure fallback. Splendid Grand Piano no longer ships.
- 2026-12-05 (P4-T17): a curriculum unit may set its own `share` of each prerequisite that must be stable (inversions need 1, all 12 keys of major and minor), and a unit still waiting for its prerequisites no longer stops later stages from opening new items.
- 2026-12-05: **Feedback leads with one action on the keys; the why comes after the answer (the user).** Miss lines give one move, shown on the keyboard, and name what was played in a few words; the rule comes after the item is right, worded the same every time, with the two chords heard in turn. Applies to every drill's feedback from P4-T18 on. Reason: the user found P4-T16's one-line why hard to follow; cognitive-load and feedback research (P4-T18).
- 2026-12-05 (P4-T18): a miss that marks the key to play caps the rating at Hard, as hint levels 1–2 do; the review found the held notes plus the mark are the whole answer. This supersedes the P4-T16 "no cap" line. The logged hintLevel stays the hints' own.
- 2026-12-05: **An instructional-design audit closes Phase 4 (the user).** P4-T19 walks every learner-facing flow against instructional-design research once P4-T15, T17 and T18 land, adds a checklist to `docs/learning-design.md`, and yields at most three fix tasks (the rest to the backlog), so Phase 6 is planned against it. It's in addition to the phase's Impeccable round. Reason: the user wants the whole app instructional-design compliant; auditing after the hint rebuild avoids re-flagging what's being replaced.
- 2026-12-05: `learning-design.md` gains a 12-rule Instructional-design checklist (P4-T19); every task that touches a learner-facing line, hint or screen applies it, and every review checks it. The audit's three fix tasks are P4-T20–T22; its other findings are in the backlog.



---

## Open questions

- Per-phase open questions are listed in each phase file.
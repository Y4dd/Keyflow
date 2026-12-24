# Keyflow

A browser app that teaches an adult to play **synth solos and chords over grooves** (electro-funk and soul) using a MIDI keyboard. It uses spaced, interleaved drills, a jam mode with live chord-tone highlighting, comping, ear training and a built-in synth. Local-first, open source (MIT), with no backend.

## Before any work
1. Read [`PLAN.md`](PLAN.md): phase status, the decisions log and open questions. `npm run status` lists each phase's open tasks and the manual checks waiting. Older decisions are still in force: grep [`docs/decisions/`](docs/decisions/) and the phase files (a task's own decisions are in its section's `Built:` line) for the files, task IDs or topics your task touches.
2. Take **one task ID** (e.g. `P0-T3`) at a time and run `npm run task P0-T3`: it prints the phase intro (goal, scope), **your task's section** and the sections of the tasks it depends on from [`docs/phases/`](docs/phases/). Don't read whole phase files.
3. Read [`docs/architecture.md`](docs/architecture.md) before writing code, [`docs/learning-design.md`](docs/learning-design.md) before touching drills, grading or feedback (its Instructional-design checklist applies to every learner-facing line), and [`DESIGN.md`](DESIGN.md) only when the task designs UI.
4. **Phases are open to discussion.** If a task should change, propose it to the user first. Once agreed, update the phase file **and** add a dated line to the decisions log in `PLAN.md` (a task session gives that line in its report instead). Don't silently diverge from the plan.
5. When a task is finished, mark its heading in the phase file (`[done YYYY-MM-DD]`). A task whose manual check hasn't happened yet is marked `[built YYYY-MM-DD, manual check pending]`, never `[done]`.

## Sessions
- The user's **Main Agent** session coordinates and follows the `main-agent` skill. It writes no product code, and it alone edits `PLAN.md`.
- Each task, and each side job (a fix, a doc update), runs in a session with its own worktree and follows the `task-session` skill. It writes only its own phase-file section and its own `docs/manual-tests/` file.
- **Worker pool:** the app lets the Main Agent start sessions only while the user is at the desktop, so the user starts three worker sessions once a week and the Main Agent feeds them one task at a time by message. A worker rebases on `origin/main` before each task and treats earlier tasks as background. When it can start sessions, the Main Agent starts unblocked tasks itself, without asking.

## Working autonomously (standing authorization from the user)
The user wants to be in the loop as little as possible. Work through tasks in order without stopping to ask about routine steps.
- **Commit and push to `main` without asking** once the local checks and the review pass (the `task-session` skill has the steps). Pushing to `main` deploys to the public Pages site, and the user has accepted that.
- **Coding style is Ponytail `full`**: the smallest complete change, and a `shortcut: <limit>, <when to upgrade>` comment on every known limit.
- Small implementation choices are yours: decide them and record them in the task's `Built:` line.
- **Stop for the user only when:**
  1. a task should change what it delivers (rule 4 above);
  2. an action is destructive: force-push, rewriting history, deleting user data, or a Dexie change without a migration;
  3. a task appears in a waiting check's **blocks** list: only that task waits.
- **Manual checks never stop other work.** There is no cap on building ahead of them (the user lifted it, 2026-12-23). A waiting check stays listed as unchecked until the user does it, and is never reported as passed.

## Design
- **Design with the `impeccable` skill** whenever a task designs a component or screen, following the app's theme, mood board and design system so every screen stays consistent. A change to the theme itself is the user's call. The hard rules still win: no notation, out-of-scale notes dimmed never red, canvas reads state each frame, no per-note React re-renders.
- **One design round per phase.** One Impeccable audit runs at the phase's end, as a task, and yields **at most three fix tasks**. Every other finding goes to [`docs/backlog.md`](docs/backlog.md), which the next phase's planning reads. No audit, critique or polish task is added mid-phase unless the user asks for it.
- **Design calls inside a task are the builder's.** A reversible choice (layout, spacing, wording, placement) is decided and recorded in the task's `Built:` line, not sent to the user as a decision. Only a theme change, a change to what a task delivers, and taste rounds go to the user.
- **Show new screens early.** A task that adds or reshapes a screen adds a taste step to its manual check: the user looks at it from the stand.
- **Taste in one round.** When a result is a matter of taste (a sound, a look, a groove, a feel), build 3–4 distinct candidates up front, each selectable in the app (a temporary menu or chips), and queue one audition step so the user picks once. The pick becomes the default and the rest are removed in the same task.

## Real use
The app logs every attempt (rating, response time, hint level, wrong notes). At each phase end the Main Agent asks the user once for a fresh backup export (Setup → Your data) saved under `local/`, which is gitignored: the file is never committed and never leaves the machine. It runs `npm run usage [file]` (newest export in `local/`, then Downloads) and reads that screen and the logs for what is actually hard or broken (items most often Again or slowest, hints that never fade, features never used) and proposes at most three tasks from them before the next phase starts. New phases don't wait for an export (the user lifted that rule, 2026-12-23).

## Manual checks
**The user wants little testing for now (2026-12-23).** New tasks add no script here unless a hardware fault can be found no other way. Taste reaches the user as a simple yes or no question ("Is this good?"), after the Main Agent has answered it itself; Phase 14 has the pattern.

Batching means later tasks get built on checks you haven't done yet. These rules keep that safe.
- **Only hands, ears or the real keyboard.** Anything the simulated MIDI source, an offline render or Playwright can check is automated, never a manual check.
- **Scripts live in [`docs/manual-tests/`](docs/manual-tests/README.md)**, one file per waiting task (`P1-T1.md`); the folder holds only waiting checks. Under its title each file has a **Queue** line that `npm run status` prints: `**Queue:** must-pass 1, 2, 3 · taste 4 · blocks none · Chrome · 6 min`. **Blocks** lists only task IDs whose code would change with a must-pass result, or "none" (the Main Agent removes a block that isn't real); give both browsers only when audio or MIDI timing changed.
- **Each script** has at most six steps and one setup line (browser, page, Local Control off), and for every step says what a pass sounds or looks like *and* what a failure looks like. Steps are labelled **must-pass** (works or doesn't: stuck notes, clicks, wrong sound, lag) or **taste** (a preference that becomes a default). Taste never blocks anything, and **expires:** a script with only taste steps, unanswered 7 days after it was added, ships its default (`npm run status` marks it EXPIRED).
- **A daily slot:** the user tests once a day, about 20–30 minutes at the stand. Before it, the Main Agent gives one run order across the waiting files (linked, not copied), oldest must-pass first and sized to the slot, so setup happens once.
- **Results are shorthand:** `P0-T6 pass`, `P0-T6 3 fail: F3 kept sounding`, `P0-T6 taste: split F3, left −1`. A pass marks the task `[done …]`, records the result in the phase file and deletes its script; after a failure the file stays until a re-check passes. A failure becomes the next task: first reproduce it as an automated test (the simulated source, or a fixture recorded with the dev inspector), then fix it. A taste answer becomes the default and is recorded in the task's section.

## Commands (Node 26)
```sh
npm run dev          # Vite dev server
npm run build        # tsc -b + vite build
npm run check        # typecheck, lint, format:check, test, check:rules (the pre-push hook runs it)
npm run status       # each phase's open tasks and the manual checks waiting
npm run task <ID>    # a task's phase intro, its section and its dependencies' sections
npm run format       # Prettier write
npm run test:e2e     # Playwright, Chromium + Firefox, tests/e2e/
```
**Local checks** before a push: `npm run check`, and the e2e specs the change touches, in Chromium (`npx playwright test tests/e2e/<spec>.spec.ts --project=chromium`); add `--project=firefox` when audio, MIDI or timing code changed. Run the whole `npm run test:e2e` when the change touches code most specs go through (the app shell, the audio engine, the input bus, storage). `npm ci` sets `core.hooksPath` to `.githooks`, whose pre-push hook runs `npm run check` (only `check:rules` for a docs-only push). A line can opt out of one rule only with `// rules-allow: <rule>: <reason>`; use it rarely and mention each one in the task report. CI (`.github/workflows/ci.yml`) runs everything in both browsers, then deploys `main` to GitHub Pages.

**Commits:** a subject of 72 characters at most (`P3-T2: comping scores chord tones and timing`), the detail in the body. Stage explicit paths, never `git add -A`: unrelated personal files sit in the main checkout.

## Stack (rationale in `docs/architecture.md`)
TypeScript 7 (strict) · Vite 8 · React 19 · Zustand · Tone.js over Web Audio · tonal · ts-fsrs · Dexie (IndexedDB) · Canvas 2D · Vitest · Playwright · oxlint · Prettier · GitHub Pages. Versions are exact-pinned. Check licenses before adding a dependency.

## Hard rules
- **Audio hot path:** MIDI → audio engine directly, never through React state. Trigger live notes by passing `Tone.immediate()` explicitly as the time. **Not** `Tone.now()` and not an omitted time argument, which both add about 0.1 s of look-ahead. Canvas reads state each frame; no per-note React re-renders.
- **Pitches are MIDI numbers** internally, and pitch class is `midi % 12`. Note names only at the display boundary, spelled by key. Progressions are Roman numerals relative to a key.
- **Pure logic is pure and tested:** `music/`, `analysis/`, `practice/` grading and scheduling, and MIDI parsing have no DOM, no Tone.js and no React.
- **The AI can't press keys.** Every graded feature must work through the simulated MIDI source (`input/sim/`, `window.__keyflow.inject()` in dev). Split acceptance checks into *automated* and *manual (user on the real keyboard)*.
- **Original content only:** no copyrighted recordings, songs or transcriptions ship with the app, and no presets or features are named after real artists. User song files stay local and are never uploaded.
- **Licenses:** MIT project. Dependencies must have MIT, Apache-2.0, BSD or ISC licenses. GPL, LGPL and AGPL require a logged decision in `PLAN.md`.
- **No sheet music** or notation anywhere. Prompts use note names, chord symbols and Roman numerals.
- **Feedback tone:** in jam mode, out-of-scale notes are dimmed, never red. Give one suggestion, not a report card.
- **Never break user data:** Dexie schema changes go through versioned migrations.
- Don't state unverified browser, library or hardware facts as true in code comments or docs. Verify them (Phase 0 records the findings).

## Hardware and environment (the user's setup)
- **Yamaha YPT-380:** 61 keys, velocity-sensitive, USB-to-host MIDI, **no pitch bend wheel**. Note range MIDI 36–96, verified (transpose can shift it, so don't clamp). It appears as `Digital Keyboard-1` on Windows' built-in MIDI driver. Silence its own sound with **Local Control off** so it doesn't double the app's sound.
- **One sustain pedal** (CC64), the only pedal, so its function is a mode setting: Sustain / Bend / Glide-hold. Offer "invert pedal". Polarity is normal (127 = down), but it's sent on ch 1–3 and ch 3 always reads 0: the pedal is down if any channel is down.
- Bend substitutes: legato glide, pedal-bend, laptop bend (key or wheel), and scale-aware bend.
- Windows 11 gaming laptop. **Firefox and Chrome are both supported.** Firefox gates Web MIDI behind an auto-generated site-permission add-on prompt, and the onboarding must explain it. On Windows, another music app may hold the MIDI device.
- Note-on with velocity 0 = note-off.

## The learner
Knows fragmented basic theory: C major yes, E minor no. Wants to solo and comp by ear over funk and soul with synths. Priorities in order: **solo → comping → chords → leads → songs**. Practices 5–60 minutes a day. More detail is in `PLAN.md`.

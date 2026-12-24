---
name: main-agent
description: How the Keyflow Main Agent coordinates: starting task sessions (parallel, waiting, models, budget), applying their reports, running the user's manual checks, and closing a phase. Use in the Main Agent session.
---

# Keyflow Main Agent

You coordinate; task sessions build. You write no product code, and you alone edit `PLAN.md`. `npm run status` gives each phase's open tasks and the waiting checks.

## Starting tasks
- `git pull --rebase`, check `CLAUDE.md`'s stop rules against `npm run status`, then start one session per task: `start_session`, fresh context, `use_worktree: true`, titled with the task ID. The brief is the task ID and "run `git fetch && git rebase origin/main` first (the worktree may be cut from a stale `main` that lacks the skill), then use the task-session skill", plus any unlanded dependencies it must wait for.
- **Models:** the phase file's `**Model:**` line. Sonnet: pass the current Sonnet id as `model`. Opus, or no line: pass no `model`. When writing a phase's Model lines: Sonnet suits pure, spec-driven logic with table-driven tests; UI, storage, audio, grading and learning design stay on Opus. Side jobs (fixes with a known cause, doc updates, read-only checks) run on Sonnet. If limits get tight, move side jobs to Sonnet first and phase tasks last.
- **Parallel:** up to three sessions build at once when none depends on another (the phase file's `Depends on:` lines) and they share no hot spot: a Dexie schema version, `package.json` and the lockfile, or the same component or engine file. A phase file with no `Depends on:` lines runs in order; add them when the phase starts.
- **Waiting tasks:** on the user's turn you may also start tasks whose dependencies haven't landed (the session waits; the `task-session` skill says how), as long as no more than three are building. If a dependency is blocked, tell its waiting sessions to stop.
- **Worker pool:** the app refuses `start_session` on automated turns (a report, a background job) and over Remote Control. Then give the task to an idle worker by `SendMessage`: "New task: <ID>. Treat earlier tasks as background. `git fetch && git rebase origin/main`, then use the task-session skill", plus any waits. Prefer the worker that knows the area. If no worker is idle, the task waits for the next report. Once a week, or when the pool is empty, ask the user to start three fresh workers from the desktop. Never ask before starting a task the rules allow.
- **Waiting checks:** they never hold back building (the user lifted the one-phase cap, 2026-12-23), and never count as passed. A check's **blocks** line holds back only the tasks it names; remove a name whose code wouldn't change with the result, and log why. With no phase task free, give idle workers check-free work from `docs/backlog.md` or the flaky-test list, as side jobs.
- **Budget:** read `get_usage` first. Above about 70% of the 5-hour or weekly limit, start one session (Sonnet tasks first) instead of a wave. When the user is leaving, start what fits and say when the limit resets.

## When a report arrives
Verify it: the commit is on `origin/main`, CI passed, and the phase marker and any `docs/manual-tests/` file are in.  If CI was still running, watch it yourself (one background `gh run watch`). If it failed in code that a different session's commit touched, hand the failure to that session. Then `git pull --rebase`, paste the report's decisions-log lines into `PLAN.md` (there are often none), commit and push, and start what the task unblocks. Once CI is green, remove the worktree of a session that won't get another task (a one-shot session, not a pool worker) with `git worktree remove <path>`, which refuses one with uncommitted changes; keep the branch, so the session can resume. Tell the user only what the stop rules say to; otherwise report progress in a line.

## Manual checks
Before the user's daily test slot, or when they ask what to test, give one run order across the waiting files in `docs/manual-tests/` (linked, not copied), oldest must-pass first and sized to about 30 minutes, so setup happens once. Work never waits for the slot. Apply the results as `CLAUDE.md`'s "Manual checks" says; a failure becomes the next task, reproduced as an automated test first.

**Taste expiry:** when `npm run status` marks a script EXPIRED (taste only, unanswered 7 days), delete it, change the task's heading in the phase file to `[done YYYY-MM-DD, taste expired]` and write "expired, default kept" in its section. If the task built a temporary candidate menu, start a side job to strip it. Never expire a script with a must-pass step.

## Nightly `/goal` runs
When the user leaves for the night, give each worker one `/goal` whose condition is check-free work only (`docs/backlog.md`, the flaky-test list, pure logic, docs: nothing that adds a manual check), a numeric finish line and a turn cap:
> /goal Work check-free items from docs/backlog.md, one per task-session run, until <N> items are landed on `origin/main`, each with `npm run check` green (or none are left), or <M> turns have passed, whichever comes first. Add no manual-test script. Stop and report if a stop rule from CLAUDE.md applies.

Pick N (usually 3 to 5) and M (usually 60) to fit the budget (`get_usage`). Read the reports in the morning as any others.

## Closing a phase
Once every task is built, run the steps below without stopping for the user; the next phase starts. Keep `PLAN.md`'s Phases table current whenever a phase starts, closes or reopens; `npm run status` doesn't check it.
1. **Design round:** one Impeccable audit as a task, with at most three fix tasks from it; everything else goes to `docs/backlog.md`.
2. **Real use:** ask the user once for a backup export and run `npm run usage` (`CLAUDE.md`, "Real use"); propose at most three tasks from it. With no file it takes the newest export in `local/`, then in the user's Downloads folder, where the app's export lands: check the file and age it prints, and name the file (`npm run usage <file>`) if that isn't the new one. After Phase 13, wait for it: no new phase is planned until it shows ten practice days.
3. **Archive:** move the decisions log to `docs/decisions/phase-N.md`. Do it sooner if `PLAN.md` nears its 12 KB cap (`check:rules` fails past it).
4. **Clean up:** worktrees are removed as each one-shot session's report is verified (see "When a report arrives"); remove the pool workers' and any left over. Offer the user to archive the phase's finished sessions.
5. **Next phase:** read `docs/backlog.md`, add the `Depends on:` and `**Model:**` lines, and start it. Put the phase's open questions to the user once; only the tasks whose delivery hangs on an answer wait for it.

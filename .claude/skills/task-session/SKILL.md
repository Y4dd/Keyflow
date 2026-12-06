---
name: task-session
description: The loop a Keyflow task session follows, from a fresh worktree to its report. Use when a brief names a Keyflow task ID (such as P3-T2) or a side job.
---

# Keyflow task session

You build one task (or one side job) in your own worktree, land it on `main`, and report. `CLAUDE.md` holds the rules; this is the procedure.

## 0. Wait for dependencies (only if the brief names unlanded ones)
Run one background Bash command that exits once each dependency's heading on `origin/main` reads `[built` or `[done`, one `grep` per dependency joined with `&&`:
`until git fetch -q && git show origin/main:docs/phases/<file> | grep -Eq '^### P2-T1:.*\[(built|done)'; do sleep 300; done`

## 1. Start
`git fetch && git rebase origin/main` (the worktree may be cut from a stale `main`), then `npm ci`, which also sets the pre-push hook. Run `npm run task <ID>` for your task's phase intro, section and dependencies instead of reading whole phase files, and read the other docs `CLAUDE.md`'s "Before any work" names. If the task is in a waiting check's **blocks** list (`npm run status`), stop and report that.

## 2. Build
Build it with tests, pure logic test-first, and run the local checks (`CLAUDE.md`, "Commands"). Design work follows `CLAUDE.md`'s "Design" section. Never play audio through the user's headset or leave a browser tab open from a test.

## 3. Review
Spawn the `reviewer` agent (`subagent_type: "reviewer"`) with the task ID and the commit the task started from. Pass no `model` (Opus) when the diff touches `src/audio/`, `src/input/`, `src/storage/`, timing or grading code, or is over about 300 changed lines; otherwise set `model` to the current Sonnet id. **Fable trial:** for a diff touching audio, storage, timing or grading, run the reviewer with `model: "fable"` instead. For the first such diff, also run an Opus review of the same diff and report both, so the user can decide. Fix the findings you confirm, re-run the checks, and note each dismissed finding with a one-line reason for the report.

## 4. Land
1. Mark your task's heading in the phase file and add its `Built:` line. That line holds the task's decisions: what was chosen and why, a sentence each. `PLAN.md` gets a line only for a decision that reaches beyond this task (a rule, the workflow, something a later phase must know).
2. If the task has a manual check, write `docs/manual-tests/<task ID>.md` with its **Queue** line (`CLAUDE.md`, "Manual checks").
3. Commit (subject 72 characters at most, explicit paths), `git fetch`, `git rebase origin/main` (re-run the local checks if the rebase brought in code; resolve a doc conflict by keeping both sides), then push, fast-forward and never force:
   `git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin HEAD:main`

## 5. Confirm CI
Get the run id with `gh run list --commit "$(git rev-parse HEAD)" --json databaseId -q '.[0].databaseId'` (`--commit` needs the full SHA, and the run can take a few seconds to appear), then one background `gh run watch <id> --exit-status`, not a polling loop. A docs-only push starts no run. Fix any failure before reporting. If the failing run includes another session's commit and the failure is in code yours didn't touch, don't fix it: report it.

## 6. Report
Only once CI has finished. The first line is `<task ID>: done`, `<task ID>: built, manual check queued` or `<task ID>: blocked: <reason>`. Then give the commit hash, the CI result, the review findings dismissed, any `rules-allow` added, and a **PLAN.md** block with only the decisions-log lines that reach beyond the task (often none), written ready to paste.

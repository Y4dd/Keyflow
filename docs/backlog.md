# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **Gate `main` on a green branch run** (workflow review, 2026-12-04). Only if `main` still goes red after P2-T42: push to `task/<id>`, wait for CI, then fast-forward `main` to the same commit. It costs a second CI run per task.
- **A finished run as a stage** (P3-T10 audit, 2026-12-04). Like a session's end: the lane frozen and marked, the suggestion at prompt size, Play as Again. Consider after F1 lands.
- **"Again in the next key" in Comp** (P3-T10 audit, 2026-12-04). A power user has to reselect key and progression to cycle keys.
- **Practice's legend and the full heatmap** (P3-T10 audit, 2026-12-04). The legend leads with "Not open yet 317"; with every track open the grid is about 300 small marks. Show only the track today's session draws from at full size?
- **Jargon on other screens, for the "?" tip** (P3-T13, 2026-12-04). `HelpTip` is reusable; candidates where a newcomer may stall: Groove options' Help on the keys levels (Spotlight, Tags), Count-in and Loop; the pedal drawer's Glide-hold, Bend amount, Bend key and Bend time; the sound drawer's knobs; Jam's take stats (Landed on a tag); Learn's inversions and "rootless" voicings; Practice's heatmap levels. (Comp's lane marks and rhythm strip now have a key under the lane.)
- **Sound overhaul and a grand piano** (the user, 2026-12-04, Phase 4 planning). The sounds lack musical coherence as a set and need an overhaul; a grand piano is wanted, for ear prompts first. The piano is P4-T10 (research found a public-domain set, about 1.3 MB); the overhaul waits for Phase 6, the sound lab.
- **Temporary audition still on screen** (P4-T9 audit, 2026-12-04). P4-T7's Tag colours select goes once its taste pick is made (P4-T10's Prompt sound select went with P4-T15).
- **A chord-chart-only song** (Phase 5's open question, 2026-12-04). Practise a song's changes over a groove with no audio loaded. Cheap on P5-T5's chart; it needs the user's yes.
- **A take's stats beside its one suggestion** (P4-T19 audit, 2026-12-05). The stats are already small and to the side; "Landed on a tag" over "12 of 16 notes on beats 1 and 3" still takes decoding (see the jargon entry).
- **Two flakes never reproduced** (side job 5d61654, 2026-12-05). A stuck Start and `song.spec` line 575 each failed once under a full two-browser run, then passed ten full suites; their causes are unknown. If either fails again in CI, record the trace and fix by cause.
- **Wobble Bass keeps its old LFO phase on a sync change mid-groove** (P6-T1, 2026-12-05). P6-T1 restarts Lab Synth's wobble on the next beat; Wobble Bass still doesn't.
- **Leaving the lab by closing the tab keeps its sound** (P6-T1, 2026-12-05). Closing or reloading while in `#/lab` leaves Lab Synth as the main sound and the split off in saved settings.

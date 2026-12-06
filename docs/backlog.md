# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **A finished run as a stage** (P3-T10 audit, 2026-12-04). Like a session's end: the lane frozen and marked, the suggestion at prompt size, Play as Again. Consider after F1 lands.
- **The sound drawer's knobs, for the "?" tip** (P3-T13, 2026-12-04; the rest of the jargon entry went with the 2026-12-05 side job). `HelpTip` is reusable; the knobs were left for P6-T1's sound lab, which reshapes them.
- **Sound overhaul and a grand piano** (the user, 2026-12-04, Phase 4 planning). The sounds lack musical coherence as a set and need an overhaul; a grand piano is wanted, for ear prompts first. The piano is P4-T10 (research found a public-domain set, about 1.3 MB); the overhaul waits for Phase 6, the sound lab.
- **Temporary audition still on screen** (P4-T9 audit, 2026-12-04). P4-T7's Tag colours select goes once its taste pick is made (P4-T10's Prompt sound select went with P4-T15).
- **A chord-chart-only song** (Phase 5's open question, 2026-12-04). Practise a song's changes over a groove with no audio loaded. Cheap on P5-T5's chart; it needs the user's yes.
- **Flakes never reproduced** (2026-12-05). A stuck Start and `song.spec` line 575 (side job 5d61654), and `sounds.spec`'s drawer test in Firefox (P6-T2), each failed once under a full two-browser run, then passed ten full suites; their causes are unknown. If either fails again in CI, record the trace and fix by cause.
- **Wobble Bass keeps its old LFO phase on a sync change mid-groove** (P6-T1, 2026-12-05). P6-T1 restarts Lab Synth's wobble on the next beat; Wobble Bass still doesn't.
- **Leaving the lab by closing the tab keeps its sound** (P6-T1, 2026-12-05). Closing or reloading while in `#/lab` leaves Lab Synth as the main sound and the split off in saved settings.
- **A choice knob's miss in Match a sound gives two actions** (P6-T8 audit, 2026-12-05). "Not this Waveform: hear the sound again, then try another." (checklist rule 2); also for Sub path.
- **Yellow stays on Licks' Listen while "Delete this lick for good?" is open** (P6-T8 audit, 2026-12-05). The question is the next step.
- **A knob's value sits far from its slider in a row of knobs** (P6-T8 audit, 2026-12-05). In the match game's pair and the lab steps the value ends the row's track, so "212 Hz" reads closer to Resonance's label than to Cutoff's slider.
- **"Clean, with help, so it counts as Hard."** (P6-T8 audit, 2026-12-05). Licks uses the rating word Hard, which nothing in the panel names (checklist rule 10).
- **The take select clips its label while Save as lick's row is open** (P6-T8 audit, 2026-12-05). At 1280 it reads "…10:36 PI".

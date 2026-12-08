# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **A finished run as a stage** (P3-T10 audit, 2026-12-04). Like a session's end: the lane frozen and marked, the suggestion at prompt size, Play as Again. Consider after F1 lands.
- **Temporary audition still on screen** (P4-T9 audit, 2026-12-04). P4-T7's Tag colours select goes once its taste pick is made (P4-T10's Prompt sound select went with P4-T15).
- **Song charts with sections** (the user’s songs.json, 2026-12-06). Real songs change their loop: a main loop, a line cliché, a turnaround, a chord coloured at one moment. P5-T5’s chart repeats one typed loop, so sections (named loops placed on the timeline) would let a chart follow the whole song. The user already writes them down.
- **Flakes under load, causes unknown** (2026-12-05; tried 2026-12-08 at `--repeat-each=40 --workers=8`, with other sessions' browsers also running). `song.spec`'s take test in Firefox (the old line 575): Replay's song never paused within 10 s in 8 of 40, then 16 of 30, then 0 of 30. Its time stood anywhere from 0 to 5.2 s, still playing, with the same seek and play order as passing runs, so it reads as playback running far behind the clock on a starved CPU, not a race. `sounds.spec`'s drawer test in Firefox: 4 of 40 once (a reload or the lab's load waited out the 30 s budget, where a pass takes 9–11 s), then 0 of 160. The stuck Start: its spec was never written down, and three full two-browser suites didn't show it. If one fails in CI, keep the trace and fix by cause.
- **More blues licks** (P6-T4's check, 2026-12-08). The user's favourite licks are the blues ones: weight new licks that way when the library grows.
- **Two Stop buttons while one thing plays** (P8-T8 audit, 2026-12-08). During Learn's Hear each, Hear it reads Stop too; both stop the same sound.
- **A pressed toggle's label goes dark before its fill** (P8-T8 audit, 2026-12-08). `button`'s transition lists background and border, not color, so for 160 ms a newly pressed Learn toggle is `bin` on the dark card.
- **Used in doesn't say a chip plays** (P8-T8 audit, 2026-12-08). The first progression starts chosen and silent, and Hear it beside the list plays the chord, not the progression.
- **Their own V7s calls one chord two numerals** (P8-T8 audit, 2026-12-08). The chip reads "VI7 A7" and the title "the V7 of Dm7"; the why line bridges them, but it's two numerals for one chord on one screen (checklist rule 1).
- **The live label's numeral is a bare degree** (P8-T8 audit, 2026-12-08). Dm7 held reads "Dm7 · ii" where Learn's title and P8-T5's readouts write ii7. P2-T9 chose the bare degree, so a change is the Main Agent's call.
- **A pinned voicing's dock name drops its numeral** (P8-T8 audit, 2026-12-08). "Dm9, rootless" is the one readout without one since P8-T5.
- **"IV/5" isn't taught in Learn** (P8-T8 audit, 2026-12-08). The bass as a number counted from the key shows in Used in's titles and Comp's lane; only the song chart's help explains it (checklist rule 10).
- **The played voicing isn't announced** (P8-T8 audit, 2026-12-08). Learn's compare line has no live region, and the Slots layout's held slot is marked by fill alone.
- **How it's built has no label once a Learn panel opens** (P8-T8 audit, 2026-12-08). It comes back only by pressing the filled toggle again.

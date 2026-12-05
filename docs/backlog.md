# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **Gate `main` on a green branch run** (workflow review, 2026-12-04). Only if `main` still goes red after P2-T42: push to `task/<id>`, wait for CI, then fast-forward `main` to the same commit. It costs a second CI run per task.
- **Comp's lane has no key** (P3-T10 audit, 2026-12-04). Nothing on screen says what a mark or the rhythm strip's bars mean; a first-timer has to guess. A one-line legend under the lane, or names on hover.
- **Comp's top-bar line is cut while a run plays at 1280** (P3-T10 audit, 2026-12-04). "Electro-funk vamp in D minor: comp Dorian funk vamp as a score…"; a shorter line such as "Comping Dorian funk vamp in D minor, scored."
- **A finished run as a stage** (P3-T10 audit, 2026-12-04). Like a session's end: the lane frozen and marked, the suggestion at prompt size, Play as Again. Consider after F1 lands.
- **"Again in the next key" in Comp** (P3-T10 audit, 2026-12-04). A power user has to reselect key and progression to cycle keys.
- **Practice's legend and the full heatmap** (P3-T10 audit, 2026-12-04). The legend leads with "Not open yet 317"; with every track open the grid is about 300 small marks. Show only the track today's session draws from at full size?
- **Jargon on other screens, for the "?" tip** (P3-T13, 2026-12-04). `HelpTip` is reusable; candidates where a newcomer may stall: Groove options' Help on the keys levels (Spotlight, Tags), Count-in and Loop; the pedal drawer's Glide-hold, Bend amount, Bend key and Bend time; the sound drawer's knobs; Jam's take stats (Landed on a tag); Learn's inversions and "rootless" voicings; Practice's heatmap levels; Comp's lane marks and rhythm strip (see "Comp's lane has no key").
- **Jam's empty Takes card** (P3-T10 audit, 2026-12-04). About 70% empty before the first take.
- **One-word last lines on Setup's cards** (P3-T10 detector, 2026-12-04). `text-wrap: pretty` covers only `.blurb` and `.muted.small`; extend it to card body paragraphs.
- **Practice's "About five minutes…" line is about 96 characters** (P3-T10 detector, 2026-12-04). `p.drills-what` caps at 80ch, but `ch` is the digit's width; 66ch holds about 80 letters.
- **Sound overhaul and a grand piano** (the user, 2026-12-04, Phase 4 planning). The sounds lack musical coherence as a set and need an overhaul; a grand piano is wanted, for ear prompts first. The piano is P4-T10 (research found a public-domain set, about 1.3 MB); the overhaul waits for Phase 6, the sound lab.
- **A D♭-rooted minor scale names B♭♭ as A** (P4-T11 review, 2026-12-04). Learn reads "the 6th a half-step down (A, not B♭)": the drills' older spelling turns B♭♭ into A. The pitches are right; only the name is off.
- **An ear game gives no sign of a wrong answer until the next hint** (P4-T9 audit, 2026-12-04). The drills do the same, but a game by ear has nothing else to go on: a brief mark on the key played, never red, could say "not that one".
- **Ear prompts take two lines even at 1536** (P4-T9 audit, 2026-12-04). "Play back the / phrase you hear" makes the stage's height change between drill kinds; shorter prompts or a width that holds them.
- **Learn's scale row wraps raggedly at 1280** (P4-T9 audit, 2026-12-04). A 7-note scale with its steps breaks after the 6th, leaving "H C ♭7 W D R" alone on a line.
- **Temporary auditions still on screen** (P4-T9 audit, 2026-12-04). P4-T7's Tag colours and P4-T10's Prompt sound selects go once their taste picks are made.
- **Song memory** (P5-T5, 2026-12-04). A reload loses a song's key, beat grid, loop and chart. Store them together as metadata (no audio), with a Dexie migration, keyed by the file's name and length.
- **`highlight.spec` tag-colour test still flakes** (P5-T5, 2026-12-04). It sometimes fails in Chromium under the full suite, even after 562e8a4's fix.

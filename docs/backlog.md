# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **Gate `main` on a green branch run** (workflow review, 2026-12-04). Only if `main` still goes red after P2-T42: push to `task/<id>`, wait for CI, then fast-forward `main` to the same commit. It costs a second CI run per task.
- **Inversion drills' hint step 2 counts from the root** (P3-T8 report, 2026-12-04). The half-step ruler starts at the root, which leads to root position rather than the asked inversion; the old step 2 did the same. Fix: anchor the ruler on the inversion's bass note.
- **Chord tones coloured by degree** (the user, 2026-12-04, from P3-T1's check). Give the tags R, 3, 5, 7, 9… each its own colour, to help read a voicing at a glance. **Discuss with the user before planning it:** which screens (Comp's ghost, Learn, drill hints, Jam's highlighting), the theme's palette, colour-blind safety and the No Red rule.
- **Comp's lane has no key** (P3-T10 audit, 2026-12-04). Nothing on screen says what a mark or the rhythm strip's bars mean; a first-timer has to guess. A one-line legend under the lane, or names on hover.
- **Comp's top-bar line is cut while a run plays at 1280** (P3-T10 audit, 2026-12-04). "Electro-funk vamp in D minor: comp Dorian funk vamp as a score…"; a shorter line such as "Comping Dorian funk vamp in D minor, scored."
- **A finished run as a stage** (P3-T10 audit, 2026-12-04). Like a session's end: the lane frozen and marked, the suggestion at prompt size, Play as Again. Consider after F1 lands.
- **"Again in the next key" in Comp** (P3-T10 audit, 2026-12-04). A power user has to reselect key and progression to cycle keys.
- **Practice's legend and the full heatmap** (P3-T10 audit, 2026-12-04). The legend leads with "Not open yet 317"; with every track open the grid is about 300 small marks. Show only the track today's session draws from at full size?
- **Jargon on other screens, for the "?" tip** (P3-T13, 2026-12-04). `HelpTip` is reusable; candidates where a newcomer may stall: Groove options' Help on the keys levels (Spotlight, Tags), Count-in and Loop; the pedal drawer's Glide-hold, Bend amount, Bend key and Bend time; the sound drawer's knobs; Jam's take stats (Landed on a tag); Learn's inversions and "rootless" voicings; Practice's heatmap levels; Comp's lane marks and rhythm strip (see "Comp's lane has no key").
- **Jam's empty Takes card** (P3-T10 audit, 2026-12-04). About 70% empty before the first take.
- **DESIGN.md's front matter lacks the named type steps** (P3-T10 detector, 2026-12-04). 15, 22, 24, 32px and the prompt clamp are in the prose ramp only, so `impeccable detect` flags 16 false positives.
- **One-word last lines on Setup's cards** (P3-T10 detector, 2026-12-04). `text-wrap: pretty` covers only `.blurb` and `.muted.small`; extend it to card body paragraphs.
- **Practice's "About five minutes…" line is about 96 characters** (P3-T10 detector, 2026-12-04). `p.drills-what` caps at 80ch, but `ch` is the digit's width; 66ch holds about 80 letters.

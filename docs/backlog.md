# Backlog

Ideas and findings that aren't in a phase yet. A phase's design round puts all but its three fix tasks here, and the Main Agent reads this file when it plans the next phase. Each entry names its source and date. Delete an entry once a phase takes it or it no longer matters.

- **Gate `main` on a green branch run** (workflow review, 2026-12-04). Only if `main` still goes red after P2-T42: push to `task/<id>`, wait for CI, then fast-forward `main` to the same commit. It costs a second CI run per task.
- **Inversion drills' hint step 2 counts from the root** (P3-T8 report, 2026-12-04). The half-step ruler starts at the root, which leads to root position rather than the asked inversion; the old step 2 did the same. Fix: anchor the ruler on the inversion's bass note.
- **Chord tones coloured by degree** (the user, 2026-12-04, from P3-T1's check). Give the tags R, 3, 5, 7, 9… each its own colour, to help read a voicing at a glance. **Discuss with the user before planning it:** which screens (Comp's ghost, Learn, drill hints, Jam's highlighting), the theme's palette, colour-blind safety and the No Red rule.

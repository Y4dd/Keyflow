# Decisions in Phase 8

Moved from the decisions log in [`PLAN.md`](../../PLAN.md) on 2026-12-08, when Phase 8 was built. Every entry is still in force unless a later entry (here or in `PLAN.md`) changes it. Don't read this file end to end: grep it for the task ID, file or topic your change touches.

Newest last. Format: `YYYY-MM-DD: decision. Reason.`

- 2026-12-07: **Phase 8, harmony for comping (the user, from the oolimo spike).** Slash chords in the harmony model, secondary dominants and passing diminished chords, a second chord name, numerals and names together, progressions with a chord, and voicings compared by ear. P7-T10 gets chord buttons. Not taken from oolimo: staves, a chord encyclopedia, symbol-style settings, red warnings.
- 2026-12-07: **A numeral's bass is a key degree in digits (P8-T1).** `IV/5` is F/G in C and `I/3` is C/E, as the Nashville numbers write it. A numeral after the slash (`V7/ii`) keeps tonal's meaning, the chord that leads to that degree, so P8-T3's secondary dominants use that form and P8-T4's slash voicings use the digit form.
- 2026-12-07: **A slash voicing is an item of its own (P8-T4).** `chord:<triad root>:maj:over<n>` (`over2` = F/G); progressions `slash-V` (ii–IV/5–I) and `slash-vamp` (I–♭VII/1) wait for unit `slash-over2`. `scoreComping` takes `leftBass` for two hands, so a slash chord's bass is scored only in the left hand.

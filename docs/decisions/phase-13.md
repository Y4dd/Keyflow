# Decisions in Phase 13

Moved from the decisions log in [`PLAN.md`](../../PLAN.md) from 2026-12-23 on, as it neared its cap. The phase is still open, so `PLAN.md` holds its other entries. Every entry is still in force unless a later entry (here or in `PLAN.md`) changes it. Don’t read this file end to end: grep it for the task ID, file or topic your change touches.

Newest last. Format: `YYYY-MM-DD: decision. Reason.`

- 2026-12-22: **Project review (the user asked for one).** Building outran use: Today would take about 40 to 60 practice days to reach comping, and changes key nearly every day until then. The critique is in [the review](../design/review-2026-12-22.md), the fix in [Phase 13](../phases/phase-13-one-groove-at-a-time.md).
- 2026-12-22: **19 taste checks expired, defaults kept.** Phases 4 to 9 close. The waiting must-pass checks are Phase 12’s five.
- 2026-12-22: **Critique round 1.** A Today block now lasts until the learner has practised, not until one run is logged (reverses P7-T2’s flow); the yellow button starts an exercise; the app opens on Practice (reverses P2-T12). Hiding Song and the Sound lab waits for P13-T5’s minutes by view. Findings: [the critique](../design/critique-2026-12-22.md); tasks P13-T6 to T8.
- 2026-12-22 (P13-T4): `npm run usage` loads `practice/` curriculum, session, items and grading under plain Node; a test fails if they come to reach `@tonejs/midi` (through `analysis/take.ts`).
- 2026-12-23 (P13-T5): `npm run usage` counts ungraded play over 20 s as practice, so it adds to the ten practice days. The app’s Progress view still counts rated attempts only, so the two can differ.
- 2026-12-23: **Critique round 2, the teaching.** Set 1’s solo block gains Pocket pickup and Rhythm motif, so the first groove asks for a phrase and a rhythm, not only notes; Target the 3rd names a scale it can be met in (P13-T9). [The critique](../design/critique-2026-12-23.md).
- 2026-12-23: **Critique round 3, outside the daily path.** The ten days can start (180f3e0). Day 1’s take stays findable (P13-T11) and Learn opens on the groove being practised (P13-T12). Hiding Song and the Sound lab still waits for minutes by view. [The critique](../design/critique-2026-12-23-round-3.md).
- 2026-12-23: **Learn’s groove is its own (P13-T12, reverses P3-T14).** Learn opens on the groove Today is practising, and its picker no longer changes Jam’s groove, key or tempo.
- 2026-12-23: **“Their own V7s” show under a key’s 7ths too (P13-T12, reverses P8-T3),** so they stay one click from Dm7.

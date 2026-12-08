# Decisions in Phase 7

Moved from the decisions log in [`PLAN.md`](../../PLAN.md) on 2026-12-08, while Phase 7 was still building, to keep `PLAN.md` under its cap. Every entry is still in force unless a later entry (here or in `PLAN.md`) changes it. Don't read this file end to end: grep it for the task ID, file or topic your change touches.

Newest last. Format: `YYYY-MM-DD: decision. Reason.`

- 2026-12-05: **Phase 7 planned (the user): a daily practice coach and a coherent sound set.** Today's plan wraps `planSession` (Core unchanged) and adds Apply blocks with today's material and Free play, sized to 5–60 minutes. Licks and `sound:<knob>` items still never join Core; an opted-in one may be an Apply block. The sound overhaul covers keys variety and drum kits, measured first (P7-T4); preset ids, Lab Synth's knob format and the grand piano's samples stay.
- 2026-12-06: **The sound set's target is code (P7-T4).** `TARGET` and `KNOWN_MISSES` in `src/dev/soundTarget.ts`, measured by `tests/e2e/sound-audit.spec.ts` (Chromium, before the limiter, 1 dB grey zone). P7-T5 and P7-T6 rebuild to it and delete each miss they fix; a new miss over 1 dB fails. Every sound pumps the limiter past 3 dB, so the fix is likely engine gain staging, a must-pass step in whichever task changes it. Samples only from CC0 sets small enough to ship; everything else synthesized, the grand kept.

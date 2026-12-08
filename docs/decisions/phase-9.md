# Decisions in Phase 9

Moved from the decisions log in [`PLAN.md`](../../PLAN.md) on 2026-12-08, to keep `PLAN.md` under its cap. Every entry is still in force unless a later entry (here or in `PLAN.md`) changes it. Don't read this file end to end: grep it for the task ID, file or topic your change touches.

Newest last. Format: `YYYY-MM-DD: decision. Reason.`

- 2026-12-08: **Phase 9, charts from the song (the user, after a recognition spike).** The bar-cell editor with in-house chord suggestions first; then ChordMini (MIT, ONNX) measured on the user's songs and adopted only with the user's yes; Beat This! for bar 1 later. Weights are served from our own site, never fetched from a third party. Essentia.js (AGPL) and madmom's weights (non-commercial) are ruled out.
- 2026-12-08: **ChordMini adopted (the user, after P9-T3).** On the user's songs: top-1 62% vs the in-house 58%, top-3 84% vs 75%. P9-T4 loads it on demand as single-thread WASM in a worker, served from our own site; the in-house suggester stays the instant guess and the fallback. Its weights are MIT, but its training audio partly isn't (MAESTRO is non-commercial; DALI comes from YouTube): the user accepted that open question.
- 2026-12-08: **Model files live in `public/models/chordmini-<rev>/` (P9-T4).** About 17 MB in the repo. A new version gets a new folder; files are never replaced in place.

# Phase 9: Charts from the Song

**Status:** see `PLAN.md`. **Depends on:** Phase 5 (the Song view, key, grid and chart), Phase 8 (slash chords in the harmony model). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the Instructional-design checklist).

## Goal

Writing a real song's chart is slow. The user (2026-12-08) took a long time over `| Emaj7 Emaj7 G#m7 Amaj7 | Amaj7 | C#m7 C#m7 A G#m7 | G#m7 |` and needed an outside transcription service to find the chords. The goal: write chords on the waveform, and the app does the rest, suggesting a chord for each bar, filling repeats and snapping to the grid.

Research spike (2026-12-08), on the state of the art:
- **Chords:** a browser model gets about 80% of roots and about 65% of full seventh chords right on pop. Rare chords, inversions and extensions above the seventh mostly fail.
- **The editor matters most:** the app suggests, the user confirms or corrects.

The plan:
1. The editor first, with in-house suggestions (offline, no dependency).
2. Then measure a small model (ChordMini, MIT) on the user's songs, and plug it in behind the same editor only if the user agrees.
3. Bar 1 and drifting tempo from a beat model later.

## In scope
- A chroma per beat and chord suggestions.
- The bar-cell chart editor over the waveform.
- A measured model spike, and the model behind the editor if the user agrees.
- Downbeats and drifting tempo.
- The phase's design round.

## Out of scope
- Uploading audio anywhere, or fetching weights from a third party at run time: weights are served from Keyflow's own site and cached.
- Notation.
- Note-by-note transcription.
- Essentia.js (AGPL) and madmom's weights (CC BY-NC-SA).

---

## Tasks

**Order** (planned 2026-12-08): P9-T1 and P9-T3 are check-free and build within the cap. P9-T2 follows P9-T1 and P5-T12, which also reshapes the Song view. P9-T4 waits for P9-T3's numbers and the user's yes. P9-T5 after P9-T2. P9-T6 last. Every learner-facing line follows the Instructional-design checklist.

### P9-T1: Chord suggestions from the song (pure)
**Depends on:** P5-T4, P8-T1. **Model:** Opus.

A chroma per beat on the song's grid, in the key worker, reusing `src/analysis/key.ts`'s FFT and chromagram. The chroma is matched against chord templates: triads, sixths, sevenths and sus chords. Chords in the confirmed key rank higher. Smoothing across beats (an HMM, or an equivalent) keeps a chord from flickering.
- **Output:** for each bar, the top chord and two alternates with a confidence, split at the beat where the chord changes.
- **Repeats:** groups of similar bars, found by comparing their chromas.
- **Automated:** synthetic songs in known chords, including a two-chord bar and a repeat. `songs-local.spec.ts` reports each bar's top suggestion against the user's own charts, as a local accuracy line; nothing is committed. No manual check.

### P9-T2: Write the chart on the waveform
**Depends on:** P9-T1, P5-T12. **Model:** Opus.

Design with the `impeccable` skill.
- **Bar cells:** one cell per bar over the waveform, showing the suggestion pale with a confidence tint.
- **Editing:** Enter, or a click, accepts the suggestion. The two alternates are one press away. Typing a symbol or numeral replaces it. A bar splits at a beat for two chords.
- **Repeats:** confirming a bar offers "apply to the N similar bars".
- **Hearing:** each cell plays its chord through Keyflow's synth.
- **Text:** the cells write the same chart text P5-T5 reads, so the typed field still works and the two stay in step.
- **Automated:** Playwright with the simulated source and a synthetic song: accept, replace, split, apply to similar bars, and the chart text the cells write.
- **Manual:** one taste step from the stand: chart a song of yours with the editor, then say how long it took and what got in the way.

### P9-T3: Measure a chord model on your songs (spike)
**Depends on:** P9-T1 (the same accuracy report). **Model:** Opus.

Run ChordMini's ONNX model (MIT, about 17 MB) with onnxruntime-web (MIT) in a worker. Build the CQT input to match the model's training: hop 2048, 144 bins, and the same mono downmix. Check that match against a reference made locally; nothing from it is committed.
- **Measure:** on the user's songs, in Chromium and Firefox, compare its accuracy with P9-T1's suggestions against the user's charts, and time it on WebGPU and on single-thread WASM.
- **Hosting:** note what GitHub Pages' missing cross-origin headers cost.
- **Report:** numbers, plus a recommendation on whether to adopt it. Record the weights' licence and the training-data question for the user. Nothing ships to users.
- **Manual:** none.

### P9-T4: The chord model behind the editor (only with the user's yes after P9-T3)
**Depends on:** P9-T3, P9-T2. **Model:** Opus.

It loads only when the user asks for suggestions, never in the main bundle. The weights are served from Keyflow's own site and cached. The model replaces or blends with P9-T1's suggestions, whichever measured better. Without WebGPU or the model, the in-house suggestions are used.
- **Automated:** the lazy load, the fallback, and the editor fed by the model in Chromium and Firefox.
- **Manual:** one taste step: are the suggestions on your songs better?

### P9-T5: Bar 1 and drifting tempo
**Depends on:** P9-T2. **Model:** Opus.

Measure Beat This!'s small model (MIT, about 8 MB, our own export) against `tempo.ts` on the user's songs. Adopt it only if it finds bar 1 and holds the grid on a drifting song where `tempo.ts` doesn't. Otherwise, add downbeat detection in-house. The user can still click bar 1 and nudge it by a beat.
- **Automated:** the user's songs (`firstBeat`) and synthetic drifting songs.
- **Manual:** none, unless it changes playback timing.

### P9-T6: Design round (phase end)
**Depends on:** P9-T2, P9-T4, P9-T5. **Model:** Opus.

One Impeccable audit of the Song view with the editor. At most three fix tasks; everything else goes to `docs/backlog.md`.

---

## Open questions
- Adopt the chord model? Decided by the user after P9-T3's numbers.

## Done when
A song of the user's gets a usable chart in a few minutes: suggestions they confirm bar by bar, repeats filled in one press, and chords heard before they're accepted, all on the device.

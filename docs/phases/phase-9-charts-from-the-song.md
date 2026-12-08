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

### P9-T1: Chord suggestions from the song (pure) [done 2026-12-08]
**Depends on:** P5-T4, P8-T1. **Model:** Opus.

A chroma per beat on the song's grid, in the key worker, reusing `src/analysis/key.ts`'s FFT and chromagram. The chroma is matched against chord templates: triads, sixths, sevenths and sus chords. Chords in the confirmed key rank higher. Smoothing across beats (an HMM, or an equivalent) keeps a chord from flickering.
- **Output:** for each bar, the top chord and two alternates with a confidence, split at the beat where the chord changes.
- **Repeats:** groups of similar bars, found by comparing their chromas.
- **Automated:** synthetic songs in known chords, including a two-chord bar and a repeat. `songs-local.spec.ts` reports each bar's top suggestion against the user's own charts, as a local accuracy line; nothing is committed. No manual check.

**Built:**
- **Chroma once, bars on read:** `src/analysis/chords.ts` (pure).
  - A worker (`key.worker.ts`'s new `chords` request, its own instance so the key answers first) takes the song mixed down to about 11 kHz (a box filter, a `shortcut`).
  - Every 1024 samples (0.09 s) it reads a 4096-sample window: a chord band (100 Hz to 2 kHz) and a bass band (40 to 130 Hz).
  - `src/state/songChords.ts` keeps those frames. `chordSuggestions()` pools them into the grid's beats and decodes them in the confirmed key when read, cached while the frames, grid, key and duration are the same objects. A grid nudge, Half or a key pick never re-runs the FFT.
  - A four-minute song's frames take about 1 to 6 s in Chromium.
- **key.ts:** `pitchClassBins`, `spectrum` and `foldChroma` are taken out of `chromagram`. Its output is bit-identical to before, checked against `main`'s on test data.
- **Scoring:** `scoreBeats` is apart from `decodeChords`, so P9-T3's model can replace only the scores. A beat's score for each of 12 roots × 14 qualities is the chord band's correlation with the template, plus 0.5 × the bass's share on the root, which tells C6 from Am7.
  - The qualities: triads, aug, sus2, sus4, 6, m6, 7, maj7, m7, m7♭5, dim7 and 7sus4. Every one writes as a numeral in every key, which the test checks, so P9-T2 can put any suggestion in the chart.
- **Decoding:** Viterbi over beats.
  - A change costs 1, 3, 2 or 3 (log) on beats 1 to 4. A chord in the key (its scale, or harmonic minor's) gets +1, and the rare qualities get log-odds against them (6 −1.5, sus4 −3, sus2 −4.5, aug −6…).
  - Each bar splits where the path changes. A segment's top chord is the path's, and its two alternates come from the mean softmax over the segment's beats, which also gives each chord's confidence.
- **Repeats:** each bar's `repeatOf` is the first earlier bar whose four beats' chromas correlate at 0.8 or more.
- **Tuning (in-sample, a `shortcut`):** on the user's three songs:
  - the chroma's compression went from 100 (the key's) to 10;
  - the rare-quality priors were added (sus2 and 7sus4 had taken most bars);
  - switches were made cheaper.
  - Mean top-1 went from about 30% to 70% of bars.
- **Dev hook:** `__keyflow.chords()`. `songChords.ts` is imported only by the dev tools until P9-T2's editor imports it, so the production app doesn't read chords yet.
- **The accuracy line:** `tests/e2e/chordAccuracy.ts`, shared with P9-T3. The spec prints `[songs] chords <file>: N bars, top-1 x%, top-3 y% (shift r+b)`, numbers only.
  - Every full bar on the grid in use is scored, the chart read as a loop.
  - The scored chord is each bar's first, read mid-beat at or just before its slot's middle, never on a beat line, where rounding would pick a side of a change (review).
  - A hit is the same root and third, bass ignored.
  - With no `firstBeat` (none of the user's songs has one), the best of the chart's bar rotations × 4 beat shifts is taken.
  - First line (2026-12-08, Chromium and Firefox alike): 104 bars 65% / 87%, 160 bars 48% / 63%, 22 bars 100% / 100%. The loop charts don't cover intros or variations, which caps it.
- **Tests:** `chords.test.ts` uses synthetic songs with overtones, a bass and clicks, on a grid off the frame boundaries:
  - a progression of sevenths and a triad;
  - a two-chord bar split at beat 3;
  - an out-of-key chord, with and without a key;
  - C6 against Am7, and sus4;
  - a repeated loop's groups;
  - silence;
  - the downmix;
  - the numeral vocabulary.
  - `songs-local.spec.ts`'s synthetic a.wav asserts top-1 100% in CI.
  - `chordAccuracy.spec.ts` (no page) checks the scorer: a rotated, shifted chart with a two-chord bar, the `%` and numeral skips, and the root-and-third rule.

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

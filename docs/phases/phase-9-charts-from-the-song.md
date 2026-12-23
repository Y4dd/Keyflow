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

### P9-T2: Write the chart on the waveform [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P9-T1, P5-T12. **Model:** Opus.

Design with the `impeccable` skill.
- **Bar cells:** one cell per bar over the waveform, showing the suggestion pale with a confidence tint.
- **Editing:** Enter, or a click, accepts the suggestion. The two alternates are one press away. Typing a symbol or numeral replaces it. A bar splits at a beat for two chords.
- **Repeats:** confirming a bar offers "apply to the N similar bars".
- **Hearing:** each cell plays its chord through Keyflow's synth.
- **Text:** the cells write the same chart text P5-T5 reads, so the typed field still works and the two stay in step.
- **Automated:** Playwright with the simulated source and a synthetic song: accept, replace, split, apply to similar bars, and the chart text the cells write.
- **Manual:** one taste step from the stand: chart a song of yours with the editor, then say how long it took and what got in the way.

**Built:**
- **The text is the only state.** `src/grooves/chartEdit.ts` (pure, tested first) reads the chart text into bars and writes one bar back; a bar with chords in it is written, an empty one or one past the end shows the guess. No store field, and songMemory is unchanged. Writing past the end pads empty bars, which hold the chord before as P5-T5 reads them, so a short typed loop loops until a bar past it is written. An empty bar inside the text shows the guess though it plays the held chord: the pale cell says it's not written. A first bar left empty is named on the line ("Bar 1: Start with a chord…") rather than filled with an unconfirmed guess. The text is rewritten on one line (a `shortcut`); the one-row field scrolls by caret or wheel, its bar hidden. A `|` typed in a bar's field is read as a space, so it can't add bars.
- **Symbols, not numerals.** A guess writes its symbol in ASCII, its root spelled by the confirmed key (flats with none), a plain major triad as its root. A test reads every root × the suggester's 14 qualities × 24 keys back through `chartOf` as the same chord.
- **In the Chords drawer, flush under the waveform**, not over it: three 32px rows (the cells, the bar's edits, the typed field with its line and Help on the keys) fit between the waveform and the controls at 1280×720 and 1536×730, asserted in the spec. The canvas isn't zoomed or windowed; a lens on it marks the strip's eight bars and the selected one (2px `bone-muted` rules, a 4px one under the bar; the unit test keeps the playhead stronger). The drawer no longer closes on a press on the waveform or the controls row, so a bar can be found and played while charting.
- **Keys:** a real input (the computer-keyboard piano stays out of it). Enter writes the typed chords, or the guess, and moves on; ← and → move while it's empty; a click on a pale cell writes its guess. The cells are mouse targets (`tabIndex -1`), each named "Bar 5: Fm7, a guess"; the input does all of it from the keyboard.
- **Alternates** are the guess's runners-up per segment, written as a bar ("or Am7 Fmaj7 % %"), shown when they differ from the guess. **Split** is a Change on menu (no change, beat 2, 3, 4): two chords at most, on a whole beat, written as chart.ts reads it (`A B`, `A B % %`, `A % % B`); its second chord is the split's own as it moves, the guess's there, or the runner-up, and a beat with none that differs isn't offered. A bar of three or more chords is retyped, its own text as the field's placeholder.
- **Apply to similar** follows a confirm: "Apply bar 5 to the 3 similar bars" ("to similar bar 9" for one), the unwritten bars of the suggester's `repeatOf` group; any change to the text, in the cells or the field, drops it.
- **Hear it** plays the selected bar once through `library.hear` (the synth, as Learn's Hear it), each chord from its beat at the song's tempo over its bass; Stop while it plays; stopped by Record and dimmed while recording (its notes would land in the take; the drawer no longer closes when Record is pressed), and stopped when the drawer closes. A numeral can't be heard before a key is confirmed.
- The suggester now loads with the Song view (`SongChart.tsx` imports `songChords.ts`), so a song gets guesses whichever loads first.

### P9-T3: Measure a chord model on your songs (spike) [done 2026-12-08]
**Depends on:** P9-T1 (the same accuracy report). **Model:** Opus.

Run ChordMini's ONNX model (MIT, about 17 MB) with onnxruntime-web (MIT) in a worker. Build the CQT input to match the model's training: hop 2048, 144 bins, and the same mono downmix. Check that match against a reference made locally; nothing from it is committed.
- **Measure:** on the user's songs, in Chromium and Firefox, compare its accuracy with P9-T1's suggestions against the user's charts, and time it on WebGPU and on single-thread WASM.
- **Hosting:** note what GitHub Pages' missing cross-origin headers cost.
- **Report:** numbers, plus a recommendation on whether to adopt it. Record the weights' licence and the training-data question for the user. Nothing ships to users.
- **Manual:** none.

**Built:**
- **Everything runs on a page of its own, in tests only.** `tests/e2e/chord-model-local.spec.ts` serves its modules (types stripped), onnxruntime-web and the local weights and songs through `page.route`. It skips without `KEYFLOW_CHORDMINI` (default `local/chordmini`) and `KEYFLOW_SONGS`, so CI never runs it. Nothing in the app imports `src/analysis/cqt.ts` or `chartScore.ts`, and a production build has no ORT, wasm or model. It ran on the page's main thread, not a worker: the timings are the same work, and P9-T4 moves it into one.
- **The CQT comes from the model's own plan.** `cqt-plan.bin` (baked from librosa 0.11: the resampling FIR and each octave's sparse FFT basis) is read in `cqt.ts`, whose format follows musetric's MIT decoder, with the same 9-frame smoothing as musetric's shader (within a window, padding included). On librosa's own 22050 Hz PCM it matches `librosa.cqt` to a mean |Δ| of about 1e-5 on the log features. The reference is `scripts/chordmini-ref.py` (uv, librosa 0.11, ORT CPU), whose output goes to `local/` only.
- **Input path: the app's 44.1 kHz decode, mean downmix, halved by the plan's FIR at unity gain.** It beats letting the browser resample to 22050 (Chromium: mean |Δ| 1.5–8.7e-5 against 0.7–1.4e-4). Firefox's MP3 decode differs more (7e-4–3.6e-3), but its labels still agree with librosa's on ≥ 99.96% of frames, and Chromium agrees on 100%.
- **Scored with P9-T1's `chordAccuracy.ts`**, as the same line. Candidates are the model's smoothed top labels, one per root and third, up to three. `chartScore.ts` adds a beat-level score for the exact chord, sevenths included.
- **Numbers (2026-12-08, Chromium and Firefox alike):** P9-T1's line, model against P9-T1: 104 bars 67% / 84% against 65% / 87%; 160 bars 54% / 81% against 48% / 63%; 22 bars 100% / 100% for both. Pooled over 286 bars: top-1 about 62% against 58%, top-3 about 84% against 75%. The model wasn't tuned on these songs, while P9-T1 was. Beat by beat, the exact chord (sevenths included) is right on 33%, 47% and 85% of beats. Caveat: 3 songs, and 4-bar loop charts tiled over songs with intros and variations.
- **Timing (this laptop, a 6.4-minute song, one worker; the model's runs are 16 windows of about 10 s; a later run with other sessions busy was up to about half slower):**
  - **Chromium, NVIDIA adapter:** WebGPU loads in 1.1 s and infers in 0.33 s (0.04 s warm). Its logits match WASM's within 7e-6, with identical labels. Single-thread WASM loads in 0.2 s and infers in 1.65 s.
  - **Firefox:** Playwright's Firefox offers no WebGPU adapter (even with `dom.webgpu.enabled`), so it was untimed there. Single-thread WASM loads in 1.3 s and infers in 2.7 s.
  - **The feature work dominates in both:** the JS CQT takes 4.1–4.3 s, plus 1.2 s (Chromium) or 2.8 s (Firefox) for the downmix and halving FIR, on the main thread.
- **Hosting:** GitHub Pages sends no COOP/COEP (checked with `curl -I`, also `Cache-Control: max-age=600`), so there is no SharedArrayBuffer and WASM runs on 1 thread. On the 6.4-minute song, 4 threads on an isolated page would save 0.7 s of inference in Chromium (0.95 s against 1.65 s) and 1 s in Firefox (1.65 s against 2.7 s), though threaded WASM took 3.1 s to load there. That is small beside the CQT, and WebGPU doesn't need the headers. Payload: model 17.1 MB (14.4 MB gzipped); ORT's WASM-only binary 14.8 MB (3.8 MB gzipped), or the WebGPU build's 28.7 MB (7.1 MB gzipped); the JS loader is about 70 KB.
- **Licences:** onnxruntime-web 1.31.1 MIT (deps MIT, Apache-2.0, BSD-3-Clause, ISC), a devDependency only. Weights MIT (upstream ptnghia-j/ChordMini; HF card musetric/chordmini-onnx, files' SHA-256 match the card).
- **Training data, the user's question:** upstream pseudo-labels unlabeled FMA, DALI and MAESTRO audio with a BTC teacher, and its labeled set is "restricted due to copyright". MAESTRO is CC BY-NC-SA and DALI's audio comes from YouTube. The weights are released MIT, but whether NC training data constrains them is unsettled.
- **Recommendation: adopt it in P9-T4, as single-thread WASM in a worker, loaded only when the user asks for suggestions.** It matches or beats P9-T1 on every song, by the most on the hardest one, and it isn't tuned to them. WASM is fast enough in both browsers, needs no headers and loads half the bytes of the WebGPU build. P9-T1 stays as the instant, offline first guess.

### P9-T4: The chord model behind the editor (only with the user's yes after P9-T3) [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P9-T3, P9-T2. **Model:** Opus.

It loads only when the user asks for suggestions, never in the main bundle. The weights are served from Keyflow's own site and cached. The model replaces or blends with P9-T1's suggestions, whichever measured better. Without WebGPU or the model, the in-house suggestions are used.
- **Automated:** the lazy load, the fallback, and the editor fed by the model in Chromium and Firefox.
- **Manual:** one taste step: are the suggestions on your songs better?

**Built:**
- **WASM everywhere, not "without WebGPU".** As the PLAN line after P9-T3 has it, the model runs as onnxruntime-web's single-thread WASM in every browser. The in-house suggester is the instant guess, and the fallback when the model can't load (offline, a failed fetch).
- **The ask:** **Sharper guesses**, at the end of the Chords editor's cells row (`.chart-model`), where the shrinking cells give it room; in the bar's edit row it pushed the Apply offer onto a second line in Linux Firefox, shows once there are guesses. It reads **Listening…** while the model works and **Sharper guesses: try again** after an error. It goes away once the model has answered, and the cells then show the model's bars. Its title gives the download size and the wait. A new song starts without the model's answer, and asking again runs it on that song.
- **Its bars are what P9-T3 measured.** `src/analysis/chordModel.ts` (pure, tested) reads each beat's middle frame. It offers up to three chords per part, one per root and third, and splits a bar where the best chord changes. Each part is read where P9-T1's accuracy line reads it. Bar starts and repeats come from the in-house bars. A part the model offers fewer than three chords for takes the in-house runners-up there, so every part has three as `BarSuggestion` promises. A bar that starts without a chord starts with the model's next one. A model quality outside `QUALITIES` reads as its triad (mMaj7 → m). Confidence is a softmax of the 9-frame mean logits. `chordSuggestions()` returns the model's bars once it has answered, so the editor, Apply-to-similar and `__keyflow.chords()` all get them unchanged.
- **Through the app it scores what the spike did:** `songs-local.spec.ts` now prints a "model chords" line after the in-house one. Chromium, 2026-12-08: 104 bars 67% / 84%, 160 bars 54% / 85%, 22 bars 100% / 100%. The in-house line is 65% / 87%, 48% / 63%, 100% / 100%. On the synthetic a.wav the model gets 75% / 100% to the in-house 100%.
- **The worker** (`songChordModel.worker.ts`, its own 79 KB chunk) gets the song as one 44.1 kHz channel, the arithmetic mean of its channels. It halves it with the plan's FIR, builds the CQT and runs the model. It answers each frame's 12 best labels with their probabilities, or an error, since an async failure never reaches `onerror`. Nothing of it loads before the ask: the entry chunk stays about 289 KB with no ORT.
- **Served from Keyflow's own site, the bytes P9-T3 hash-checked:** `public/models/chordmini-8ab85fc/` (the folder name is the huggingface revision, so a new version gets a new URL) holds `chordnet.onnx` (17,080,550 B, MIT, weights by ptnghia-j/ChordMini, ONNX export by musetric), `cqt-plan.bin` (23,896 B, MIT, musetric) and `LICENSE.md` with both MIT notices and the hashes. They are committed once, marked binary in `.gitattributes`, which grows the repo by about 17 MB. ORT's wasm (`ort-wasm-simd-threaded.wasm`, 14,848,852 B, about 3.9 MB gzipped, MIT) is emitted by Vite from `onnxruntime-web/wasm`, now a dependency (1.31.1, MIT; deps MIT, Apache-2.0, BSD-3-Clause, ISC). The worker keeps the weights and plan in Cache Storage (`keyflow-models`), with a plain fetch where there is none.
- **Automated:** `song-chord-model.spec.ts` (Chromium and Firefox, a synthetic song). Nothing of the model loads before the ask. The editor's button loads the weights from `/models/`, caches them and turns every cell into the model's guess. Another song loaded after it goes back to the in-house guesses. With the weights' request aborted, the in-house bars stay unchanged and the button offers a retry. The editor's fit check at 1280×720 and 1536×730 passes with the button in its row.

### P9-T5: Bar 1 and drifting tempo [done 2026-12-08]
**Depends on:** P9-T2. **Model:** Opus.

Measure Beat This!'s small model (MIT, about 8 MB, our own export) against `tempo.ts` on the user's songs. Adopt it only if it finds bar 1 and holds the grid on a drifting song where `tempo.ts` doesn't. Otherwise, add downbeat detection in-house. The user can still click bar 1 and nudge it by a beat.
- **Automated:** the user's songs (`firstBeat`) and synthetic drifting songs.
- **Manual:** none, unless it changes playback timing.

**Built:**
- **Bar 1 comes from the harmony, in-house, for now.** `analysis/downbeat.ts`'s `barPhase` pools each two beats' chroma (the chord band and the bass) on the estimate's grid, sums the change across each beat mod 4 and puts bar 1 on the beat where chords change most. Harmony only (a `shortcut:` comment): a song that changes chord on 3 as often as on 1 can land half a bar off, which Beat 1 fixes in two presses.
- **It moves the estimate, never the user's grid.** `songTempo.placeBarOne` runs once the chord worker's frames arrive. It moves the estimate, and the grid only while the grid is still the app's own (the estimate, or one placed by Half or Double), so a saved grid and the user's corrections stay. Half and Double (`songTempo.scale`) place bar 1 again at the new tempo from the downbeat tempo.ts heard (`heard`): a bar placed at double tempo and then halved could otherwise land on an off-beat. Song memory no longer stores the app's own grid (`songTempo.own()`): the song is read again on opening, so a reopened song still gets Half's placement and any later, better estimate. A grid that doesn't move isn't replaced, so a take isn't ended for nothing. Bar 1 moving is grid placement, not playback timing, so there's no manual check.
- **Scored by `gridFit`.** It gives bar 1 (the beat nearest the first downbeat is a bar line), how far that beat is from it, the largest miss, and the seconds from bar 1 held within 30 ms. The synthetic band in `downbeat.test.ts` (kick, snare, hats, Am Dm F E with the root in the bass, two beats of pickup) finds bar 1 on a steady song. On a 96→106 BPM drift over 48 bars it still finds bar 1, but tempo.ts's single tempo is 93 ms off at bar 1, misses by 285 ms at worst, and holds within 30 ms for 0 of 114 s. `songs-local.spec.ts` adds a synthetic song with a pickup (`bar1: true`, `pickup: 2`) and report-only fields `firstBeat` and `lastBeat` for the user's songs.
- **No drift handling.** The grid stays one steady `{bpm, offset}`. A tempo map would change the stored format (songMemory, backup) and the timing of every grid reader, so it would be a task change, proposed only if the measurement says drift matters on the user's songs.
- **Real songs, report-only until `firstBeat` exists.** With detection off → on, the in-house chord lines were: a 22-bar song 100/100 → 100/100 (top-1/top-3 %), a 160-bar song 48/63 → 48/66, and a 104-bar song 65/87 → 67/75. The chord model's were 100/100 → 100/100, 54/85 → 54/79 and 67/84 → 68/85. Without ground truth for bar 1, the 104-bar song's top-3 drop can't be called right or wrong.
- **Beat This! measured, not adopted.** The user approved the downloads on 2026-12-08; the checkpoint, Python and the toolchain sit under `local/beat-this/`, nothing committed. The small model ("small0", about 8.1 MB; MIT code and weights, though the authors note some training audio is copyrighted) ran in PyTorch, 1–4 s a song on the CPU.
  - **Synthetic drifts:** it found bar 1 within 10 ms and kept every beat within 20 ms across 114 s, rising (96→106 BPM) and falling (110→94 BPM), with 49 of 49 downbeats. tempo.ts held 0 s on both.
  - **The user's songs don't drift.** Where it tracks well, a 22-bar song's local tempo stays 81.9–82.1 BPM and a 160-bar song's 158.9–161.1, and the best steady tempo through its beats is within 0.02 BPM of tempo.ts's. On the third song its beats come at double time with 133 gaps, too uneven to judge. So the drift it fixes isn't in these songs, and adopting it for the grid would mean a tempo map (a stored-format and timing change) for nothing.
  - **Bar 1 is where they disagree.** On the 22-bar song its downbeats fall on the app's bar lines 22 of 24 times. On the 160-bar song every downbeat is half a bar from the app's (with detection off, a beat). The third is inconclusive. Each song's `firstBeat` decides which is right.
  - **Its export works:** torch's dynamo exporter gives an ONNX file (2.1 MB plus 9.4 MB of weights, fp32) within 4e-6 of PyTorch at 700 and 1500 frames. The TorchScript exporter's file was wrong by up to 6. The mel front end would still need writing.

### P9-T6: Design round (phase end) [done 2026-12-08]
**Depends on:** P9-T2, P9-T4, P9-T5. **Model:** Opus.

One Impeccable audit of the Song view with the editor. At most three fix tasks; everything else goes to `docs/backlog.md`.

**Built:** The audit is [`design/audit-2026-12-08-p9.md`](../design/audit-2026-12-08-p9.md), with its cited shots. It scored 15/20 (Good): on-theme, no red, no notation, nothing under 14px, every state fits at both sizes (Chromium; Firefox at 1280×720), no new detector finding.
- **Three fix tasks** were given to the Main Agent:
  - A song that starts on its downbeat loses its first bar: P9-T5's placement lands about 4 ms short of the second bar line and `tidy` keeps it there.
  - A guess and a written bar look alike, and the guess looks heavier.
  - The chord model's outcome, error and true cost (about 18 MB over the wire, not 32 MB) aren't on screen.
- **Four smaller findings** went to `docs/backlog.md`.
- **Not covered:** no separate-context critique, no touch or screen-reader pass; the songs were synthetic.

### P9-T7: Bar 1 keeps a song's first bar (P9-T6 fix 1) [done 2026-12-08]
**Depends on:** P9-T5. **Model:** Opus.

On a song that starts on its downbeat at 0:00, P9-T5 places bar 1 at 1.996 s, 4 ms short of the second bar line, and `tidy` in `songTempo.ts` keeps it there, so a chart typed from the start plays a bar late. Allow about 50 ms of tolerance before 0:00 so the first bar line stays bar 1. Pickups of 0.25 s and 1 s must still place correctly.
- **Automated:** a synthetic song starting on its downbeat at 0:00 keeps bar 1 at 0; the pickup cases still pass.
- **Manual:** none.

**Built:**
- **A bar line up to 50 ms before 0:00 is bar 1** (`EARLY_S` in `songTempo.ts`'s `tidy`), kept as a negative offset rather than clamped to 0, so every beat stays where it was heard. A bar line further back is still before the song, and pickups place as before (0.246 s and 0.996 s in the unit test).
- **Nudges behave the same way.** A nudge just past 0:00 now stays there instead of wrapping a bar on; the wrap point moved from 0 to −50 ms. Beat 1's presses and Half/Double are unchanged.
- **Every reader of the offset takes a negative one.** That covers the chord chroma (frames clamp), the chart score, takes, the lens and backup validation; there's no Dexie change.
- **Tests:**
  - A unit case reproduces the audit's numbers: heard on beat 2 at 119.987 BPM, placed 3 beats on, bar 1 now lands at −4 ms.
  - `chart-editor.spec` loads the audit's 12-bar song, whose cell 1 read Am before the fix and now reads C at an offset under 30 ms.
  - `songs-local.spec` adds synthetic d.wav on its downbeat at 0:00, and its bar-1 check now fails a grid a whole bar late; before, it only counted presses mod 4.
- **Left as they are** (from review):
  - Bar 1's own beat line at −4 ms isn't drawn or snapped to (`beatTimes` starts at 0:00). It's one 1px line at the waveform's edge, and a loop end loses at most 50 ms.
  - A file trimmed to exactly N bars counts a sliver bar N+1 (`songBars` rounds up), as decoder padding already could at offset 0.
  - A user grid saved within 50 ms of the second bar line jumps a bar on its next nudge, once.


### P9-T8: A guess reads as unconfirmed at a glance (P9-T6 fix 2) [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P9-T2, P9-T4. **Model:** Opus.

A guess's fill is lighter than a written bar's for any confidence above about 0.05, so only colour separates them, and the confidence tint barely shows. Make a guess plainly unconfirmed at a glance, by more than colour (the audit's numbers are in `docs/design/audit-2026-12-08-p9.md`), and keep the confidence readable.
- **Automated:** a guess cell and a written cell differ by more than colour, measured in the e2e spec.
- **Manual:** one taste step: look at a half-written chart from the stand.

**Built:**
- **Shape, not colour alone.** A guess has a dashed edge, no fill and regular weight; a written bar keeps the raised fill, the solid edge and semibold type. The dashed edge is the read from the stand, and the empty fill puts the bar to confirm below the confirmed one in weight, the way round the audit asked for.
- **Confidence is a length:** a 3px bone-muted bar along the guess's foot, as wide as the suggester (or the model) is sure, in place of the 4% + 16% tint that gave 12% and 16% fills for 0.52 and 0.78. It's a `::after`, so the button's hover fill doesn't wipe it. A written bar has none.
- **Words follow the look:** the help says "a dashed cell is a guess at the chord heard there, the line along its foot as long as the guess is sure" where it said "pale". The cells' accessible names are unchanged ("Bar 5: Am, a guess").
- **Automated:** `chart-editor.spec.ts` measures a written cell and a guess: edge style, fill, weight, and the bar's length against the cell's width × `--conf`, in Chromium and Firefox.

### P9-T9: The chord model says what happened on the chart's line (P9-T6 fix 3) [done 2026-12-08]
**Depends on:** P9-T4, P9-T8 (both edit the chart's cells). **Model:** Sonnet.

Nothing marks that the model answered; an error's reason and the download size live only in a tooltip, and the tooltip's "32 MB" is about 18 MB over the wire. The chart's line says when the model's guesses are in, or why they aren't, and the size shown is the real transfer.
- **Automated:** the line after the model answers, after a forced failure, and the size text.
- **Manual:** none.

**Built:**
- **News on the line.** The chart's own line (`#song-chart-line`, a polite live region, so a screen reader hears it too) carries the model's news. It shows from the model's status change until the chart's text next changes. A missing key, a bar's problem or a missing beat still wins over it. Afterwards the line counts the bars again.
- **The three lines,** each one row at 1280×720:
  - while it works: "The chord model is listening, about 10 s (an 18 MB download the first time)."
  - when it answers: "The chord model’s guesses are in the cells."
  - after an error: "The chord model couldn’t run, so these guesses stay; Sharper guesses tries again."
- **No reason beyond "couldn’t run".** The store keeps a status, not the worker's error, which would be technical.
- **18 MB is the real transfer.** The weights are 14.2 MB and ORT's wasm 3.9 MB as Pages sends them gzipped; the "32 MB" was the raw files. The idle title and P9-T4's manual script now say 18 MB, and the script says "dashed" after P9-T8.
- **A status from before the component mounted isn't news**, so reopening the Song view doesn't repeat it. Text typed and then undone brings the news back, a `shortcut` left as harmless.
- **Automated:** `song-chord-model.spec.ts` reads the title's size, the line while the model listens (and that its row stays one line), the line once it answers, the line going once the chart is typed, and the error line (one line too), in Chromium and Firefox.

---

## Open questions
- ~~Adopt the chord model?~~ Yes (the user, 2026-12-08, after P9-T3).

## Done when
A song of the user's gets a usable chart in a few minutes: suggestions they confirm bar by bar, repeats filled in one press, and chords heard before they're accepted, all on the device.

# Phase 5: Song Import

**Status:** see `PLAN.md`. **Depends on:** Phase 1 (jam highlighting via `HarmonyAt`) and Phase 4 (ear skills; recommended, not required). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md).

## Goal

Jam over **real songs the user owns**: load a file, find its key and tempo, loop a section, slow it down, add a chord chart, and solo with the same highlighting as jam mode.

## Legal and privacy rules (hard)
- The app **never ships** songs, recordings or transcriptions.
- User files are processed **locally in the browser and never uploaded**.
- Storing audio in IndexedDB is **opt-in**, with a size warning. By default only metadata, the chord chart and loop points are stored.

## In scope
Local audio loading, waveform view, A/B loop, slowdown that keeps pitch, key and BPM estimation with manual correction, beat grid alignment, chord chart entry, and jam-over-song mode.

## Out of scope
Automatic chord transcription and audio-to-MIDI. Possible future work, which would need a license check before adding any library.

---

## Tasks

**Order** (planned 2026-12-04, the user away for the day): P5-T1 first (the Song view). Then P5-T2 and P5-T3 at once: T3 adds its own key panel and one line in the Song view, T2 owns the waveform. P5-T4 after T2 (both draw on the waveform), P5-T5 after T3 and T4, P5-T6 after T5, and P5-T7, the design round, last.

### P5-T1: Load and play [built 2026-12-04, manual check pending]
**Depends on:** none. **Model:** Opus.
- File picker plus drag-and-drop, `decodeAudioData`, waveform rendered to canvas.
- Playback through a media element with `preservesPitch = true` and `playbackRate` for slowdown (built into browsers, so no extra library or license). **Verify the quality and pitch preservation in both Firefox and Chrome**; if it's poor, look for an MIT- or Apache-licensed time-stretch library and log the decision.

**Built:** A **Song** view (`#/song`, fifth in the top bar, lazy-loaded) with one card and no tab, like Learn. **Formats** (the phase's open question), from `song.spec.ts` on 1 s tone fixtures made by ffmpeg (`tests/fixtures/audio/`): WAV, MP3, M4A (AAC) and Ogg Vorbis all decode in Playwright's Chromium and Firefox and in the installed Chrome, on Windows 11; the spec requires WAV, MP3 and Ogg everywhere and lets M4A show the error, since AAC depends on the build's codecs (the Linux CI run logs its own result as `[formats]` lines: on 2026-12-04 all four decoded in its Chromium and Firefox too). **Loading:** a file picker and a drop anywhere on the view (window listeners call `preventDefault`, so a drop that misses never opens the file and leaves the app); a file is judged by whether it decodes, not its type, and one that doesn't says "couldn't be read as audio" (no red). It decodes on an `OfflineAudioContext` at 44.1 kHz (`SONG_RATE`), so loading a song never starts the sound engine, and the `AudioBuffer` stays in `useSongStore` for P5-T3 and T4 to analyse (whole in memory: a `shortcut`). **Nothing is stored**: no Dexie change, the song is forgotten on reload, and the drop area says the file stays on this computer. **Waveform:** `peaks` (`src/analysis/waveform.ts`, pure) gives 1600 min/max slices over all channels; `src/ui/canvas/waveform.ts` draws them scaled to the loudest, bone where played and `line` ahead, with a bone playhead, and exports `xAt` / `timeAt` (tested) for T2's loop and T4's grid; the canvas redraws in an animation frame only when the time or size moved, and writes the time readout itself, so playback re-renders no React. It is a slider: a click plays from there, the arrow keys step 5 s, Home and End go to the ends. Only a dragged file lights the drop area (a dragged link or text is left alone), and with a song in, the card outlines to show a drop replaces it. **Playback:** one `HTMLAudioElement` (`preservesPitch = true`) on an object URL, revoked on the next load; speeds 100, 90, 75, 60 and 50% as chips; Play is the yellow next step. It plays straight to the output, outside the app's mixer (no song level yet). Leaving the view pauses it (`route.ts`'s `leave`); a groove starting pauses it, and Play stops a playing groove. **Blocks none, though step 2 judges the playback T2 and T4 build on:** they reach playback only through `song.seek`, `song.time` and `song.setRate`, so if the slowed sound fails and a time-stretch library replaces the media element, it goes behind those three and T2's loop and T4's grid stay as built. **Layout for later:** a head row (name, time), the waveform, then the controls row, so T3's key line goes under the head and T2/T4 draw on the canvas. Skipped: keyboard shortcuts (Space is the bend key), a song level in the mixer, and an automated pitch check of the slowed audio (the manual step judges it). Automated: `waveform.test.ts` (both), `song.spec.ts` in both browsers (each format, play, 50% keeps `preservesPitch` and survives a second load, seek by click and keys, leaving pauses, a drop, a non-audio file, the view fits at 1280×720 and 1536×730). Manual: [`P5-T1.md`](../manual-tests/P5-T1.md), two must-pass (loads and plays; slowed keeps the pitch, both browsers) and a taste look at the screen.

### P5-T2: A/B loop [built 2026-12-04, manual check pending]
**Depends on:** P5-T1. **Model:** Opus.
- Drag a loop region on the waveform, snapping to the beat grid once one exists.

**Built:** `src/analysis/loop.ts` (pure, tested): `loopFrom` (a drag either way, inside the song, at least `LOOP_MIN` 0.5 s, else null), `setEdge` (one end at the playhead, the other kept if it still makes a loop, else the song's edge), `snap(time, grid, within)` and `loopBack` (where the playhead goes: the loop's start once it reaches the end). **Drag:** one pointer path on the waveform (captured, `pointercancel` handled): a press moving 4 px or more is a loop drag drawn as it goes (kept in a ref, read by the frame, no React state), less, or a drag too short for a 0.5 s loop, is P5-T1's click-to-seek. Both ends go through `snap` with an 8 px reach; the grid is an empty constant with a `shortcut` comment for P5-T4 to fill, so the store holds no grid shape for T4 to inherit. **Keys** on the focused waveform: `[` and `]` set the loop's start and end at the playhead (a press that would make a loop under 0.5 s changes nothing), Delete clears (by `e.code`, none of them a note, octave or bend key). **Playback** stays inside `song.ts`: the loop is store state (cleared on a new song), checked each frame while playing (one watch at a time) and on the element's `timeupdate`, expected (not verified) to keep firing where frames stop, as in a hidden tab, at the cost of an overshoot up to its interval; a loop ending at the song's end restarts from `ended`. Decided: a seek before the loop plays on into it; a seek past its end, or setting the end at the playhead, goes back to its start; Play outside the loop starts at its start; setting a loop moves a playhead outside it to its start. The seam is a frame plus a seek (a `shortcut`: sample-exact looping needs a buffer source and loses `preservesPitch`), so the manual check listens for it. **Look:** a bone band at 12% with bone-muted edges, its unplayed bars bone-muted so it reads through a loud waveform, never yellow; the controls row says "Drag on the waveform to loop a part" until there's a loop, then "Loop 0:12–0:20" and **Clear loop**. Also P5-T1's review leftover: a rejected `play()` now pauses the element, so the button can't read Play while it plays. Automated: `loop.test.ts`; `song.spec.ts` in both browsers (a drag sets the loop and moves the playhead in, playing wraps at least once and never passes the end by more than 0.25 s or drops below the start, a click past the loop comes back to its start and, cleared, a click seeks, `[`, `]` and Delete, a loop to the song's end keeps playing, the view fits) on a 6 s tone fixture. Manual: [`P5-T2.md`](../manual-tests/P5-T2.md), the seam at 100% and 50% in both browsers, and a taste step.

### P5-T3: Key estimation [built 2026-12-04, manual check pending]
**Depends on:** P5-T1 (its own panel plus one line in the Song view). **Model:** Sonnet.
- Chromagram (FFT in a Web Worker) matched against major and minor key profiles. Written in-house: small, pure and testable.
- Show the top 3 candidates. **The user always confirms or corrects.**
- **Automated:** tests on synthetic audio (generated chords in known keys).

**Built:** `src/analysis/key.ts` (pure): `sampleFrames` takes 120 evenly spread 16384-sample mono frames, `chromagram` Hann-windows and FFTs each (an in-house radix-2 `fft`), sums the 100 Hz to 2 kHz magnitudes per pitch class and scales each frame to total 1 so a loud passage does not outweigh a quiet one, and `rankKeys` correlates it with the Krumhansl–Kessler major and minor profiles (published listening ratings, 24 keys) and returns the best three. The FFT runs in a module Web Worker (`src/state/key.worker.ts`; the frames are copied out on the main thread, so only about 8 MB is sent and a whole-song mixdown is never made). `src/state/songKey.ts` holds `guesses` and the user's `confirmed` key (a `Key`, which P5-T5 reads); nothing is stored, and a new song starts over. **UI:** `SongKey` shows the three keys as chips (none pre-picked: the user always chooses) and an "Another key" menu for the other 21; a pick outside the three gets its own chip. It sits under the waveform, not under the head row as P5-T1 planned, so it is one line in `SongPanel` clear of T2's waveform edits. Skipped: a "play the tonic" button to check by ear, and weighting the profiles for funk and soul (step 3 of the manual check says whether it is needed). Automated: `key.test.ts` (FFT bin, frame sampling, chromagram on a note and on silence, six synthetic I–IV–V–I songs in major and minor keys all ranked first) and `song.spec.ts`, which runs a generated Am–Dm–E–Am WAV through the real worker in Chromium and Firefox. Manual: [`P5-T3.md`](../manual-tests/P5-T3.md), two must-pass and a taste step on how close it lands.

### P5-T4: Tempo and beat grid
**Depends on:** P5-T2 (both draw on the waveform). **Model:** Opus.
- Onset detection plus autocorrelation for the BPM estimate, a tap-tempo override, and a downbeat offset nudge.
- **Automated:** tests on synthetic click tracks.

### P5-T5: Chord chart
**Depends on:** P5-T3, P5-T4 (Roman numerals need the key; bars need the beat grid). **Model:** Opus.
- Enter chords per bar aligned to the beat grid (typed symbols like `Fm7`, or Roman numerals once the key is set).
- This produces the same `HarmonyAt` timeline used by grooves.

### P5-T6: Jam over song
**Depends on:** P5-T5. **Model:** Opus.
- Reuse the Phase 1 highlighting, training wheels, record and replay, and take stats over the song.

### P5-T7: Design round
**Depends on:** every other Phase 5 task. **Model:** Opus.

The phase's one Impeccable audit, over the Song view: at most three fix tasks, the rest to `docs/backlog.md`. Theme changes go to the user as one taste round.

---

## Open questions
- Which audio formats matter most (MP3, WAV, M4A)? Format support varies by browser, so verify it.
- Is a "chord chart only, no audio" mode (practice a song's changes over a groove) useful? It's a cheap win.

## Done when
The user loads a song they own, confirms its key and tempo, loops a section at 75% speed, enters its chords, and solos over it with highlighting and recording.

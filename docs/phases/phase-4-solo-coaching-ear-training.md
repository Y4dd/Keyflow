# Phase 4: Solo Coaching and Ear Training

**Status:** see `PLAN.md`. **Depends on:** Phase 1 (jam, take analysis) and Phase 2 (item engine). **Read first:** `CLAUDE.md`, [`../learning-design.md`](../learning-design.md), [`../architecture.md`](../architecture.md).

## Goal

Grow from "notes that fit" to **soloing that sounds like music**, and build the ear needed to **play by ear over songs**, which is the user's core inspiration.

## In scope
Structured soloing exercises with measurable criteria, extended take analysis, four ear-training games plugged into the item engine, and chord tones coloured by degree.

## Out of scope
Song import (Phase 5), licks (Phase 6), and the sound overhaul (a grand piano and a coherent sound set; see `docs/backlog.md`).

---

## Tasks

**Order** (planned 2026-12-04): wave 1 is P4-T7, P4-T1 and P4-T4, which share no file (the canvas keyboard's tags; `src/analysis/`; the new ear items and view). Then P4-T2 after T1 and T4 (both add items), P4-T3, T5 and T6 after T4, and P4-T10 (the piano) after T4 (each adds its own game to T4's ear shell; run two at once only if each touches nothing of T4's but one registration line). P4-T8 fits any free slot. P4-T9 is last and is the phase's design round.

**Decided with the user (2026-12-04):** ear items are mixed into the daily Practice session with the drills, capped at about a third of it; ear prompts use the EP keys sound (the research side job found a public-domain grand piano easy, so P4-T10 adds it); chord tones coloured by degree come early, in every place a tag shows.

### P4-T7: Chord tones coloured by degree (the user, from P3-T1's check) [built 2026-12-04, manual check pending]
**Depends on:** none. **Model:** Opus.

Each degree's tag gets its own colour: R, 3, 5, 7 and 9 (and the other extensions), wherever a tag shows: Jam's live highlighting, Comp's suggested voicing, Learn and the drill hints. The label text stays, so colour is a second cue and reads for colour-blind players too; no degree is red (the No Red rule), and out-of-scale notes stay dimmed. The colours come from the After hours theme's palette. The palette is a taste call: 3 candidates selectable in the app, one audition step from the stand; the pick stays and the rest go.

**Built:** `src/music/degrees.ts` (pure) gives each pitch class its degree from tonal's interval **number**, never its semitones (a ♯9 sits where a minor 3rd does, a 6th where a °7 does): six colours, R, 3, 5, 7, 9 (a 2nd too) and one shared by the 11th and 13th (4th, 6th), since the brief named five and "the other extensions" and a seventh hue would not stay apart from the sound colours. Every source carries the degree as data: Jam and Comp's voicing from the shown chord (cached per chord, like the names), drills from `Drill.degrees` (chord and scale kinds), Learn from the library's `Tone.tag`; the canvas's hint map is now `Mark {label, degree?}`. **Scales are coloured too** (Learn's scales and scale drills' step 3), by the same number rule, so a scale's tones match the chord colours they share. **No colour** on a tag whose degree isn't the point: Find the note's C or F anchor, and chord in key's step 1 tonic (its degree in the chord would answer the riddle); they stay `bin`/`bone`. **Look:** the tag is a light sticker in its colour with `bin` text, ringed 1.5px in `bin` on white keys so its edge holds on the ivory (the light colours sit near the ivory's lightness), unringed on black keys (≥3:1 on `card`); one colour per degree everywhere rather than a dark shade on whites, which came out muddy. Spotlight has no tags and stays as it was. **Palette rule** (`palette.test.ts`, reading index.css): every set gives `bin` text 4.5:1, 3:1 on a black key, sits more than 0.05 OKLab from every sound colour and 0.07 from its other degrees, and has no red hue; the sets were also checked by hand under deuteranopia and protanopia simulation (each pair 0.05 OKLab apart or more). **Candidates** (tokens `--deg-*`, Neon at `:root`, the others `data-degrees` blocks, read by `loadPalette` on a switch): Neon (six bright distinct hues: amber, pink, cyan, lime, blue, sand), Guide tones (the frame quiet, tan R and near-white 5, so the 3rd and 7th, orchid and aqua, stand out) and Chalk (soft pastels). The temporary **Tag colours** select sits in Groove options (Jam and Comp; the choice holds in Learn and drills), kept in localStorage outside the settings and the backup. **Shape Too:** in Jam and Comp the tag's text is the note name, so Groove options shows the colours' key while tags show ("Tag colours by degree:" and one sticker per degree with its number), and Learn's tags keep the degree written above them. Vitest now serves index.css raw (`test.css.include`) so the palette test can read the tokens. Automated: `degrees.test.ts` (every drill and groove quality and scale), `grading.test.ts` (hint degrees, the neutral anchors), `palette.test.ts`, and `highlight.spec.ts` (each chord tone's tag pixel is a degree token, the root's is `--deg-r`, and the select recolours at once). Manual check: one taste step, the pick.

### P4-T1: Extended take analysis [done 2026-12-04]
**Depends on:** none (pure, in `src/analysis/`). **Model:** Sonnet.

Pure functions over a recorded take plus the groove's harmony timeline:
- chord-tone landing rate on strong beats and on chord changes
- phrase detection (notes separated by rests ≥ a threshold), phrase lengths and the space between phrases
- rhythmic motif repetition (similar onset patterns)
- note density per bar, range and contour
- use of glide, bends and the blue note
- **Automated:** unit tests with fixture takes.

**Built:** `analyzeSolo(take, groove | null)` in `src/analysis/solo.ts` (17 tests in `solo.test.ts`) returns one object P4-T2's exercises read from. No manual check: pure logic only. Choices:
- Everything is in groove ticks *as heard* (`heard` + `tickAt`, the clock `noteMarks` uses), and each note carries `noteMarks`' own flags (`strong`, `chordTone`, `inScale`), so the exercises and the Takes card can't count a note two ways.
- **Landings:** strong beats as `takeStats` counts them; chord changes as a list (`ChangeLanding`): the first note from `STRONG_BEAT_WINDOW` before the change to a beat after, with `toneIndex` in the new chord (0 root, 1 3rd, 2 5th, 3 7th, −1 none) so "target the 3rd" needs no extra pass. A change with no note is `note: null`, not a miss in a rate.
- **Phrases:** a rest is every key up for `SOLO.phraseRestBeats` (1) or more, so a held key carries over a short press (as `longestRest` does). Phrases carry count, length, the gap since the one before, a contour (rising, falling, arch, valley, flat) and glide count.
- **Motif:** per bar, the set of 16th slots played (pitch ignored); two bars share a rhythm at Jaccard 0.75, and a bar needs 3 slots to carry one. Bar-aligned only, so a motif that slides across bar lines isn't seen (a `shortcut` in `motifOf`: compare onsets relative to each phrase if T2's rhythm-motif exercise needs it).
- **Density:** notes started per bar; a press within `STRONG_BEAT_WINDOW` before a bar line belongs to that bar (a pickup), count-in presses (bar −1) are dropped from it.
- **Glide** is a legato press: any earlier key (a held drone too, as the sound's note stack glides) still down, and the press ≥ 40 ms after the one before it (closer is a chord). The take doesn't store the pedal mode, so a Glide-hold pedal glide isn't seen (module `shortcut`). **Bends** count gestures (leave 0 until back at 0) and the deepest.
- **Blue note** is the tonic's flat fifth in any scale (`blueNote`). A landing is on beat 1 or 3 (read from the tick alone, so it works without the groove), the last note of its phrase, or held a beat; any other is passing.
- Thresholds are in `SOLO` (starting values, tuned with real takes like `SUGGEST`).

### P4-T4: Scale-degree hearing, and the ear shell [built 2026-12-04, manual check pending]

**Depends on:** none. **Model:** Opus.

- A short cadence sets the key, then one note plays. Answer by playing it.
- Items are `ear:degree:<n>`. This is the core skill for finding melody notes by ear.
- As the first ear game it builds what the others plug into: `ear:` items in the curriculum, a prompt played through the EP keys sound, the answer read from the keys, and ear items mixed into the daily Practice session, capped at about a third of it. Keep the game itself in its own file so P4-T3, T5 and T6 add theirs beside it.
- **Built:** 2026-12-04. **The shell:** an `ear` drill kind (`src/practice/drills.ts`); a game is one file in `src/practice/ear/` returning it, registered by one line in `EAR_GAMES`, and supplies the prompt (`cue`, notes in seconds, the question at `askAt`), a judge per attempt (`listen()`: 'right', a line for a wrong try, or null), its target time, its hint ladder and the answer in words; `createAttempt`, `targetOf` and `hintsFor` hand off to those, so T3 (a phrase) and T6 (a chord quality) need no change there. Keys before the question are ignored and the time counts from it, so playing along with the cadence costs nothing, and Skip after only that records nothing (`AttemptState.tried` counts only keys the attempt took). A random key per drill (variable practice), named in the prompt (never the degree), so it tests relative hearing, not pitch memory; `opts.tonic` fixes it for tests. **The prompt** plays on the engine's own EP Keys (`engine.playCue`), never the input bus (it would light the keys, answer itself and land in a take), into your synth's channel so no groove mix setting mutes it, stepped by timers at `Tone.immediate()` so a stop is clearing them and releasing (notes scheduled ahead on the audio clock couldn't be taken back); it stops a playing groove, whose key would clash; it plays once the context runs, and however late it starts (the engine loading on the page's first click) isn't timed; it stops on Skip, Next, Close and leaving Practice, and replays on coming back, untimed up to its question. **Hear it again** replays it from the top and isn't a hint: the clock keeps running (its cost), and keys under its cadence are ignored too (`attempt.hush`). The button follows the stage's existing secondary buttons, so no design round. **Degree game:** I–IV–V–I close voiced around C3 over a bass, then the note in C4–B4 1.5 s; degrees as semitones above home (`1 b2 2 b3 3 4 b5 5 b6 6 b7 7`, shown ♭3); target 4 s from the question (a guess, twice a note name's); a wrong note is named by degree and note ("That’s 3, F♯."); hints: home lit as 1, then the major scale lit by degree ("one of these" or "between two of these"), then the answer; for 1, home is the answer, so its ladder starts at the scale. Its hint keys carry no P4-T7 degree colour (their labels name the degree, and T7's degrees are a chord's); colouring them is for the design round. **Curriculum:** an `ear` track beside the stages (`currentStage` ignores it, `unlockNext(…, true)` opens it), units 1 5 3, then 2 4 6 7, then ♭3 ♭7 ♭5, then ♭2 ♭6; the first waits for the white keys like every track, since the answer is played, which also keeps the new learner's first sessions as they were. **Session:** due ear items, then one new, up to `earCap` = half the other drills (about a third of the session, the user's cap), at least 2 on a light day, so a day with only ear items due still has a session; Practice more keeps the same cap, so it can run to 12 drills (a shortcut). Ear ratings are left out of the success rate that paces the drills' new items (`loadRecentRatings`), so an ear learner's misses don't slow the stages. **Automated:** unit tests for the game, the attempt, grading, the hints, the ear track and the cap; e2e (`ear.spec.ts`) plays a prompt through the engine (its notes held, none on your zones, all released, the groove stopped), ignores a key during the cadence, takes the note an octave off, and stops on Esc; a session started by the page's first click (engine not loaded) plays its ear prompt; ear misses don't lower the new items; the session e2e sees the first ear item join once the white keys are stable. **Manual:** [`P4-T4.md`](../manual-tests/P4-T4.md), the prompt's sound and the answer on the real keys.

### P4-T2: Soloing exercises
**Depends on:** P4-T1, P4-T4 (both add items to the curriculum). **Model:** Opus.

Each exercise is a short, opt-in challenge over a groove with **one** measurable goal. Starting set, open to change:

| Exercise | Goal measured |
|---|---|
| Three-note solo | Use only 3 chosen notes for 8 bars, and make it musical with rhythm |
| Call and response | Play 2 bars, rest 2 bars, repeated |
| Rhythm motif | Repeat one rhythm with different notes |
| Target the 3rd | Land on the chord's 3rd on beat 1 of each change |
| Slide into it | Use legato glide into at least one target note per phrase |
| Space | At most N notes per bar |
| Blue note | Use the ♭5 as a passing tone, not a landing note |

- Results are encouraging: show met or not-yet plus one tip. Exercises become items so they get spaced too.
- Use the `HelpTip` "?" (P3-T13) to say what each exercise asks.

### P4-T3: Call and response (ear)
**Depends on:** P4-T4. **Model:** Opus.
- The app plays a short phrase (2–5 notes) in the groove's key, and you play it back.
- Scored on pitch and, optionally, rhythm. Phrase length adapts, aiming for about 80–85% success.

### P4-T6: Chord quality
**Depends on:** P4-T4. **Model:** Opus.
- A chord plays. Identify it by playing any chord of the same quality: major, minor, dom7, m7, maj7.

### P4-T5: Find the key
**Depends on:** P4-T4. **Model:** Opus.
- A loop plays (from the groove engine, in a random key). Hunt for the home note (tonic) by playing.
- Show the attempts and time taken. This directly prepares for jamming over real songs.

### P4-T8: Inversion hints count from the bass (from the backlog) [done 2026-12-04]
**Depends on:** none (any free slot). **Model:** Sonnet.

From P3-T8's report: in inversion drills, hint step 2's half-step ruler starts at the root, which leads to root position rather than the asked inversion (the old step 2 did the same). Anchor the ruler on the inversion's bass note, with a unit test per inversion.

Built: in `hintsFor` (`src/practice/grading.ts`) an inversion (1st to 3rd) takes the answer's notes, bass first, as its stack, so step 1 lights the bass and step 2's ruler and counts run from it. The step 2 line reads "From the bass, E: +3, +5 half-steps." since the formula text counts from the root. Root position and every other drill kind are unchanged. Tests: one per inversion (C major 1st and 2nd, F m7 3rd) plus root position.

### P4-T11: Learn explains what it shows (the user, 2026-12-04) [built 2026-12-04, manual check pending]
**Depends on:** none (`LearnPanel` and a pure helper; rebase over P4-T7's tag colours). **Model:** Opus.

Under Learn's selected chord or scale, a short plain explanation of how it is built, in words and note names, no notation:
- **Chords:** stacked from the scale: a triad is the 1st, 3rd and 5th; a 7th chord adds the 7th; a 9th adds the 9th; each quality names its intervals (a minor triad's 3rd is flat). Shown with the chord's own notes ("C major: C, E, G").
- **Inversions:** which chord tone is in the bass: root position has the root lowest, 1st inversion the 3rd, 2nd inversion the 5th, 3rd inversion the 7th.
- **Scales:** the whole- and half-step pattern (major W W H W W W H; natural minor W H W W H W W; the modes and pentatonics likewise), with the scale's notes.
- The text comes from one pure, tested helper over the existing chord and scale data (`src/practice/`), so it can never disagree with what the keys show. The degree colours (P4-T7) can tie the words to the tags.

**Built:** `libraryEntry` gives an `explain` paragraph and each scale tone its `step` (W, H, 1½), from the same intervals, names and notes it marks on the keys (`againstMajor` in `library.ts`). **Words:** a chord is "the 1st, 3rd and 5th of D major, every other note" (a sus chord's 2nd or 4th "in place of the 3rd"; a 9th's "the 2nd an octave up"), then what its quality changes against the root's major scale, with the keys' own spellings ("the 3rd a half-step down (F, not F♯)"; the major-scale note a double sharp or flat would spell is said as its plain note, as the drills spell, so G♯'s 7th is "G", not "F𝄪"), then the bass read from the lowest note shown, never the picked inversion (a 7th's root position is the `any` variant). A scale gives its steps, a legend for the step kinds it uses, and what it changes against its root's major scale: lowered or raised degrees, an added one (the blues ♭5, "beside the 5th") and the ones it leaves out; the major scale says the others are measured against it. The chord's own note list ("C major: C, E, G" in the brief) is the notes row right above, so the paragraph doesn't repeat it. **Colours:** the notes row's degrees are stickers in their tag's colour (Groove options' key style, widened to `.learn-tones`), so the row reads as the keys' colour key; the words stay plain, since the tags and the row carry the colour. **Fit:** the card had no room (each column holds about 313px at 1280×720), so the paragraph takes the formula line's place (`Entry.formula`, now unread, is gone; the drill's own formula still says Build it's words), the Key chips share a row with Chord or scale, the inversion chips move under the name, and the groove's chords move to the bottom of the left column; the worst cases measured (a two-line title over a half-diminished 7th in 3rd inversion, in every key) leave 17px. One paragraph, not lines: 16px margins between paragraphs cost a line. A unit test caps every paragraph, chord and scale, at 225 characters (three lines). A D♭-rooted minor scale reads "the 6th a half-step down (A, not B♭)": the drill's older spelling (B♭♭ as A) shows through, pitches right; left for the drills' spelling, not this task. Automated: `library.test.ts` (sentences for each kind, every chord quality, root and reachable inversion names the shown bass and only shown notes, no ♯♯ or ♭♭ in any key's chips, every scale's steps are its notes' gaps and sum to an octave), `learn.spec.ts` (the paragraph, the sticker's colour is the `--deg-3` token, the step letters, and the fit at both sizes in Chromium and Firefox). Manual check: one taste step, the words and the reshaped card from the stand.

### P4-T10: A grand piano for ear prompts (the user, after research) [built 2026-12-04, manual check pending]
**Depends on:** P4-T4 (it plays the ear prompts). **Model:** Opus.

The research side job (2026-12-04) found it small: **Splendid Grand Piano** (an Akai Steinway set, public domain per its repo, `github.com/sfzinstruments/SplendidGrandPiano`), its Mp layer, 23 samples about every 3 semitones over MIDI 36–94, re-encoded to MP3 (about 1.3 MB stereo at 96 kbps, 8 s each). A new `sampled` preset kind on `Tone.Sampler`, its files in `public/samples/piano/` loaded lazily on first use with a loading state (EP keys until it's ready), the licence noted in `src/assets/LICENSES.md`, the encode script committed and the FLACs kept out. It bends globally only, which suits prompts. One audition step: the piano against EP keys for the ear prompts; the pick becomes the prompt sound. The wider sound overhaul stays in the backlog.

**Built:** **19 samples, not 23** (1.4 MB): the Mp keycenter nearest each 3-semitone step from 37 to 94 (`pitch_keycenter` in the repo's `Data/MP.txt`, since the file names' octaves read one low), so no key in 36–96 is repitched more than 2 semitones; "every other file" would have left gaps up to 5. Files are named by MIDI note (`60.mp3`), as the source names carry `#` and spaces. `scripts/encode-piano.sh` pins the repo's commit, downloads to a temp folder and runs the research's ffmpeg command (8 s, 1 s fade, 96 kbps stereo); A4's sample measures about 441 Hz. **Prompt-only:** `GRAND_PIANO` (kind `sampled`, id `grand-piano`) is kept out of `PRESETS` and `PresetId`, so the sound picker, settings, Sleeve art and sound colours are untouched; `getPreset` finds it, and `PRESETS` is typed without it. Bending is a no-op (a `shortcut` until the piano joins the picker in Phase 6; prompts don't bend). **Loading:** the instrument builds its `Tone.Sampler` (MIDI-keyed urls under `import.meta.env.BASE_URL`, so Pages' sub-path works) on first use and drops notes until its own `onload`; a failed file resolves `loaded` false with no rejection. `engine.playCue(notes, sound)` picks once per prompt: the piano if loaded, else EP Keys for the whole prompt, never a switch mid-prompt; `ear.play` waits up to 3 s (`PIANO_WAIT_MS`, untimed like the engine loading, on Hear it again too) for the piano first, so a quick load gives a piano prompt, and picking the piano with sound on starts the load at once. Level −8 dB, as the samples peak near 0 dBFS and EP Keys about −6 dB (the taste step asks about it); release 0.7 s, the SFZ's default. **Audition:** a temporary **Prompt sound** select beside Hear it again (EP keys by default, so P4-T4's waiting check holds), kept in localStorage outside settings and backup like P4-T7's, with "Loading the piano…" or "The piano didn't load, so EP keys plays." under it. Automated: `presets.test.ts` (every note has its file and the script makes the same set, 2-semitone reach, out of the picker), `piano.spec.ts` in both browsers (loads on first use and plays, a delayed load plays EP Keys then the next prompt the piano, a failed load stays on EP Keys). Manual: [`P4-T10.md`](../manual-tests/P4-T10.md), one must-pass (the piano in tune, nothing lost or ringing) and the taste pick.

### P4-T9: Design round
**Depends on:** every other Phase 4 task. **Model:** Opus.

The phase's one Impeccable audit, over the ear games, the exercises and the degree colours: at most three fix tasks, the rest to `docs/backlog.md`. Theme changes go to the user as one taste round.

---

## Open questions
- Phrase length and the adaptive target for call and response: start at 2 notes and 80–85% success, then tune from logged attempts.

## Done when
The user can echo short melodies, find the key of a loop in under about 30 seconds, and complete the soloing exercises. Their jam takes show more space, motifs and chord-tone landings over time.

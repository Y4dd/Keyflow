# Phase 6: Sound Lab and Leads Library

**Status:** see `PLAN.md`. **Depends on:** Phase 0 (audio engine, presets as data), Phase 1 (grooves) and Phase 2 (item engine). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md).

## Goal

Two things:
1. **Sound lab:** understand and build the sounds you love, from smooth glide leads to heavy distorted bass with clean sub, through guided, hands-on steps.
2. **Leads library:** learn original licks and riffs as phrases (leads, priority 4), then use them in your own solos.

## In scope
A guided synth tutorial, a full preset editor, saving and sharing presets, an original lick library, a lick-learning flow, saving licks from your own takes, and (if needed) AudioWorklet or WASM synthesis upgrades.

## Out of scope
A full DAW and multitrack recording.

---

## Tasks

**Order** (planned 2026-12-05): wave 1 is P6-T1 and P6-T3, which share no file (the lab and the lick data). Then P6-T2 after T1 and P6-T4 after T3, then P6-T5 and P6-T7. P6-T6 runs only on a measured problem. Every learner-facing line follows `learning-design.md`'s Instructional-design checklist.

### P6-T1: Guided sound lab [built 2026-12-05, manual check pending]
**Depends on:** none. **Model:** Opus.

Short interactive steps, each with one knob to explore, something to listen for, and a mini-challenge:
1. Oscillator waveforms (sine, saw, square) and what they sound like
2. Filter cutoff and resonance
3. Envelopes (pluck vs. pad)
4. Glide: legato slides
5. LFO wobble synced to tempo, with the challenge "make it wobble in 8ths, then triplets"
6. Distortion plus a clean sub layer: why the sub stays clean
7. Detune and unison width

**Built:** a sixth preset, **Lab Synth** (`lab-synth`, kind `lab`, mono), whose every part is a `KnobSpec` (Waveform, Cutoff, Resonance, Attack, Decay, Sustain, Release, Glide time, Wobble, Wobble rate, Drive, Sub, Sub path, Unison voices, Detune), so its knobs save with the settings and P6-T2's editor and P6-T7's grading read one model; choice knobs are indices, so later choices append. Its voice: seven oscillators always running in phase, each detuned to its slot (Detune 100% spreads 60 cents) and the unused ones gated, each at n^-0.75 of one voice's level (review: Tone's FatOscillator spreads its voices' phases, which cancels most harmonics at Detune 0) → 24 dB low-pass (Q 0.7 to 6.7) whose frequency is the cutoff times an LFO factor (Wobble 100% swings 4 octaves down; always Transport-synced, quarters, 8ths, 8th triplets or 16ths) → a tanh drive whose ±1 stays ±1, its input halved and its curve spanning ±2 so a resonant peak bends instead of clipping, and more drive adds grit, not level → amp envelope; a sine sub an octave down goes into the envelope (Clean) or into the drive (Through drive), the two paths crossfading in 5 ms so a switch under a held note doesn't click, so step 6 is heard, not told. Built or re-rated while a groove plays, the LFO restarts on the next beat, so it locks to the drums. No filter envelope: no step teaches one (P6-T2 can add the knob). The steps are pure data (`src/audio/presets/lab.ts`): each names its knobs before using the words, shows only them, starts from Lab Synth's plain defaults plus what the lesson needs (so a step never inherits the last one's wobble or drive; the start patches follow from the lessons, not taste), says what to listen for, and sets a challenge whose parts pass on a note heard with the knobs set (sound running; the glide parts only legato), and only while the keys play Lab Synth unsplit (the drawer can pick another sound in the lab), with "Start again" to reset a step. The lab is `#/lab` with no top-bar tab (a sixth tab would break the top bar's line, which fits with 8px to spare): the sound drawer links it beside Octave ("Build your own in the Sound lab"), and in place of Lab Synth's own knobs; the drawer's sleeve column widens to 560px so six sleeves stay one row. While the lab shows, the keys play Lab Synth over the whole keyboard (bass steps need the low keys); leaving puts the saved layout back, and the last step's "Jam with this sound" keeps Lab Synth as the main sound (checklist rule 12). Shortcuts: a tab closed in the lab leaves Lab Synth and the split off in saved settings; the first visit to the lab per page load resets Lab Synth to the step's start (saving sounds is P6-T2); progress (which steps are played through) lasts the visit. "Jam with this sound" carries the last step's patch, and Lab Synth's knobs show only in the lab, a step at a time: combining wobble, drive and sub in one sound is P6-T2's editor. Its colour is Lab Orchid (`--lab`, #d27cff), a new sound token kept off `done`'s green and the degree colours; the taste step can veto it. Tests: `lab.test.ts` walks every step's challenge (no part passes before its knobs are set, glide only legato), `driveCurve` unit tests, and `tests/e2e/lab.spec.ts` (the keys taken and given back, parts passing through the sim source, knobs changed under held notes with no page error, every step fitting at 1280×720 and 1536×730, and offline renders: the hottest settings under full scale, and undetuned unison stacks never quieter than one voice).

### P6-T2: Preset editor and sharing
**Depends on:** P6-T1 (both shape the preset model). **Model:** Opus.

- Edit every preset parameter. Save to Dexie.
- Export and import presets as JSON files (sharing without a backend).
- Preset names must be original. Don't name presets after real artists.

### P6-T3: Lick library (original content only) [done 2026-12-05]
**Depends on:** none. **Model:** Opus.

- Licks as data: notes, rhythm, glide and bend markings, scale, and the groove they fit. Tagged by technique (slide, blue note, repeated motif, chord-tone target).
- Starting library: about 20 original electro-funk and soul licks written for this project.

**Built:** the format is `src/grooves/lick.ts` and the 20 licks are `src/grooves/licks.ts` (architecture.md, "Licks"); no UI, storage or items yet, which are P6-T4's. Decisions:
- Notes are `semis`, semitones above the tonic (not `degree`, which means a scale degree in the grooves), the key pressed, so a lick plays in any key and P6-T4 grades keys. Glide and bend are markings on top: glide holds the key before into the note, and a bend rises one step of the lick's scale.
- The rhythm is the grooves' straight 16th grid, with no velocity (a `shortcut:` comment covers triplets). The lick carries its key mode, since a `lick:<id>:<key>` item names only the root.
- A lick fits a groove (`fitsAt`) when the mode matches, the groove offers its scale, and under every note the groove's chord has the same root and every tone of the lick's chord. So a lick over i7 fits the neo-soul drift's i9, but one over IV7 doesn't fit iv9. A note is checked where it starts and on its last 16th, so one held into the next chord doesn't fit. `fitsAt` gives every beat where it can start, mid-bar included, ready for P6-T4's "where it fits".
- Twelve licks are minor (the vamp and the drift) and eight major (the soul groove and the slow jam). They run easiest first: one bar on the home chord, then the other chords, then two bars across a change. Each technique has three or more licks, as do both markings and all four grooves.
- Tags are complete for slide, motif and target (a lick that has a glide, a repeated three-note cell or a chord tone on a beat to end carries the tag), and curated for blue, since a chromatic step into the next note isn't a blue note.
- The tests hold the data to its claims, not just its shape: every note is from its scale, its chord, a blue note or a key from the next note; each tag is true, and the complete ones are present wherever earned; each lick has a rest and an off-beat note; and its groove list is exactly the grooves `fitsAt` finds.
- No manual check: nothing plays yet. Hearing the licks rides on P6-T4's check, the first place they sound.
- For P6-T4 and P6-T5 (from the review): the engine bends by its own bend scale (the groove's solo scale, chromatic before one is sent), so a lick drill must send `scalePcs(lick.scale, tonic)` as that scale or a bend lands on the wrong pitch; decide whether to suggest only bar starts from `fitsAt`; a personal lick computes `grooves` with `fitsAt` rather than storing it.

### P6-T4: Lick learning flow
**Depends on:** P6-T3. **Model:** Opus.

Listen → play along slowly with the notes shown → play along at full tempo with hints fading → play from memory → **use it in a jam** (the app suggests where it fits over the groove).
- Each lick in each key becomes a `lick:` item, spaced by FSRS.

### P6-T5: Save a lick from your own take
**Depends on:** P6-T3 and P6-T4 (the lick format and its items). **Model:** Opus.

- Select a phrase in a recorded take's piano roll and save it as a personal lick, which can then be practiced in all keys.

### P6-T6: Synthesis upgrades (only if needed)
**Depends on:** P6-T1 (only if a measured problem shows). **Model:** Opus.

- If supersaw or unison width, aliasing or CPU becomes a measured problem, move those voices to an `AudioWorklet`, optionally with Rust→WASM DSP. Benchmark before and after, and log the decision in `PLAN.md`.

### P6-T7: Match this sound (the user, 2026-12-05)
**Depends on:** P6-T1 and P6-T2. **Model:** Opus.

A lab game: a target patch plays, you turn the knobs until yours matches, one parameter at a time at first, then two. Graded by how close each parameter lands, as an FSRS item per parameter, so the lab's lessons are practised, not just read. Original target patches only.

---

## Open questions
- ~~Community lick contributions by PR?~~ Not yet (the user, 2026-12-05): the library ships original licks written for the project; revisit if others use it.
- ~~A "match this sound" ear game?~~ Yes (the user, 2026-12-05): P6-T7.

## Done when
The user can build a wobble bass and a funk lead from scratch in the lab, save and share them, and has learned several licks well enough to drop them into their own solos.

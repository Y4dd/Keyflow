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

### P6-T2: Preset editor and sharing [built 2026-12-05, manual check pending]
**Depends on:** P6-T1 (both shape the preset model). **Model:** Opus.

- Edit every preset parameter. Save to Dexie.
- Export and import presets as JSON files (sharing without a backend).
- Preset names must be original. Don't name presets after real artists.

**Built:** a saved sound is a name and a Lab Synth patch, every one of its knobs: Lab Synth is the one preset whose every part is a knob (P6-T1), so "every parameter" is its 17 knobs, and the built-in presets keep their fixed hidden params (their few drawer knobs already save with the settings); a saved sound plays on Lab Synth in any zone. Lab Synth gains a **filter envelope** (Filter env, 0 to 5 octaves above the cutoff, and Filter decay, 20 ms to 2 s; a FrequencyEnvelope multiplied into the cutoff after the wobble), the snap of a funk lead, off by default so every lab step starts as before. The editor is the lab's eighth chip, **Your sound**: every knob at once in five columns (Oscillator, Filter, Amp, Wobble with Play the groove, Drive and sub; a knob's name and value over its slider, so all 17 fit at 1280×720) and a sixth to name, save, load, export, import and delete. Opening it keeps the knobs as they are, and so does the drawer's "Shape it in the Sound lab", which now opens it (the first-visit reset applies only to the steps). Saving under a used name (case aside) replaces that sound, the button saying **Replace** first, and a new name on a saved sound's knobs renames it (**Rename**), since two sounds with the same knobs couldn't be told apart; **Saved** shows when the knobs and name match a saved sound, which is also what **Load** and the drawer's **Your sounds** select show (no "current sound" state: the knobs are compared with the saved ones). Saved sounds are native selects, not chips, so any number fits. Delete asks inline (Keep first), as takes do. Storage: Dexie version 5 adds `sounds` (key `id`, a UUID), loaded once per page; backups carry them (a file without `sounds`, from before version 5, keeps the ones here, as songs do). Sharing: a sound file is `{app: 'keyflow', kind: 'sound', format: 1, name, preset: 'lab-synth', knobs}`, named `<name>.keyflow-sound.json`; import is the trust boundary (`parseSoundFile`, `src/audio/presets/user.ts`): over 64 KB is refused as too big (a backup's likely size, so the message points to Setup), not JSON or not this shape is refused with a message, a newer format asks for a reload, a backup given here (or a sound file given to Setup's import) says where it goes, the name is cleaned (control characters out, 40 characters at most) and given a number if taken (a file whose knobs match a saved sound loads that one instead, since twins can't be told apart), and only Lab Synth's knob ids are read, each a finite number clamped to its range (choices rounded), missing ones at their defaults (stored rows are read the same way, so a later knob gets its default), so knob ids, ranges and choice indices are the file format and a later knob only appends. No starter sounds ship; names in fixtures and placeholders are original. Shortcuts: both zones share Lab Synth's one set of knobs; the first lab visit per page load still resets the knobs to a step's start (saved sounds are safe). Tests: `user.test.ts` (round trip, clamping and unknown keys, every refusal, names), `backup.test.ts` (sounds in a backup, a file without them, bad and duplicate rows), `lab.test.ts` (the editor shows every knob once), and e2e: `sounds.spec.ts` (save, reload and load, replace, export and import with each refusal's message, delete's question, the drawer and its link, fit at both sizes with six sounds, a 40-character name and a message), `backup.spec.ts` (sounds round-trip), `items.spec.ts` (the upgrade to version 5 keeps every row) and `lab.spec.ts` (a render: Filter env off leaves a note as bright at its end as its start; on, it starts brighter and closes back).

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

### P6-T4: Lick learning flow [built 2026-12-05, manual check pending]
**Depends on:** P6-T3. **Model:** Opus.

Listen → play along slowly with the notes shown → play along at full tempo with hints fading → play from memory → **use it in a jam** (the app suggests where it fits over the groove).
- Each lick in each key becomes a `lick:` item, spaced by FSRS.

**Built:** Jam's third panel, **Licks** (`src/ui/LicksPanel.tsx`), over `src/state/licks.ts` and the pure `src/practice/licks.ts` (architecture.md, "Licks"). Manual check: [P6-T4](../manual-tests/P6-T4.md), which also carries P6-T3's by-ear audition. Decisions:
- **Where:** a panel in Jam beside Takes and Mix, not a view: the groove, key and keyboard are already there, and the last step is jamming over that same groove. The picker lists the licks that fit the dock's groove, easiest first, due ones marked; a new groove or key is a new list or item.
- **A pass** is the lick's own bars after a one-bar count-in (`lickGroove`: the groove's patterns and its own chords from the lick's first bar start), a flag in the groove store beside `prog` and `solo`. Only bar starts are suggested and played (P6-T3's hand-over): a lick starting mid-bar moves its accents.
- **The ladder:** Listen at tempo (the lick played through the input bus, so the keys light and the engine sounds it, glides held into the next note and bends sent as bend events), then Slowly with every key marked from 70% of the tempo up 5% per clean pass (Comp's ramp, learning-design.md's tempo ramping), then at tempo with every key marked and then the first only, then From memory, then Jam. The steps are chips, so any can be chosen (autonomy); a known lick starts from memory.
- **Rating:** only a from-memory pass, rated by the grading table: a wrong or missed key is Again, notes right but under 75% on time (60 ms) or with an extra press is Hard, Good at 75%, Easy with all on time and nothing extra. Help caps it: the first key shown is 1 (Hard), going back to the keys shown before a known lick's pass is 2, listening first is 3 (Again). A new lick's ladder is its lesson, so its first from-memory pass is uncapped. A key wrong or missed sends the step back to at tempo with the keys shown (help 2 for the next pass, the lick being rated now), right keys rated under Good keep it from memory, with the reason on the line when it was help ("Clean, but you heard it first, so it counts as practice."), and Good or better moves on to Jam.
- **Grading:** presses as heard (the calibration offset, as takes) line up with the notes in order, each taking the first press on its key within an eighth of its time; the whole lick may be played an octave up or down. Keys and timing only: glide and bend are shown and heard, not graded (shortcut comment).
- **The bend:** choosing a lick, and each pass, sets the groove's solo scale to the lick's, which the engine bends by (P6-T3's hand-over); Listen sends the bend's semitones, which the default bend amount clamps to that scale's next step.
- **One line:** a miss leads with the key to play, marked on the keyboard ("Note 3: play D, not E."); timing is named only when every key was right; then what's next ("Next run 84 BPM."). The grid marks each note by shape: solid on time, a ring with "early" or "late", dashed for a wrong key or a miss.
- **Enter** presses the panel's step, which is the yellow button while it shows (the transport's Play goes outlined there: one next step). The panel owns the tempo while it shows and gives the groove its own back on leaving (not under a take). A pass locks the dock's Groove, Key, Tempo and Record, as a comping run does.
- **Sessions:** lick items stay out of Practice (like exercises), and their ratings don't pace the drills' new items (`loadRecentRatings`). P6-T5 should work out a personal lick's grooves with `fitsAt` rather than store them.
- **Impeccable:** run in this task under the existing system (Operate mode, the Takes card's language); its interview step was skipped, since CLAUDE.md makes a task's design calls the builder's and taste goes to the manual check.

### P6-T5: Save a lick from your own take [built 2026-12-05, manual check pending]
**Depends on:** P6-T3 and P6-T4 (the lick format and its items). **Model:** Opus.

- Select a phrase in a recorded take's piano roll and save it as a personal lick, which can then be practiced in all keys.

**Built:** **Save as lick** in the take's head (`src/ui/LickCut.tsx`), the cut in pure `src/analysis/phrase.ts`, the stored shape and its check in `src/grooves/mine.ts`, and `src/state/mylicks.ts` putting your licks beside the shipped ones everywhere a lick is looked up (architecture.md, "Your licks"). Manual check: [P6-T5](../manual-tests/P6-T5.md). Decisions:
- **Choosing the phrase:** whole bars of the take, one or two. A lick starts on a bar line, since P6-T4 plays licks only from bar starts, and two bars is what the Licks grid shows at 1280×720. The choice takes the action pills' place in the take's head, as Delete's question does, so the roll keeps its height: From bar (a select), Length (1 bar · 2 bars), Name, Save lick, Cancel; pressing a bar on the roll chooses it and dragging on takes the next. The bars are framed on the roll in `bone` (no yellow).
- **The cut:** each note where it was heard (the take's calibration, as its stats), snapped to the groove's swung 16th grid; a first note up to half a 16th early counts. Notes struck together keep the top one (the lead line), and a note held into the next is cut where the next starts. The line moves by octaves to the lead register (its middle near the tonic's octave above, as the shipped licks), kept so all twelve keys stay inside MIDI 36–96. The chords under it are the groove's own numerals from that bar, wrapping its loop; the mode is the groove's and the scale the take's (the groove's solo scale if the take's isn't one of its own). A slide or bend played isn't read (shortcut comment). A take over a song can't be cut: its chart has no numerals to fit licks by.
- **Storage:** Dexie version 6 adds `licks` (keyed by id) and keeps every row; the upgrade is tested from version 5 (`tests/e2e/items.spec.ts`). A row is a lick without `grooves`, plus its save time; the grooves are worked out on load with `barStarts` (P6-T4's hand-over), so a groove added later lists it. Ids are `mine-` and the save time in base 36, which no shipped lick's id starts with (tested). Names are cleaned and made unique as a saved sound's are. `parseMyLick` checks every stored and imported row: whole bars of readable numerals, one line of notes, in order, inside its bars and the MIDI range.
- **Backups:** licks go in the backup as sounds do; a file from before version 6 leaves the licks here as they are, and the import's question says so.
- **In Licks:** your licks follow the shipped ones under **Yours**, with "Yours, from a take." where the tags go (none are worked out for a personal lick). A saved lick is the one Licks opens on. **Delete** asks inline, as a take's does; the lick's `lick:` items and logs stay, never shown again, as a deleted take's ratings do.
- **Text fields** wear the menus' look (the lab's sound name field too, which had the browser's).

### P6-T6: Synthesis upgrades (only if needed)
**Depends on:** P6-T1 (only if a measured problem shows). **Model:** Opus.

- If supersaw or unison width, aliasing or CPU becomes a measured problem, move those voices to an `AudioWorklet`, optionally with Rust→WASM DSP. Benchmark before and after, and log the decision in `PLAN.md`.

### P6-T7: Match this sound (the user, 2026-12-05)
**Depends on:** P6-T1 and P6-T2. **Model:** Opus.

A lab game: a target patch plays, you turn the knobs until yours matches, one parameter at a time at first, then two. Graded by how close each parameter lands, as an FSRS item per parameter, so the lab's lessons are practised, not just read. Original target patches only.

### P6-T8: Design round (phase end)
**Depends on:** P6-T7 (it audits the finished phase). **Model:** Opus.

One Impeccable audit of Phase 6's screens (the lab and its editor, the match game, Licks and Yours, the sound drawer), run `/impeccable doctor` first and fix its setup findings. Also check every new learner-facing line against `learning-design.md`'s Instructional-design checklist. At most three fix tasks, written in the report for the Main Agent to add; everything else goes to `docs/backlog.md`. Writes no product code beyond the doctor's setup fixes.

---

## Open questions
- ~~Community lick contributions by PR?~~ Not yet (the user, 2026-12-05): the library ships original licks written for the project; revisit if others use it.
- ~~A "match this sound" ear game?~~ Yes (the user, 2026-12-05): P6-T7.

## Done when
The user can build a wobble bass and a funk lead from scratch in the lab, save and share them, and has learned several licks well enough to drop them into their own solos.

# Phase 7: Practice Coach and Sound Set

**Status:** see `PLAN.md`. **Depends on:** Phase 2 (sessions), Phase 3 (comp runs), Phase 4 (soloing exercises, ear), Phase 6 (sound lab, licks, match). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) ("Session structure" and the Instructional-design checklist).

## Goal

Two things, chosen by the user (2026-12-05):
1. **A daily practice coach:** one plan for today, sized to the minutes you have (5 to 60), that runs the core drills, then applies today's material in solo, comping or leads, so you don't have to choose between the pillars yourself.
2. **A coherent sound set:** the built-in sounds, piano and keys variety and drum kits, all sounding like one electro-funk and soul record, not a mix of worlds. The user hears them now as different worlds, thin or cheap, not funk or soul enough, with too little piano and keys variety and drum kits that don't make a coherent song.

## In scope
A pure day planner over the existing session builder; a Today screen; Apply blocks that open a mode already set to today's material; a measured sound audit; new drum kits; a rebuilt keys, lead and bass set; bend feels for the lead; the phase's design round.

## Out of scope
Sampled recordings of real instruments that aren't public domain or CC0; presets named after real artists or records; a mixer or DAW; changing what a core session holds.

---

## Tasks

**Order** (planned 2026-12-05): wave 1 is P7-T1 and P7-T4, both check-free (pure logic; measurement and research), so they run while Phase 5's must-pass checks wait. P7-T3 adds no manual check of its own, so it follows P7-T1 at once (Main Agent, 2026-12-06). P7-T2, T5, T6 and T7 add manual checks, so they start once Phase 5's must-pass checks pass (the one-phase-ahead cap). P7-T2 and P7-T3 after P7-T1 (no shared file: the screen and the modes' entry points); P7-T5 and P7-T6 after P7-T4 (kits and instruments); P7-T7 after P7-T6. P7-T9 is check-free and starts at once (added 2026-12-07, the user); P7-T10 after P7-T9 and P7-T5, since both touch the groove panel, and within the cap. P7-T8 last. Every learner-facing line follows `learning-design.md`'s Instructional-design checklist.

### P7-T1: Today's plan (pure) [done 2026-12-05]
**Depends on:** none. **Model:** Opus.

`learning-design.md` defines a day as Core (about 5 min), Apply and Free play, but only Core is built (`planSession`, P2-T6 and P2-T22), plus a Jam offer at a session's end. Add a pure planner, `src/practice/today.ts`: given the minutes chosen (5, 15, 30 or 60), the items, the recent attempts and now, it returns today's blocks in order, each with what it opens and one line on why it's today's.
- **Core** is `planSession`'s plan, unchanged (core or Practice more). At 5 minutes it's the whole day.
- **Apply** blocks use today's core material: a soloing exercise in the scale or key just reviewed, a comp run over the chords just reviewed, or a lick you've opted into. Pick by the priorities (solo, comping, chords, leads, songs) and by the logs: the pillar with the most Again or the slowest answers lately goes first. Never two blocks of the same pillar in a row. 15 minutes holds one Apply, 30 holds two, 60 holds two plus Free play.
- **Free play** is one suggestion (jam, the lab, a song, Match a sound), never graded.
- **Opt-in items stay opt-in:** licks and `sound:<knob>` items never join Core (their logged decisions stand); one may be an Apply block only once you've opted into it.
- A block's "opens" is plain data (a route plus its settings), so P7-T2 runs it and P7-T3 fills it without sharing a file.
- **Automated:** unit tests: each budget fits its minutes by the blocks' estimates, the opt-in rule, no repeat pillar, an empty history gets a sensible default, the same inputs give the same plan. No manual check.

**Built:** `planToday({minutes, core, items, logs, now, grooves, licks})` in `src/practice/today.ts` returns `Block[]`, each `{kind: 'core' | 'apply' | 'free', pillar, minutes, title, why, opens}`. **Core** is passed in as `planSession`'s `Plan`, so the caller plans it exactly as Practice's Start does (and `licks` is `allLicks()`, since `src/practice` can't read the store). It is never trimmed: its estimate is 15 s a drill (session.ts's own figure), so a full session of 36 drills is about 9 minutes, and at 5 minutes Core is the whole day even when its estimate runs over. Its why reuses Start's words ("12 due, then 3 new things."). **`opens`** is JSON data, one of:
- `{route: 'practice'}`, which Start plans again;
- `{route: 'jam', grooveId, tonic, scale, exercise: ExerciseId | null, lick: string | null}`, for a soloing exercise, a lick in the Licks panel, or a free jam;
- `{route: 'comp', grooveId, tonic, prog: string | null}`, where `null` is the groove's own chords;
- `{route: 'lab', step: 'match' | null}`, where P7-T3 maps `'match'` to `MATCH_STEP`.

**Apply** blocks take what Core leaves, 5 to 15 minutes each (`TODAY.apply`). One that can't get 5 is dropped, so with the longest Core a 15-minute day still holds one 6-minute Apply. Free play, on a 60-minute day only, gets at least 10 minutes. The candidates:
- **Solo:** a soloing exercise in today's key and scale. That comes from the session's last scale that a groove solos in (`jamOf`), else a groove playing its last chord (`chordJam`), else the first groove's own. The exercise is a due one, else the next untried one in the list's order, else the least settled. The block is the offer of the exercise: running it opts in, as Jam's picker does.
- **Comping:** a due unlocked `prog:` item, else an unlocked one in the key of the session's last `rn:` drill, both scored runs. With no progression unlocked, Comp opens unscored (`prog: null`) on a groove that plays one of today's chords. That keeps a beginner off a progression the curriculum hasn't opened, which `recordAttempt` would unlock, so **this block records no attempt** (P7-T3's check of an attempt applies to the scored kinds).
- **Leads:** a `lick:` item rated from memory at least once (any rating), whose lick still exists and fits a groove.

A row naming a gone progression, exercise or lick is passed over.

**Ranking:** the Apply pillars (solo, comping, leads) are ranked by their share of Again over the last 14 days, then their share of Hard, then the priorities, and a pillar with fewer than 3 attempts counts as neither. Hard stands in for "slowest answers", because a run's or a lick pass's `ms` isn't an answer time: it is null for exercises and licks, and timing offsets for comp runs. Scale and solo logs count toward solo, chord, rn and prog logs toward comping. A block's why cites the logs ("Your hardest lately, so it comes first.") only when they put it first, ahead of a pillar the priorities put first; otherwise it names the material ("Due again, in a scale from today's session.").

**Free play** suggests Match a sound when an opted-in knob (matched before) is due; the game rates knobs as it always does, and the block grades nothing. Otherwise it suggests a jam in today's key, or the Sound lab after a solo block, so no pillar comes twice in a row. Songs are left out (a shortcut: a song's file stays in its tab, so the plan can't know one is loaded).

**Tests:** `today.test.ts` covers:
- every budget fitting for Cores of 1 to 36 drills, and each budget's block count;
- Core whole at 5 minutes;
- no repeat pillar across budgets, histories and opt-ins;
- the empty-history default: Three-note solo, then Comp on the electro-funk vamp in D;
- determinism and the JSON round trip;
- solo in today's scale, or in the key of today's chord;
- a due exercise first, and a due progression as a scored run;
- passing over a gone progression and a gone exercise;
- a comp line that is true when a chord isn't the groove's home;
- the opt-in rule for licks and knobs, each against a positive case;
- the ranking, with old and too-few logs ignored and the log line only on the first block.

### P7-T2: The Today screen [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P7-T1, P7-T3 (runs its blocks with `apply.open`; on `'recorded'` show the attempt's result before offering the next block). **Model:** Opus. Design with `impeccable`.

Practice's start screen becomes Today: a choice of minutes (5, 15, 30, 60, remembered), the plan's blocks as a short list with their one-line whys, and one yellow action that runs them in order. Each block's end offers the next block as its one action; any block can be skipped. The day ends on one line with tomorrow's first due time. Consistency shows gently (days practised this week), never as a broken streak. Today's session, Practice more and Practice by type stay reachable. Canvas and audio rules as everywhere: no per-note React re-renders.
- **Automated:** e2e through the simulated source: a 15-minute day runs Core then Apply and ends; a skip moves on; the minutes are remembered; the screen fits at 1280×720 and 1536×730.
- **Manual:** a taste step from the stand: the Today screen at a glance, and whether the whys read as reasons.

**Built:** Practice's start card is Today. **The screen:**
- **The Drills row:** the one yellow step, its 14px line, and the minutes as chips at its right end ("Today 5 min · 15 · 30 · 60", remembered as the `todayMinutes` setting, no Dexie change).
- **The default is 5 minutes**, Core alone, so a day starts as today's session did until you pick more.
- **The block list** sits under the row: title, minutes and why for each block. A block's sticker is dashed while it waits, ringed in bone when it's next, checked once done; a skipped block says "skipped" in place of its minutes.
- **Why one row:** a separate head row cost the Progress heatmap its 24px cells at 1280×720, so the minutes moved into the step's row.
- **While a day runs** the chips hide: the day is set, and the room goes to the line.

**The flow:**
- **The blocks freeze at Start** (`src/state/today.ts`), so the day's own attempts can't reshuffle it.
- **Core** is today's session. Every other block opens its mode with `apply.open`.
- **A recorded attempt** ends its block and comes back to Today with the mode's verdict only: the exercise's text, the comp run's count and suggestion, the lick's first line. The mode's own next step (the ramp's tempo, the ladder's step) is left out, so the yellow Next stays the one suggestion. `comprun` and `licks` gained a `verdict` field for this.
- **An unscored block** (Comp on a groove's own chords, a free jam) counts once it played and stays in its mode, since Comp's own controls stop the groove too. You go back when you like.
- **Leaving a mode, or ending the session early,** leaves the day at that block. Free play ends by leaving.

**The next step and the day's end:**
- **The next block is the one step.** At the session's end it is the yellow step; when the session taught something new, its Jam stays beside it, outlined (checklist rule 12). On Today it reads "Next: <block>" with Enter, beside "Skip it".
- **The day ends on one line:** the last block's verdict, then "That’s today. The next review is tomorrow." (`dueWhen`). The "next review" part is left out while reviews are still due, after a skipped Core.
- **After the day,** a new length shows its own plan, and Start plans a new day.
- **Consistency** shows in Progress's practice-days row on the same card ("Practised on 7 of the last 14 days"). A second line for the week said the same thing twice, so this task adds none; that differs from the brief's "days practised this week", and the report flags it.
- **Kept from before:** Start keeps its name ("Practice more" when that is the whole plan), and Practice by type stays as Learn's Drill this, linked from the line.

**Tests:** `tests/e2e/today.spec.ts` covers:
- a 15-minute day: Core, then Three-note solo recorded in Jam through the simulated source, back with its verdict, and ended;
- the minutes kept over a reload;
- End session leaving Core next;
- skips, and Enter taking the step;
- a new length after the day;
- the fit at both sizes with an hour planned and between blocks.

`session.spec` and `practice.spec` follow the day's end and the Core-next step.

### P7-T3: Apply with today's material [done 2026-12-06]
**Depends on:** P7-T1. **Model:** Opus.

Each Apply block opens its mode already set to today's material and comes back to Today when done: a soloing exercise (P4-T2) in the reviewed scale over a fitting groove; a comp run (P3) over a progression built from the reviewed chords; a lick's learning flow (P6-T4) for an opted-in lick. Attempts record as they do now. The modes read the block's settings; the Today screen (P7-T2) only calls them, so this task touches the modes' entry points, not the screen.
- **Automated:** e2e for each Apply kind through the simulated source: the mode opens with today's scale, chords or lick set, an attempt is recorded, and finishing returns to the caller. No manual check of its own (P7-T2's covers the flow).

**Built:** `apply.open(opens, onEnd)` in `src/state/apply.ts` takes a block's `opens` (P7-T1), stops a playing groove, sets the groove, key, scale, exercise, progression or lick through the stores' own setters, and goes to the mode's route; `onEnd` hears `'recorded'` (the exercise's, lick's or comp run's store logged an attempt), `'played'` (an unscored block: the groove stopped after playing) or `'left'` (the route changed first), once, and the caller (P7-T2) decides where to go, so the e2e's caller goes back to `#/practice`. The unscored Comp block (`prog: null`, the groove's own chords) records no attempt, as Comp never scored it: it ends `'played'`, and its e2e expects no `prog:` log. The lab block's `step: 'match'` opens `MATCH_STEP`; practice and lab blocks end only by leaving (Today runs Core itself, and the lab is Free play). Jam's panel choice (Takes, Licks, Mix) moved from component state into `useShellStore` so a lick block can open Licks; it still resets to Takes on leaving Jam, in the route's `leave()` rather than on unmount, which dev's StrictMode repeats before a lick block's Licks shows. The dev API gains `apply(opens)`, a promise of the end. `tests/e2e/apply.spec.ts` covers each kind in both browsers.

### P7-T4: Sound audit and the set's target [done 2026-12-06]
**Depends on:** none. **Model:** Opus.

Measure and describe the sounds as a set before rebuilding them. Writes no preset changes.
- **Measure** by offline render (the dev render tooling): every built-in preset (Funk Lead, Wobble Bass, EP Keys, Round Bass, Warm Tines, Grand Piano, Lab Synth's defaults) alone and over each groove, and the drum kit and groove bass: loudness, register, spectral balance, attack and release, and how they mask each other.
- **Research** what makes the electro-funk and soul sound (described in words and synthesis terms, never copied recordings): the keys family (electric pianos, clavinet-like, organ-like, grand), leads, basses, and two or three drum kits (tight funk, electro machine, live soul). For any sample set, only public-domain or CC0, its license and size checked (the grand piano's set is the precedent).
- **Report** `docs/design/sound-audit-2026-12.md`: what doesn't fit with what, and a target for the set: the roles and how many sounds each, a shared loudness and tone target, which sounds are synthesis and which samples, the kits per groove. Name P7-T5's and P7-T6's candidates. The user's words: "different worlds", "thin or cheap", "not funk or soul enough", "weak piano sound variety", "drum kits ... that create a coherent song".
- **Automated:** keep the measurement as a render test the later tasks reuse. No manual check.

**Built:** The report is [`docs/design/sound-audit-2026-12.md`](../design/sound-audit-2026-12.md).
- **Measurement:**
  - `src/dev/audit.ts` renders every built-in sound (the grand piano and Lab Synth's defaults included), each kit voice and each groove's stems offline, before the limiter, since the limiter would flatten the very differences measured. How far a sound and a groove together push past the limiter's threshold is reported apart, as pumping.
  - Each role plays a fixed 4 s phrase at velocity 0.8, rooted on each groove's tonic at its tempo. A bass is heard with the groove's bass taken away, as "you play bass" does: it's subtracted from the mix, exact because the stems add linearly before the limiter and the bass renders the same each time.
  - Renders are stereo and the left side is measured, since averaging the drums' independent noise sides would read them about 3 dB low.
  - `src/dev/signal.ts` gains octave bands from a small FFT that add up to the window's RMS (frames a quarter apart, edges included, the lowest band taking everything under it), the centroid, and a note's attack, drop while held and release, read from 20 ms windows. All are unit-tested on sines, bursts and shaped envelopes.
  - The one-note render restarts Wobble Bass's LFO on the note, as a groove does on the beat.
  - Loudness is plain RMS, not LUFS, since nothing anchors a K-weighting here.
- **Findings, one per phrase of the user's:**
  - The keys are three worlds (2 kHz presence from −14 to −58 dB).
  - Every groove is dark: 4 kHz is 22–26 dB under 125 Hz, and the drums have a hole from 500 Hz to 2 kHz.
  - Keys pump the limiter by 5.4–7.5 dB, and the grand's chord alone peaks at 0.98 before it.
  - Funk Lead sits 1.8–3.6 dB under the groove.
  - Wobble Bass's notes peak 150 ms late: on the beat its wobble starts closed.
  - Snare, clap and hats sit 10, 31 and 25 dB under the kick.
  - One kit plays all four grooves.
- **Target:** in code as `TARGET` in `src/dev/soundTarget.ts`:
  - per-role loudness ±1.5 dB, a lead 2–8 dB over the groove, the rest −4 to +2;
  - at most 3 dB past the limiter;
  - presence bands, attack and release windows;
  - a groove tilt of at most 18 dB;
  - kit voices within set dB of the kick.
- **Known misses:** `tests/e2e/sound-audit.spec.ts` (Chromium only, about 40 s) checks the misses against `KNOWN_MISSES` (30 today) within a 1 dB grey zone (`GREY_DB`). A miss by more than 1 dB must be listed, and a listed one must still miss within 1 dB. P7-T5 and P7-T6 delete entries as they fix them, so a fix nobody listed fails, and so does a new miss.
- **Grey zone:** the drums' noise and the grand's generated reverb differ on every render. Two runs differed by up to 0.7 dB, so no exact list could hold; the grey zone covers that spread. Per-sound peaks are held under 1, and the grooves under the safety clip's knee, so their stems subtract exactly.
- **Pumping is set-wide:** every sound misses the 3 dB pumping limit, so its fix is likely gain staging in the engine (a must-pass step for whichever task changes it).
- **Research:** sample licences were read from each source page. Only CC0 sets small enough to ship are candidates: FreePats synthesizer percussion (1.8 MiB) and Acoustic Kit Two Handed (size not stated). Everything else stays synthesized, except the kept grand.
- **Candidates:**
  - **For P7-T5:** four kit sets (Dry Room, Night Machine, Found Kit, Played Kit). The kits per groove: electro machine for the vamp and the slow jam, tight funk for the soul groove, live soul for neo-soul.
  - **For P7-T6:** three sound sets (Warm, Bite, Between) over 5 keys (new: a clav-like pluck and a drawbar organ), 3 leads (new: a round sine lead) and 3 basses (new: a rubbery mono bass), ids kept.
- No sound changed. No manual check.

### P7-T5: Drum kits that fit the grooves [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept: the **Dry Room** kit set. P13-T1 strips the other two._
**Depends on:** P7-T4. **Model:** Opus.

Two or three kits from P7-T4's target, each groove playing its own by default and any kit selectable. A taste round: 3–4 candidate kit sets selectable in the groove panel, one audition step, the pick ships and the rest are removed in this task. Groove timing doesn't change; drums stay on their own bus at their level.
- **Automated:** offline renders hold P7-T4's loudness and no-clip targets; the groove e2e specs pass in both browsers.
- **Manual:** one taste step (the kits over each groove). A must-pass step only if timing or the audio engine changed.

**Built:**
- **Three kits:** tight funk, electro machine and live soul (`KITS` in `grooves/groove.ts`), all synthesized in `audio/tone/drums.ts` as data (`KIT_SPECS`).
  - **Defaults:** `Groove.kit` gives each groove its own, as P7-T4 set: the vamp and the slow jam play the machine, the soul groove tight funk, neo-soul drift live soul.
  - **New voices:** a burst clap (3–4 noise bursts a few ms apart, then its tail), metallic FM hats (`MetalSynth`), a snare's crack as band-passed noise at 2–4 kHz, and, in two of the candidate sets, a small Freeverb room.
  - **Timing:** each voice's first sound is at its scheduled time, so groove timing is unchanged. The engine and mixer aren't touched.
- **The choice:** Groove options → **Drums**, "Groove's own (…)" or any kit; it switches at the next hit while playing.
  - Picking another groove goes back to that groove's own kit.
  - Not saved, like the groove itself (a `shortcut:`).
  - The player holds one kit at a time: it builds the chosen one and disposes the one it replaces, because a room's worklets run even on silence. The count-in click is apart from the kits (`createClick`).
  - A hit starts no earlier than now, as Tone would move a late one, so a late clap's bursts can't land on one time and throw.
- **Levels:**
  - Each kit's snare, clap, hats and rim now sit within `TARGET.kitUnderKick` of its own kick, about 4–7 dB under for snare and clap (the old kit: 10 and 31).
  - Each groove's drums stem holds the RMS P7-T4 measured, now `TARGET.drums` (±1 dB). Every sound's level over the grooves and its pumping stays what P7-T6 tunes against.
  - `TARGET.drums` sits 6 dB under P7-T4's numbers because P7-T6 moved the master from −3 to −9 dB, so the drums stay where they were beside the bass and chords.
  - A louder snare at the same RMS would raise the mix's peak, since it's mostly transient. So each kit ends in a tanh soft clip (unity for quiet hits). It holds the mix peaks at the old kit's (0.49–0.73 against 0.60–0.72).
- **Taste round:** three candidate sets, each voicing all three kits, picked under Groove options → **Kit set**:
  - **Dry Room:** dry, noise hats but the machine's.
  - **Night Machine:** metallic hats everywhere, a longer sweep kick, a room on soul.
  - **Warm Tape:** a harder clip for saturation, a room on every kit.
  - **No samples:** P7-T4's two sample-based candidates (Found Kit, Played Kit) weren't built, because downloading a CC0 set needs the user's own approval.
  - **Default:** Dry Room, which ships if the taste step expires.
- **Audit:**
  - `soundAudit` measures every kit of a set, and the target checks each voice against its own kit's kick (`kit <kit> <voice>`) and each groove's drums level.
  - The five kit misses and all four groove tilts are fixed and deleted from `KNOWN_MISSES`: the brighter snare and hats lift each mix's 4 kHz band.
  - `sound-audit.spec` also holds the other two candidate sets to the kit, drums and tilt targets. Their sounds over the grooves (level, pumping) run only for the default set.
  - The audit doc's tables still record P7-T4's kit.

### P7-T6: Keys, leads and basses as one set [done 2026-12-08]
**Depends on:** P7-T4. **Model:** Opus.

Rebuild the sounds to P7-T4's target, with more keys variety (the families it names). A taste round: 3–4 candidate sets switchable from the sound drawer, one audition step, the pick ships and the rest are removed in this task.
- **Ids stay:** built-in preset ids are in saved settings and backups; a new sound is a new id, and a removed one needs a fallback on load.
- **Lab Synth is a file format:** its knob ids, ranges, choice order and defaults don't change (saved sounds, lab steps and match targets render from them). Re-voice its sound only by re-running the lab and match render tests.
- **The grand piano passed its check:** keep its samples; its level may move to the set's target.
- From the backlog: Wobble Bass restarts its LFO on the next beat after a sync change, as Lab Synth does; the drawer's knobs get "?" tips (`HelpTip`) in the steps' words.
- Any new stored data is Dexie version 7 with a migration.
- **Automated:** offline renders hold the target; the sounds and lab specs pass in both browsers.
- **Manual:** one taste step for the set, and a must-pass step that switching sounds under held notes leaves nothing stuck.

**Built:** Every sound meets the target in all three sets; the only known misses left are P7-T5's kit and the grooves' tilt.
- **The pick shipped (2026-12-08):** Warm's values are written into every preset but Funk Lead, which keeps Between's (the presets as written). The Sound set field, `SOUND_SETS`, `SET_VOICINGS` and the store's `soundSet` are gone, and the audit is one test again. A stale `keyflow-sound-set` in localStorage is never read, so no migration. `rebuildSounds` stays for P10-T3's Jazz set, and `audio.spec`'s held-notes switch test now runs through it.
- **Gain staging:** the master went from -3 to -9 dB. The grooves alone pumped the limiter by up to 3 dB, and chords have a 15–18 dB crest.
  - The groove's bass and chords parts now take their own levels (`GROOVE_PART_DB` in `mixer.ts`), so re-levelling a preset no longer moves the groove.
  - `TARGET.loudness` moved to the middle of each role's "above the groove" window (lead -22, bass -30.5, keys -28 dB RMS, ±1.5). The old numbers asked keys to sit at one level and above the groove at once.
- **New sounds, new ids:** Velvet Lead (`velvet-lead`, square and sine with a delayed vibrato), Rubber Bass (`rubber-bass`), Funk Pluck (`funk-pluck`, a pulse through a snapping low-pass) and Soul Organ (`drawbar-organ`, additive drawbars an octave down, a percussion click and a rotary swirl knob).
  - "Drawbar Organ" was cut off on its sleeve, hence the name.
  - Their stickers are --velvet #e864b8, --rubber #28acdc, --pluck #acdc28 and --organ #58b888. The amber and coral first tried failed the degree-colour guard (`palette.test`) and the held-key guard (`keys.test`).
  - No id was removed, so nothing needs a fallback.
- **Re-voiced:** Funk Lead, Wobble Bass, Round Bass, EP Keys (reedier: harmonicity 2), Warm Tines (brighter default, Tone 5000 of 8000, tremolo 0.2) and the grand piano's level (+2.6).
  - Lab Synth: only its level moved (+4.4); the lab and match specs pass.
- **Sets (the taste round, until the pick shipped):** Warm, Between (the default; the presets as written) and Bite, picked under **Sound set** in the drawer.
  - A set is a table of overrides that `getPreset` merges in.
  - Stored in localStorage (`keyflow-sound-set`) like P4-T7 and P4-T15's picks, not Dexie: it's a throwaway taste setting that goes once the pick ships. An unknown value falls back to Between.
  - A switch calls `engine.rebuildSounds()`:
    - It releases every instrument a look-ahead on (past groove notes already handed over) and rebuilds them, keeping the piano and Lab Synth, which no set voices.
    - It swaps the groove's parts.
    - The old instruments are disposed after 2 s.
  - The audit spec runs one test per set, in parallel.
- **Backlog:**
  - Wobble Bass's synced LFO locks to the next beat when it's built or re-synced while a groove plays, as Lab Synth's does, and it starts open (phase 90).
  - The drawer's knobs have "?" tips in the lab steps' words; the lab panel keeps its own.
- **Drawer layout:** sleeves on the left, fields and knobs on the right, the blurb under them, so ten sounds fit at 1280×720. The drawer paints over Jam's chips.
- **Velocity:** the organ answers touch over 6 dB, against 10–18 dB for the other keys, so velocity stays audible (> 3 dB from 0.3 to 0.9).
- **Funk Pluck:** velocity scales its filter sweep through a gain set at the note's time. The envelope's own setters land a look-ahead late on live notes.
- **Preset renders:** a render retries a sampled preset whose files didn't load, rather than measuring silence. Under a loaded run the grand piano's audit flaked this way.
- **Shortcuts:**
  - A set switch cuts tails over 2 s, and an ear prompt playing through it.
  - The organ's swirl is a tremolo with no Doppler.

_Manual check results (2026-12-08, deployed page, Chrome and Firefox, YPT-380): steps 1 and 2 pass. Taste step 3: **Warm** ships for every sound except Funk Lead, which keeps its Between version; Between and Bite are removed._

### P7-T7: Leads that bend [done 2026-12-08]
**Depends on:** P7-T6. **Model:** Opus.

The user's inspiration is pitch-bent leads, on a keyboard with no bend wheel. The bend substitutes exist (P0-T7: pedal bend, Glide-hold, laptop bend, to the next scale tone); this task gives the new lead its bend feel: the pedal bend's curve and speed, a scoop into accented notes, and a delayed vibrato on held notes. A taste round: 3–4 feels selectable, one audition step, the pick ships. Pure mapping stays in `src/audio/expression.ts` with unit tests; live notes still go straight to the engine at `Tone.immediate()`.
- **Manual:** a must-pass step with the real pedal (no lag, no pitch left bent after release) and one taste step.

**Built:** Three feels, **Smooth** (the default), **Vocal** and **Snappy**, picked under **Lead feel** in the pedal drawer.
- **The pick shipped (2026-12-08):** Smooth is `LEAD_FEEL` in `src/audio/expression.ts`: bends out at the bend time and back at 1.5×, an even curve, no scoop, and an 18-cent vibrato at 5.5 Hz after 0.25 s. Removed with Vocal and Snappy: the Lead feel picker, the snap curve, the scoop (`scoopFor`, its pitch stage and `attack`'s argument), the render spec's `bendFeel` and the store's `bendFeel`. A stale `keyflow-bend-feel` in localStorage is never read. `pedal.spec` keeps the bend, tap and vibrato renders for Smooth and a held bass note staying straight.
- **What a feel was in the round** (`BEND_FEELS`, now `LEAD_FEEL`, in `src/audio/expression.ts`, pure and unit-tested):
  - the bend time's factor away from centre and back (`out`, `back`);
  - a curve: `even` (as before) or `snap`, fast at first and settling;
  - a scoop from below into notes played hard (`scoopFor`: from a velocity, deeper the harder);
  - a delayed vibrato on held notes.
- **What it reaches:** only presets with `bendFeel: true`, which are Funk Lead and Velvet Lead.
  - The engine passes the feel to `bendRampSeconds` only when the main sound is one of them.
  - `pitchSignal` takes the curve only in their voice. The basses share that voice and stay untouched (a render test).
  - Every other sound bends as before.
- **Scoop thresholds:** above 0.8, the fixed velocity of the laptop, on-screen and sim notes (a unit test), so those never scoop.
- **The feel owns the vibrato:** `LeadPreset.vibrato` became the `bendFeel` flag, and P7-T6's sets no longer vary Velvet Lead's vibrato, so the two taste picks don't confound. Funk Lead now has a vibrato too.
- **Scheduling:** the scoop and vibrato are their own pitch stage (`createFeel` in `voices.ts`), apart from the bend's param, so a pedal bend never cancels them nor they it. Both are scheduled at the note's time and read the feel there, so a change applies from the next note with no rebuild.
  - The snap curve is `setTargetAtTime`, then `setValueAtTime` at the ramp's end, so it lands exactly on the target.
- **Storage:** localStorage (`keyflow-bend-feel`), as P7-T6's set: a taste pick, gone once it ships. The stored Bend time is scaled, never overwritten, and an unknown id falls back to Smooth.
- **Renders:** a render spec can name a feel (`bendFeel`).
- **Automated during the round (`pedal.spec`, both browsers; the pick line above says what's left):**
  - Per feel: a full bend lands within 10 cents, and a tap shorter than its ramp lands back on the note.
  - Per feel: a short note stays straight, and a held note's vibrato spreads between 1 and 3 times the feel's cents.
  - The scoop slides a hard note up (≤ −30 cents at its start) and leaves a soft one on pitch.
  - Round Bass under Snappy neither scoops nor snaps.
  - The pick survives a reload.

_Manual check results (2026-12-08, deployed page, Chrome and Firefox, YPT-380): step 1 passes. Taste step 2: **Smooth** ships; Vocal and Snappy are removed._

### P7-T9: Chord styles (pure) [done 2026-12-07]
**Depends on:** none. **Model:** Opus.

The user wants a typed chart to play by itself in a chosen style (2026-12-07). The groove player already plays a chart's chords on the comping rhythms (`src/grooves/rhythms.ts`, `schedule.ts`'s chords part), but every hit strikes the whole voicing. Add styles as data in `src/grooves/`: each turns a bar's chord (its voicing from `voicingNotes`) into timed note events on the 16th grid, swung by `stepTick`, and the chords part plays the groove's style.
- **Styles:** arpeggio (up and up-down, in 8ths and 16ths); funk stabs (the existing rhythms, unchanged); pad (one held chord a bar); broken or soul (the root low on 1, then the upper notes). All four ship: they are features, and P7-T10's taste step only picks the default.
- A groove with no style plays exactly as today.
- **Automated:** unit tests of each style's events (notes, steps, lengths, a bar's chord change, swing), and `schedule.test.ts` for the chords part. No manual check.

**Built:** `src/grooves/styles.ts` holds `CHORD_STYLES` (seven ids for P7-T10's picker: `stabs`, `arp-up-8`, `arp-up-16`, `arp-updown-8`, `arp-updown-16`, `pad`, `broken`) and a pure `styleHits(style, start, length, size)`. `Groove.chords.style` is optional; none or `stabs` plays the groove's own `hits` through the old path (a test holds every shipped groove to identical events). The other styles work on **spans**: one chord inside one bar, cut at the bar line or a chord change (rounded up to the next 16th, since a chart can split a bar in thirds), so a pad or a held root never sounds over the next chord and an arpeggio starts again on each chord; every note ends by its span, so a bar's events need only its own spans and the last bar's. **Pad:** the whole voicing held for the span (0.55). **Arpeggios:** the voicing's notes in turn, one per 8th or 16th, 0.7 on a beat and 0.55 off it; up and down does not repeat the top or bottom note (0 1 2 1; a 4-note voicing has a 6-note cycle, cut by the span). **Broken (soul):** the chord root just below the voicing's lowest note on 1 and 3 (0.75, held a half bar), the voicing on the "and" of each (0.6); the shipped voicings start on a 3rd, so this root is a new pitch below them. Empty `hits` mutes the part in every style, so the comping mute in `state/groove.ts` (`hits: []`) holds. **For P7-T10:** the player builds each bar half a bar ahead and the next bar sends this bar's offs, so changing the style or the mute while playing would leave a pad or broken chord hanging until Stop; release the chords part on such a change (today only key, tempo and loop change live).

### P7-T10: Jam plays your chart [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept: **Broken (soul)** is the default style._
**Depends on:** P7-T9, P7-T5 (both touch the groove panel), P5-T5, P5-T6. **Model:** Opus.

Jam gets a source: a built-in groove, or **your chart**. Typing chords (symbols, or numerals in a chosen key), a tempo and a style (P7-T9) makes the chart play by itself. Drums and bass come from a chosen groove's patterns and follow the chart, or are off so only the chords play. Jam's highlighting, soloing and comping read the chart as they read a groove, through `chartOf` (`src/grooves/chart.ts`), as P5-T6's jam over a song does. This takes the backlog's "chord-chart-only song".
- **Chord buttons:** the key's chords (diatonic, plus secondary dominants once P8-T3 lands) as buttons that add a bar to the chart, as well as typing (from the oolimo spike, 2026-12-07).
- **Storage:** the chart text, key, tempo and style are kept in settings, with no Dexie change. A library of saved charts is out of scope.
- **Automated:** typing a chart plays its chords in the chosen style, through the offline render. Bars, changes and highlighting follow the chart (Playwright, simulated source). Drums and bass go on and off.
- **Manual:** one taste step from the stand. Look at the new source and field, then hear the four styles over one chart and pick the default.

**Built:**
- **The chart is a groove:** `chartGroove` (`grooves/chart.ts`, pure) turns `chartOf`'s timeline into a `Groove` with the id `CHART_ID`. The keys, the chord readout, Comp, exercises and takes read it through `grooveOf` as they read any groove, so nothing downstream changed.
  - **Backing:** the chosen groove's drums, bass, swing and chord voicing (its bass degrees follow the chart). With the backing off, there are no drums and no bass notes, and only the chords play in the style.
  - **Its own tempo range:** 60–140 BPM, since a chart has no groove tempo to take ±30% of.
- **Reading:** the chart is read in its own key, never transposed after. A typed Fm7 stays Fm7 when the key changes, and numerals move with it, as in P5-T5's Song chart.
  - The Key menu offers all 24 keys under the chart, and the tonic chosen there is the chart's.
  - A chart that doesn't read can't play (Play is disabled), and the keys show its key's I chord.
- **Live changes:** the key and tempo change live, as for a groove.
  - A style, backing or mode change restarts from the count-in. This is P7-T9's rule: the bar already scheduled holds the old style's notes, whose offs a bar of the new one wouldn't send.
  - Typing in the chart while it plays stops it, since restarting on every key typed would be worse.
  - Every edit is locked while a take, a replay, a comp run or a lick pass runs, as the Groove menu is.
- **UI:**
  - **Source:** "Your chart" is the last entry under Groove, and choosing it in Jam opens the editor.
  - **The Chart panel:** Jam's fourth panel (Takes · Licks · Chart · Mix) holds the two-row field, its one line, the chord buttons, then Style (P7-T9's seven ids) and "Drums and bass" (a groove, or "Off: the chords alone"). The line gives the first bar that doesn't read and why, or how many bars in which key.
  - **Chord buttons:** two rows, the key's diatonic 7ths, then its secondary dominants (P8-T3's list). Each adds a bar of one chord, written as the symbol the field would take (`tokenOf`, a unit test over all 24 keys reads every one back).
  - **Shared lists:** the numeral lists moved from `practice/library.ts` to `music/harmony.ts` (`KEY_SEVENTHS`, `SECONDARY_DOMINANTS`), so Jam doesn't load the drill library.
  - **Default chart:** | Dm7 | G7 | Cmaj7 | A7 | in C major at 96 BPM over the soul groove, so Play works at once.
- **Storage:**
  - The text, key, mode, tempo, style and backing are a `jamChart` setting, with each field validated and the text capped at 4000 characters. No Dexie change.
  - **Takes:** a take over the chart keeps `chart: {text, mode}`, which `parseTake` validates (no `TAKE_FORMAT` change). Its chords are read from that, and it replays only while the chart's text is the same, as a song take needs its song.
- **Default style:** Broken (soul), until the taste step picks one (a `shortcut:`).
- **Review fixes:**
  - **Learn:** its "This groove" row is built from the chart too. It now leaves off chords the library doesn't hold (C6, G13, add9, a slash chord), because opening one threw and blanked the app. The row also spells an off-key flat or raised degree with its own accidental (♭III7 in C is E♭7, not D♯7). Learn's groove menu offers Your chart, and its Comp link never keeps the chart (the run's key would re-key it).
  - **Lines:** "then again from the top" shows only with Loop on. Play's tip tells an empty chart from a bad bar. A chart take's "Save as a lick" says it can't yet (a `shortcut:`: a lick is cut on the groove's swing).
  - **Limits:** the field stops at the 4000 characters the setting keeps, and a chart's tempo ramp starts no lower than 60.
- **Dismissed:** a chart picked in the first seconds of a slow settings load keeps the default chart's tempo; that window is too small to guard.
- **Automated:**
  - Unit tests: `chart.test.ts` (the groove over a backing and without one), `chartEdit.test.ts` (the buttons over 24 keys, adding a bar), `take.test.ts` (a chart take's chords and its storage round trip), `settings.test.ts` (the setting's parse), `library.test.ts` (Learn's row over a chart's unusual chords).
  - `jam-chart.spec.ts`:
    - a bad bar named and Play disabled;
    - a button adding a bar;
    - the keys and the readout following the chart while it plays;
    - the chart kept over a reload;
    - a style and backing change while a pad plays, which restarts and leaves at most an arpeggio's note or two held (it fails with the restart removed);
    - offline renders: the root alone on 1 in Broken and the 3rd first in an arpeggio, bar by bar, with the drums and bass heard with the backing on and silent with it off;
    - a take over the chart scored against it (simulated notes), and its Replay disabled once the chart changes;
    - the panel fitting at both sizes.
- **Manual:** [`P7-T10.md`](../manual-tests/P7-T10.md), one taste step.

### P7-T8: Design round (phase end) [done 2026-12-08]
**Depends on:** P7-T2, P7-T3, P7-T5, P7-T7, P7-T10. **Model:** Opus.

One Impeccable audit of the phase's screens (Today and its blocks, the groove panel's kits, the sound drawer, Jam's chart source), after `/impeccable doctor`. Check every new learner-facing line against the Instructional-design checklist. At most three fix tasks, written in the report for the Main Agent to add; everything else goes to `docs/backlog.md`.

**Built:** The audit is [`design/audit-2026-12-08-p7.md`](../design/audit-2026-12-08-p7.md), with its cited shots. It scored 15/20 (Good): on-theme, no red, no notation, nothing new under 14px, muted text at 7.3:1 or better, every state shot fits, and no new detector finding.
- **Three fix tasks** were given to the Main Agent. Each breaks whatever the pending taste rounds pick:
  - Jam's top line says "Press Play" while Play is disabled for a chart that doesn't read (rule 3).
  - An unscored block (Comp on the groove's chords, a free jam, Match, the lab) ends in its mode with nothing offering the next block, against P7-T2's brief.
  - Jam's chord row says "Secondary dominants" where Learn says "Their own V7s" (rule 1).
- **Four smaller findings** went to `docs/backlog.md`.
- **Left to taste rounds:** Kit set (P7-T5), Sound set (P7-T6), Lead feel (P7-T7), the chart's default style (P7-T10), and Today's flow, whys and length (P7-T2).
- **Doctor:** the design sidecar is stale (`/impeccable document` refreshes it), and DESIGN.md is 73 KB (compacting it needs the user's consent). Neither was run.
- **Not covered:** the lick, Match and lab blocks, the chart while it plays, and Firefox. The detector ran on source.

### P7-T11: Jam's top line names what blocks Play (P7-T8 fix 1) [done 2026-12-08]
**Depends on:** P7-T10. **Model:** Sonnet.

With Your chart chosen and a bar that doesn't read (or an empty field), Play is disabled, yet Jam's top line still says "Press Play, then solo in …" (rule 3). While Play is disabled for the chart, the top line names the blocker instead: the chart panel's own reason ("Fix bar 2 to play."), or "Type a chord to play." for an empty chart. Fold in dimming the disabled Play's yellow if the backlog entry covers it.
- **Automated:** in Jam's chart spec, `| Hm7 |` makes the top line name bar 1 and not say "Press Play"; an empty field says to type a chord; a good chart brings "Press Play" back.
- **Manual:** none.

**Built:**
- **The blocker:** `chartBlocker()` (`state/groove.ts`) gives why Your chart can't play: "Fix bar N to play." for the first bar that doesn't read, "Type a chord to play." for an empty field, or null.
- **Where it shows:** Jam's (and Comp's) top line says it in place of "Press Play", and before an exercise's "Press Record", but after "Start audio", so the steps still come one at a time. Play's tip says the same.
- **Play's yellow:** Play loses its yellow while blocked, since fixing the chart is the step. This settles the backlog's "A disabled Play keeps its yellow".
- **Automated:** `jamLine.test.ts` covers the order. `jam-chart.spec.ts` covers bar 2 and then `| Hm7 |` naming their bar, an empty field asking for a chord, Play not yellow, and a good chart bringing "Press Play" and the yellow back.

### P7-T12: an unscored Today block's end offers the next block (P7-T8 fix 2) [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P7-T2. **Model:** Opus.

P7-T2's brief says each block's end offers the next block as its one action. Recorded blocks do; unscored ones don't. Once a Comp block on the groove's own chords, a free Jam block, Match a sound or the Sound lab counts, the mode stays put with nothing saying the day goes on (only `DrillPanel` reads `useTodayStore`). Once an unscored block counts, the mode's line (or the top bar) offers "Next: <block>" as its one yellow action, which returns to Today's next step, and says it's part of today ("Block 2 of 4"). This overrules P7-T2's "stay in the mode" (decisions log, 2026-12-08). Verify each mode from source and the running app before fixing.
- **Automated:** a 60-minute day skipped to its Comp block: play the groove, stop it, see "Next: …", press it, land on the next block in Today. One case per other unscored mode that the fix reaches.
- **Manual:** one must-pass step only if the flow changes visibly; otherwise none.

**Built:** Once an unscored block counts, the mode's top line becomes the day's note (`src/ui/DayNote.tsx`): "Block 3 of 4 done", then a yellow "Next: <block>" carrying Enter.
- **Where it reaches:** Comp on a groove's own chords (an Apply block) and the free Jam. Match a sound and the Sound lab are Free play, which is always the day's last block (pinned in `today.test.ts`) and ends by leaving, so there is no moment in the mode to offer anything. The free Jam is last too, so in Jam the note says "Block 4 of 4 done: that’s today." and Play stays the step; Comp says the same when it is a 15- or 30-minute day's last block.
- **Next opens the block itself** (`today.run`), as the session's end does, not Today's screen first: one press, one meaning for "Next: <block>". The Main Agent can overrule this.
- **When it shows:** only in the mode the block counted in, while the groove is stopped, nothing records or replays, and sound is on (`today.says`). It is cleared by leaving the view, the next block, a new day and Skip. Otherwise the mode's own line, untouched (`jamLine.ts` isn't edited, since P7-T11 rewords it).
- **One yellow:** while Next shows, Play loses its yellow and its Enter, Enter takes Next, and a Play just pressed to stop gives up its focus so Enter doesn't restart the groove. The Licks panel's yellow isn't demoted: Jam never offers a Next (above).
- **Fit:** the longest reachable title, "Play two, rest two: Bb minor pentatonic", ellipsises inside the button, keeping the place and the Enter key in the 451px line at 1280.
- **Manual:** one taste step, not a must-pass. Playwright checks that the flow works, so only the look from the stand is left.
- **Tests:** `tests/e2e/today.spec.ts`. A 60-minute day skipped to Comp: play and stop, see the note and one yellow, measure the longest title, take Enter after pressing Play. Then the free Jam ends the day in its mode, and leaving brings Jam's own line back.

### P7-T13: Jam's chord row uses Learn's term (P7-T8 fix 3) [done 2026-12-08]
**Depends on:** P7-T10, P7-T11 (both edit `src/ui/JamChart.tsx`). **Model:** Sonnet.

Jam's Chart panel labels its second button row "Secondary dominants"; Learn's row for the same chords (P8-T3) is "Their own V7s" (rule 1). Rename the row "Their own V7s" and reword the ? tip's last sentence to match ("…then their own V7s, each the V7 of a chord in the key").
- **Automated:** update the spec's label locators, if any.
- **Manual:** none.

**Built:** the Chart panel's second row reads "Their own V7s", and its ? tip ends "…then their own V7s, each the V7 of a chord in the key." The buttons' own names ("Add a bar of A7, VI7") don't use the term, so no locator changed. `jam-chart.spec.ts` now checks the row's name. P7-T10's taste script names the row the same way.

---

## Open questions
- ~~What does "lacks coherence" mean?~~ (the user, 2026-12-05): different worlds, thin or cheap, not funk or soul enough, weak piano and keys variety, and drum kits that don't make a coherent song. In P7-T4's brief.

## Done when
On any day the user picks the minutes, presses one button and gets drills, then solo, comping or a lick with today's material; and every sound and kit sounds like it belongs on the same electro-funk or soul record.

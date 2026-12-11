# Phase 10: Cool Jazz, Voicings and Grooves

**Status:** see `PLAN.md`. **Depends on:** Phase 3 (comping and its scoring), Phase 7 (kits, chord styles, the chart in Jam), Phase 8 (voicings in Learn, secondary dominants). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the Instructional-design checklist).

## Goal

The user (2026-12-08) wants a cool-jazz feel next to funk and soul: soft, melodic, laid back, 1950s West Coast. The first version covers two things they picked: **jazz voicings** to learn and comp, and **grooves to jam on** over ii–V–I changes. A lead sound and licks in the style are out for now.

Nothing is named after a real musician. Every groove, progression voicing and pattern is original.

## In scope
- Jazz chord qualities (6/9, m6, maj7♯11, m11, 7♭9, 7alt) and two voicing families: shells (root, 3rd, 7th) and rootless A/B voicings.
- Swung 8ths, a walking bass and a two-feel bass that follow the changes.
- Backing sounds for the style: brushes, a round upright-like bass, soft comping keys.
- Three cool-jazz grooves and a jazz comping style.
- Learn and Comp items for the voicings over ii–V–I.
- Jam's highlighting follows each chord's scale when the changes move every bar.
- The phase's design round.

## Out of scope
- A trumpet-like lead sound and licks in the style (the user, 2026-12-08: not in the first version).
- Notation; tunes or transcriptions of real recordings; anything named after a real musician.
- Reharmonisation, tritone substitution drills and fast bebop tempos.

---

## Tasks

**Order** (planned 2026-12-08): P10-T1 and P10-T2 are pure and check-free, so they build first and in parallel. P10-T3 (sounds) runs alongside them. P10-T4 needs all three. P10-T5 and P10-T6 follow P10-T4 and can run in parallel (Learn and Comp vs. Jam). P10-T7 last. Every learner-facing line follows the Instructional-design checklist.

### P10-T1: Jazz chords and their voicings (pure) [done 2026-12-08]
**Depends on:** P8-T1. **Model:** Opus.

The harmony model reads and spells the jazz qualities as symbols and numerals: `6/9`, `m6`, `maj7#11`, `m11`, `7b9`, `7alt` (with `CHORD_SCALE` entries: lydian for maj7♯11, phrygian dominant or half-whole for 7♭9, altered for 7alt). `music/voicing.ts` gains two voicing kinds beside close position:
- **Shells:** root and 3rd and 7th, or root and 7th and 3rd, in the left hand's register.
- **Rootless A and B:** 3-5-7-9 and 7-9-3-5 (with the 6th for 6/9 chords), voice-led around a loop so a ii–V–I alternates A and B.
- **Automated:** unit tests: each quality's tones and spelling in two keys; shells and A/B voicings for ii–V–I in all 12 keys stay in register and move by the fewest semitones; `voiceLead`'s close-position output is unchanged.
- **Manual:** none.

**Built:**
- **Quality names:** tonal reads every jazz quality but names three its own way. `qualityOf` (`music/harmony.ts`) renames them as charts write them: `6add9` → `6/9`, `maj#4` → `maj7#11`, `7#5#9` → `7alt`. So `chordOf`, `chordSymbol` ("C6/9", "Fmaj7♯11", "G7alt"), the chart reader and the held-notes name (`recognize.ts`) all say the same. `m6`, `m11` and `7b9` were tonal's names already.
- **Numerals:** a chart reads `C6/9`, `Dm6`, `Fmaj7#11`, `Dm11`, `G7b9` and `G7alt` as `I6/9`, `ii6`, `IVmaj7#11`, `ii11`, `V7b9` and `V7alt`. A typed `6/9` is never a slash chord: a bass is a note name or a degree from 1 to 7. `numeralText` now writes every b and ♯ as its sign (V7b9 → V7♭9), not only a leading one and a bass. That changes a P8 test's expectation, and no numeral has a b that isn't a flat.
- **Chord scales:** 6/9 major, maj7♯11 lydian, 7♭9 phrygian dominant, 7alt altered. Half-whole has eight notes, so its degree 3 isn't the third. The `shortcut:` note says a bass pattern's degrees 3 and 5 over 7alt land on the ♯9 and ♭5, for the walking-bass task to map.
- **Voicings** (`music/voicing.ts`): `shells` and `rootless` share `voiceLead`'s loop (`leadAround`): the first chord nearest the register's middle, each next the fewest semitones away, around the loop.
  - **Shells** are root-3rd-7th or root-7th-3rd in `SHELL`, E2 to E4.
  - **Rootless** voicings are A (3-5-7-9) or B (7-9-3-5) in `ROOTLESS`, D3 to C5.
  - **Filling gaps:** a 6th stands in for a missing 7th, and a triad takes the major 6th (C as C6, B° as B°7). A missing 9th is the ♮9, so m7♭5 and °7 avoid a ♭9 on the root.
  - **Result:** all four ii–V–I loops tested alternate A and B in all 12 keys with no rule forcing it, because the 7th falls to the next 3rd.
- **Tests:**
  - Six qualities' tones in C and E♭, their symbols and numerals, and the chart reading them.
  - Shells and rootless voicings for four ii–V–I loops (major, with 6/9 and 7alt, with m11 and 7♭9, and minor) in all 12 keys, each move checked against every other voicing of the next chord.
  - The ♭9, the altered tones and the ø7's ♮9.
  - A checksum of `voiceLead` over eight fixed loops, in two registers and every key, matching its value before the change.
- **Review fixes:**
  - Comp's bass suggestion read 6/9's "9" as a slash bass; it now reads only a note name.
  - Diminished chords and 7♯11 no longer need a chord scale to be voiced.
  - The held-notes name now matches the chart's.

### P10-T2: Swung 8ths, walking bass and two-feel (pure) [done 2026-12-08]
**Depends on:** P7-T9. **Model:** Opus.

- **Swung 8ths:** a groove's swing can apply to 8ths (a triplet feel at 1), not only 16ths. `stepTick` keeps today's 16th swing unchanged for every shipped groove.
- **Walking bass:** four quarter notes a bar from the chord's tones and scale, with the root (or 3rd) on beat 1, and beat 4 a chromatic or scale approach into the next chord's root. Deterministic: the same chart and seed give the same line, so takes replay. Range stays within the bass register.
- **Two-feel:** half notes, root then 5th (or an approach on beat 3), for ballads.
- **Automated:** unit tests over ii–V–I and the turnaround in several keys: beat 1 is a chord tone, beat 4 resolves by a half or whole step to the next root, the line stays in range, the same seed gives the same line; an offline render shows the 8ths land on the triplet grid.
- **Manual:** none.

**Built:**
- **Swung 8ths:** `Groove.swingUnit` (8, or 16 when unset) and `stepTick(step, swing, unit = 16)`. With 8 the "and" of each beat moves from halfway to two thirds through it (the last triplet at swing 1), and the 16ths between sit halfway through the 8ths they split. A test holds the default to the old formula over 64 steps and five swings, so every shipped groove plays as before. `rhythmPattern` and `countName` take the unit too. **For P10-T4:** their callers (`state/groove.ts`, `practice/comprun.ts`), `analysis/phrase.ts` and `practice/licks.ts` still lay 16th swing (a `shortcut` on `swingUnit` says so); pass the unit there before a jazz groove is comped, read or played licks over.
- **Lines from the changes:** `bass.line` (`'walk'` or `'two'`) and `bass.seed` play `src/grooves/walk.ts`'s line in place of the pattern; empty `notes` still mutes the part (you play bass), so a jazz groove keeps a pattern there. The line is a pure function of the groove, the bar and the seed, because the player builds one bar at a time: it falls into segments split at bar lines and chord changes, each opening on an anchor fixed by rule (a new chord's root, or its slash bass, at or above the register; at a bar line inside a chord, its root or, three times in ten, its 3rd), so the beat before a segment can step into it without seeing its bar. A 32-bit hash of seed, beat and draw stands in for a random generator, so the line changes from pass to pass but the same chart and seed replay it.
- **Walking:** the anchor, then middle notes up or down the chord's scale or its chord tones (the way whose last note ends a 2nd to a 3rd from the next anchor, picked among the near-best by the seed), then a half or whole step into the next anchor, the whole step only on the chord's scale, from the side the line comes from and never repeating the note before it. A two-beat chord is anchor then approach. A chord with no chord scale (P10-T1's new qualities until they get one) walks on its tones and chromatic steps; one too thin for two notes (a power chord) walks up chromatically (review).
- **Two-feel:** half notes, the anchor then the 5th (by interval, so ♭5 and ♯5 count) nearest the next anchor, or into a new chord an approach half the time, and always where the 5th is the next root, so V7 to ii7 never strikes D twice (review).
- **Range:** every note stays from two semitones under the register (an approach into its lowest root) to 19 above (`LINE_BELOW`, `LINE_ABOVE`).
- **Automated:** `walk.test.ts` walks ii–V–I (one and two bars each), the turnaround (two beats each), minor iiø7–V7–i7, a slash chord, and P10-T1's 6/9, maj7♯11, 11, 7alt and 7♭9 in five keys and three seeds over 16 bars, checking beat 1 a chord tone, a new chord on its root or bass, the step into each change and each bar line, the range, the same line for a seed and a bar built alone; and two-feel's half notes. `schedule.test.ts` checks the line swung on 8ths, its on/off pairing over loops and the mute. `groove.spec.ts` renders a rim on swung 8ths offline at 120 BPM in Chromium and Firefox: the "and" lands two thirds through each beat (16th swing leaves it halfway). The render's first beat has no hit, so it measures from beat 2. The dev render takes a groove patch (`with`) and onset windows for it.

### P10-T3: Brushes, upright bass and comping keys (taste round) [done 2026-12-10]
_Manual check results (2026-12-10, deployed page, Chrome, YPT-380): taste: **Club** for both the EP and the grand; Hush and Studio go (side job). The user: the sounds need to be a bit cleaner, and the brushes are too harsh (follow-up, after the sound research)._
**Depends on:** P7-T5, P7-T6. **Model:** Opus.

Synthesized like P7-T5's kits, levelled to `TARGET` at the -9 dB master. A **brushes kit** (a swirled snare on 2 and 4, taps, a feathered kick, a soft ride), a round **upright-like bass** (a short pluck that fades, no buzz), and soft **comping keys** (a mellow electric piano and the grand, voiced low). Three candidate sets for the taste round, selectable in the drawer; the pick becomes the default and the others go in the same task, as with P7-T6.
- **Automated:** the sound audit holds every new voice to `TARGET`; renders don't clip; one kit at a time.
- **Manual:** one taste step: hear the three sets over a ii–V–I and pick.

**Built:** Manual check: [`docs/manual-tests/P10-T3.md`](../manual-tests/P10-T3.md).
- **New sounds, backing only:** Upright Bass (`upright-bass`, mostly a sine with a little saw through a closed filter; its quick filter sweep is the pluck and the note fades over about a second, no glide), Mellow EP (`mellow-ep`, tines like Warm Tines with a slower tremolo and a lower tone) and Comping Grand (`comp-grand`, the grand's samples on their soft layer at every velocity: the grand "voiced low").
  - They aren't in the sound picker: the phase calls them backing sounds, and the picker would need sleeves, stickers that pass the palette guards and drawer room. Their ids are outside `PresetId` (the picker's, the settings' and the stickers' key), which is unchanged.
  - The ear prompts' `grand-piano` isn't touched: its check passed, and a jazz set never voices it.
- **The brushes kit:** a fourth kit, **Brushes** (`KITS`), so any groove can pick it under Drums. Its voices keep the funk kits' names: the snare is the slap with a swish, the clap a swirl that swells in (`Noise.attack`, new), the hat a tap, the open hat a soft ride (`MetalSynth`), the rim a cross-stick. A `shortcut:` says to add ride and swirl voices if a groove needs both a ride and an open hat.
  - Its spec comes from the jazz set playing (`kitSpec` in `drums.ts`), not from P7-T5's kit sets, so neither taste round touches the other's. The player's kit key is `<jazz set> brushes`, so a switch builds the new kit.
  - A replaced kit (any switch, the Drums select's too) now rings out and plays the hits already handed to it, then is freed 1.5 s later; before, it was cut off mid-ride. Only the new kit takes hits.
- **Groove parts follow the groove:** `Groove.parts` (`funk`, `jazz-ep` or `jazz-grand`) names the sounds of its bass and chords (`GROOVE_PARTS`); unset is funk, so every shipped groove is unchanged. P10-T4's grooves set it.
  - The engine builds each part's sound once, when a groove first plays it. Each sounding note remembers the instrument that started it, so a groove change mid-note ends it there.
  - `GROOVE_PART_DB` is now per sound: the jazz parts sit beside the brushes as the funk parts sit beside their kits.
  - A set switch rebuilds a sampled sound only when its voicing changed: the ear prompts' piano never, the comping grand on a jazz set switch that changes it. A rebuilt grand drops its chords while it loads (a `shortcut:`; the manual script says so). The old sounds are freed after 3 s, past the grand's room tail.
- **The audition backing:** P10-T4's grooves don't exist yet, so `src/grooves/jazzAudition.ts` holds one plain two-feel pattern: ride on the beats, the swirl from 1 and 3 into the slap on 2 and 4, a feathered kick, root–5th half notes, two sparse chords a bar, low.
  - Two entries, **Jazz sounds: EP (audition)** and **Jazz sounds: grand (audition)**, so both keys are heard. They're not in `GROOVES` (the picker, Learn), only in Jam's chart's **Drums and bass**, whose default chart is a ii–V–I and a turnaround.
  - A `shortcut:` says P10-T4 replaces them; a chart saved with one falls back to the default backing once they go (the settings read backings against `BACKINGS`).
- **Taste round:** **Jazz set** in the sound drawer, under Sound set: **Hush** (darker and dry: less string, a slower tremolo, the grand dry), **Club** (the default: the sounds as written, a small room on the brushes) and **Studio** (brighter: more string, more bell, the grand's hard layer when dug in, white-noise brushes). Stored in localStorage (`keyflow-jazz-set`), as the sound set. Club ships if the step expires.
- **Levels:** every set's three sounds meet `TARGET` (loudness, presence, attack, release, above every groove, no pumping) and the brushes sit within `kitUnderKick`.
  - The audition's drums hold `TARGET.drums.at` −34.6 dB in all three sets, near the funk grooves' (−31.5 to −34.6), so its mix (about −27 dB) sits where theirs do. Every other sound holds its `above` window over it, with no preset re-levelled.
  - The feathered kick is quiet, so `kitUnderKick` hardly limits the brushes; the groove's drums level and the other sounds' windows are the real check.
- **Audit:** the grooves' loop includes the audition backings. `sound-audit.spec` holds Hush and Studio to the jazz sounds', brushes' and audition's targets in their own tests, as it holds P7-T5's kit sets; they go with the sets not picked.
- **e2e:** `jam-chart.spec` plays the grand audition, switches Jazz set while it plays (the kit changes, the grand's chords sound again: `groove.heldCount('chords')`), stops with nothing held and finds the set after a reload.

### P10-T4: Three cool-jazz grooves and a jazz comp style [done 2026-12-10]
_Manual check results (2026-12-10, deployed page, Chrome, YPT-380): taste: the grooves are really good, kept as built. The user: the sound choice and how the parts sit together still isn’t coherent, so a research pass on the sounds and mastering professionals use runs next._
**Depends on:** P10-T1, P10-T2, P10-T3. **Model:** Opus.

Original grooves, each with its key, tempo and solo scale:
- **Brushes ballad,** about 66 BPM, two-feel: a I–vi–ii–V turnaround with a maj7♯11 colour on I.
- **Medium swing,** about 132 BPM, walking bass: ii–V–I in major, two bars each.
- **Minor swing,** about 116 BPM, walking bass: iiø7–V7♭9–i7.

A **jazz comp style** joins `CHORD_STYLES`: short, sparse chords on and before beats (a dotted-quarter-and-eighth figure and anticipations of the next bar), playing P10-T1's rootless voicings. "Your chart" in Jam (P7-T10) offers the new style and backing.
- **Automated:** each groove renders; the bass and chords stay chord tones under every chord (as `library.test.ts` checks today); the comp style's hits land on the swung grid.
- **Manual:** one taste step: play over each groove from the stand and say if the feel sits.

**Built:** three grooves in `library.ts`, after the funk and soul ones, all on swung 8ths (`swingUnit: 8`), the brushes kit and the jazz comp; P10-T4.md queues the feel.
- **The grooves:** **Brushes ballad**, F major, 66 BPM, swing 0.6, two-feel: | Fmaj7♯11 | Dm7 | Gm7 | C7 | on the grand. **Medium swing**, B♭ major, 132 BPM, swing 0.8, walking: | Cm7 | Cm7 | F7 | F7 | B♭maj7 | B♭maj7 | on the EP, solo scale major (major pentatonic offered; Mixolydian isn't, so the jam test's scale-per-groove rule holds). **Minor walk**, C minor, 116 BPM, swing 0.7, walking: | Dø7 | G7♭9 | Cm7 | Cm7 | on the grand, minor pentatonic (Dorian and minor blues offered). Each plays the brushes kit: a slap on 2 and 4 under a soft ride and kick, a swirl from 1 and 3 (Minor walk's from 3 alone), and on the swings a ride "ding, ding-a" with a hat tap on 2 and 4. Medium swing's swirl is there for the audit's tilt too: without it the EP and walking bass left the mix 19 dB darker at 4 kHz than at 125 Hz, over the 18 dB limit. Each has a bass pattern for when the line is off (root on 1, 5th on 3). The audit holds their drums at the level measured (−38.1, −35.1, −36.0 dB: the ballad's soft brushes 3.5 dB under the audition backing's −34.6, the swings 0.5 and 1.5), and `groove.spec` renders them clear of the clip with no dropouts.
- **"Minor walk", not "Minor swing":** the brief's name is a well-known tune's title, and presets aren't named after real songs.
- **The jazz comp** (`jazzHits`, wired in `barEvents`): a bar that opens on a new chord strikes it on 1 for a dotted quarter, then the "and" of 2 for an 8th; a held chord goes on with the "and" of 2 and beat 4. When the chord changes at the next bar line and has held half a bar or more, the "and" of 4 strikes the next chord (`StyleHit.next`), and that bar then skips its 1 (not the song's first bar, which had no bar before it). A chord starting mid-bar is struck once, on the 8th at or after its change (a chart's three-chord bar changes between 8ths); a one-chord chart strikes its first 1. It plays P10-T1's rootless A/B voicings, voice-led around the loop from the chords' register (cached per progression; `rootless` throws on a chord with no 3rd, so a chart with a sus chord falls back to the backing's own voicing, a `shortcut`). Every 32-bar chart's bar is built in about 0.3 ms.
- **"Chord tones", read as:** the library test holds every chord note to the chord's tones or its 9th or 6th, against the chord at its tick, or, on a bar's last 8th, the next bar's chord. The bass rule for a walking or two-feel line stays P10-T2's: its downbeat is a chord tone.
- **Licks stay on 16th swing:** `fitsAt` finds no lick over a swing-8 groove and `cantCut` says a take over one can't be saved as a lick yet (both `shortcut`s); the licks and phrase tests skip those grooves. The comp run's count names (`runResult`) and the shown rhythm (`shownRhythm`) now read the groove's swing unit.
- **`candidates` in `voicing.ts`** sorts the pitch classes and starts from the root, so the 5-note maj7♯11 packs close (B E F♯ G for Cmaj7♯11; listed in tonal's order it leapt 9 semitones round Brushes ballad's loop). This also changes any chord tonal lists past an octave: Cadd9 is now D E G C, Dm11 C E F G A and G13 B D E F A. No shipped item uses them; a test pins them. The P10-T1 checksum's fixed loops are unchanged.
- **P10-T3's audition backings are gone** (`jazzAudition.ts`): the chart's backings, the audit and the renders read `GROOVES`, so the chart offers the three new grooves, and a chart saved over an audition backing gets the default backing (a `settings.test` case). P10-T3's script and its `jam-chart.spec` case use Medium swing and Brushes ballad instead; the jazz-set audit holds the new grooves' misses as it held the audition's.
- **Kept:** the chart's default style (P7-T10's taste is pending). A session test's `chord:C:dim` item became `chord:C:aug`, since a groove now holds a C diminished triad (Minor walk's iiø7 played in B♭ minor is Cø7).
- **Tests:** `styles.test` (the figure, the anticipation, short spans, every hit on an 8th inside its span), `schedule.test` (the swung grid with late off-beats, each change struck once, a bar the same whatever was built before it, a one-chord and a three-chord bar, a sus chart), `library.test` (the chord-tone rule above), `comprun.test` (a swung "and" of 2 named so), `voicing.test` (the extended chords), and `jam-chart.spec` (the chart in Jazz comp over Medium swing on the brushes, stopping with nothing held). `sound-audit.spec` renders the new grooves with the rest.

### P10-T5: Learn and comp the jazz voicings [done 2026-12-10]
_Manual check results (2026-12-10, deployed page, Chrome, YPT-380): passes: the user really likes it, kept as built._
**Depends on:** P10-T1, P10-T4, P8-T4. **Model:** Opus.

Learn units and Comp items for shells and rootless A/B voicings over ii–V–I in major and minor, in the keys the learner already knows first. Comp scores them with `scoreComping`, accepting either A or B shape where both are right. Progress rows and the curriculum place them after Phase 8's slash voicings. Wording follows the checklist: degrees and chord symbols, no notation.
- **Automated:** the simulated source plays each voicing and is graded right; a close-position voicing where a shell is asked is graded as the wrong shape with one suggestion; Learn's marks show the degrees (3, 7, 9, 13).
- **Manual:** one taste step: the new Learn panel from the stand.

**Built:** shells and rootless A and B as drill variants, five curriculum units in a `jazz` track and stage (agreed with the Main Agent), four shaped Comp progressions, and a Jazz shapes set in Learn's voicings compare; P10-T5.md queues the panel.
- **Items:** `chord:<root>:<quality>:shell` (m7, 7, maj7, m7b5: the root lowest, then the 3rd and 7th, no 5th), `:rootA` and `:rootB` (m9, 9, maj9, m7b5, 7b9: exactly the 3rd, 5th, 7th and 9th, the 3rd or the 7th lowest; a ø7 takes the ♮9). `ChordMode`'s `rootless` gains an optional `lowest` (an index into the root-first tones), so a drill checks the bottom note. `7b9` joins the drill qualities ("Dominant 7th ♭9"), with its rule pair and sound words in `why.ts`. Each prompt says the shape in degrees ("Rootless B: the 7th at the bottom, then the 9th, 3rd and 5th. Leave the root to the bass.").
- **Curriculum:** a `jazz` track and stage after `progressions`, so no progression waits on them. Five units, each key's ii, V and I together in the progressions' key order, listed after the four shaped Comp runs so a run opens as soon as its shapes are half known, ahead of the next shapes (review: listed first, all 168 jazz items opened before the shell run): shells (after the three guide-tone units and P8-T4's slash voicings), half-diminished shells, rootless from A (ii A, V B, I A: each 7th falls to the next 3rd), from B, and the minor ii–V–i rootless. A key's minor i is another key's ii, so the minor units add only the ø7 and the V7♭9. Progress shows them as a fifth track, **Jazz shapes**: 14 rows would have shrunk the Voicings heatmap to 16px cells. The five track chips are slimmer (30px, 4px apart) so they still sit beside five 30px rows; the Jazz shapes track's own 14 rows fit at 23px cells.
- **Comp:** four progressions carry `voicing: 'shell' | 'rootless'` (ii–V–I and minor ii–V–i, each in shells and rootless). `runSpans` gives each span a `SpanShape`. `scoreComping` checks the shape as its own flag (`shapeOk`), kept out of which span a hit belongs to, so a wrong shape is `chord.ok` false with nothing missing. A rootless span takes A or B on any chord. A shell with two hands is the 3rd and 7th over the left hand's root. `shapeNeeds` replaces `requiredTones` because a ø7 shell has no ♭5. The one suggestion names the shape: "Play Dm7 in bar 1 as a shell: D at the bottom, then F and C, nothing else." (true whether the extra was the 5th or another key, or the root wasn't lowest); rootless names both orders. The ghost plays the shape (`runVoicings`: P10-T1's `shells` and `rootless`), the two-hand ghost dropping the shell's root to the bass. At Chord tones only it shows the whole shape, since the 3rd and 7th alone are graded wrong, and it marks a ø7's ♮9 as 9.
- **The 13:** P10-T1's shapes are 3-5-7-9, so no shipped voicing has a 13th. A dominant's rootless shape (7, 9, 7♭9) is also graded right with its 13th in the 5th's place (3-13-7-9, 7-9-3-13), as jazz pianists voice it, and Learn names it and marks the 13. The drills, the played voicings and 7alt keep P10-T1's tones (agreed with the Main Agent, 2026-12-08).
- **Learn:** a **Jazz shapes** chip at the end of the Inversion row, while the voicings compare is open, switches it to the chord's shell, rootless A and rootless B (`shapesOf`). Three, so all are pinned. With seven chips at once, P8-T7's compare took two chip rows and Slots ran 25px past the view at 1280×720. A ø7 and a 7♭9 (now in Learn's groove row, since `7b9` is a drill quality) offer only the jazz set, the 7♭9's as G7's shell and its own ♭9 rootless shapes; a ø7's ♮9 is marked 9. Each shape is named as held and the keys mark its own degrees. Big name's words take Line's 1.25 line height so a shape's two lines fit. Learn's progression lists leave out the shaped runs, which repeat ii–V–I's chords, so Learn plays progressions close-voiced as before.
- **Tests:** `drills.test`, `comprun.test` (each shape graded right in both orders, a close Dm7 as the wrong shape with its one line, two hands, the minor ii–V–i, the 13th), `curriculum.test`, `library.test` (`shapesOf`, the 7♭9 set, the marks, the ø7's 9th, the 13th), `progressions.test`, `progress.test`. e2e: `drills.spec` plays each shape, `comp.spec` a shell run clean and with close chords and the rootless ghost at Chord tones only, `learn.spec` the jazz set named and marked (13 included) and fitting every layout at both sizes, and `practice.spec` and `progress.spec` the fifth track.

### P10-T6: Jam's scale follows the chord [done 2026-12-08]
**Depends on:** P10-T1, P10-T4. **Model:** Opus.

Today the scale tier comes from the groove's one `soloScale`. When the changes move every bar, the scale tier follows each chord's scale (dorian over ii, mixolydian over V, the key's major over I; locrian over iiø7 and phrygian dominant or altered over a minor key's V7), while the chord tones stay the strong tier. A groove or chart opts in; the funk and soul grooves keep their one scale. The bend's "Next scale tone" follows the same scale.
- **Automated:** under each chord of the three grooves, the scale tier is that chord's scale (unit and Playwright, simulated source); the shipped grooves' tiers are unchanged.
- **Manual:** one must-pass step on the real keyboard: playing over the medium swing, the highlighting changes with the chords on time, with no lag.

**Built:** the three jazz grooves opt in with `Groove.chordScales`; the funk and soul grooves keep their one scale (a unit test holds every one of their steps to it). P10-T6.md queues the timing.
- **Which scale** (`chordScale`, `music/harmony.ts`):
  - **In the key:** a chord whose notes are all in the key takes the key's own scale, major or natural minor. A major ii–V–I is then dorian, mixolydian and major as the brief asks, and a minor key's iiø7 is locrian. This also gives vi7 and iii7 the key's notes rather than dorian.
  - **Off the key:** the quality's scale: lydian over maj7♯11, phrygian dominant over 7♭9, altered over 7alt, mixolydian over a secondary dominant.
  - **A minor key's plain V or V7** takes phrygian dominant.
  - **A quality with no scale** (sus, aug) keeps the key's.
  - The rule from the quality alone would have put dorian under vi and a minor key's i7; the key's scale reads better there.
- **Where it applies:** `harmonyAt(groove, ticks)` with no scale given returns the chord's scale on an opted-in groove. Every caller that passes a scale (licks, Comp's runs, the roll) is unchanged.
  - **Jam's chart** follows over a jazz backing, by the spread, or in the Jazz comp style.
  - **The keys** (OnscreenPiano) and the dev probe read one `jamScale()`.
- **The Scale menu** has **Each chord's scale** first on an opted-in groove. Picking a groove turns it on; `setScale`, from the menu, a lick, a session or Today, turns it off, so a lick's bend still reaches the lick's scale.
- **The Jam line** says "Minor walk: solo in C minor, each chord's scale." The shorter wording keeps every line inside the top bar at 1280.
- **The bend's "Next scale tone":**
  - The player schedules each chord's scale on the transport at the sounding change (`scaleChanges`, `onScale`). The keys show it half a beat early, as before.
  - Each change is read when it fires, so picking a scale stops them at once.
  - A change that arrives under a bend held waits until the bend is back at 0, so a bent note never jumps.
  - Menu and key changes still re-bend at once, as on the funk grooves.
  - Instruments now re-bend only a voice whose pitch moves, and a scale change alone keeps a move in progress (`rampEnd`).
  - **shortcut:** a key change while playing sends the new key's scale at once, but the bars already scheduled still change to the old key's chords, as their notes do.
- **Takes** record `chordScales` (optional, parsed only as true), and their "in the scale" share counts each note against the chord's scale under it.
  - **shortcut:** the roll's rows and the Takes panel still show the groove's one scale, and a chart take rebuilt from its text counts against the picked scale.
- **Tests:**
  - `harmony.test`: in-key, off-key, the minor V and V7, and aug.
  - `groove.test`: each chord of the three grooves, a transposed groove, a picked scale, the funk and soul grooves unchanged, and `scaleChanges` at bar lines, changes and the loop's wrap.
  - `chart.test` (the backing and the style), `stats.test`, `take.test` and `jamLine.test`.
  - `highlight.spec`, on Minor walk in Chromium and Firefox:
    - the tiers of B♭ and B♮ and the bend's scale under G7♭9 and Cm7;
    - a pedal bend held into G7♭9 keeps C minor and takes phrygian dominant on release;
    - Minor pentatonic picked mid-play holds.
  - `topbar-line.spec` measures the new wording.

_Manual check results (2026-12-08, deployed page, Chrome and Firefox, YPT-380): step 1 passes._

### P10-T7: Design round (phase end) [done 2026-12-08]
**Depends on:** P10-T3 to P10-T6. **Model:** Opus.

One Impeccable audit of the phase's screens, at most three fix tasks, the rest to `docs/backlog.md`.

**Built:** The audit is [`design/audit-2026-12-08-p10.md`](../design/audit-2026-12-08-p10.md), with its cited shots. It scored 16/20 (Good): on-theme, no red, no notation, nothing under 14px, every state fits at both sizes (Chromium; Firefox at 1280×720), no new detector finding. The keys follow the chords on time on the jazz grooves.
- **Three fix tasks** were given to the Main Agent, all words that disagree with the keys:
  - A dominant's rootless A or B accepts and marks its 13th in the 5th's place, but the shape words and Learn's Slots name only the 5th.
  - Comp's "Chord tones only" line says the guide tones, while a shell or rootless run ghosts the whole shape.
  - "Each chord’s scale", the jazz grooves' default, is never explained: Scale has no "?" tip.
- **Four smaller findings** went to `docs/backlog.md`.
- **Not covered:** no separate-context critique, no touch or screen-reader pass, no real keyboard.

### P10-T8: A dominant's rootless shape names its 13th (P10-T7's fix task 1) [done 2026-12-08]
**Depends on:** P10-T5. **Model:** Opus.

- The rootless A and B words, on a dominant (9 and 7♭9), say in one clause that the 13th may take the 5th's place, and name the 13th once where the learner first meets it (`drills.ts`'s shape words, Learn).
- Learn's Slots lists what's held when the learner plays the 13th form.
- **Automated:** a unit test on the shape words for G9 and G7♭9 (rootless A and B); a Learn e2e check that holding B E F A shows E in the slot.
- **Manual:** none.

**Built:** Learn's dominant rootless shapes (9 and 7♭9, A and B) end their words with "On a dominant, the 13th (the 6th, an octave up) can take the 5th’s place." (`THIRTEENTH` in `library.ts`), and Slots lists the form held: G9 rootless A reads B E F A while the 13th form is held, B D F A otherwise.
- **The clause is in Learn only, not in `drills.ts`'s words** (the brief named both): the drills still grade only the 5th form (P10-T5), so the clause there would be untrue. Learn is where the 13 is marked and accepted, so it's where the learner first meets the term.
- **The 13th's name** is a major 6th above the drill-spelled root (G9's E, D♭9's B♭, C♯9's A♯).
- **The held form** is a flag (`alt`) on the library store's `played`, written only when the pin or its form changes, so nothing renders per note.
- **Tests:** `library.test` (the words for G9 and G7♭9, rootless A and B; the 13th form's names; none on a minor 9th or in the drill); `learn.spec` (the clause in Line, B E F A then B D F A in Slots, and C♯9's 13th form fitting all three layouts at both sizes).

### P10-T9: Comp's help line tells the truth on a shaped run (P10-T7's fix task 2) [done 2026-12-08]
**Depends on:** P10-T5; after P11-T3, which reshapes Comp. **Model:** Opus.

- On a shell or rootless run, "Chord tones only" (`GroovePanel`'s `COMP_HELP`) says it shows the shape's tones; other runs keep the guide-tones line. (Or the tier shows the guide tones on every run; the builder picks.)
- **Automated:** `comp`'s e2e reads the help line and counts the ghosted keys on "ii–V–I in shells" and on a plain run.
- **Manual:** none.

**Built:** `GroovePanel`'s `compHelp` picks Comp's line from the step the keys show: on a shaped step (`stepShape`, so a run's Shells step too) Chord tones only reads "The whole shell on the keys: root, 3rd and 7th." or "The whole rootless shape on the keys." (its tones vary, a 9th or a 13th, and two hands add the root); other runs keep the guide-tones line. The ladder's Roots step ghosts the root alone at every level, so its line reads "Only each chord’s root on the keys, or a slash chord’s bass." (not in the brief, same untruth). Kept the shape whole rather than ghosting guide tones on every run, since a shape is graded whole (P10-T5). `comp`'s e2e reads the line and counts 4, 3 and 2 ghosted keys on rootless, shells and a plain run.

### P10-T10: "Each chord's scale" says what it does (P10-T7's fix task 3) [done 2026-12-08]
**Depends on:** P10-T6; after P11-T3 (`GroovePanel`). **Model:** Opus.

- A "?" tip beside Scale says, in one plain sentence, that the keys' scale changes with each chord, as the readout names it.
- **Automated:** `highlight.spec.ts` reads the tip on Minor walk.
- **Manual:** none.

**Built:** a "?" (`HelpTip`, beside the Scale label like Loop's) shows only on a groove with `chordScales`, the same test that offers the option: "With Each chord’s scale picked, the keys’ scale changes with each chord, as the Groove line names it." It names the option, so it stays true whichever scale is picked, and the chord readout by its on-screen label, Groove. `highlight.spec` reads the tip on Minor walk and finds none on the funk groove.

**The pick shipped (2026-12-10):** Club is the only set: the backing presets and the brushes kit as written, unchanged in sound. Hush, Studio, the **Jazz set** field and `rebuildSounds` (nothing else called it) are gone. A stored `keyflow-jazz-set` is never read, so any old value plays Club, and it was never in a backup.

---

## Open questions
- Should the lead sound and licks in this style follow as a later phase? (Left out by the user, 2026-12-08.)

## Done when
The user can pick a cool-jazz groove, comp it with shells and rootless voicings that Comp grades, and solo over ii–V–I with the highlighting following each chord.

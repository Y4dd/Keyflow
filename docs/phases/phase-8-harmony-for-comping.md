# Phase 8: Harmony for Comping

**Status:** see `PLAN.md`. **Depends on:** Phase 2 (Learn, chord recognition), Phase 3 (comping, the progression library), Phase 5 (song charts), Phase 7 (P7-T10's chart in Jam). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the Instructional-design checklist).

## Goal

The harmony soul and funk comping actually uses, taken from a spike of a guitar chord app (oolimo, 2026-12-07, chosen by the user):
- **Slash chords:** F/G and B♭/C as voicings, and charts that light `C/E` correctly.
- **Secondary dominants and passing diminished chords.**
- **A second name** for a chord that has two.
- **Numerals and chord names** side by side.
- **Two ways to explore:** the progressions that use a chord, and voicings compared by ear.

## In scope
A bass note in the harmony model; slash-chord comping items; secondary dominants and passing diminished chords in progressions and Learn; a second chord name in the live label; a numeral or name toggle; "progressions with this chord"; compare slots; the phase's design round.

## Out of scope
Staves or any notation; a chord encyclopedia (oolimo's 1,700-chord list); settings for how symbols are written (one house style); guitar views; red warnings.

---

## Tasks

**Order** (planned 2026-12-07): P8-T1 first, since it gives the harmony model its bass. P8-T2 and P8-T3 follow T1; they touch different files: chord recognition, and the numerals and library. P8-T4 after T1 and T3. P8-T5 at any time. P8-T1 to T5 add no manual check, so they build within the cap. P8-T6 and P8-T7 add taste steps, so they start once the cap allows. P8-T8 last. Every learner-facing line follows `learning-design.md`'s Instructional-design checklist.

### P8-T1: Slash chords in the harmony model [done 2026-12-07]
**Depends on:** none. **Model:** Opus.

`HarmonyAt` and `Chord` get an optional bass pitch class. `chartOf` (`src/grooves/chart.ts`) reads `C/E`, `F/G` and `B♭/C`, and numerals over a bass, which removes its `shortcut:` comment. Jam's highlighting treats the bass as a chord tone. The groove player's bass plays it on the chord's first hit. Recognition (`src/analysis/recognize.ts`) names a triad over a foreign bass as a slash chord.
- **Automated:** unit tests for parsing, harmony and recognition; Playwright with the simulated source for a chart with `C/E`. No manual check.

**Built:**
- **A numeral's bass is a key degree in digits after a slash**, Nashville style: `IV/5` is F/G in C, `I/3` is C/E, `bVII/1` is B♭/C. `chordOf` splits it off before tonal and returns `Chord.bass`. A bass on the root drops, so `I/1` and `C/C` are I.
- **Why digits:** tonal already reads a numeral after the slash (`V7/ii`, `IV/V`) as an applied chord (V7 of ii = VI7). That form is left to P8-T3's secondary dominants, and charts saved before this read the same.
- **Charts:** `chartOf` reads a note bass (`C/E`, `F/G`, `B♭/C`, `Fm7/Bb`) and a degree bass (`I/3`, `IV/5`), and stores the numeral form. Two basses (`C/E/G`) and unknown basses are refused.
- **`HarmonyAt.chordBass`:** `chordTones` stays the chord's own tones, because exercises read `[1]` as the 3rd and voicings read the list.
- **`heardTones(h)`:** the chord tones, plus the bass when it isn't one of them. It is what counts as a chord tone to the player. Jam's highlighting, a take's strong-beat and change marks, and the glide exercise all read it, so the keys and the feedback agree. Comp's ghost voicing keeps the chord's own tones, as its scoring does (P8-T4 grades the bass).
- **The groove's bass** plays the slash bass, in the pattern's register and octave, on the chord's first bass hit: the first since its progression step began, across bar lines and loops. The pattern's degrees take over after.
- **Display:** the chart's help says a slash puts a note in the bass (`C/E`, or `I/3` counted from the key). `chordSymbol` writes `C/E`, and `numeralText` (P8-T5's) turns a flat after the slash into ♭ too.
- **Recognition:** `detectChord` names a triad over a bass that isn't one of its tones first (`FM/G`, shown "F/G").
  - It applies only when the shape has four pitch classes and none of tonal's names is an everyday chord that holds the bass: a triad, 6, m6, 7, maj7, m7, m7♭5, dim7 or mMaj7.
  - So Cmaj7, Dm7, C6 and a seventh's own inversion (`D7/C`, C7 over A♯) read as before.
  - Gm/C reads the same in every key. tonal's order changes with transposition, so its first name alone isn't enough; a test sweeps all 12 basses.
  - tonal's names follow the slash name, for P8-T2.
- **Tests:** a Playwright test (`song.spec.ts`) types `| C/E | F/G |`, checks that G lights as a chord tone over F/G, and checks that F over G played through the simulated source is named F/G. The live label's numeral is in Jam's key, not the song's (existing behaviour).

### P8-T2: A chord's second name [done 2026-12-07]
**Depends on:** P8-T1 (recognition). **Model:** Sonnet.

When recognition finds two fitting names (Am7/C and C6), the live chord label shows both, the more likely first (`Am7/C · C6`). Today every caller takes only the first. Add one short "why both" tip in plain words, following the checklist.
- **Automated:** recognition tests, and the label through the simulated source. No manual check.

**Built:**
- **Order follows the bass you hear:** the chord rooted on the lowest note comes first, so C E G A over C reads `C6 · ♭VII · Am7/C`, and A C E G reads `Am7`, also `C6/A`. The Main Agent chose this; the brief's `Am7/C · C6` was an illustration, not a ranking rule.
- **Recognition:** `nameHeld` returns `also`, tonal's next name that is an everyday chord (P8-T1's PLAIN set) of another kind than the first.
  - So C6 is also Am7/C, Dm7 is also F6/D, and Bm7♭5 is also Dm6/B.
  - None for a plain triad (not Em♯5/C), a maj7, a sus chord, a slash triad, or a dim7 or aug chord's own inversions.
  - `detectChord` and its `[0]` readers (why.ts, whyKeys.ts) are unchanged.
- **The label:**
  - The numeral stays with its own chord, and the second name follows, muted and smaller (18px `bone-muted`).
  - It is left out while a drill is open, whose stage may not have named the other chord (checklist rule 10).
  - A "?" beside it says "These keys spell two chords, each counted from a different root." It shows only while a second name does.
  - Its sentence opens upward from the readout's left edge, placed by the readout, so the row's clipping can't cut it whatever the name's length.
- **Room:** Held notes give way to the second name as an ellipsis, as they already did to a long name (`min-width: 0`; before, they were cut off at the row's end). At 1536 every two-name chord leaves them whole; at 1280 Bm7♭5 · vi° · Dm6/B leaves them only the ellipsis.
- **Tests:**
  - Unit tests for each kind of second name and its spelling by key.
  - `input.spec` plays C E G A and B D F A through the simulated source in Jam, checks the label, and checks the tip's four corners show at both fit sizes. That check fails when the tip is clipped.
  - `views.spec`'s dock-budget test skips hidden buttons (the hidden "?").

### P8-T3: Secondary dominants and passing diminished chords [done 2026-12-07]
**Depends on:** P8-T1 (`music/harmony.ts`). **Model:** Opus.

Numerals for secondary dominants (V7/ii, written VI7 in a major key) and passing diminished chords (♯i°7, ♯iv°7), read everywhere numerals are read. Add 3–4 soul progressions that use them (such as I–VI7–ii–V and I–♯i°7–ii–V) to the progression library (P3-T4), with comp runs over them. Learn's key row shows each key's secondary dominants as a second line, each with a one-line why.
- **Automated:** unit tests for the numerals and progressions; Playwright for Learn's row. No manual check.

**Built:** `chordOf` already read VI7, ♯i°7, ♯iv°7 and tonal's applied numerals (V7/ii is VI7), so the numerals needed tests, not parsing, and four places that write or play them changed:
- **Bass:** `CHORD_SCALE` gives `dim7` ultralocrian (its 3rd, 5th and 7th are the chord's ♭3, ♭5 and ♭♭7) and `dim` locrian, so a groove's bass pattern plays over a passing diminished chord. A comp run reuses it.
- **Charts:** `numeralOf` writes a diminished chord off the key's notes as the degree below raised (C♯dim7 in C is ♯i°7, not ♭ii°7). One rule, `raisedDim` in `harmony.ts`, keeps a minor key's own ♭3, ♭6 and ♭7 flat (E♭°7 in C minor stays ♭iii°7). A chart takes A7, V7/ii and ♯i°7 as typed.
- **The live label:** `nameHeld` uses the same rule, root a sharp too, so a held passing chord reads as the comp run writes it (C♯dim7 · ♯i°, even in C minor).
- **Chord names:** `chordSymbol` spells a raised numeral's root as a sharp (♯iv°7 is F♯°7 in F, not G♭).

**Progressions:** four new major-key ones. Each gets its curriculum unit (after `rn-sevenths`) and comp runs in every key from its `prog:` items. A °7 progression also waits for `triads-dim`, which names the ° (checklist 10); Learn has no diminished 7th entry, so the run's ghosted keys are what show its notes (a `shortcut:` in `curriculum.ts`):
- `soul-VI7` I–VI7–ii–V
- `passing-dim` I–♯i°7–ii–V
- `soul-chain` iii–VI7–ii–V
- `rising-dim` I–I7–IV–♯iv°7

**Learn:** `secondaryOf(tonic, mode)` lists a key's secondary dominants, each as written with the chord it leads to: major VI7, VII7, I7, II7, III7; minor I7, II7, ♭III7, IV7.
- The row's label is "Their own V7s", so it uses no new term (checklist 10).
- A shown one is titled "A7, the VI7 chord in C major" (its chip's numeral; it said "the V7 of Dm7" until aee4bb3, 2026-12-08), and its explanation starts with the one-line why: "It leads to Dm7 as G7 leads home to C." That is a move already known from the key's own V7 (checklist 5: the why lives in Learn).
- **Fit:** Learn can't scroll. The key's 7ths wrap to two lines, and with the V7 line under them the view overflowed by 30px at 1280×720. So a shown V7 keeps the key's triads with its line under them, and the line gives way while one of the key's own 7ths is shown. The left column is the same height either way.
- A new key keeps the V7 shown by its numeral (VI7 stays VI7). A new mode keeps it where that mode has the numeral (I7, II7) and otherwise shows the chord alone.
- G7 in G minor is now named as I7, the V7 of Cm7, so two Learn tests changed: the round trip now expects that title, and the plain-G7 unit test uses C minor, where G7 is neither diatonic nor a secondary dominant.
- **Loose ends (2026-12-07):** Hear it on a V7 plays the V7 as a block, then broken, then the chord it leads to in root position, its root a 5th below the V7's as played (A7 then Dm7), so the why is heard as well as read (checklist 6). The fit test now runs every key and mode with each triad and V7 shown. It found that B♭, E♭ and G♯ minor wrapped their seven triads (♭VI C♭, ♭VII D♭) and overflowed by 30px, so Learn's key chips use 12px side padding instead of the house 16px.

### P8-T4: Slash-chord soul voicings as comping items [done 2026-12-07]
**Depends on:** P8-T1, P8-T3. **Model:** Opus.

Comping items with a triad in the right hand over a bass note in the left (F/G, B♭/C, E♭/F, and their numerals in any key), graded on the bass and the triad's tones. They are scheduled like the other voicing items and used in the comp runs over progressions that have them.
- **Automated:** grading through the simulated source. No manual check.

**Built:**
- **One shape, 12 items.** F/G, B♭/C and E♭/F are all a major triad under the note a step above its root. The item is `chord:<triad root>:maj:over2` (`chord:F:maj:over2` is F/G). Another bass interval would be another `over<n>` variant.
- **The drill** reads it as the triad plus its 9th in 3rd inversion (`inversion` mode, bass index 3). So the bass must be lowest, it may double above, and the existing miss lines apply: "Put G at the bottom.", "Play A, not B♭.". The prompt is the symbol ("F/G"), the detail says which hand plays what, and the answer puts the bass in E2–D♯3 under the triad.
- **The unit** `slash-over2` sits in the voicings stage after `triads-maj`. Its items open in the order the progressions' keys do, each key's IV first: G/A (the IV/5 of D), then A♭/B♭, F♯/G♯, B♭/C… So a key's first ii–IV/5–I run finds its own slash voicing open.
- **Two progressions** (P8-T3 added none with a slash):
  - `slash-V` ii–IV/5–I: F/G in C as a soft V.
  - `slash-vamp` I–♭VII/1 vamp: the tonic-pedal vamp, B♭/C in C.
  - Each unit also waits for `slash-over2`, as a °7 waits for `triads-dim`, so the slash is taught (F/G) before a title uses it, and the lane writes each numeral beside its name (F/G IV/5). Titles are the numerals alone: a longer one ("the IV over the 5th") overflowed Comp's top-bar line at 1280.
- **Comp scoring:** `ChordSpan.bass` comes from the numeral.
  - **One hand:** `checkVoicing` needs the bass as the lowest note (a bass that is a chord tone too: C/E needs E lowest), and doesn't count it as extra. A slash bass lowest on either side of a change isn't a voice in the leap check, so neither the low note nor a pedal kept under both chords (D under Dmaj7 and C/D) reads as a big leap.
  - **Two hands:** `scoreComping(…, leftBass)` scores the right hand's voicing without the bass, and `scoreBass` wants the slash bass (`bassOf(span)`), not the root.
  - **Pushes:** F/G's triad also fits Dm7, so an early F/G moves to its own bar when its bass is lowest and isn't a Dm7 tone, or with two hands once the Dm7 bar has its hit. When two chords want the same bass (I–♭VII/1), an early left-hand note moves on once the first chord has its note.
- **Elsewhere:** the progress row reads "Major, over the note a step up". The drill's miss line adds a missing root above the bass ("Add F."), not under it, and a bass mark never goes below the lowest key. The session's closing jam offers none for a slash item, whose place is the Comp runs.
- **The run's line** names it: "Check C/D: it needs D at the bottom.", "Put G under F/G … with your left hand". The bass timing line says "bass note", not "root".
- **Comp's ghost** shows a slash chord's bass: just under the voicing with one hand, and as the left zone's highest key with two, in place of the root. It shows at help level 1 too, since scoring requires it.
- **Tests:** unit tests for the drill, the miss lines, the curriculum order, the spans, the voicing check, both hands' bass and the run's lines. Playwright drives the F/G drill and a scored C/D run (clean, then with the bass missing) through the simulated source. The ghost has no e2e test: no progression starts on a slash chord, and a stopped run shows only the first chord.


### P8-T5: Numerals and chord names together [done 2026-12-07]
**Depends on:** none. **Model:** Sonnet.

First list every place that shows only a numeral or only a chord name: the comp lane, the song chart's readout, Jam's line, drills. Then show the other alongside each, or add one shared toggle where both don't fit. ChordAlong already shows both and is the model. Record the list in the `Built:` line.
- **Automated:** Playwright on each place. No manual check.

**Built:** Each chord name now has its numeral after it, muted and smaller, as ChordAlong's head row writes it; every place fits both, so there is no toggle. One `numeralText` in `music/spelling.ts` writes them (♭VII9), replacing three copies (ChordAlong, the `rn:` drill prompt, Learn's key chords), so P8-T1's slash numerals flow through one place. The list:
- **Name only, now both:**
  - Jam's readout, the groove chord and the next. Its fixed box grew from 16.5em to 19.5em, taken from Held notes, which already ellipsizes; `groove.spec` holds the longest pair ("D♭maj7 ♭VImaj7 → E♭9 ♭VII9", and in sharps) at both fit sizes, and checks the numerals as it plays.
  - Comp's Next (`along-next-rn`, in `comp.spec`), and its lane's canvas labels, a numeral drawn only where it fits whole.
  - The song chart's readout ("Bar 2 · F IV → Dm7 ii7", in `song.spec`).
  - The take roll's chord strip, a numeral drawn only where it fits after the symbol.
  - The canvas numerals were checked by screenshot, not Playwright.
- **Numeral only, kept:** the `rn:` drill prompt ("The vi chord in G"), because the chord's name is its answer; the drill shows the name beside the numeral once answered, as before.
- **Already both:** ChordAlong's now, the live chord label (LiveInput, its numeral left out in a drill's other key), Learn's key chips and its "Fm, the iv chord in C minor".
- **Left as sentences:** Licks' "over Dm7 then G7", the comp run's one suggestion and the exercise tip name chords inside a sentence. Feedback stays one short line (checklist rules 4 and 11), and the readout beside each shows both.
- **No chord:** Jam's line names the groove, the key and the progression's title.

### P8-T6: Progressions with this chord [done 2026-12-22, taste expired]
_Manual check (2026-12-22): expired, default kept._
**Depends on:** P8-T3. **Model:** Opus.

In Learn, tapping a numeral in the key row lists the library progressions that use it: OR logic only, not oolimo's matrix. Each one plays, and opens as a comp run. This links a chord to how it is used.
- **Manual:** a taste step from the stand: the list at a glance.

**Built:**
- **Matching:** `progressionsWith(pick, key)` in `practice/library.ts` lists the progressions of the key's mode with a chord on the shown chord's root that holds all its notes. The key row's triad ii finds every ii7, while a 7th finds only itself (I7 lists I–I7–IV–♯iv°7, not the Imaj7 ones). A slash chord counts by its chord: F/G is IV, not V. It works for any chord Learn shows, so a groove chip's G7 in D minor lists the Dorian vamp, the V7s row works too, and a scale lists nothing.
- **Where:** Learn can't scroll, and with a 7th's title in 3rd inversion even one more row overflowed. So the list is on demand: an outlined **In N progressions** after Drill this (none shown when N is 0) swaps the notes and the explanation for a chip row, **Used in**, and turns into **How it's built** to go back. (P8-T7 made it a toggle, filled while open, and moved Comp it to the end of the list.) The keys still mark the notes, names and degrees (checklist 8). Another chord keeps the list; leaving Learn resets it.
- **Chips:** slimmer, as Your sound's (2px 10px), so a major key's I, with nine progressions, takes three lines and still fits at 1280×720 and 1536×730. A tap plays one (the chosen one again too) through `library.hear`, so Hear it's Stop stops it.
- **Playing:** `progressionHear` voice-leads the chords (`voiceLead`) from the split when it's on, so the main sound voices them. Each sounds over its bass (a slash chord's own) in the octave under the voicing, so it stays in the bass zone under any split, two beats at Hear it's tempo. The keys keep the shown chord's marks while it plays, and light what sounds as for Hear it.
- **Comp it** opens the chosen chip through `apply.open`, as Today's Comp block does: Learn's key, and the current groove if its mode matches, else the first groove of the progression's mode. It is disabled while a run or a take holds the groove.

### P8-T7: Compare voicings by ear [done 2026-12-10]
_Manual check results (2026-12-10, deployed page, Chrome, YPT-380): taste: **Slots** is the Compare layout; Line and Big name and the menu go (side job), and Slots’ held slot gets a mark of its own, as the P8 audit asked._
**Depends on:** P8-T4. **Model:** Opus.

Pin two or three voicings of one chord (such as Dm7, rootless Dm9 and F/G) and hear each in turn. Then play each on the keys, with the chord label showing which one you played. A taste round sets the default layout.
- **Manual:** a taste step from the stand.

**Built:**
- **What's offered:** `voicingsOf(pick, key)` in `practice/library.ts` gives a major or minor chord's comping forms as drill items, so `drillOf` supplies each one's notes, name and words:
  - its 7th: the shown one, or a triad's in the key (maj7 on I and IV, 7 on V, m7 on a minor chord), else a 7;
  - that 7th's rootless 9th;
  - a slash chord (P8-T4's `over2`): a major chord's triad a step down over its root (B♭/C for C), and a minor chord's 3rd, 5th and 7th as a triad over its 4th (F/G for Dm7);
  - the guide tones.
  
  Each is spelled from the chord's root (B/C♯ in F♯ major, never a double accidental). Inversions stay Learn's own chips, so the compare isn't offered them. They also made the chips and slots too long to fit (25px over with a 3rd inversion's name). Diminished, sus and other chords offer none, and Voicings doesn't show for them.
- **Pins:** up to three, as checkbox chips under **Pin up to 3**. The first three start pinned for each chord, and they are the task's own example: Dm7, Dm9 rootless and F/G. A fourth is disabled until one is unpinned. Pins live in the component, and a new chord starts again.
- **Hearing:** **Hear each** plays the pins in the order offered, each held two beats with a beat between, through `library.hear`. `voicingOf` lifts the right hand by octaves over the split (`liftOver`) and leaves a slash chord's bass under it.
- **Which one you played:** a voicing matches the held notes as its drill would pass them (`heldVoicing`, `checkChord` with the drill's tones and mode), in any octave. So a rootless or guide-tone pin takes its root or leaves it out, as its words say. A slash chord needs its bass lowest, and a 7th takes any inversion. A bus subscriber in `LearnVoicings` sets `useLibraryStore.played` only when the match changes, never per note, and again when the pins change. While Learn shows, the live label (`LiveInput`, which also redraws on that change) names the pin instead of the chord: **Dm9, rootless**, not Fmaj7. Hear each names each in turn the same way, but Line says "You played" only when the bus isn't playing it. The keys keep the shown chord's marks.
- **One panel at a time:** Voicings is a second panel in the notes' and explanation's place, beside P8-T6's list, held in one `panel` state. Their buttons are toggles, filled while open (`aria-pressed`) and pressed again to bring how it's built back. A third label ("How it's built") didn't fit the actions row at 1280. P8-T6's **Comp it** moved to the end of its chip row so the row stays four buttons. Comp it and Hear each are a chip's height, so their rows are no taller.
- **Taste round:** three layouts on a temporary **Compare layout** menu beside This groove's key. Each passes the fit test at both sizes, with a triad's voicings and with a 7th in 3rd inversion's two-line title, and Line also with the longest played words:
  - **Line**, the default: one line beside Hear each, "Then play each on the keys." or "You played Dm9, rootless." followed by the drill's words (checklist 10: what rootless leaves out);
  - **Slots**: a slot per pin with its notes, the one held filled `bone`. If it's picked, it needs the drill's words and its notes marked on the keys, which it lacks for now (checklist 6 and 10, from the review);
  - **Big name**: the one held at the comp result's size, its words under it.
  
  The pick becomes the only one, and the menu and the other two go (a `shortcut:` in `LearnPanel.tsx` and `LearnVoicings.tsx`).

**The pick shipped (2026-12-10):** Slots is the only layout; Line, Big name and the menu are gone. The held slot keeps the other slots' fill and gets a 2px `bone` ring, the current step's mark, so it doesn't read as a second pin. Slots now has the held voicing's words, beside Hear each under the slots: the words alone, without “You played …”, since the ring, the dock and the live region already name it and the full line overflowed 1280×720. The pin chips are a little tighter for the same reason.

### P8-T8: Design round (phase end) [done 2026-12-08]
**Depends on:** P8-T1 to P8-T7. **Model:** Opus.

One Impeccable audit of the phase's screens: Learn's rows, the chord label, compare slots and the toggles. Check every new learner-facing line against the Instructional-design checklist. At most three fix tasks, written in the report for the Main Agent to add; everything else goes to `docs/backlog.md`.

**Built:** The audit is [`design/audit-2026-12-08-p8.md`](../design/audit-2026-12-08-p8.md), with its cited shots. It scored 16/20 (Good): on-theme, no red, no notation, nothing under 14px, every state fits, and no new detector finding.
- **Two fix tasks** were given to the Main Agent (P8-T9 and P8-T10). Both break a checklist rule whatever layout P8-T7's taste round picks:
  - Learn's keys keep the shown chord's marks while a voicing or progression sounds (rule 6).
  - A slash voicing is offered with no why, and its unit counts in steps (rules 10 and 1).
- **Nine smaller findings** went to `docs/backlog.md`.
- **Left to P8-T7's taste round:** the Compare layout menu and the Slots layout's gaps. If Slots is picked, its held slot needs a mark other than a pin's bone fill.
- **Not covered:** the P8-T1, T4 and T5 screens were read from source, not shot. Firefox wasn't shot.

### P8-T9: Learn's keys mark what sounds [done 2026-12-08]
**Depends on:** P8-T6, P8-T7. **Model:** Opus.

While Voicings is open, the keys show the marks (degree tags) of the voicing being heard or held: rootless Dm9 marks F ♭3, A 5, C ♭7, E 9, and D is no longer marked R. With none held, they keep the shown chord's marks. While a progression from Used in plays, each chord's marks show as it sounds, then the shown chord's come back. Checklist rule 6: the compare's line names "the 3rd, 5th, 7th and 9th", which the keys don't mark today (audit 2026-12-08-p8).
- **Automated:** Playwright through the simulated source: Hear each and a held pin change the marks, and stopping restores the shown chord's. A unit test covers the pure marks-of-a-voicing helper. No manual check.

**Built:**
- **Marks from the notes.** The marks go on the notes actually held or heard, in the octave they sound, so a pin played an octave down is marked where the hands are. Each held note is labelled by the sounding chord's own degrees. The store gains `sounding`, which the canvas draws in place of the shown chord's `marks` and which is null when nothing matches. `sound()` writes it only when it changes, so nothing renders per note.
- **Pure helpers in `practice/library.ts`:**
  - `voicingOf(...).labels`: F/G's G is F's 9th, as its drill reads it (`Madd9`).
  - `progressionLabels`: each root spelled up from the tonic by its numeral (B♭ for ♭VII in C, F♯°7 in F, not A♯ or G♭), its tones up from the root, and a slash bass not in the chord counted from the root as a 9th, 11th or 13th.
  - `soundingIn`: the first chord holding every note held.
  - `marksOf`: the held notes, each with its name over its degree.
- **The compare:** `LearnVoicings` sets the marks with the pin it matches, held or heard through Hear each.
- **The list:** `LearnPanel` subscribes to the bus only while the list is open, and only while Hear it's player plays. Hear it on the shown chord clears the progression, so its own marks stay. The gap between two chords keeps the last chord's marks (review: the shown chord's blinked back for about 60 ms), and the marks clear when playback ends.
- **For e2e:** the canvas writes `data-marked` ("53:♭3 57:5 60:♭7 64:9") while Learn's marks are drawn.
- **Shortcuts:**
  - A held sustain pedal keeps two chords' notes held, so they match none and the shown chord's marks return.
  - A triad after a 7th that holds it would read as the 7th. No library progression has one.
- **Tests:** unit tests for the labels, the spelling off the key and the match. Playwright in both browsers covers a held pin, F/G, Hear each, Stop, and ii–IV/5–I played from the list, with no blink back between chords.

### P8-T10: A slash voicing says why it's offered [done 2026-12-08]
**Depends on:** P8-T7. **Model:** Sonnet.

The slash voicing in Learn's Voicings gets a why line for the shown chord, in a few words. Under Dm7, F/G is the ii's top three notes over the V's root: ii and V in one chord. Under C, B♭/C is the I7sus sound. The `slash-over2` unit's title and the progress row count in keys, not "a step up" ("over the note 2 keys above its root"). Checklist rules 10 and 1 (audit 2026-12-08-p8).
- **Automated:** unit tests for the detail per quality and the new titles; Learn's e2e checks the played F/G line. No manual check.

**Built:**
- **The why.** `voicingOf(item, split, seventh)` takes the chord's 7th (voicingsOf's first item, which LearnVoicings passes). A slash voicing's line then replaces the drill's hands sentence with its why, in one line.
  - A minor chord: "F A C over G: Dm7’s top three on the G it leads to."
  - A major chord, in the key or out of it: "B♭ D F over C: C7 with no E, to stay on C." This also covers G7's F/G and D's C/D in C.
  - Any other 7th throws.
- **Wording.** It names the keys held, which P8-T9 marks, and no degree, so the words and marks can't disagree.
  - The task's "ii and V in one chord" and "I7sus" were dropped. "ii" and "V" are wrong when the chord isn't the key's ii, and "sus" is a term no Learn line teaches. The review also found that "G7" was untrue of F/G, which has no B.
- **One line, for fit.** Two lines overflowed the Big name layout by 30 px under G♯m7 in 3rd inversion, so the line had to fit in one.
- **Counted in keys (rule 1).** The unit title is now "Major triads over the note 2 keys above the root: F/G", and the progress row is "Major, over the note 2 keys above the root". The code comments that said "a step" now say the same.
- **Tests:**
  - Unit tests run the real contract (voicingsOf's first item and its slash item) for a minor triad, m7, m9, G♯m7 in F♯, C, Cmaj9, G7, D in C and F♯.
  - The e2e checks the played F/G line for Dm7. It also fits the minor and major lines in Line and Big name.
- **Found, not fixed (a `shortcut:` in `learn.spec.ts`).** Big name overflows by 22 px with F♯maj7 in 3rd inversion and any played words, because its pins wrap to two lines. That is P8-T7's layout, and it waits on the taste pick.

---

## Open questions
- None yet.

## Done when
A chart with slash chords and secondary dominants lights and plays correctly. The learner can comp soul slash voicings, graded. Any chord they play shows its names. And from any chord in Learn, they can reach the progressions that use it and hear its voicings side by side.

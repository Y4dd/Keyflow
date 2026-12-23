# Phase 11: Smaller Steps

**Status:** see `PLAN.md`. **Depends on:** Phase 2 (sessions, the curriculum's stages), Phase 3 (Comp's runs, help and ramp), Phase 7 (Today). **Read first:** `CLAUDE.md`, [`../architecture.md`](../architecture.md), [`../learning-design.md`](../learning-design.md) (the Instructional-design checklist), and the research behind this phase: [`../design/research-2026-12-08-practice-granularity.md`](../design/research-2026-12-08-practice-granularity.md).

## Goal

The user's first real 15-minute day (2026-12-08) went from note drills straight to comping chords not yet learned: "We have structure but we lack granularity." This phase makes each step of a day small enough to take:
- a day uses only what the learner has opened;
- a new item gets a short acquisition phase in its first session;
- Comp gets intermediate steps between a drilled chord and a run in time;
- new items are named aloud as they're played.

## In scope
- Today's Apply blocks built only from opened material.
- New and missed items coming back in the same session until played once unaided.
- A comping ladder in Comp.
- A "say the names" cue on new items, from the production effect.
- The phase's design round.

## Out of scope
- Speech recognition or any use of the microphone for the say-the-names cue: it's a cue, never graded.
- Re-ordering the curriculum's stages.
- New content (chords, grooves, licks).

---

## Tasks

**Order** (planned 2026-12-08): P11-T1, P11-T2 and P11-T3 touch different files (`today.ts`; the session queue; Comp), so they build in parallel. P11-T4 follows P11-T2, whose repeat tries it words. P11-T5 last. Every learner-facing line follows the Instructional-design checklist.

### P11-T1: Today uses only what's open [done 2026-12-08]
**Depends on:** P7-T1. **Model:** Opus.

`planToday` (`src/practice/today.ts`) offers an Apply pillar only when the learner has opened its material:
- **Comping** only once a chord unit is open (stage 3 or later, or a `prog:` item unlocked). Its no-progression fallback, a groove on its own chords, also needs the groove's chords open as drill items; otherwise it isn't offered.
- **Solo** always qualifies, but it uses the scale today's session drills, or a scale the learner has open, before a groove's own `soloScale`.
- **Leads** keeps its rule (licks rated from memory).

When no pillar qualifies for a block, a short day's Apply is a free jam in today's scale, ungraded. `learning-design.md`'s "Session structure" gets one line saying Apply uses only opened material.
- **Automated:** unit tests: a learner in the note-name and scale stages gets no comping block on a 15- or 30-minute day and gets Jam with a drilled scale; a learner with triads open and no progression gets comping only on a groove whose chords are all open; the existing `today.test` cases stay green.
- **Manual:** none.

**Built:** `planToday` reads what's open. A chord or progression a learner hasn't opened never reaches an Apply block.
- **What counts as open:** an unlocked item, or a drill in today's Core (a new item opens in that session). For a groove's chords, an open `chord:` or `rn:` drill with the chord's root and only its tones counts, which is `chordJam`'s fit, so D minor or Dm7 opens the vamp's Dm7. Every shipped groove is in 7ths, so an exact-quality match would never let a triads learner comp. A slash voicing (`over2`) doesn't count.
- **Comping:** the progression paths are unchanged (a due one, or one in the key of today's `rn:` drill). The no-progression fallback takes the first fully open groove and key: one playing a chord from today's session first, else each groove in its own key, then in the progressions' key order. With none, `comping()` returns null and the pillar isn't offered. Its why for the second case is "Its chords are all ones you've opened: one voicing on each change." So "a chord unit open (stage 3 or later)" is checked as the groove's chords being open, which needs a chord unit anyway.
- **Solo:** today's key and scale come from today's session scale, else an open scale a groove solos in (due first, then the least settled, by `pick`), else a groove playing today's chord, else the first groove's own. The open-scale case says "in a scale you've opened", true however settled it is. One resolver (`todayKey`) serves the solo block, the fill jam and Free play's jam.
- **A slot no pillar fills:** solo always qualifies, so this is the second Apply slot on a 30- or 60-minute day when only solo is open. It becomes an ungraded jam in today's key and scale (`kind: 'apply'`, a new pillar `jam`, exercise and lick null), which ends when played as other unscored blocks do. It has its own pillar so it isn't a second solo block, and P7-T1's no-repeat rule holds by that label. Free play after a jam is the Sound lab, not a second jam.
- **Tests:** in `today.test`, the brief's two cases, plus a day drilling only note names soloing in an open scale. Four existing cases changed. The empty-history day was rewritten, since its expected comp block is the bug this phase names: it is now core, solo, jam, Sound lab. Three fixtures gained the open items the old planner never looked at: a due progression for the ranking case, D minor for the today's-chord case, and the knob case's no-Match check narrowed to Match itself. In `today.spec`, the hour with a Comp block first opens D minor and G major.

### P11-T2: New items come back until right [done 2026-12-08]
**Depends on:** P2-T6. **Model:** Opus.

In a session, a new item, or a due item rated Again, comes back later in the same session, after at least two other drills, until it's played once unaided (Good or Easy). Each item gets at most three tries a session.
- **Rating:** only the first attempt is rated. Repeats are practice: logged with a flag, like the unaided retry after the answer step. FSRS still schedules from the first attempt.
- **Pace:** Today's Core minutes count the expected repeats; `SESSION` gets the gap and the cap as values; Practice more uses the same rule.
- **Where:** the pure queue (`src/practice/session.ts`) and the store's queue (`src/state/session.ts`). `learning-design.md`'s "Session structure" gets a line: a new item reaches one unaided success before the session ends (retrieval to a criterion, then spaced relearning).
- **Automated:** unit tests for the queue: a missed new item returns after two others, stops after an unaided pass or three tries, and the first attempt alone is rated. An e2e through the simulated source: a new chord answered wrong comes back, is played right, and the session ends.
- **Manual:** none.
- **Built:** 2026-12-08. `comeBack(rest, drill, rating, tries, isNew)` in `src/practice/session.ts` (pure) gives the queue after each try, and the store (`src/state/session.ts`) calls it on Next with the outgoing drill's rating, counting tries per item and growing "Session: N of M" by each repeat.
  - **Which come back:** a try below Good comes back if the item is new today, the try is Again, or it's already a repeat. So a new item's Hard (slow, helped or with a marked key) counts as not yet unaided, while a due item's Hard doesn't. A skip with nothing tried has no rating and doesn't come back, as before; a skip after a key or a hint is rated Again and does.
  - **The gap:** `SESSION.gap` (2) and `SESSION.tries` (3). New items sit at the queue's end, so with fewer than two drills left the repeat comes last, and a missed last item comes straight back: reaching the criterion beats the gap.
  - **The repeat's drill:** a chord's repeat is built again without its first-time intro (P4-T16), so Build it shows the formula. Other repeats are the same drill, so an ear item keeps its key.
  - **Rating and log:** `drills.start(drill, next, mode)` replaces the `tryOnly` boolean with `'rate' | 'try' | 'repeat'`. A repeat is graded as usual but goes to `recordRepeat` (`src/state/items.ts`), which adds a log marked `repeat: true` and leaves the card alone. The log's revlog is what FSRS would have logged. The flag is unindexed, so there's no Dexie version, and `parseReviewLog` carries it, so backups keep it.
  - **Who reads repeats:** `loadRecentRatings` (the success rate), `loadReviewLogsFrom` (phrase lengths) and `loadReviewLogsSince` (Today's pillar ranking) leave repeats out. `watchProgress`'s practice days keep them, since a repeat is practice.
  - **The answer step:** the unaided retry after it is still not logged. It's immediate, and the item, rated Again, comes back later anyway.
  - **Pace:** `coreBlock` (`src/practice/today.ts`) counts `SESSION.newRepeats` (1, a `shortcut:`) extra drills per new item. On the longest core session (31 due, 5 new, 11 minutes) a 15-minute day now has no room for its Apply block; that's accepted, since the repeats take that time. `drills.settle()` rates a drill left unanswered before the session reads its rating.
  - **Tests:** unit tests in `session.test.ts` (`comeBack`), `today.test.ts` and `backup.test.ts`; the e2e "a new chord missed comes back…" in `tests/e2e/session.spec.ts` also checks the logs (first rated Again, the repeat flagged) and that the card has one rep. A second e2e covers a missed last item skipped after a key: it comes straight back, and the skipped try is still logged as the rated one. The record mode is read when the try is graded, since a skip starts the repeat before the log is written.

### P11-T3: A comping ladder [done 2026-12-08]
**Depends on:** P3-T11, P3-T6. **Model:** Opus.

Comp gets steps as chips, like the lick ladder (P6-T4), between a drilled chord and the run in time:
1. **Roots:** the left hand plays each chord's root on the change; the backing waits on each chord until it's played.
2. **Shells:** root, 3rd and 7th (or the guide tones), still waiting.
3. **Full voicing:** the run's voicing, still waiting.
4. **In time:** today's run, on the tempo ramp, which alone is rated.

A clean pass of a step offers the next one. The waiting steps are practice: not rated, help freely available. A known progression starts at In time, and any step can be chosen. The chips follow DESIGN.md and the `impeccable` skill.
- **Automated:** through the simulated source: the backing holds on a chord until its root, shell or voicing is played; a clean pass offers the next step; only In time records a rating; a known progression opens at In time.
- **Manual:** taste: are the steps the right size from the stand, and does the backing's wait feel natural?

**Built:** A **Steps** row under Comp's run row, shown with a progression chosen: Roots · Shells · Full voicing · In time as chips (the lick panel's `.chips`, named by the chip-row label, with a "?"), locked during a pass. It is a row of its own because the run row has no room left at 1280 (the chips wrapped it to two lines), and the head row's two result lines fill its width. The step is the groove store's `step`; In time is P3-T11's scored run, unchanged. Decisions:
- **The wait** (`GroovePlayer.holdAt`/`resume`, `src/audio/tone/groove.ts`): the Tone transport pauses on a chord's **last beat**, not on the change, if the chord is still unplayed half a beat before. The keys (half a beat ahead) then still show the chord waited on, and the backing goes on a beat before the next chord. Notes sounding at the pause ring on through it and the drums stop. One wait behaviour ships, as P3-T6's ramp did; the taste step asks whether it feels natural, and "silent" or "on the change" are the alternatives it names. Deciding half a beat ahead puts the pause in the transport's timeline before its clock reaches it. A page stalled past that check doesn't pause: the chord counts as waited on and the pass goes on. `resume` re-locks tempo-synced LFOs (`onStart`) and says whether the backing had stopped: a chord played between the check and the pause isn't counted as a wait.
- **What plays a chord** (`stepPlayed`, pure): Roots is its bass (a slash chord's own) anywhere, below the split with two hands. Shells is `shellOf`, the bass, 3rd and 7th (a °7's ♭♭7). A chord with no 7th has no shell, so its "shell" is its bass and triad (`IV/5`, `♭VII/1`); the lines still say "root, 3rd and 7th", true of every other chord. Full voicing is exactly what a run scores right (`checkVoicing` with a jazz shape's `shapeNeeds`/`shapeOk`, the root in the left hand with two). A chord counts on the key press that completes it, from half a beat before its change, or if its keys are down at the check. Only keys count, not notes the sustain pedal holds, which would play every later chord they're in.
- **A shell-shaped progression** has no Shells chip: its voicing is its shell. The keys' ghost follows the step: Roots shows the root alone (below the voicing, or the left zone's), and Shells shows shells (`stepShape`), except on a triad progression, which shows its own voicing.
- **The end** (`ladderResult`): the count ("All 8 chords, no waiting." / "7 of 8 chords with no wait.") and one suggestion: after a pass with no wait the next step ("Next step: shells, the root with its 3rd and 7th."), and the chip moves on; else the chord it waited on most and what to play there ("The backing waited most on G7: play its root, G, on the change."). During a wait, "once you play Dm7’s root" replaces "in 3 beats" beside Next, on the last chord too. The top line reads "Roots: comp … in D minor." while a waiting step plays, and the Loop and Count-in tips say "A run plays once" (not "scored").
- **Practice only:** a waiting pass records, rates and ramps nothing, keeps no take and draws no marks (the marks' key hides). Moving up to In time ticks **Ramp tempo**, so a newly learned progression's first runs start slow.
- **Known** means rated in any key (a `prog:<id>:*` card with `reps > 0`; `prog:` items exist from unlock, so existence won't do). Read on choosing a progression, with a chip chosen meanwhile winning. Any key counts, so "Again in E♭" after an In time run keeps In time.
- **Input:** `compRun.handle` subscribes in `main.tsx` after the audio engine and drills, so a note sounds before the ladder looks at it.
- **Today:** a Comp block ends only when a run is logged (`apply.ts`), so a block on a new progression ends only once the learner reaches In time. That's left to P11-T1/T2.
- Automated: `comprun.test.ts` (steps, shells of every item, each step's test, `stepShape`, the hold tick, both results) and `comp.spec.ts` (Roots opening, the backing frozen on a chord with no or a wrong key, going on with its root, Stop during a wait leaving no note, a wait on the last chord and its line, a pass with no wait moving to Shells, Shells needing the whole shell, In time alone logging, a rated progression opening at In time) in Chromium and Firefox. `apply.spec` and the older `comp.spec` runs choose In time. `topbar-line.spec` measures the step lines. No schema change. Under heavy local load (2026-12-23: more likely the oscillator leak in Firefox, fixed in e0d81a4) (two browsers, repeated) Firefox's audio clock can fall more than a beat behind the sim's wall-clock presses, so the ladder spec can fail there, as the base commit's "run in shells" does under the same load.

_Manual check results (2026-12-08, deployed page, Chrome and Firefox, YPT-380): passes; the steps and the backing's wait are kept as built._

### P11-T4: Say the names [done 2026-12-08]
**Depends on:** P11-T2. **Model:** Opus.

Saying the note names aloud while playing a new chord or scale helps it stick. Evidence: the production effect, where saying an item aloud makes it more memorable than reading it silently ([MacLeod et al. 2010](https://uwaterloo.ca/memory-attention-cognition-lab/sites/default/files/uploads/files/jeplmc10-2.pdf); [review](https://journals.sagepub.com/doi/10.1177/0963721417691356)). Memorised verbal labels have also helped a motor sequence. The benefit comes partly from distinctiveness, so the cue is kept for new material, not every drill.
- **Where the cue shows:**
  - Learn's play-it step for a chord or scale: "Say each name as you press it: D, F♯, A."
  - A new item's repeat tries in a session (P11-T2), after the miss line: "Say the names as you play." The cue carries no names here, which would give the answer away.
  - The unaided retry after the answer step: "Play it again, saying the names."
- **Rules:** names are spelled by key. It's never graded and never on a due review of a known item. It follows the checklist: at most two lines, the cue replacing the hint line, not stacking.
- **Docs:** `learning-design.md` gains a "Production (say it aloud)" row in Principles → features.
- **Automated:** e2e: the cue on Learn's play-it step with the key's spelling; on a new item's repeat with no names; never on a known item's review; the two-line rule held.
- **Manual:** none.
- **Built:** 2026-12-08.
  - **Learn:** the How it's built view (every chord and scale, not the Voicings or progressions panels) leads its notes row with "Say each name as you press it:", then the existing list, so the names are the list's own, spelled by key (Fm in C minor: F A♭ C). Learn has no separate play-it step, and a line of its own overflowed the no-scroll view by 18px at 1280×720 (a 7th, a secondary V7 in 3rd inversion), so the cue is the row's lead-in. A scale's eight notes wrap under it, where a chord's inversion row would be.
  - **Sessions:** `drills.start` takes a trailing `isNew` (the session's `fresh`, as P11-T2's `comeBack` reads it). On a new chord or scale (kinds `chord`, `build`, `chordInKey`, `scale`), a repeat shows "Say the names as you play." in the hint line's place, and the unaided retry after the answer step reads "Right. Play it again, saying the names." in place of "Right. Now once more, on your own." A due item's repeat, Learn's Drill this and a `#try=` drill never show it, and note and ear items don't either.
  - **Two lines:** while the cue shows, a miss's "You played …" line yields to it, so the stage holds the miss's action and the cue (the brief's "after the miss line"). A shown hint takes the cue's place, and the cue goes once the drill is done or in its retry. This bends checklist rule 2's "what was played comes second" on a new item's repeat only. The action line and its marked key stay.
  - **Docs:** `learning-design.md` has a "Production (say it aloud)" row in Principles → features.
  - **Tests:** `session.spec` (a new chord's first try with no cue, its retry line, its repeats' cue with no names and the two lines on a miss; a due scale's first try and repeat with no cue), and `learn.spec` (the lead-in with Fm in C minor and E♭ major's names, none in the compare). Learn's fit tests hold the lead-in at both sizes.

### P11-T5: Design round (phase end) [done 2026-12-08]
**Depends on:** P11-T1 to P11-T4. **Model:** Opus.

One Impeccable audit of the phase's screens (Today, the drill stage with its cue, Comp's ladder), at most three fix tasks, the rest to `docs/backlog.md`.

**Built:** The audit is [`design/audit-2026-12-08-p11.md`](../design/audit-2026-12-08-p11.md), with its cited shots. It scored 16/20 (Good): on-theme, no red, no notation, every state fits at both sizes (Chromium; Firefox at 1280×720) with no visible text clipped, and no new detector finding.
- **Two fix tasks** were given to the Main Agent, both about the learner not being told why:
  - A repeat never says it's back or why. A right answer that still brings it back (after a marked key) says nothing, so "Session: 1 of 5" becoming "4 of 6" reads as more work for no reason. P11-T2's report flagged it for this round.
  - Today's Comp block calls a progression never played "Due again." It opens at Roots, and the block counts only an In time run.
- **Four smaller findings** went to `docs/backlog.md`.
- **Not covered:** no separate-context critique, no touch or screen-reader pass, no real keyboard; the ladder's end lines were read from `comp.spec`, not shot.

### P11-T6: A repeat says why it's back (P11-T5's fix task 1) [done 2026-12-08]
**Depends on:** P11-T2, P11-T4. **Model:** Opus.

- A repeat says on its stage, in a few words, that it's the same item back for a try on your own: one line, placed so the cue or a miss never passes two lines.
- A try that brings its item back says so with its result (right after a marked key, or slow), as the answer step's retry already does with "It comes back soon."
- A due item's repeat says the same, without the names cue. The session count may still grow; the line explains it.
- **Automated:** `session.spec` reads the repeat's line, and the result line on a right-after-a-miss repeat that comes back; a first try and a Good repeat show neither; the two-line rule holds.
- **Manual:** none.
- **Built:** 2026-12-08.
  - **The repeat's line:** "Back for a try on your own", in the stage's top row after Skip (so the button holds still), beside "Session: N of M", the count it grew. It's outside the feedback lines, so a miss and the names cue still hold two. Every repeat shows it, new or due; a due item's has no names cue (P11-T4). It's 14px bone-muted, so the count stays the row's label.
  - **The result's line:** `comesBack(rating, tries, isNew)` (pure, `src/practice/session.ts`) is `comeBack`'s rule on its own. The session passes it to `drills.start` as `back` (the 4th argument is now `{ isNew, back }`). A right answer whose rating brings the item back (a new item's Hard, from a marked key or slowness; any repeat below Good with tries left) adds "It comes back soon." to the result, after "Aim for under … s." when slow.
  - **The retry's line:** the answer step's "It comes back soon." now shows in a session only while the item has tries left, since on its third try it doesn't come back. A one-off from Learn keeps it, because its card brings it back.
  - **Tests:** `session.test` (`comesBack` agrees with `comeBack` on each case). `session.spec` extends P11-T4's e2e:
    - the back line on every repeat and on no first try;
    - "It comes back soon." after the retry and on a repeat right after a marked key;
    - none on a new chord right at once, or after the retry on a last try. These are read once, since the beat clears the line and a retried "not" would pass. A Good repeat's silence rests on the unit test: the e2e's repeats are each below Good;
    - the view fits on a repeat's miss.

### P11-T7: Today's Comp block on a new progression starts it honestly (P11-T5's fix task 2) [done 2026-12-08]
**Depends on:** P11-T1, P11-T3. **Model:** Opus.

- A progression never rated isn't "Due again.": its why says it's new and starts at Roots.
- The block ends on a ladder pass as well as an In time run, so the smaller steps count for the day.
- **Automated:** a `today.test` case for an unlocked, unrated progression's why; an `apply`/`today` e2e where a Roots pass in a Today Comp block ends the block.
- **Manual:** none.
- **Built:** 2026-12-08.
  - **The why:** `comping()` (`src/practice/today.ts`) calls a progression new when no key of it has a rated card. That's the same test Comp uses to open at In time (`prog:<id>:*`, `reps > 0`), so the why and the step Comp opens at always agree. Its why is "New to you: it starts at Roots, the backing waiting on each chord." in place of "Due again." or "In the key of today’s session.". A progression rated in another key is known, keeping "Due again.".
  - **The block's end:** the comp run store counts `passes`, bumped when a waiting step (Roots, Shells, Full voicing) plays to its end, with or without waits. `apply.ts` ends a Comp block with a progression on a pass as `'played'`, as well as on a logged In time run as `'recorded'`. A pass with waits counts too, since the day asks for practice, not a clean pass, and its result already names the next thing to play. A pass stopped part way doesn't count: stopping is starting again.
  - **Tests:** `today.test` (a never-rated progression's why, and a key rated elsewhere keeping "Due again."). `apply.spec` (a new progression opens at Roots, a stopped pass leaves the block open, and a Roots pass played to its end ends it as `'played'` with nothing logged), in Chromium and Firefox. The e2e fails without the store's subscription.

---

## Open questions
- Should the waiting steps of the comping ladder (P11-T3) feed Today's Apply for a progression newly opened, before its first In time run?

## Done when
A 15-minute day for a learner in the early stages uses only what they've opened. A new item is played right at least once before the session ends. Comp can be climbed from roots to the run in time, and new items carry a cue to say the names aloud.

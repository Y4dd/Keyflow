# Instructional-design audit, 2026-12-05 (P4-T19)

**The question.** Do the learner-facing flows teach the way instructional-design research says they should? The audit came after P4-T15 (the prompt piano), P4-T17 (the contrast drill) and P4-T18 (the action-first miss line). The learner is a beginner at the stand who confuses major and minor, and whose priorities are solo, then comping, then chords.

**The answer.**
- **What already works.** The hint ladder fades as research advises: an anchor, then the method, then the answer, then an unaided retry ("Right. Now once more, on your own." then "It comes back soon."). A chord miss leads with one action on the keys and marks the key to press. A comping run and an exercise each end in one suggestion.
- **The biggest harm.** Major against minor is described in four ways, in two units:
  - Learn says "the 3rd a half-step down".
  - The formula and hint 2 say "root, +3 half-steps, +4 half-steps. On the ruler: 3, 7."
  - The miss says "Middle note one key up".
  - The why says "4 keys up from the root for major, 3 for minor".
  This is the confusion the learner came with.
- **A wrong line.** "Aim for under 3.0 s." shows after a 1.2 s answer once a miss has marked a key.
- **Fix tasks.** Three, below. Five more findings go to the backlog.

## Method

- **Walk-through.** A throwaway Playwright spec (not committed), in muted Chromium at 1280×720, on the dev-tools build at `d5ff5a4` (P4-T18 in, its CI green). Every answer went through the simulated source (`__keyflow.inject`).
- **Flows walked:**
  - **Welcome:** its first two steps.
  - **Setup, Learn and Practice's start.**
  - **A new learner's first session:** a miss, the hint wait, the rest right, the summary.
  - **Chord drills:** a miss on D major (D minor, then C major), the answer and its why, and the full hint ladder on E minor.
  - **Other drill kinds:** find the note (miss and ladder), an in-time scale (a wrong note and the ladder), chord in key, build from the formula, the contrast drill, an inversion miss, a guide-tone miss and the rootless prompt.
  - **All four ear games:** degree (miss, hint, right), phrase (miss), chord quality (miss), and finding home (a wrong try).
  - **Jam:** with the groove and held notes.
  - **An exercise run:** "Target the 3rd", missed.
  - **Comp:** a scored run that was late on every change.
  - **Song:** empty, and a file loaded.
- **Not walked:**
  - a free take's own suggestion (the run timed out);
  - Welcome past its second step;
  - a song's chart and a take over it;
  - call and response answered right;
  - Comp with two hands;
  - the first-drill intro line of a new quality (read from `src/practice/why.ts` instead: "3 then 4 half-steps up from the root", a fifth way to count);
  - the heatmap.
  No finding below rests on them, except that finding 1 counts the intro's wording, read from the code.
- **Lenses:**
  - cognitive load (element interactivity, split attention);
  - Clark and Mayer's principles (coherence, signalling, contiguity, segmenting, redundancy, pre-training);
  - 4C/ID (supportive information before or between tasks, procedural information just in time, fading);
  - Gagné's events and Merrill's first principles;
  - Shute's formative-feedback guidelines;
  - worked examples and their fading;
  - the 2026-12-05 rule that a miss leads with one action on the keys.
  They are cited as principles, not quoted.
- **No backup export** was under `local/`, so nothing here comes from real-use logs.
- **Shots** cited here are in [`audit-2026-12-05-instructional/`](audit-2026-12-05-instructional/).

The checklist these findings produced is in [`../learning-design.md`](../learning-design.md#instructional-design-checklist) ("Instructional-design checklist"); the rule numbers below are its own.

## Findings, ranked by harm to this learner

1. **Major and minor are counted four ways, in two units.** (Rule 1; cognitive load, signalling)
   - **What the screens show:**
     - **Learn:** "Minor: the 1st, 3rd and 5th of D major, every other note, with the 3rd a half-step down (F, not F♯)."
     - **Build it:** "Minor: root, +3 half-steps, +4 half-steps".
     - **Hint 2:** "From E: root, +3 half-steps, +4 half-steps. On the ruler: 3, 7." ([shot](audit-2026-12-05-instructional/12-hint-13s.png)). It counts step by step (+3, +4), while its ruler counts from the root (3, 7).
     - **The miss:** "Middle note one key up: F → F♯." ([shot](audit-2026-12-05-instructional/06-chord-miss-minor.png)).
     - **The why:** "4 keys up from the root for major, 3 for minor" ([shot](audit-2026-12-05-instructional/06-chord-right-why.png)).
   - **Why it harms:** the learner has to translate between "half-step" and "key", and between steps and counts from the root, at the moment the rule should click. Major against minor is the learner's documented confusion, and P4-T16's check found the lines hard to follow.
   - **The same problem on scales:** hint 2 gives fourteen numbers, the steps and then the ruler's ("Up from A: +2, +1, +2, +2, +1, +2, +2 half-steps. On the ruler: 2, 3, 5, 7, 8, 10, 12.", [shot](audit-2026-12-05-instructional/12-scale-hint-13s.png)), while the ruler is already drawn on the keys (rule 8).
   - **Smallest fix:** one model, keys counted up from the root as the ruler marks them, in Learn, the formula line, hint 2 and the why. "Half-step" is either replaced by "key" or defined once. Hint 2 names the ruler's numbers only. **Fix task 1.**
2. **"Aim for under 3.0 s." after a 1.2 s answer.** (Rule 3; feedback must be accurate)
   - **What happens:** after a miss whose key was marked, the right answer reads "Right, in 1.2 s. Aim for under 3.0 s." ([shot](audit-2026-12-05-instructional/06-chord-right-why.png)).
   - **Cause:** in `src/state/drills.ts`, `slow` is any Hard rating without a hint step, and P4-T18's cap on a marked key now makes those Hard.
   - **Why it harms:** it tells the learner to rush when speed wasn't the problem, on every major/minor mix-up.
   - **Smallest fix:** show the line only when the time was over the target. **Fix task 2.**
3. **The why names keys the keyboard no longer shows.** (Rule 6; contiguity, dual coding)
   - **What happens:** under Right, "D minor… D major. … Only the middle note (the 3rd) moves" sits over a blank keyboard ([shot](audit-2026-12-05-instructional/06-chord-right-why.png)). The two chords sound on the piano, but no key is marked.
   - **Why it harms:** this is the one moment built to teach the rule, and it is in words alone.
   - **Smallest fix:** while each chord sounds, mark its keys, with the 3rd in its degree colour. The marks clear on Next. **Fix task 3.**
4. **Most ear misses name what was played, but not where to go.** (Rule 2; formative feedback should be specific and actionable)
   - **What the screens show:**
     - **Degree:** "That's 3, F♯." ([shot](audit-2026-12-05-instructional/08-degree-hint.png)).
     - **Phrase, a wrong note:** "Note 1: that's 1, D. From the top." An octave slip already gets a direction ("right note, an octave too low"), read from `src/practice/ear/phrase.ts`.
     - **Chord quality:** "That's a dominant 7th." (or "Not that one. Listen again." for a chord it can't name, read from `src/practice/ear/chord.ts`).
     - **Finding home:** "Not home: 1 try so far. Keep hunting."
   - **Why it harms:** each of these lines says what happened (useful) but gives no next move. A direction keeps the answer to be found, for example "Higher than that." on a degree or a phrase note.
   - **Where it goes:** the backlog, since playing by ear is the solo priority but the games already give a next try.
5. **The contrast drill's detail line is about other chords.** (Rule 7; coherence)
   - **What the screen shows:** under "D major, then make it minor", the line reads "On the white keys alone, C, F and G are major; D, E and A are minor." ([shot](audit-2026-12-05-instructional/07-contrast-prompt.png)). Its one fact about D says minor, while the first thing asked is D major.
   - **Smallest fix:** the item's own case, for example "D major has F♯; D minor is D F A, all white keys."
   - **Where it goes:** the backlog. P4-T18 put the map there, and P4-T18's taste check hasn't run.
6. **Jam spells a major 3rd as G♭.** (Rule 1)
   - **What the screen shows:** D4 and F♯4 held over the D minor vamp read "Playing: major 3rd" and "Held notes: D4 G♭4" ([shot](audit-2026-12-05-instructional/09-jam-playing-held.png)). D to G♭ is a diminished 4th.
   - **Why it harms:** the learner is learning that D major's 3rd is F♯.
   - **Where it goes:** the backlog.
7. **A take's stats sit beside its one suggestion.** (Rule 11)
   - **What the screen shows:** the missed exercise shows its verdict and suggestion, and beside them "In the scale 100%", "Landed on a tag 12 of 16 notes on beats 1 and 3" and "Longest rest 0.5 beats" ([shot](audit-2026-12-05-instructional/13-exercise-result.png)).
   - **What already works:** the stats are smaller and to the side, as the rule asks.
   - **What doesn't:** "Landed on a tag" next to "on beats 1 and 3" takes decoding. The backlog's jargon entry already names that label.
   - **Where it goes:** the backlog, low.
8. **The session's end counts drills but names nothing learned.** (Rule 12; Gagné's closing events, Merrill's application)
   - **What the screen shows:** "3 drills: 2 right on your own, 1 with hints." with "Back to progress" ([shot](audit-2026-12-05-instructional/05-session-end.png)). Jam is offered only when a scale was in the session.
   - **Where it goes:** the backlog, low.

## Fix tasks (for the Main Agent to add)

- **One way to count keys.** Depends on P4-T18 (it changes the same lines).
  - **The change:** every chord and scale shape is said one way, as keys counted up from the root, matching the ruler:
    - the build-it formula (`formulaOf`);
    - hint 2 for chords and scales (the ruler's numbers only, not the steps as well);
    - Learn's explanation of chords and scales;
    - the first-drill intro lines ("3 then 4 half-steps up from the root");
    - the other hints that count in half-steps: find the note's hint 2, an inversion's hint 2 ("From the bass…") and the chord-quality ear game's hint 2 ("4 half-steps sounds major, 3 sounds minor");
    - the why sentences.
  - **"Half-step":** replaced by "key", or defined once in Learn and then used alone.
  - **Automated:** a unit test holds each line's numbers to the ruler's marks for every chord quality and scale, and Learn's numbers to the hint's.
  - **Manual:** one taste step, reading the D minor/D major lines from the stand.
- **A speed line only when it was slow.** Depends on P4-T18.
  - **The change:** "Aim for under N s." shows only when the answer took longer than the target, not whenever the rating is Hard without a hint, which a marked key now causes.
  - **Automated:** `drills.spec.ts`, where the D minor miss and then a quick right answer shows no "Aim for".
  - **Manual:** none.
- **The why on the keys.** Depends on P4-T18.
  - **The change:** while the why's two chords sound, each one's keys are marked on the canvas in turn, read each frame, with the 3rd in its degree colour. The marks clear on Next, Skip or leaving.
  - **Automated:** `drills.spec.ts` checks the keys' tiers (`pianoKey`) while each chord sounds, and that none are marked after Next.
  - **Manual:** one taste step, whether it reads from the stand.

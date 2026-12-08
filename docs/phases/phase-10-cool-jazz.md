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

### P10-T1: Jazz chords and their voicings (pure)
**Depends on:** P8-T1. **Model:** Opus.

The harmony model reads and spells the jazz qualities as symbols and numerals: `6/9`, `m6`, `maj7#11`, `m11`, `7b9`, `7alt` (with `CHORD_SCALE` entries: lydian for maj7♯11, phrygian dominant or half-whole for 7♭9, altered for 7alt). `music/voicing.ts` gains two voicing kinds beside close position:
- **Shells:** root and 3rd and 7th, or root and 7th and 3rd, in the left hand's register.
- **Rootless A and B:** 3-5-7-9 and 7-9-3-5 (with the 6th for 6/9 chords), voice-led around a loop so a ii–V–I alternates A and B.
- **Automated:** unit tests: each quality's tones and spelling in two keys; shells and A/B voicings for ii–V–I in all 12 keys stay in register and move by the fewest semitones; `voiceLead`'s close-position output is unchanged.
- **Manual:** none.

### P10-T2: Swung 8ths, walking bass and two-feel (pure)
**Depends on:** P7-T9. **Model:** Opus.

- **Swung 8ths:** a groove's swing can apply to 8ths (a triplet feel at 1), not only 16ths. `stepTick` keeps today's 16th swing unchanged for every shipped groove.
- **Walking bass:** four quarter notes a bar from the chord's tones and scale, with the root (or 3rd) on beat 1, and beat 4 a chromatic or scale approach into the next chord's root. Deterministic: the same chart and seed give the same line, so takes replay. Range stays within the bass register.
- **Two-feel:** half notes, root then 5th (or an approach on beat 3), for ballads.
- **Automated:** unit tests over ii–V–I and the turnaround in several keys: beat 1 is a chord tone, beat 4 resolves by a half or whole step to the next root, the line stays in range, the same seed gives the same line; an offline render shows the 8ths land on the triplet grid.
- **Manual:** none.

### P10-T3: Brushes, upright bass and comping keys (taste round)
**Depends on:** P7-T5, P7-T6. **Model:** Opus.

Synthesized like P7-T5's kits, levelled to `TARGET` at the -9 dB master. A **brushes kit** (a swirled snare on 2 and 4, taps, a feathered kick, a soft ride), a round **upright-like bass** (a short pluck that fades, no buzz), and soft **comping keys** (a mellow electric piano and the grand, voiced low). Three candidate sets for the taste round, selectable in the drawer; the pick becomes the default and the others go in the same task, as with P7-T6.
- **Automated:** the sound audit holds every new voice to `TARGET`; renders don't clip; one kit at a time.
- **Manual:** one taste step: hear the three sets over a ii–V–I and pick.

### P10-T4: Three cool-jazz grooves and a jazz comp style
**Depends on:** P10-T1, P10-T2, P10-T3. **Model:** Opus.

Original grooves, each with its key, tempo and solo scale:
- **Brushes ballad,** about 66 BPM, two-feel: a I–vi–ii–V turnaround with a maj7♯11 colour on I.
- **Medium swing,** about 132 BPM, walking bass: ii–V–I in major, two bars each.
- **Minor swing,** about 116 BPM, walking bass: iiø7–V7♭9–i7.

A **jazz comp style** joins `CHORD_STYLES`: short, sparse chords on and before beats (a dotted-quarter-and-eighth figure and anticipations of the next bar), playing P10-T1's rootless voicings. "Your chart" in Jam (P7-T10) offers the new style and backing.
- **Automated:** each groove renders; the bass and chords stay chord tones under every chord (as `library.test.ts` checks today); the comp style's hits land on the swung grid.
- **Manual:** one taste step: play over each groove from the stand and say if the feel sits.

### P10-T5: Learn and comp the jazz voicings
**Depends on:** P10-T1, P10-T4, P8-T4. **Model:** Opus.

Learn units and Comp items for shells and rootless A/B voicings over ii–V–I in major and minor, in the keys the learner already knows first. Comp scores them with `scoreComping`, accepting either A or B shape where both are right. Progress rows and the curriculum place them after Phase 8's slash voicings. Wording follows the checklist: degrees and chord symbols, no notation.
- **Automated:** the simulated source plays each voicing and is graded right; a close-position voicing where a shell is asked is graded as the wrong shape with one suggestion; Learn's marks show the degrees (3, 7, 9, 13).
- **Manual:** one taste step: the new Learn panel from the stand.

### P10-T6: Jam's scale follows the chord
**Depends on:** P10-T1, P10-T4. **Model:** Opus.

Today the scale tier comes from the groove's one `soloScale`. When the changes move every bar, the scale tier follows each chord's scale (dorian over ii, mixolydian over V, the key's major over I; locrian over iiø7 and phrygian dominant or altered over a minor key's V7), while the chord tones stay the strong tier. A groove or chart opts in; the funk and soul grooves keep their one scale. The bend's "Next scale tone" follows the same scale.
- **Automated:** under each chord of the three grooves, the scale tier is that chord's scale (unit and Playwright, simulated source); the shipped grooves' tiers are unchanged.
- **Manual:** one must-pass step on the real keyboard: playing over the medium swing, the highlighting changes with the chords on time, with no lag.

### P10-T7: Design round (phase end)
**Depends on:** P10-T3 to P10-T6. **Model:** Opus.

One Impeccable audit of the phase's screens, at most three fix tasks, the rest to `docs/backlog.md`.

---

## Open questions
- Should the lead sound and licks in this style follow as a later phase? (Left out by the user, 2026-12-08.)

## Done when
The user can pick a cool-jazz groove, comp it with shells and rootless voicings that Comp grades, and solo over ii–V–I with the highlighting following each chord.

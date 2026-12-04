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

**Order** (planned 2026-12-04): wave 1 is P4-T7, P4-T1 and P4-T4, which share no file (the canvas keyboard's tags; `src/analysis/`; the new ear items and view). Then P4-T2 after T1, and P4-T3, T5 and T6 after T4 (each adds its own game to T4's ear shell; run two at once only if each touches nothing of T4's but one registration line). P4-T8 fits any free slot. P4-T9 is last and is the phase's design round.

**Decided with the user (2026-12-04):** ear items are mixed into the daily Practice session with the drills, capped at about a third of it; ear prompts use the EP keys sound (a grand piano waits for the sound overhaul unless the research side job finds it easy); chord tones coloured by degree come early, in every place a tag shows.

### P4-T7: Chord tones coloured by degree (the user, from P3-T1's check)
**Depends on:** none. **Model:** Opus.

Each degree's tag gets its own colour: R, 3, 5, 7 and 9 (and the other extensions), wherever a tag shows: Jam's live highlighting, Comp's suggested voicing, Learn and the drill hints. The label text stays, so colour is a second cue and reads for colour-blind players too; no degree is red (the No Red rule), and out-of-scale notes stay dimmed. The colours come from the After hours theme's palette. The palette is a taste call: 3 candidates selectable in the app, one audition step from the stand; the pick stays and the rest go.

### P4-T1: Extended take analysis
**Depends on:** none (pure, in `src/analysis/`). **Model:** Sonnet.

Pure functions over a recorded take plus the groove's harmony timeline:
- chord-tone landing rate on strong beats and on chord changes
- phrase detection (notes separated by rests ≥ a threshold), phrase lengths and the space between phrases
- rhythmic motif repetition (similar onset patterns)
- note density per bar, range and contour
- use of glide, bends and the blue note
- **Automated:** unit tests with fixture takes.

### P4-T4: Scale-degree hearing, and the ear shell
**Depends on:** none. **Model:** Opus.

- A short cadence sets the key, then one note plays. Answer by playing it.
- Items are `ear:degree:<n>`. This is the core skill for finding melody notes by ear.
- As the first ear game it builds what the others plug into: `ear:` items in the curriculum, a prompt played through the EP keys sound, the answer read from the keys, and ear items mixed into the daily Practice session, capped at about a third of it. Keep the game itself in its own file so P4-T3, T5 and T6 add theirs beside it.

### P4-T2: Soloing exercises
**Depends on:** P4-T1. **Model:** Opus.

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

### P4-T8: Inversion hints count from the bass (from the backlog)
**Depends on:** none (any free slot). **Model:** Sonnet.

From P3-T8's report: in inversion drills, hint step 2's half-step ruler starts at the root, which leads to root position rather than the asked inversion (the old step 2 did the same). Anchor the ruler on the inversion's bass note, with a unit test per inversion.

### P4-T9: Design round
**Depends on:** every other Phase 4 task. **Model:** Opus.

The phase's one Impeccable audit, over the ear games, the exercises and the degree colours: at most three fix tasks, the rest to `docs/backlog.md`. Theme changes go to the user as one taste round.

---

## Open questions
- Phrase length and the adaptive target for call and response: start at 2 notes and 80–85% success, then tune from logged attempts.

## Done when
The user can echo short melodies, find the key of a loop in under about 30 seconds, and complete the soloing exercises. Their jam takes show more space, motifs and chord-tone landings over time.

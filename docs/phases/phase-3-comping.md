# Phase 3: Comping Mode

**Status:** see `PLAN.md`. **Depends on:** Phase 1 (grooves, harmony timeline) and Phase 2 (item engine, chord recognition, 7th chords). **Read first:** `CLAUDE.md`, [`../learning-design.md`](../learning-design.md), [`../architecture.md`](../architecture.md).

## Goal

Play chord changes **in time, with feel**, over a groove. That means soul voicings that move smoothly and funk stabs that lock to the beat. Comping is the user's second priority.

## In scope
Chord-along view, comping scoring (chord, timing, voice leading, rhythm, dynamics), soul voicing items, a progression library, rhythm patterns, tempo ramping, and a left-hand bass plus right-hand chords mode.

## Out of scope
Solo coaching (Phase 4) and songs (Phase 5).

---

## Tasks

### P3-T1: Chord-along view
- A chord lane scrolls in time with the groove: the current chord, the next one, and beats to go before the change.
- Optional ghost "suggested voicing" shown on the canvas keyboard, which fades with training-wheel level.

### P3-T2: Comping scoring
For each chord span, score:
- **Chord correctness:** the required tones are present. For 7th chords the **3rd and 7th are required** and the root is optional, because soul voicings are often rootless.
- **Timing:** the onset relative to the expected hit, after the calibration offset. Show "early" or "late", not just a number.
- **Voice leading:** total semitone movement between consecutive voicings. Lower is smoother; highlight big leaps.
- **Rhythm match** (when a rhythm pattern is set): the hits match the pattern's onsets within a tolerance.
- **Dynamics:** accents and ghost notes by velocity.
- **Automated:** scoring unit tests with fixture takes (good, late, wrong chord, rootless voicing, big leaps).

### P3-T3: Voicing items
Add to the Phase 2 curriculum:
- guide tones (3rd plus 7th) for m7, dom7 and maj7
- 9th voicings: m9, maj9, dom9; sus voicings
- inversions chosen for smooth voice leading through progressions

### P3-T4: Progression library
Stored as Roman numerals and transposable. Starting set:
- i7 – IV7 (Dorian funk vamp)
- ii7 – V7 – Imaj7
- Imaj7 – vi7 – ii7 – V7
- IVmaj7 – iii7 – ii7 – Imaj7 (neo-soul descent)
- i7 – iv7
- Imaj7 – IVmaj7

Each progression in each key becomes a `prog:` item.

### P3-T5: Rhythm patterns
- Funk: 16th-note stabs, anticipations (pushes ahead of the beat), and ghost-note patterns.
- Soul: sustained chords with pushes.
- Each pattern is data. Show it as a simple rhythm lane, not notation.

### P3-T6: Tempo ramp
- Start at 60–70% of the groove tempo. After a clean pass (thresholds in config), speed up by 5% until reaching full tempo.

### P3-T7: Two-hand mode
- Left zone plays the bass root (or a bassline pattern), right zone plays the voicings. Both are scored.

---

### P3-T8: Hint step 2 as a half-step ruler (from Phase 2, review D7)
**Depends on:** none. Run it early in the phase. **Model:** Opus.

From [`docs/design/review-2026-11-29.md`](../design/review-2026-11-29.md) (D7, accepted 2026-11-30): hint step 2 shows a half-step ruler, small counts 1…n on the keys above the anchor, for notes, scales and chords, so step 2 helps without giving the answer away. Check it against `docs/learning-design.md` and update it.

### P3-T9: Learn's "This groove" row (from Phase 2, review D8)
**Depends on:** none. **Model:** Opus.

From the review (D8, accepted 2026-11-30): a row in Learn with the current groove's own chords at their roots, without moving Learn's key; diatonic 7ths when a 7th is shown. It belongs with comping.

### P3-T10: Visual refresh (moved from Phase 2's P2-T14)
**Depends on:** every other Phase 3 task (it covers comping's screens too). **Model:** Opus.

Moved here on 2026-12-03 (review D11). The theme round as P2-T14 specified it in [`phase-2-drills-curriculum.md`](phase-2-drills-curriculum.md): its first step is that the two canvases read the theme's tokens; it also decides P2-T28's D11 (Takes · Mix as kraft tabs) and takes P2-T28's colour notes ([`docs/design/polish-2026-11-29.md`](../design/polish-2026-11-29.md) section 5). The review's other later items (section 10) are candidates for it.

## Open questions
- Rhythm-match tolerance: how strict for 16th-note funk? (Start at about ±40 ms after calibration, then tune.)
- Show a suggested voicing by default, or only after a miss?
- From Phase 2: should scale drills require a set fingering? (MIDI can't see fingers, so the app can only suggest one.)
- From Phase 2: order of keys for new items: circle of fifths, or the keys the grooves use first? (Recommended: groove keys first.)
- From Phase 2: should strict inversion mode be on by default once the root positions are stable?

## Done when
The user can comp a ii–V–I and a Dorian funk vamp in several keys over a groove, using smooth 7th and 9th voicings and a funk rhythm. The app shows exactly what to tighten: the chord, the timing, the leaps or the rhythm.

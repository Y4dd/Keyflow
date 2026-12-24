# Critique of Song (2026-12-23)

A critic used Song as the learner would: their own file, 15 to 30 minutes, playing over it by ear. No song of the user's was opened. Two original songs were synthesised with known answers, each in two versions: a steady one (G minor, 96 BPM) and one nearer a recording (E minor, about 104 BPM, drifting, swung, 9th chords, noise). Headless Chromium, on 6254869.

| The user's question | Verdict |
|---|---|
| Useful? | Partly: a good player for looping and slowing a song. |
| Helps learning? | Not yet: picking the key leaves the keys dark. |
| Easy? | To play over, yes. To get the song's chords on the keys, no: 60 to 80 presses. |

| | Steady | Nearer a recording |
|---|---|---|
| True key among the three offered | 1st | 2nd, 3rd |
| Tempo | 128 (wrong) | 105.7 |
| Bar lines right | 33% | 40% |
| Chords as first shown | 79%, 71% | 19%, 19% |
| Chords after Sharper guesses | 98%, 100% | 86%, 88% |

Chords count root plus major or minor. The repository's own figures on three real recordings are much closer (62% against 58%), so don't expect this gap on real songs.

**Built from it:** P14-T8 (a key is enough to light the keys, empty opening bars, Enter, Record round the loop) and P14-T9 (the beat found again after a tap, Use all, Sharper guesses first).

**Not taken up:** loading the chord model by itself to light the keys as the song plays. It would reverse the decision to load it only when asked (2026-12-08), so it waits until the user has tried T8 and T9 on real songs. Soloing exercises and Comp's voicings over a song wait too: both need chords you can trust.

**Leave alone:** loading a song, choosing the key by ear, dragging a loop, the speeds, remembering a file, the link to a take.

**Not checked:** real recordings, anything by ear, Firefox, the real keyboard, the model's download.

# Practice granularity: what the research says and what Keyflow lacks (2026-12-08)

Trigger: the user's first real 15-minute day went from note drills straight to comping chords not yet learned. "We have structure but we lack granularity."

## What the evidence supports

| Finding | Source | What it means here |
|---|---|---|
| Spacing, retrieval and interleaving help long-term retention. | [Carter & Grahn 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4989027) (clarinet; interleaving beat blocked practice) | Keyflow already does this (FSRS, mixed queues). Keep it. |
| Interleaving's benefit is not universal: for complex tasks, and for learners new to a task, blocked practice can learn better. The right amount of challenge depends on skill level and task difficulty. | [Wulf & Shea 2002](https://www.doi.org/10.3758/BF03196276); [Guadagnoli & Lee 2004, challenge point](https://en.wikipedia.org/wiki/Challenge_point_framework) | A brand-new item needs a short acquisition phase before it joins the mix. |
| Retrieval to a criterion: an item first practised until recalled correctly (at least once), then relearned in later sessions, is what lasts. Spaced sessions matter more than extra recalls in one sitting. | [Rawson, Vaughn, Walsh & Dunlosky 2018, summarised](https://www.retrievalpractice.org/archive/2018/successive-relearning); [Dunlosky et al.](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-successive-relearning-dunlosky-greve-badali-wissman-rawson.pdf) | A new item missed today should come back later the same session until it's played once unaided. |
| Complex skills are taught as whole tasks ordered simple to complex, with support that fades within each level; drills of routine parts sit inside that whole-task frame. | [4C/ID](https://pmc.ncbi.nlm.nih.gov/articles/PMC6086819) | Comping is a whole task with several loads at once (chord recall, voicing, changes, timing). It needs intermediate levels. |
| Novices learn most from guidance and worked examples; the same guidance becomes clutter as expertise grows. | [Kalyuga 2007, expertise reversal](https://link.springer.com/article/10.1007%2Fs10648-007-9054-3) | Help should be heavy at first and step down as an item settles (the hint ladder does this for drills, not for comping). |
| The best pianists' practice was distinguished by how, not how much: they located errors exactly, slowed down, isolated the hard bit and repeated until it was stable. | [Duke, Simmons & Cash 2009](https://cml.music.utexas.edu/online-resources/intelligent-music-practice) | Fix a miss on the spot, then move on: the same as the criterion point above. |
| Motor-sequence skill stabilises (and may improve) after sleep. | [Walker et al. 2002](https://walkerlab.berkeley.edu/reprints/Walker%20et%20al._Neuron_2002.pdf) | Short daily sessions are right. Keep the day short and focused rather than broad. |
| An external focus (on the effect, the sound) generally helps motor learning; evidence in music specifically is mixed. | [Chua et al. 2021](https://digitalscholarship.unlv.edu/kns_fac_articles/428); [music review 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11033434/) | Low priority. Worth a line in feedback wording later, not a task. |
| "Sound before symbol" (Gordon) is a widely taught sequence but rests more on theory than on comparative experiments. | [Gordon music learning theory](https://en.wikipedia.org/wiki/Gordon_music_learning_theory) | Supports the ear track's place; not a basis for a change. |

## What Keyflow lacks (in the code today)

1. **Apply can ask for what isn't learned.** `planToday` (`src/practice/today.ts`) gives a 15-minute day Core plus one Apply block, ranked solo/comping/leads by recent misses. When no progression is open, `comping()` falls back to "Comp a groove on its own chords", whatever stage the learner is at. A learner in the note-name and scale stages can be sent to comp 7th chords.
2. **A new item gets one try per session.** The session queue (`src/state/session.ts`) plays each drill once. A new item missed today is rated Again and comes back on FSRS's next day, never later in the same session. No within-session acquisition, no criterion.
3. **Comping has no intermediate levels.** Drills teach a chord alone; Comp asks for the voicing, on the change, in time, with a rhythm. The lick ladder (listen, slow with keys shown, at tempo, from memory) shows the pattern Comp is missing: roots only on the changes, then the shell, then the full voicing, with the backing waiting for you before it runs in time.
4. **The day has no single focus.** Core and Apply are meant to share "today's material", but the fallbacks break the link, so a short day can touch three unrelated things.

## Proposed (at most three tasks)

- **A. Apply uses only what's open.** Comp is offered only once a chord unit is open (stage 3 or later); before that, a short day's Apply is Jam with today's scale. Pure change in `today.ts`, tested.
- **B. New items to criterion.** A new item, or one rated Again, comes back later the same session (after a few other drills) until it's played once unaided, capped at about three tries. Pure change in `session.ts` plus the store's queue.
- **C. A comping ladder.** Comp's steps as chips, like the lick ladder: roots on the changes, guide tones or shell, full voicing; the backing waits for each chord before the in-time run on the tempo ramp. Only the in-time run is rated. Needs a taste check.

Gap 4 is mostly closed by A; the rest goes to the backlog.

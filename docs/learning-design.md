# Learning Design

How Keyflow teaches, and why. Phase files link here. Change it by proposing the change and logging it in `PLAN.md`.

## Honesty note

There is little rigorous research on piano-learning apps specifically. Keyflow is built on **general, well-established findings from learning science and motor-skill research**, applied to piano. Don't claim in the app or README that Keyflow is "clinically proven" or cite specific effect sizes. Describe the principles instead. If a claim needs a citation, look it up and verify it before adding it.

## Principles → features

| Principle | What it means | Where Keyflow uses it |
|---|---|---|
| **Retrieval practice** | Recalling something strengthens it more than re-reading it. | Drills ask you to *produce* the chord or scale on the keys, not just recognize it. |
| **Spaced repetition** | Reviews spread out over growing intervals beat cramming. | Every skill item is an FSRS card, and the session builder serves what's due (Phase 2). |
| **Interleaving** | Mixing related skills feels harder but transfers better than practicing them in blocks. | Drill queues mix keys, chord qualities and inversions. The same item never appears twice in a row. |
| **Desirable difficulty / adaptive challenge** | Learning is best when you succeed most of the time, but not always. | Difficulty adapts toward a target success rate of roughly **80–85%** (a starting value, tuned with real data). |
| **Immediate, specific feedback, then fading** | Beginners need instant feedback; constant feedback later breeds dependence. | Per-note feedback at first. Hints and highlighting fade as an item stabilizes (see the hint ladder). |
| **Automaticity** | Fluent playing needs skills that are fast and effortless, not just correct. | **Response time** is graded, not just correctness. An item is mastered only when it is quick. |
| **Tempo ramping** | Accuracy first at a slow tempo, then speed it up. | Scales, comping and licks start slow and speed up about 5% after each clean pass. |
| **Chunking** | Experts see patterns (shapes, progressions), not single notes. | Teach chord *shapes*, Roman-numeral progressions and licks as units. |
| **Variable practice** | Practicing a skill in varied contexts makes it more transferable. | The same chord in different keys, inversions, registers, grooves and tempos. |
| **Distributed short sessions** | Several short sessions beat one long one. | Every day, even a 5-minute one, is a few drills and then some playing (P14-T5). |
| **Production (say it aloud)** | Saying an item aloud makes it more memorable than reading it silently (the production effect), partly because it stands out, so it works best on new material. | Learn asks you to say each note's name as you press it. A new chord or scale's repeat in a session, and the unaided retry after its answer step, ask for the names aloud without giving them. It's a cue, never graded, and never on a known item's review (P11-T4). |
| **Adult motivation (autonomy, relevance)** | Adults learn best when they choose and the material matters to them. | You pick focus areas. Content is the music you want: funk and soul soloing, comping, bass. Jamming is always one click away. |

## Skill items

Everything learnable is an **item** with an ID and its own FSRS card. One item is the smallest unit that can be scheduled.

ID scheme: `<type>:<segments…>`, colon-separated. The segments depend on the type. Chord and scale items follow `<type>:<root>:<quality>:<variant>`.

**Shared quality vocabulary** (use exactly these ids everywhere):
- chords: `maj`, `min`, `dim`, `aug`, `sus2`, `sus4`, `maj7`, `m7`, `7`, `m7b5`, `maj9`, `m9`, `9`, `7sus4`
- scales: `major`, `minor`, `minPent`, `majPent`, `blues`, `dorian`, `mixolydian`
- variants: `root`, `inv1`, `inv2`, `inv3`, `any`, `asc1`, `desc1`, `updown1`, the soul voicings `guide` (3rd and 7th) and `rootless` (a 9th chord's 3rd, 5th, 7th and 9th), whose root may be added or left out, and `contrast` (minor only: the same root's major first, then the one key that makes it minor, P4-T17)

Examples:
- `geo:F#`: find F♯ anywhere on the keyboard
- `chord:E:min:root`: E minor triad, root position
- `chord:E:min:inv1`: E minor triad, 1st inversion
- `chord:D:min:contrast`: D major, then make it minor (move one key)
- `chord:F:m7:any`: Fm7, any voicing
- `scale:A:minPent:asc1`: A minor pentatonic, ascending one octave
- `rn:G:major:vi`: the vi chord in G (chord in key; a minor key writes `rn:A:minor:bVII`)
- `chord:D:m7:guide`: Dm7's guide tones, F and C (the root optional)
- `chord:D:m9:rootless`: Dm9 as F A C E (the root optional)
- `prog:ii-V-I:Bb`: ii–V–I in B♭
- `ear:degree:5`: hear scale degree 5 in a key
- `ear:phrase:major`: play back a short phrase from the major scale, by ear (P4-T3; pools `home`, `major`, `blue`)
- `ear:key:minor`: find home in a minor groove looping in a random key (P4-T5; also `major`)
- `solo:space`: a soloing exercise (P4-T2), one goal over 8 bars of any groove in any key
- `lick:<lickId>:<key>`: an original lick in a key (Phase 6)
- `sound:cutoff`: match a Lab Synth knob by ear (P6-T7; one per knob the lab teaches)

Items unlock along a **curriculum graph** of prerequisites (Phase 2): the white keys, then **one groove at a time** (P13-T2), then the same material in all 12 keys, in **stages** (P2-T40, P2-T41).

**The groove sets** open once the white keys are stable. Each holds one groove's scale and chords in its own key, in this order:

- **Set 1, the Electro-funk vamp in D minor (i7–IV7):** D minor pentatonic; D minor and G major; Dm7 and G7; the D blues scale; the guide tones of Dm7 and G7; D Dorian.
- **Set 2, the Soul groove in E♭ major (Imaj7–vi7–ii7–V7):** E♭ major pentatonic; E♭ major, C minor, F minor and B♭ major; E♭maj7, Cm7, Fm7 and B♭7; the E♭ major scale.

A set is **one gate**: the next opens when half of its items are settled, counted across the whole set. An item is settled when it is stable, or once it has been practised 4 times over more than two days (`UNLOCK.tries`), stable or not, so a few stubborn items can't stop new ones for weeks. The white keys count the same way for the sets. The black keys' names fill the places a set leaves in a session. No 12-key item opens until both sets have passed. While a set is being learned, Today's solo block stays on its groove and in its key. **The playing waits for the first groove** (P13-T10): the drills open set 2 by the rule above, but Today's solo, Comp and Answer the groove blocks stay on the vamp in D minor until Target the 3rd and the vamp's progression have each been rated Good once, a block's later runs included (Good means no help on the keys). A lick you practise gets a block only in a place those leave. Until then a 15-minute day's one block is solo and Comp in turn. In set 1 it offers these, in this order when new (P13-T9, P14-T4): Three-note solo, Slide into it, the lick Pocket pickup (one syncopated cell on three notes, played from memory), Rhythm motif, Target the 3rd, and Bend into it once a pedal has been pressed on any visit (it bends a held note up to the scale's next one, so every full bend is in the scale). From set 2 it offers every exercise. What's due goes first, then a new one, then the one unplayed longest, but never the last block's exercise again while there's another, and while a new one waits, never due ones twice running: one that's often missed can't keep the rest of a short set away. A lick left before its rated pass lets the next new one by. Target the 3rd opens in a scale that holds every chord's 3rd (D Dorian in set 1), and isn't offered over a groove none of whose scales do.

**The stages**, without the items the sets hold:

1. Note names on the keyboard (`geo:`)
2. The scales of each key: major and natural minor first, in all 12 keys side by side (D major, D minor, E♭ major…), then the pentatonics, blues, Dorian and Mixolydian
3. Major and minor triads in root position
4. Chords in a key (Roman numerals, the functions)
5. 7th chords (and the Roman-numeral 7ths, which need them)
6. The triads' variations: major to minor on the same root (the contrast drill) first, then diminished, sus2 and sus4, then first and second inversions, which wait until major and minor triads are stable in all 12 keys (P4-T17)
7. Soul voicings (P3-T3): guide tones of the 7ths, the 7ths in 2nd inversion (a root moving up a 4th, the commonest move in the progressions, lands smoothest there from root position and back), rootless 9ths after their guide tones, and 7sus4
8. Progressions (`prog:`, P3-T4): six chord changes in all 12 keys, the grooves' keys first (D, E♭, D♭, F), then around the circle of fifths. They need the Roman-numeral 7ths, except the groove sets' two (the Dorian funk vamp in D, the I–vi–ii–V turnaround in E♭), which Today's Comp block opens with the set's chords (P13-T3). Comp's runs play them (P3-T11): a session skips them, and Comp's Chords picker marks the due ones.

**Soloing exercises** (P4-T2) are in no stage or track: each `solo:` item is made by its first run in Jam and comes back spaced, marked due in Jam's Exercise picker, never in a session (they are opt-in). Met is Good (Hard with help on the keys, P12-T1), not yet Again, and their ratings don't pace the drills' new items. One never rated opens on **Hear one** (P14-T3): an example solo that meets the goal, then a line that asks for an answer to it, not a copy. It rates and logs nothing.

**Licks** (P6-T4) are opt-in in the same way, except set 1's Pocket pickup, which Today's solo block offers (P13-T9): a `lick:` item is made by its first from-memory pass in Jam's Licks panel and comes back spaced, marked due in its picker, never in a session, and its ratings don't pace the drills' new items. A lick is learned on a ladder (listen, play along slowly with the keys shown on the tempo ramp, at tempo as the keys fade, from memory, then jam with it), and only the from-memory pass is rated. Going back to the keys shown (a play-along pass) before it is hint level 2, not 3, though the keys are the answer: the from-memory pass itself shows nothing, so it is still recall. Listening first is 3, the lick heard just before.

**Sound matches** (P6-T7) are opt-in too: a `sound:<knob>` item is made by its first round of the Sound lab's Match a sound and comes back spaced there (due knobs first, then new ones in the lab's order), never in a session, and its ratings don't pace the drills' new items. A target Lab Synth patch plays and you turn one knob, or two once both are settled (FSRS stability of 7 days, as unlocks), until yours sounds the same. Each knob is judged by slider travel (12% is a match), a choice knob by its choice, and rated on its own: Easy within 5% on the first check, Good on the first check (a choice: Good), Hard after a miss's direction ("Brighter: turn Cutoff up.", never the value; for Waveform and Sub path, whose few choices any word would name, only "Not this Waveform"), Again when Show me put the target on, which the next round asks again.

Beside the stages, the **ear track** (P4-T4): scale degrees by ear, home and the tonic triad (1, 5, 3) first, then 2, 4, 6, 7, then the soul and blues notes (♭3, ♭7, ♭5), then ♭2 and ♭6; and a phrase to play back from each of the first three units' notes (call and response, P4-T3): 1, 3 and 5 straight after those three open, the others once their unit is stable, 2 to 5 notes long, one length shared by the phrase items, growing after an Easy or three right in a row (an answer whose notes a hint showed doesn't count) and shrinking after an Again, which settles near 80% right when attempts come back to back (slower at FSRS's spacing); and, after 1, 5, 3, their phrase and the major and minor chords, finding home in a groove looping in a random key (P4-T5), minor grooves first. It waits only for the white keys, since every answer is played, and opens one item a session; ear items make up at most about a third of a session (the user, 2026-12-04).

A stage's new items open only once the stage before is **stable**: every unit in it has half its items (`UNLOCK.share`) at an FSRS stability of 7 days or more (`UNLOCK.stableDays`), the same rule a unit's prerequisites use. Within a stage the graph still applies (the black keys after the white keys; `chord:*:7:any` after the major triads and the m7 chords). An earlier stage's remaining items open before the next stage's.

Why the sets come first (P13-T2): the learner's priorities are to solo, then to comp. Going through 12 keys of scales and then of triads put the first comping about 40 to 60 practice days away and moved the solo block to a new key nearly every day ([review of 2026-12-22](design/review-2026-12-22.md)). One groove's scale and chords are enough to solo and comp over it within the first days, and each new item is used the day it opens.

Why the stages run in this order: the learner found sessions that jumped from a scale to a maj7 to "iv of F" too scattered, and wants the keyboard known first, then the basic chords, then functions, then the richer chords. New material arrives in one area at a time, so each new item builds on something already known. The major and minor scales come first because the keys are named for them, and the pentatonics and modes are read off them. Only major and minor triads stand between the scales and the functions, since every Roman numeral drilled (ii, iii, IV, V, vi; iv, v, ♭III, ♭VI, ♭VII) is one of them; a diminished numeral (vii°, ii°) would need the diminished triads, so it would sit in stage 6 with them, the way the Roman-numeral 7ths wait for the 7th chords. Inversions, sus and diminished come after the 7ths, as variations on chords already known.

How this sits with interleaving: staging limits what is **new**, not what is **reviewed**. Due reviews from every opened stage keep coming in each session, mixed as before, so practice still interleaves across everything learned so far. Items already opened in a later stage (from before the staging, or from Learn's Drill this) stay open with their schedules; nothing new opens there until its stage comes. The cost is pace: a stage waits on 7-day stability. Replaying made-up learners with assumed ratings, the white keys already known (P13-T2), the second set opened at practice day 5 to 10, the 12-key scales at about day 10 to 17, and the 12-key triads at about day 37 to 46. With a quarter of the ratings Again the triads came at day 46 to 72, and these stages, which have no rule against it, went up to 20 daily sessions with nothing new. The triads stage is then 18 items, so the functions follow two to three weeks later (six sessions to open them, then the wait for stability; an estimate, not measured). A learner who was past the scales before the major and minor scales were added (P2-T41) goes back to stage 2: their open items stay and keep coming as reviews, and new items are the major and minor scales until half of them are stable. The stage is worked out from today's stabilities, so a lapse that drops an earlier stage's unit below half pauses new items until that item is stable again; reviews and Practice more carry on meanwhile.

## Grading → FSRS rating

Each attempt produces a rating:

| Rating | Condition (starting thresholds, tunable) |
|---|---|
| Again | Wrong after the full hint ladder, gave up, **or needed hint level 3 (the answer was shown)**, even if it was then played correctly |
| Hard | Correct but slower than the **target time**, or needed hint level 1–2, **or a miss marked the key to play** (P4-T18: the held notes and the mark are the answer) |
| Good | Correct with no hints, within the target time |
| Easy | Correct with no hints, under half the target time, no wrong notes |

Starting target times: single notes 2 s, triads 3 s, 7th chords 4 s, one-octave scales measured at the target tempo. Store the thresholds in config, not in code.

A comping run (P3-T11) is rated by its spans instead (`RUN`, `src/practice/comprun.ts`): Again under half the chords right, Easy with every chord right, 90% on time and no big leap, Good with 7 in 8 right and 75% on time, else Hard. With a rhythm pattern (P3-T5), "on time" is also the share of its hits caught, out of its hits or of yours if you struck more, so striking every 16th isn't the pattern; accents aren't rated yet. Help on the keys during the run is its hint level and caps it at Hard (never Again: the voicing shown still has to be played in time).

## Hint ladder (scaffold, then fade)

When an attempt stalls, hints appear in steps. **The delay before the first hint grows with the item's FSRS stability**, so well-known items get time to be recalled unaided.

1. **Anchor:** highlight the root key.
2. **Method:** a ruler on the keys, the anchor lit and counts 1…n on the keys above it, to the octave (past it for 9ths), and the hint line gives the tones' places on it and nothing else ("From D: 3 and 7 keys up.", P4-T20). Nothing above the anchor is lit, so step 2 helps without giving the answer away.
3. **Answer:** show the full shape on the keys, then ask for it again unaided.

Using a hint caps the rating (see the table). The goal is that the learner can **work it out alone** (step 2), then eventually **just know it**.

## Session structure

- **Core, "Drills" (up to 10 min; 2 on a 5-minute day):** due reviews first, then 2–4 new items. A 5-minute day takes its eight most overdue (about a third ear items at most), and new items wait for days its reviews leave room for, so reviews can't pile up; the plan says so only once more wait than the next such day could take.
- **Every day has playing in it** (P14-T5): 15 minutes is the default, and a 5-minute day is Core, then one 3-minute block on today's groove, solo and Comp taking turns.
- **A new item reaches one unaided success before the session ends** (P11-T2: retrieval to a criterion, then spaced relearning). A new item not played unaided (below Good), or any item rated Again, comes back after two other drills, up to three tries a session. Only the first try is rated; repeats are logged as practice and move no schedule.
- **Apply:** jam or comp with today's material, for example soloing with the scale just reviewed. Apply uses only what the learner has opened (P11-T1): no comping before a groove's chords or a progression are open, and a slot nothing open fills is Answer the groove (P12-T2: call and response, keys dark), or an ungraded jam on a swing-8 groove. The Comp block opens a progression on Comp's ladder (P13-T3): the one today's groove plays while it has never been rated (at Roots), then a due one, then today's groove's again; only a groove no progression matches keeps its own chords, unscored. Once comping opens, Answer the groove gets a block of its own at least one practice day in four (P13-T2), beside comping, not instead of it. Practice blocks start dark (P12-T1): help on the keys is asked for (Show the keys) and counted as the run's hint level.
- **A block lasts until you’ve practised** (P13-T6: feedback is only worth giving if the next try can use it). After a run the block stays in its mode with the verdict, one suggestion, and Again beside Next. Again is the step until the goal is met (an exercise or Answer the groove met; a Comp In time run or a lick from memory rated Good) and a third of the block’s minutes have passed (P13-T10: one good 20-second run isn’t practice yet), or until the minutes are up. A goal met early counts from then on, whatever the later runs do. A Comp block that opens at In time turns the tempo ramp on where the last passing run left it, so the tempo builds from day to day. A lick's play-along pass counts as a run too, unrated, so its block has a Next before the lick is known (P13-T9). Only an item’s first run in the block is rated: the later ones are logged as repeats and move no schedule, as in a session, since a try straight after the correction says little about next week.
- **Free play (optional, open-ended):** jam mode, sound lab, songs.
- Keep streaks gentle: show consistency, but never punish a missed day.

## Feedback tone

- In jam mode, out-of-scale notes are **dimmed, never red**. In improvising there are no wrong notes, only choices.
- Post-take feedback gives **one** concrete suggestion, not a report card.
- Drills can be strict. Jamming is never graded unless the user opts into a solo-coaching exercise (Phase 4).
- **A miss leads with one action on the keys** (P4-T18): "Middle note one key up: F → F♯.", "Start from D.", "Play G, not A.", the drill's most prominent line, with the key to play marked on the keyboard and what was played under it in a few words ("You played D minor."). No key counts and no white-key map at the miss: the hint ladder's ruler keeps the counts, and the map sits in Learn and the contrast drill. Chords in a key get no action, which would answer the riddle.
- **The why comes after the answer**: the chord played, then the one asked ("D minor… D major."), heard in turn on the prompt piano, then one fixed sentence for the pair, worded the same every time ("Major and minor share the root and top note. Only the middle note (the 3rd) moves: 4 keys up from the root for major, 3 for minor."). Only for two qualities on the same root one key apart; any other miss has none.

## Instructional-design checklist

Every task that adds or changes a learner-facing line, hint or screen applies these, and every review checks them (P4-T19, 2026-12-05). Each rule rests on a principle named in brackets; the audit that drew them up is [`design/audit-2026-12-05-instructional.md`](design/audit-2026-12-05-instructional.md).

1. **One model per idea.** A chord's or a scale's shape is counted the same way everywhere it appears (Learn, the formula line, the hints, the miss, the why): keys counted up from the root, as the ruler marks them, in one unit. A test holds the words' numbers to the ruler's. [cognitive load; signalling]
2. **A miss leads with one action on the keys**, the stage's most prominent line under the prompt, its key marked; what was played comes second, in a few words. Ear games too: a direction that doesn't give the answer away. [formative feedback: specific, actionable]
3. **Feedback is true of this attempt.** A line about speed shows only when the answer was slow; a line about help shows only when help was used. A test plays the case that would make it false. [formative feedback: accurate]
4. **During an attempt, at most two lines of feedback**, and a new one replaces the old: hints and miss lines never stack. [cognitive load; segmenting]
5. **The why comes before or after the task, never between tries.** Rules and explanations live in Learn, an intro line before a first drill, or under Right. [4C/ID: supportive information before or between tasks, procedural information just in time]
6. **Words that name keys sit beside those keys marked.** A line naming a key, a note or a move has the keys it names marked on the canvas while it shows. [contiguity; dual coding]
7. **Every line on a drill stage is about the item asked.** Setup nudges, credits and general facts are small and to the side; a fact about other chords or keys doesn't share the stage with a drill. [coherence]
8. **Don't say twice what the keys already show.** A hint points at the ruler's marks or lists numbers, not both in full. [redundancy]
9. **Help fades: anchor, method, answer, then an unaided retry.** The first hint waits longer as the item settles, and the answer step is always followed by one try on your own. [worked examples and fading]
10. **A term is named before it's used.** Root position, the 3rd, guide tones and rootless appear in a prompt only once Learn or an intro line has said what they are. [pre-training]
11. **After a run or a take, one suggestion.** Numbers that measure it stay smaller and to the side and never add a second suggestion. [this doc's feedback tone; formative feedback: manageable]
12. **New material ends in use.** A session or drill that adds something offers one musical place to use it (Jam with the scale, Comp with the chord). [Merrill: application; Gagné: transfer]

# Curriculum: from following the keys to knowing what you play (2026-12-10)

Trigger: after a 30-minute Today, the user said Three-note solo and Jam give little value. "I'm playing the music by looking at it but I'm not actually learning, understanding or retaining information. The only information I retain is during the start of the session where I'm quizzed."

**Data:** there's no backup export in `local/` (its `.json` files are song analysis and tooling), so this report has no review logs behind it. It doesn't know the learner's current stage, their Again items or which hints never fade. The 2026-12-08 research ([`research-2026-12-08-practice-granularity.md`](research-2026-12-08-practice-granularity.md)) covered spacing, interleaving, retrieval to a criterion, 4C/ID, expertise reversal and error correction, and this report doesn't repeat it. It adds what that report didn't cover: what the keys show while you play, and the ear.

## What Keyflow does now

**Today** (`src/practice/today.ts`, P7-T1, P11-T1) offers 5, 15, 30 or 60 minutes:
- **Core** is `planSession`'s plan:
  - up to 20 due reviews, most overdue first and interleaved, then 2 to 4 new items set by the recent success rate;
  - ear items capped at about a third of the session;
  - a new item, or one rated Again, comes back after two other drills until you play it unaided once (P11-T2);
  - new chords and scales carry a "say the names" cue (P11-T4).
- **A 30-minute day** is Core plus two Apply blocks.
- **A learner in the note-name and scale stages** opens no chords, so only Solo qualifies (P11-T1). Their day is Core, then a soloing exercise in today's scale, then an ungraded jam in the same scale. The exercise is the first one not yet tried, in list order, and the first in the list is **Three-note solo**. That matches what the user describes.

**The opening quiz is Core.** Each drill asks you to *produce* something on dark keys: a note name, a scale, a chord, a chord in a key, a scale degree heard after a cadence (`ear:degree`), or a 2 to 5 note phrase to play back (`ear:phrase`, call and response). Help comes as a ladder (the root, then a counting ruler, then the answer and an unaided retry). Using help caps the rating, and every attempt is an FSRS review. Nothing is lit before a hint: `OnscreenPiano` passes the training-wheels level only in Jam, Comp or Song mode and never during a drill.

**Three-note solo** (`src/practice/exercises.ts`) plays 8 bars after a count-in. The check is that you played at least 8 notes on exactly three pitch classes. It doesn't check which three, how they sit on the chords, or whether you could name or hear them. Met is Good and not met is Again. `exerciseResult` always logs `hintLevel: 0`.

**Jam's Help on the keys** (`GroovePanel.tsx`, `music/highlight.ts`) defaults to level 3, "Tags with names" (P1-T4, a taste decision, and P2-T37):
- every chord tone gets a tag in its degree's colour (P4-T7), with its name;
- the other scale tones are named;
- the rest are dimmed;
- all of it is drawn half a beat ahead of the chord.

Opening an Apply block leaves the level as it is (`state/apply.ts`), and a free jam logs nothing. Comp, by contrast, counts Help on the keys as the run's hint level and caps it at Hard (`state/comprun.ts`).

**Licks** (`src/practice/licks.ts`) climb a ladder: Listen, slow with every key shown, at tempo with the keys fading, from memory (the only rated pass), then jam with it. There are 25 original licks, each an item per key. They're opt-in, and there are none for the swing-8 grooves.

**Backlog (the user, 2026-12-10):** the tags, already coloured by degree, will also show the degree as a Roman numeral beside the note name.

| Part of the day | What you do | What the keys show | What's graded and logged |
|---|---|---|---|
| Core drills | Produce a note, scale or chord; play back a heard degree or phrase | Nothing until you ask; then the ladder | FSRS rating, time, hint level, wrong notes |
| Three-note solo | Any three notes, with rhythm | Every chord tone tagged and named, half a beat ahead | Notes ≥ 8 on exactly 3 pitch classes; hint always 0 |
| Free jam | Anything | The same | Nothing |
| Lick | Copy, fade, recall | All keys, then fewer, then none | The from-memory pass only |

The user retains the part where the keys are dark. The screen answers everything else before it's asked.

## Why it isn't sticking

**1. The lit keys turn recall into visual search.** With every chord tone tagged and named half a beat early, playing "good notes" over a groove takes no knowledge of the scale, the chord or the sound. You find a tag and press it. That is the pattern the **guidance hypothesis** describes. Help given on every trial improves performance during practice and can weaken learning, because the learner relies on it instead of their own sense of the movement (Salmoni et al. 1984; Winstein & Schmidt 1990 found feedback on half the trials retained better than on every trial; both via [a 2010 review](https://www.frontiersin.org/articles/10.3389/fpsyg.2010.00190/full)).

**The evidence is weaker than the story, and three findings show it:**
- A 2022 meta-analysis found no reliable effect of reducing feedback frequency ([McKay et al. 2022](https://doi.org/10.31234/osf.io/v2cp7)).
- A CHI 2026 VR piano study found that a ghost hand which fades as you play well held accuracy at a retention test, while a fixed ghost lost about 9 points of pitch accuracy ([Hsieh et al. 2026](https://arxiv.org/html/2603.06253v1)). But the retention test came after only 10 minutes, and the piece was a set melody.
- For Synthesia-style falling notes, the one sizeable comparison found Synthesia best for learning beginner songs and retaining them at 7 days ([Cremata & Powell 2016](https://digitalcommons.montclair.edu/cali-facpubs/8)). The page doesn't say whether the 7-day test was played with the visualisation on.

I found no study of light-following for improvisation. So the claim isn't "lit keys are proven to harm". It's narrower and rests on the code: **the task as built can be done without retrieving anything**.

**2. What isn't generated isn't strengthened.** The **generation effect** is that information you produce yourself is remembered better than information you are given: about 0.4 SD across 86 studies ([Slamecka & Graf 1978](https://andymatuschak.org/prompts/Slamecka1978.pdf); [Bertsch et al. 2007](https://pubmed.ncbi.nlm.nih.gov/17645161/)). **Retrieval practice** strengthens what you recall, more than restudying does ([Roediger & Karpicke 2006](https://pubmed.ncbi.nlm.nih.gov/16507066/)). Core is built on both, and it's the part the user retains. Jam and Three-note solo use neither. Nothing in them asks the learner to come up with a note, a name or a sound.

**3. Nobody commits before hearing.** Trying to answer, even wrongly, before being shown improves what's learned from the answer: the pretesting effect ([Kornell, Hays & Bjork 2009](https://pubmed.ncbi.nlm.nih.gov/19586265/); [Richland, Kornell & Kao 2009](https://pubmed.ncbi.nlm.nih.gov/19751074/)). Jam never asks "what will this be?" Expert improvisers plan the next phrase, monitor and evaluate it, while novices think a couple of notes ahead ([Norgaard 2011](https://repositories.lib.utexas.edu/handle/2152/17893?show=full), and a 2017 study that applied his framework to developing players). The app gives no place to plan.

**4. Help is free, so it never fades.** Comp counts help as a hint and caps the rating at Hard. The soloing exercises log hint level 0 whatever the keys showed, and Jam logs nothing. FSRS therefore schedules Three-note solo as if it was played unaided. Practice made harder in the right way is what **desirable difficulties** means ([Bjork & Bjork 2011](https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf)). At level 3, Apply has none.

**5. The exercise trains the wrong layer for this learner.** Restriction exercises (three notes, play two and rest two, space, motif) are a common teaching device. A Berklee column, for example, argues for limiting yourself to chord tones in plain rhythms ([Berklee, "Focus on the Framework"](https://www.berklee.edu/node/2339871)). They assume a player who already hears and knows the material. This learner doesn't, and with the tags on can pick three lit keys, get a Good and learn nothing about E minor.

**6. Core and Apply don't connect.** Core drills E minor pentatonic as a run, and Jam then shows the same scale lit, so Apply never asks you to *use* what Core taught. The ear track lives only in Core, and Jam never asks you to hear anything.

## How top musicians are taught

**Sound first, then the name, then the symbol.**
- **Gordon's Music Learning Theory** orders skills from hearing and singing back patterns (aural/oral), to naming them with syllables (verbal association), to recognising them by name, and only then to improvisation and theory ([Gordon MLT](https://en.wikipedia.org/wiki/Gordon_music_learning_theory)). "Audiation" is his word for hearing music in your head. As the earlier report noted, the sequence rests more on theory than on experiments.
- **Kodály** teaching uses movable-do solfège, where a syllable names a note's *function* in the key and not its pitch, before any written symbol ([Kodály method](https://en.wikipedia.org/wiki/Kod%C3%A1ly_method)). For Keyflow, scale degrees (1, ♭3, 5) are the no-notation version of movable do.
- **Some direct evidence:**
  - Adding 10 to 15 minutes of ear-playing and improvisation to instrumental lessons raised performance scores (Azzara 1993, via [a secondary review](https://journalhosting.ucalgary.ca/index.php/cjnse/article/view/75284/56372); uncertain).
  - Musicians with vernacular backgrounds (pop, rock, church) played heard melodies back in fewer tries than classically trained ones, and singing back took fewer tries than playing back ([Woody & Lehmann 2010](https://bvbvf1.bib-bvb.de/vufind/PrimoRecord/cdi_proquest_journals_603218323/Details)).
  - McPherson's model treats playing by ear as foundational among the five performance skills, improvising included ([McPherson's five measures](https://findanexpert.unimelb.edu.au/scholarlywork/1231874-the-assessment-of-musical-performance--development-and-validation-of-five-new-measures)).

**Hear it before you play it.** Hal Galper's *Forward Motion* builds lines toward *target notes* on beats 1 and 3, approached from further and further away. The student sings the target line in their head first (from his "Rhythmic Forward Motion" text, via search summaries). His rule is that you can't play anything you can't hear first ([Galper](https://www.halgalper.com/?p=624)). Barry Harris's sixth-diminished scales are documented by students ([example](https://medium.com/beyond-music-theory/the-barry-harriss-6th-diminished-scale-74e18e9b918d)). That he taught by having workshop students play his phrases back, with half-step scale rules that put chord tones on the beat, is general knowledge, with no source confirmed.

**Vocabulary, learned by ear, then moved and varied.** Berliner's study of jazz musicians describes improvisation learned like a language: absorbing phrases from records, playing them back, building a vocabulary, then reshaping it in new contexts. One chapter is "Getting Your Vocabulary Straight" ([Berliner 1994](https://dx.doi.org/10.7208/chicago/9780226044521.001.0001); only its description was read). Lucy Green found that popular musicians learn mainly by listening to recordings and copying them, without notation ([Green 2002](https://www.ucl.ac.uk/ioe/research-projects/2018/oct/adapting-popular-musicians-practices-classroom)). For the funk and soul session tradition my sources are anecdotal. James Jamerson taught himself piano by ear as a child ([Tablet](https://www.tabletmag.com/sections/arts-letters/articles/funk-brother-james-jamerson)), and I found nothing verified on how Motown's sessions used charts. The common teaching sequence, also from practitioners, is to learn a lick by ear, take it through keys, then vary it (rhythm, start beat, target note) until it's yours.

**Guide tones and target notes.**
- The 3rd and 7th define a chord's quality, and from chord to chord they move by a step or not at all.
- Teachers have students play the guide-tone line alone, then decorate it with a scale step or a chromatic approach into each target, with chord tones on strong beats ([Learn Jazz Standards](https://www.learnjazzstandards.com/blog/learning-jazz/jazz-theory/use-guide-tones-navigate-chord-changes/); [Premier Guitar](https://www.premierguitar.com/lessons/jazz/all-about-guide-tones?rebelltitem=2)).
- For comping, the same guide tones are the left hand's shell, and rhythms are learned by copying records (Green, Berliner).
- Keyflow's Comp ladder (roots, shells, full voicing, in time) already follows this order.

**Deliberate practice and mastering the minimum.** Ericsson's deliberate practice is effortful practice on what you can't yet do, with a specific goal and feedback (Ericsson et al. 1993, as the meta-analysis describes it). That meta-analysis puts it at about 21% of the variance in music performance: important, but not everything ([Macnamara et al. 2014](https://pubmed.ncbi.nlm.nih.gov/24986855/)). Kenny Werner's *Effortless Mastery* argues for playing a little material completely and effortlessly, not a lot of it partly ([Effortless Mastery](https://en.wikipedia.org/wiki/Effortless_Mastery)). For Keyflow that means a few phrases owned by ear in several keys.

**What separates understanding from pattern-following**, as these traditions agree:
1. you can **name** what you play, by function (a degree, a chord tone);
2. you can **predict** a sound before it plays, and hear a phrase before you play it;
3. you can play it **with nothing on the screen**;
4. you can play it **in a new context**: another key, chord or groove;
5. it **comes back over days**.

Core does 1, 3 and 5. Three-note solo and Jam do none of them. Only two of these reach Apply: solo items are spaced (5), and a lick's from-memory pass is on dark keys (3).

## A curriculum for Keyflow

**The rule for every stage:** *hear it, name it, play it with the keys dark, use it in a groove, then move it.* Help is something you ask for. It shows for a bar and is logged as a hint. Mastery is always shown with the keys dark, in a context the learner hasn't practised that exact item in, and on a later day.

The drill stages in `curriculum.ts` stay as the hands' vocabulary. The stages below are what Apply does beside them, gated by them as P11-T1 gates Apply now.

| Stage | What is learned | How it's practised in the app | Mastery shown by |
|---|---|---|---|
| **A. Home and 1, 3, 5** (from the white keys on) | Hearing home in a groove; 1, 3 and 5 by ear and by degree name | `ear:key`, `ear:degree` 1/5/3 and `ear:phrase:home` (all exist). New: in Jam, the groove plays a 1–2 bar call from 1, 3 and 5 and you answer by playing it back, keys dark | Play-backs right in 3 keys over 2 days with no help |
| **B. Minor pentatonic as degrees** (1 ♭3 4 5 ♭7) over the Electro-funk vamp | The scale as five *sounds* with names, not a run of lit keys | The Core drill as now. Apply: answer the groove's calls from the pentatonic; Three-note solo with the three notes chosen and named first ("1, ♭3, 5"), keys dark | A named three-note solo met, then a play-back of 3–4 notes in a key not drilled that day |
| **C. Chord tones against the change** (the same vamp's i7–IV7) | Which note is the 3rd (and root) of each chord; landing on it | Predict, then play: before each change, play its 3rd during the beat before, keys dark (the change's `toneIndex` is already measured). A guide-tone line in whole notes, then decorated with one approach note | Target the 3rd met with no help in 2 grooves |
| **D. A small vocabulary** | 2–3 licks per groove family, owned | Lick ladder with the ear first: Listen, try it back by ear (keys only on request), name its degrees, from memory, **then a new key**, then **one variation** (rhythm or target), then use it in a jam (#6) | From-memory pass in a key never played on the ladder |
| **E. Guide tones to comping** (once progressions open) | Shells as guide tones moving by step; comping rhythms by ear | Comp's ladder as built, its help rules unchanged. Later, not ranked: the backing plays a 1-bar comping rhythm, and you play it back on the shell | In time run, help off, Good |
| **F. Soloing over changes** | Each chord's scale and target in a soul progression | The existing exercises (space, motif, play two rest two, slide, blue note) with the keys dark, named targets and help counted; `ear:chord` to hear the change | Two exercises met in two keys with no help |
| **G. Songs** | Taking a phrase off a record | Later, not ranked: Song mode's loop and slowdown. Loop 2 bars, play the phrase back by ear, name its degrees, play it in another key | The phrase played in a second key on a later day |

**Where Three-note solo goes:** to Stage B, as "name three, then play them", graded on those three. The other restriction exercises open in Stage F, once the material is known by ear, where they shape a solo instead of finding notes.

**A 30-minute Today in this shape:**
1. **Core** as now (about 10 minutes), ear items included.
2. **Apply 1:** call and response over a groove in today's scale, keys dark (6 to 8 minutes).
3. **Apply 2:** the stage's exercise with a named plan, keys dark, help paid for (6 to 8 minutes).
4. **Carry-over check** (2 minutes): one call from Apply 1, in a different key, and one "what was it?" question naming the degrees of a phrase played. It's rated and spaced.

A 15-minute day keeps only Apply 1. Quizzes now come at the start, inside each Apply, and at the end.

**Sing, then play.** The microphone is out of scope (P11), so singing is an ungraded cue, like "say the names": "Sing it back, then play it." Singing back is easier than playing back (Woody & Lehmann), so it makes a good step before the keys. Every graded form here goes through the keys, so all of it works through the simulated MIDI source.

## What to change, ranked

Ranked by expected learning gain per build effort. **"Approval"** marks a change to what an existing feature delivers, or to a logged rule. The user decides those.

| # | Change | Why (gain) | Effort | Approval |
|---|---|---|---|---|
| **1** | **Apply opens with the keys dark.** An Apply block (and any soloing exercise) starts with Help on the keys Off. A **Show the keys** button lights the current level for one bar and logs it as the run's hint level, capping the rating at Hard as Comp does. `exerciseResult` takes the hint level in place of 0, which gives exercises a third rating (Hard) beside met and not yet | Removes the cause the user names; makes help visible to FSRS; reuses Comp's rule | Small: `apply.ts` sets the level; one button; `exerciseResult` takes a hint argument; a few e2e tests | **Yes.** It changes the level-3 default (P1-T4's taste pick) inside Apply. Free Jam keeps the saved level |
| **2** | **Answer the groove** (call and response in Jam). A new opt-in exercise: the groove plays a 1–2 bar call from today's degrees in its key, and you play it back in the gap. Graded by `ear/phrase.ts`'s note matching, with the length adapting as `phraseLength` does. Replaces the ungraded jam as an early learner's second Apply | The ear track's best item, inside a groove | Medium: the phrase grading exists, but `ear/phrase.ts`'s pools are major-key only, so it needs a minor-pentatonic pool; the call needs scheduling on the groove, as the lick's Listen does | **Yes.** It changes Today's second Apply for early learners |
| **3** | **Name, then play** (Three-note solo). Before the run, the count-in asks you to play your three notes once, keys dark, and the app names them as degrees ("You chose 1, ♭3 and 5"). The run is graded on *those* three. After the run comes one question: "Which did you land on most?", answered on the keys | Commits to a plan (Norgaard), generates names, gives the exercise content beyond rhythm | Small to medium: `checkExercise('three')` takes a chosen set; one pre-run step; one question | **Yes.** It changes what Three-note solo delivers |
| 4 | **Carry-over check** at the day's end: one call from today's Apply in a new key, plus a "name the degrees" question; an ear item (`ear:phrase` in a groove) | Interleaved retrieval at the end; tests transfer to a new key | Medium: a Today block reusing #2's exercise | **Yes.** It changes Today's structure. Keep it outside Core so the one-third ear cap is untouched |
| 5 | **Degrees after, not before.** The backlog's Roman-numeral degree tags show on keys you have *played* (as feedback, for the bar), not on every chord tone ahead | Keeps the user's pick while the naming comes after the learner's choice | Small: the canvas draws the label for held keys | **Yes.** It reshapes the user's 2026-12-10 backlog pick; the degree colours can stay |
| 6 | **Lick ladder, ear first and moved.** After Listen, a by-ear try with the keys dark (help on request) before the slow pass with keys; after the from-memory pass, a "new key" step and a "vary it" step | Vocabulary the way jazz and pop players learn it | Medium: two ladder stages; grading exists | **Yes.** It changes the lick ladder (P6-T4) |
| 7 | **Guide-tone line** exercise: on a two-chord vamp, play only the next chord's 3rd (or 7th) on each change, whole notes, keys dark | Chord-tone hearing; the bridge to comping | Small: a new `checkExercise` case on `changes[].toneIndex` | No: a new opt-in exercise |
| 8 | **Sing-then-play cue** before each call in #2 and before lick play-backs | Cheap audiation prompt; can't be verified | Trivial | No |
| 9 | **Restriction exercises move to Stage F.** Today's "next untried exercise" waits on the stage's material (B for Three-note solo, F for the rest) | Stops the exercises asking for shaping before the notes are known | Small: `today.ts` exercise pick | **Yes.** It changes what Today's Solo block offers |

**The three tasks to take next** (the repo's limit) are #1, #2 and #3. #1 is cheapest and removes the cause. #2 adds the most ear and retrieval inside the groove. #3 makes the exercise the user named teach. #4 to #9 go to `docs/backlog.md`. Once they ship, a backup export can check them: hint levels on `solo:` runs, play-back accuracy, and whether "Show the keys" fades.

**Keep:** Core as it is (FSRS, the hint ladder, the criterion repeats, say the names, the ear track), since it's what the user retains; Comp's ladder and its help-caps-at-Hard rule; the lick ladder's from-memory rating; the restriction exercises, in a later stage; and Jam as free play with the saved Help level, the learner's own choice.

**Logged rules these touch, which need the user's yes:**
- P1-T4's default help level (a taste pick).
- "Jam is never graded unless the user opts in." Answer the groove is opt-in, so the rule holds, but Today would offer it.
- Licks and solo exercises never join a session, and ear items take at most a third of Core. The check sits outside Core, so both hold to the letter. But with #2 and #4, most of a 30-minute day becomes ear play-back, and that share is the user's call.
- The 2026-12-10 backlog pick of Roman-numeral tags (#5).

The swing-8 grooves get no licks or phrase drills (P10-T4), so Stage D, #2 and the calls in Stages A and B run on the 16th-swing grooves only. Everything above uses note names, chord symbols, Roman numerals and scale degrees, with no notation.

## Sources

(sec): read only through a secondary source or abstract.

Learning science
- Guidance hypothesis, Salmoni et al. 1984 and Winstein & Schmidt 1990 (sec): https://www.frontiersin.org/articles/10.3389/fpsyg.2010.00190/full
- McKay et al. 2022, feedback-frequency meta-analysis (sec): https://doi.org/10.31234/osf.io/v2cp7
- Hsieh et al. 2026, VR ghost hand: https://arxiv.org/html/2603.06253v1
- Cremata & Powell 2016, Synthesia (sec): https://digitalcommons.montclair.edu/cali-facpubs/8
- Slamecka & Graf 1978: https://andymatuschak.org/prompts/Slamecka1978.pdf
- Bertsch et al. 2007 (sec): https://pubmed.ncbi.nlm.nih.gov/17645161/
- Roediger & Karpicke 2006 (sec): https://pubmed.ncbi.nlm.nih.gov/16507066/
- Bjork & Bjork 2011: https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf
- Kornell, Hays & Bjork 2009 (sec): https://pubmed.ncbi.nlm.nih.gov/19586265/
- Richland, Kornell & Kao 2009 (sec): https://pubmed.ncbi.nlm.nih.gov/19751074/
- Macnamara, Hambrick & Oswald 2014 (sec): https://pubmed.ncbi.nlm.nih.gov/24986855/

Music learning
- Norgaard 2011 (sec): https://repositories.lib.utexas.edu/handle/2152/17893?show=full
- Gordon MLT: https://en.wikipedia.org/wiki/Gordon_music_learning_theory
- Kodály method: https://en.wikipedia.org/wiki/Kod%C3%A1ly_method
- Azzara 1993 (sec): https://journalhosting.ucalgary.ca/index.php/cjnse/article/view/75284/56372
- Woody & Lehmann 2010 (sec): https://bvbvf1.bib-bvb.de/vufind/PrimoRecord/cdi_proquest_journals_603218323/Details
- McPherson (sec): https://findanexpert.unimelb.edu.au/scholarlywork/1231874-the-assessment-of-musical-performance--development-and-validation-of-five-new-measures
- Berliner 1994 (sec): https://dx.doi.org/10.7208/chicago/9780226044521.001.0001
- Green 2002 (sec): https://www.ucl.ac.uk/ioe/research-projects/2018/oct/adapting-popular-musicians-practices-classroom
- Galper (sec): https://www.halgalper.com/?p=624
- Barry Harris's scales (practitioner): https://medium.com/beyond-music-theory/the-barry-harriss-6th-diminished-scale-74e18e9b918d
- Werner: https://en.wikipedia.org/wiki/Effortless_Mastery
- Berklee, chord-tone limits (sec): https://www.berklee.edu/node/2339871
- Guide tones (practitioner): https://www.learnjazzstandards.com/blog/learning-jazz/jazz-theory/use-guide-tones-navigate-chord-changes/ ; https://www.premierguitar.com/lessons/jazz/all-about-guide-tones?rebelltitem=2
- Jamerson by ear (anecdotal): https://www.tabletmag.com/sections/arts-letters/articles/funk-brother-james-jamerson

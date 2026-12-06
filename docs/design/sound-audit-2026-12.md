# Sound audit and the set's target (P7-T4, 2026-12-05)

The user hears the built-in sounds as **"different worlds"**, **"thin or cheap"**, **"not funk or soul enough"**, with **"weak piano sound variety"** and no **"drum kits ... that create a coherent song"**. This audit measures the sounds as a set, ties each of those phrases to a number (or says which proxy stands in for it), and sets the target P7-T5 (kits) and P7-T6 (keys, leads, basses) rebuild to. It changes no sound.

## How it was measured

- **Where:**
  - `src/dev/audit.ts` renders offline (Tone.Offline) through the engine's own instruments, mixer buses and master.
  - `src/dev/signal.ts` measures. It holds octave bands from an FFT (63 Hz to 16 kHz), the spectral centroid, and a note's attack (to 90% of its peak), its drop while held, and its release (to 30 dB under its level at key-up).
  - `tests/e2e/sound-audit.spec.ts` runs it in Chromium and writes `test-results/sound-audit.json`. Every table below is generated from that file.
- **Before the limiter:** the master's 20:1 limiter at −6 dBFS would flatten the very level differences measured. Instead, how far each sound with a groove pushes past the limiter's threshold is reported separately: that's pumping.
- **Fixed conditions:**
  - Velocity 0.8.
  - Each role plays its own 4 s phrase:
    - a lead a line around C4;
    - a bass the same line around C2;
    - keys two stabs and a held four-note seventh chord from about G3.
  - One held note (1 s) gives the note's shape.
  - Over a groove, the phrase is rooted on the groove's tonic, at its tempo (Wobble Bass's LFO restarts with it).
  - A bass is heard against the groove with the groove's bass off, as "you play bass" does.
- **Two channels:** renders are stereo, and the left channel is measured, as each speaker plays it. Averaging the drums' independent left and right noise would read it about 3 dB low.
- **Octave bands:** they add up to the window's RMS (a unit test holds it), and the 63 Hz band takes everything under it.
- **Note shape:** read from 20 ms windows every 5 ms, longer than a low bass's period, so a steady tone reads steady.
- **Loudness** is plain RMS dBFS, not LUFS: K-weighting would add little at these comparisons and isn't anchored by a test here.
- **Repeatability:** two things vary between runs: the drums' noise and the grand piano's reverb, whose room Tone generates from noise. Two runs differed by up to 0.7 dB (the clap and the grand) and 0.6 dB over a groove. So the render test checks the target with a 1 dB grey zone (`GREY_DB`): a miss by more must be listed, and a listed one must still miss within 1 dB. The tables come from one run.

## The numbers

**Each sound alone.** Bands are dB relative to the sound's own RMS, and the presence band is 2 kHz (1 kHz for a bass).

<!-- PRESETS -->
| Sound | Role | RMS dBFS | Peak | Centroid Hz | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k | Attack ms | Held drop dB | Release ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| funk-lead | lead | -23.8 | 0.28 | 872 | -54 | -41 | -4 | -6 | -9 | -9 | -12 | -27 | -66 | 0 | 9.3 | 130 |
| lab-synth | lead | -30.4 | 0.12 | 936 | -49 | -40 | -4 | -5 | -8 | -11 | -13 | -16 | -44 | 0 | 1.6 | 115 |
| wobble-bass | bass | -22.3 | 0.18 | 88 | -1 | -10 | -13 | -14 | -20 | -29 | -40 | -51 | -64 | 150 | 0.7 | 55 |
| round-bass | bass | -22.3 | 0.19 | 118 | -3 | -5 | -12 | -13 | -22 | -44 | -73 | -90 | -96 | 0 | 0.7 | 65 |
| ep-keys | keys | -19.7 | 0.86 | 388 | -18 | -28 | -3 | -4 | -12 | -30 | -69 | -80 | -86 | 0 | 15.6 | 306 |
| warm-tines | keys | -17.3 | 0.77 | 263 | -13 | -25 | -1 | -9 | -25 | -58 | -88 | -112 | -134 | 5 | 10.8 | 251 |
| grand-piano | keys | -17.4 | 0.98 | 539 | -25 | -25 | -4 | -4 | -9 | -14 | -23 | -51 | -72 | 15 | 20.1 | 351 |
<!-- /PRESETS -->

**The drum kit,** each voice alone at full velocity through the groove's level:

<!-- KIT -->
| Voice | RMS dBFS | Under the kick dB | Peak | Centroid Hz | Decay ms | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kick | -23.8 | 0.0 | 0.39 | 127 | 180 | -4 | -5 | -6 | -20 | -29 | -42 | -56 | -71 | -84 |
| snare | -33.6 | 9.8 | 0.30 | 5441 | 70 | -29 | -19 | -3 | -17 | -17 | -14 | -11 | -9 | -6 |
| clap | -54.5 | 30.7 | 0.03 | 1527 | 60 | -28 | -29 | -20 | -10 | -3 | -5 | -12 | -20 | -30 |
| hat | -48.8 | 25.0 | 0.09 | 13463 | 10 | -107 | -92 | -74 | -61 | -50 | -32 | -17 | -4 | -2 |
| openHat | -42.6 | 18.8 | 0.08 | 13366 | 155 | -107 | -91 | -76 | -63 | -48 | -34 | -15 | -5 | -2 |
| rim | -41.0 | 17.3 | 0.12 | 557 | 15 | -22 | -22 | -18 | -1 | -8 | -34 | -49 | -61 | -70 |
<!-- /KIT -->

**The grooves,** mix and stems (absolute band dB, so stems compare directly):

<!-- GROOVES -->
| Groove | Part | RMS dBFS | Peak | Centroid Hz | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| electro-funk-vamp | mix | -19.9 | 0.64 | 426 | -26 | -26 | -28 | -28 | -31 | -40 | -48 | -45 | -42 |
|  | drums | -25.5 | 0.46 | 603 | -29 | -30 | -32 | -50 | -55 | -50 | -48 | -45 | -42 |
|  | bass | -25.3 | 0.17 | 139 | -30 | -29 | -36 | -38 | -46 | -68 | -97 | -114 | -121 |
|  | chords | -23.7 | 0.42 | 541 | -33 | -54 | -32 | -28 | -31 | -40 | -63 | -97 | -103 |
| soul-groove | mix | -20.7 | 0.72 | 314 | -25 | -27 | -28 | -30 | -37 | -49 | -49 | -46 | -44 |
|  | drums | -27.3 | 0.42 | 644 | -31 | -32 | -34 | -51 | -56 | -51 | -49 | -46 | -44 |
|  | bass | -24.2 | 0.16 | 129 | -27 | -28 | -36 | -37 | -47 | -70 | -86 | -88 | -90 |
|  | chords | -25.3 | 0.38 | 344 | -34 | -53 | -30 | -31 | -38 | -53 | -84 | -95 | -101 |
| slow-jam | mix | -21.9 | 0.67 | 245 | -26 | -28 | -29 | -31 | -40 | -52 | -54 | -50 | -47 |
|  | drums | -28.5 | 0.41 | 409 | -32 | -34 | -35 | -51 | -58 | -55 | -53 | -50 | -47 |
|  | bass | -24.7 | 0.15 | 123 | -27 | -29 | -37 | -38 | -49 | -72 | -93 | -96 | -98 |
|  | chords | -28.0 | 0.32 | 358 | -39 | -43 | -32 | -33 | -41 | -55 | -87 | -93 | -95 |
| neo-soul-drift | mix | -21.4 | 0.60 | 267 | -25 | -27 | -29 | -32 | -40 | -51 | -51 | -48 | -45 |
|  | drums | -28.1 | 0.43 | 558 | -32 | -33 | -35 | -51 | -57 | -53 | -51 | -48 | -45 |
|  | bass | -24.2 | 0.16 | 124 | -27 | -29 | -36 | -37 | -48 | -71 | -97 | -103 | -105 |
|  | chords | -27.3 | 0.26 | 313 | -36 | -42 | -32 | -33 | -41 | -56 | -82 | -85 | -87 |
<!-- /GROOVES -->

**Your sound over each groove:**
- Your RMS over the groove's.
- How far the two together push past the limiter's threshold.
- The octave bands of yours that the groove covers by 6 dB or more.

<!-- OVER -->
| Sound | electro-funk-vamp | soul-groove | slow-jam | neo-soul-drift |
|---|---|---|---|---|
| funk-lead | -3.6 dB, limiter +3.2 | -2.9 dB, limiter +4.9 | -1.8 dB, limiter +3.0 | -2.0 dB, limiter +3.0 |
| lab-synth | -10.4 dB, limiter +2.1, under in 250/500/1k | -9.6 dB, limiter +3.4, under in 250 | -8.5 dB, limiter +2.3 | -8.9 dB, limiter +1.4, under in 250 |
| wobble-bass | -0.9 dB, limiter +1.5, under in 250/500/1k | 0.9 dB, limiter +4.4, under in 250 | 3.0 dB, limiter +3.5 | 2.4 dB, limiter +1.5 |
| round-bass | -0.9 dB, limiter +2.8, under in 500/1k | 0.9 dB, limiter +3.9, under in 250/1k | 2.9 dB, limiter +2.4 | 2.3 dB, limiter +1.6 |
| ep-keys | 1.4 dB, limiter +6.7 | 2.3 dB, limiter +6.1 | 2.6 dB, limiter +5.7, under in 63 | 3.0 dB, limiter +7.4 |
| warm-tines | 2.4 dB, limiter +6.6 | 3.0 dB, limiter +7.5, under in 63 | 4.4 dB, limiter +5.4 | 3.5 dB, limiter +7.3, under in 63 |
| grand-piano | 1.8 dB, limiter +7.2 | 2.1 dB, limiter +7.5, under in 63 | 3.8 dB, limiter +7.2 | 2.0 dB, limiter +6.2 |
<!-- /OVER -->

**Tilt:** each groove mix's 125 Hz band over its 4 kHz band, in dB.

<!-- TILT -->
| Groove | dB |
|---|---|
| electro-funk-vamp | 21.7 |
| soul-groove | 22.2 |
| slow-jam | 26.1 |
| neo-soul-drift | 23.6 |
<!-- /TILT -->

## What the numbers say, phrase by phrase

**"Different worlds":**
- The three keys sound like three instruments from three rooms, measured by their presence (the 2 kHz band against each sound's RMS):
  - the grand piano has presence (2 kHz at −14 dB), a generated reverb room and a 15 ms attack;
  - EP Keys has none above 1 kHz (−30 dB at 2 kHz);
  - Warm Tines is nearly a sine pad (−58 dB at 2 kHz).
- Their centroids span an octave: 263 Hz to 539 Hz.
- Alone at velocity 0.8, the grand's chord peaks at 0.98 before the limiter, the hottest sound in the set.
- The drums are white and pink noise over sine membranes, a fourth world (below).
- Across the set, loudness spreads 13 dB at the same velocity: Lab Synth at −30.4 dBFS, Warm Tines at −17.3.

**"Thin or cheap":** measured by four proxies, since "cheap" has no meter.
1. **Every groove is dark.** Its 4 kHz band sits 22–26 dB under its 125 Hz band, so above 1 kHz there is almost nothing: no hat sizzle, no snare crack, no chord bite.
2. **The drums have a hole from 500 Hz to 2 kHz** (about −50 to −58 dB in every groove). They are a kick and the snare's noise.
3. **Keys pump the limiter.** EP Keys, Warm Tines and the grand piano over a groove push 5.4–7.5 dB past the threshold, so every chord ducks the whole groove. The leads and basses push 1.4–4.9 dB.
4. **The groove bass has no upper harmonics** (Round Bass at −44 dB at 2 kHz). It may well vanish on small speakers, though nothing here measured a speaker.

**"Not funk or soul enough":**
- **The lead sits under the band.** Funk Lead plays 1.8–3.6 dB *under* every groove, and Lab Synth's defaults 8.5–10.4 dB under, buried in 250 Hz–1 kHz. A funk lead sits on top.
- **Wobble Bass's notes peak 150 ms after the key.** The groove restarts its wobble on the beat, so a note on the beat meets the wobble with its filter closed. It opens over the first wobble, and a line played on the beat can sound behind it.
- **The backbeat is weak:**
  - the snare is 10 dB under the kick;
  - the clap 31 dB under (almost silent);
  - the closed hat 25 dB under, so the 16ths a funk groove rides on barely sound.

**"Weak piano sound variety":**
- Three keys, two of them FM electric pianos close in register and tone, and one grand used for ear prompts.
- Nothing plays the parts funk and soul keys play: no clav-like comping, no organ, no reedy electric piano.

**"Drum kits ... that create a coherent song":**
- One synthesized kit plays four grooves from 70 to 108 BPM, from an electro vamp to a neo-soul swing.
- The same 45 Hz membrane kick and noise snare everywhere, so no groove gets the kit its style implies.

## Research: what the sound is, in synthesis terms

These are design notes from synthesis practice, written in words and synthesis terms only. No recording was copied or measured, and every name below is original.

**Keys (the family the user asked for).** These are design hypotheses for P7-T6 to audition, not facts verified here.
- **A tine electric piano:** a sine carrier with a short FM burst at the attack (the bark), stronger with velocity, then a slow bell-like decay. A gentle tremolo or auto-pan is its soul ballad colour.
- **A reed electric piano:** brighter and more nasal, with odd harmonics. It "barks" at high velocity: soft playing round, hard playing biting. It is the funk comping keys.
- **A clav-like pluck:**
  - A bright pulse-like string with a fast decay and no sustain, and a comb-filter "pickup" colour.
  - Optionally a touch-wah (an envelope-followed band-pass).
  - It is the funk rhythm instrument: short, percussive chords on 16ths.
- **A drawbar organ:**
  - Additive sines at the drawbar footages (sub-octave, fundamental, octave, twelfth…), sustained with no decay.
  - A percussive second or third harmonic click on the attack, and a rotary-speaker-style chorus or tremolo.
  - It holds the pads under soul chords.
- **The grand (kept):** the recorded set already passed its check, and it stays for ear prompts and as a keys choice.

**Leads:**
- **A brassy saw lead:** saw and square, a filter envelope with a fast snap, mono with glide.
- **A round sine/triangle lead:** high, smooth, portamento-heavy, a slow vibrato. It is the soul and slow-jam lead.
- **Both sit on top:** presence at 2–4 kHz, and enough level to stand over the groove.

**Basses:**
- **A finger/synth bass with immediate attack:** saw plus sub, a short filter blip per note. It gives the line its definition at 500 Hz–1 kHz on small speakers.
- **A rubbery mono-synth bass:** square plus sub, resonant low-pass, glide.
- **Wobble Bass stays** (its id is in saved settings), with its wobble starting open, so its notes speak on the beat.

**Drum kits:**
- **Tight funk:**
  - A short, punchy kick (pitch drop, little tail).
  - A cracking snare with body at 180–250 Hz and crack at 2–5 kHz.
  - Crisp, short closed hats loud enough to ride 16ths.
  - Dry, no room.
- **Electro machine:**
  - A long sine-sweep kick.
  - A clap from three or four noise bursts a few ms apart plus a tail.
  - Metallic hats (several detuned square waves, high-passed), maybe a cowbell-like two-tone blip.
- **Live soul:** a rounder kick, a warmer snare with ghost notes kept audible, softer hats, a little room (short reverb).

**Sample sets.** Only public domain or CC0 are allowed, licenses as stated on each page (read 2026-12-05):

| Set | Instrument | License (as the page states it) | Size | Use |
|---|---|---|---|---|
| [FreePats synthesizer percussion](https://freepats.zenvoid.org/Percussion/electric-percussion.html) | electronic kit | CC0 1.0 | 1.8 MiB (SFZ WAV) | candidate for the electro kit |
| [Acoustic Kit Two Handed](https://files.renoise.com/forum/downloads/Instruments/Crash_noise_division-Acoustic_Kit_Two_Handed/description.html) | acoustic kit: kick, snare (edge, centre), hats, rim; no cymbals | "CC0, Public Domain" | not stated | candidate for live soul; check the download's size and license file first |
| [FreePats Electric Organ](https://freepats.zenvoid.org/Organ/electric-organ.html) | drawbar, percussive and rock organ emulations | CC0 1.0 | 5.8–12 MiB | reference only: an organ synthesizes cheaply |
| [FreePats FM Synthesized Piano](https://freepats.zenvoid.org/ElectricPiano/synthesized-piano.html) | FM electric pianos | CC0 1.0 | 8.7–24 MiB (SFZ FLAC) | not needed: FM synthesizes live |
| [Karoryfer drum kits](https://sfzinstruments.github.io/drums) (Big Rusty, Swirly, Unruly) | large acoustic kits | CC0-1.0 | 1.6–2.3 GB | too large to ship |
| [Virtuosity Drums](https://sfzinstruments.github.io/drum_machines) | jazz kit | CC0-1.0 | 1.1 GB | too large |
| [VCSL Keys](https://sfzinstruments.github.io/pianos) | pianos and harpsichords | CC0-1.0 | 680 MB | too large; the grand is already in |

Excluded:
- [jRhodes3d](https://sfzinstruments.github.io/pianos/jrhodes3d) (samples CC-BY-NC: not allowed).
- Greg Sullivan E-Pianos (CC-BY-3.0: attribution-only, outside this phase's public-domain-or-CC0 rule).
- The FreePats acoustic kit (CC BY 4.0).
- Salamander Drumkit (CC-BY-SA-3.0).
- SM Drums ("Public Domain" on the index but a custom "free use" licence elsewhere: unverified).

## The target

**Roles and how many:**

| Role | Today | Target | Sounds (ids that exist stay) |
|---|---|---|---|
| Keys | 3 (EP Keys, Warm Tines, Grand Piano) | 5 | tine EP (`warm-tines` re-voiced), reed EP (`ep-keys` re-voiced as the funk comping keys), clav-like pluck (new), drawbar organ (new), grand (`grand-piano`, kept) |
| Leads | 2 (Funk Lead, Lab Synth) | 3 | brassy saw (`funk-lead`), round sine lead (new), Lab Synth (`lab-synth`, its knobs fixed by the file format: level only) |
| Basses | 2 (Wobble Bass, Round Bass) | 3 | finger/synth bass (`round-bass` re-voiced, the grooves' bass), rubbery mono bass (new), `wobble-bass` |
| Drum kits | 1 | 3 | tight funk, electro machine, live soul |

Keys get the most new sounds because the user named piano variety, and comping is their second priority after soloing.

**Shared loudness and tone.** These are in code as `TARGET` in [`src/dev/soundTarget.ts`](../../src/dev/soundTarget.ts), measured as above:

- **Loudness, alone at velocity 0.8:** leads −20, basses −22, keys −20 dBFS RMS, each within ±1.5 dB, so switching sounds within a role doesn't jump.
- **Over every groove:**
  - a lead sits 2 to 8 dB over the groove;
  - keys and basses −4 to +2 dB, so a lead is always on top.
- **Pumping:** groove and you together never more than 3 dB past the limiter's threshold. Every sound misses this today, so the fix is likely set-wide gain staging:
  - the `you` bus or `GROOVE_LEVEL_DB` and the instruments' `levelDb` together;
  - it is an engine change, so a must-pass step in P7-T6's check.
- **Presence:**
  - a lead's 2 kHz band −14 to −4 dB of its RMS;
  - keys −22 to −8;
  - a bass's 1 kHz band −26 to −12.
- **Note shape:**
  - attack at most 15 ms (lead), 20 ms (bass), 50 ms (keys);
  - release 30–300 ms (lead), 30–250 ms (bass), 150–800 ms (keys).
- **Grooves:**
  - each mix's 4 kHz band no more than 18 dB under its 125 Hz band;
  - each kit voice's RMS within 6 dB of the kick (snare), 8 (clap), 15 (rim), 18 (open hat), 20 (closed hat).

**Today's misses.** The render test checks `targetMisses` against `KNOWN_MISSES` (30 entries) within the grey zone:
- the kit's five voices;
- all four grooves' tilt;
- loudness for Funk Lead, Lab Synth, Warm Tines and the grand piano;
- every sound's level over the grooves and its pumping;
- presence for EP Keys and Warm Tines;
- Wobble Bass's attack.

P7-T5 and P7-T6 delete entries as they fix them. A fix nobody deletes fails the test, and so does a new miss by more than 1 dB.

**Synthesis or samples:**
- **Synthesis:** everything except the grand piano. It needs no licence, ships no bytes, keeps the knobs the lab and drawer teach, and lets one engine voice the whole set coherently.
- **Samples:** the grand (kept). Drum samples are allowed only from a CC0 set small enough to ship (under about 5 MB), and P7-T5 measures them against the same target.

**Kits per groove:**

| Groove | Its default kit | Why |
|---|---|---|
| Electro-funk vamp (108, D minor) | electro machine | a drum-machine vamp |
| Soul groove (84, E♭ major) | tight funk | a laid-back backbeat with ghost snares wants a dry, cracking snare |
| Slow jam (70, D♭ major) | electro machine, softer | snare and clap on 3, half-time: a machine ballad |
| Neo-soul drift (80, F minor) | live soul | heavily swung 16ths and a lazy kick want a played kit with room |

Any kit stays selectable on any groove (P7-T5).

## Candidates

**P7-T5 (kits): four candidate kit sets,** each with the three kits, for one audition over each groove:
1. **"Dry Room":** all synthesized, re-voiced from today's kit. A snare with a body membrane plus band-passed noise, a burst clap, square-cluster hats, levels to the target.
2. **"Night Machine":** synthesized electro kit (long sweep kick, burst clap, metallic hats) and synthesized tight-funk and live-soul kits.
3. **"Found Kit":** the CC0 FreePats synthesizer percussion for the electro kit, synthesized kits for the other two.
4. **"Played Kit":** the CC0 Acoustic Kit Two Handed for live soul (if its download is small enough and its licence file agrees), synthesized for the rest.

**P7-T6 (keys, leads, basses): three candidate sets,** each voicing every role above, switchable from the sound drawer:
1. **"Warm":** rounder keys (tine EP forward), a sine lead, the finger bass soft. The soul and slow-jam end.
2. **"Bite":** reed EP and clav-like pluck forward, the brassy lead brighter, a snappier bass. The funk end.
3. **"Between":** each role's middle setting, the same levels.

All three meet the loudness and presence target, so the pick is about character, not level.

## Constraints the target keeps (from P7-T6)

- **Ids stay:** built-in preset ids stay (they're in saved settings and backups); new sounds get new ids.
- **Lab Synth:** its knob ids, ranges, choice order and defaults don't change; only its level may move, re-running the lab and match renders.
- **Grand piano:** keeps its samples; only its level may move (and it should: its chord peaks at 0.98 alone).

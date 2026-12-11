# Sound coherence: what professionals use, and the smallest changes for Keyflow (2026-12-10)

The grooves are good, but the parts don't sound like one record; on the Club jazz set the sounds need to be cleaner and the brushes are too harsh (backlog, P10-T3's check). This pass reads the audio code, gathers what engineers do per genre, and ranks the smallest fixes.

## What Keyflow does now

Read from the code on `main` (8cc5fdf), not measured: `sound-audit-2026-12.md` predates P7-T5/T6 and has no jazz rows.

**Master** (`src/audio/tone/master.ts`):
- Gain −9 dB, then a DynamicsCompressor (20:1, threshold −6 dBFS, knee 0, attack 1 ms, release 100 ms), then a WaveShaper safety clip that is linear to 0.9.
- The compressor delays everything about 6 ms (Phase 0); the user kept the chain as built (phase-0, 2026-11-23). No EQ, bus compression, saturation or reverb.

**Buses** (`src/audio/tone/mixer.ts`):
- Drums, bass and chords go through one groove gain (−3 dB); your synth (`you`) goes straight to the master and shares nothing with the band.
- Part levels (`GROOVE_PART_DB`): round-bass −9, ep-keys −5.2, upright-bass −3, mellow-ep −10, comp-grand +9 (its soft layer).
- **Nothing is panned.** The kits' noise is stereo; everything else is mono in the centre.

**Funk and soul kits** (`drums.ts`, `KIT_SPECS`):
- Synthesized membranes, filtered noise and FM-cluster (`MetalSynth`) hats, each kit ending in a tanh soft clip (1.3; 2 in Warm Tape).
- The default set, Dry Room, has no room; two candidate sets add a Freeverb per kit (wet 0.1–0.22). P7-T5's check is pending.
- Parts: Round Bass (saw plus sine, 24 dB/oct low-pass at 380 Hz) and EP Keys (FM, harmonicity 2: reedy).

**Club jazz set** (Club is the voicing as written; Hush and Studio are going):

| Part | Now |
|---|---|
| Brushes kick | membrane 48 Hz, −5 dB |
| Slap (snare) | membrane 190 Hz at −12 dB, plus a swish: pink noise, band-pass 2.2 kHz, Q 0.6, 4 ms attack, 0.22 s decay, +11 dB |
| Swirl (clap voice) | pink noise, band-pass 1.6 kHz, Q 0.5, 180 ms swell, +5 dB |
| Tap (hat voice) | pink noise, band-pass 3.2 kHz, Q 0.8, 40 ms, +9 dB |
| Ride (open-hat voice) | `MetalSynth` FM square cluster at 340 Hz, resonance 4.5 kHz, 1.1 s, −18 dB |
| Kit bus | a tanh clip of 1.1, then its own Freeverb (wet 0.15) |
| Upright Bass | saw 0.5 and sine 0.8, 24 dB/oct low-pass at 650 Hz opening to about 3.7 kHz for 120 ms; amp decay 1.1 s |
| Mellow EP | FM, harmonicity 1, Brightness 1; a +4 dB peak at 200 Hz, a 12 dB/oct low-pass at 4 kHz, a 3.5 Hz tremolo |
| Comping Grand | the soft layer of the grand samples, with its **own** `Tone.Reverb` (1.4 s, wet 0.2) |

**What the code says about coherence:**
- **Three acoustic spaces.** On Club the brushes have a Freeverb room, the grand its own convolution room, and bass, EP and your lead are dry.
- **The brushes aim at the ear's most sensitive band.** A biquad band-pass at Q 0.6 spans about 2.2 octaves, so the swish's −3 dB band is roughly 1.0–4.8 kHz; the tap's (Q 0.8) about 1.8–5.8 kHz. Both centre in 2–5 kHz. Computed from the settings, not measured: the leading hypothesis for "harsh".
- **The low mids pile up.** Both tine pianos boost 200 Hz by 4–5 dB, where the basses' harmonics sit, and no keys part is high-passed.
- **The "mellow" EP is set to bark:** Brightness 1 is the knob's maximum (FM index about 3.5–3.7 at the ballad's chord velocities of 0.45–0.5, 6.5 at full).
- The brush noise is already pink, so colour isn't the lever; band, onset and level are.

## What professionals do

**Instrument sources, by genre (described by type):**
- **Late-70s soul:** a tine electric piano going from bell to bite with touch, and a full-bodied clavinet-type keyboard ([SOS, Elektrik Piano review](https://www.soundonsound.com/reviews/native-instruments-elektrik-piano)). A live kit, a direct-recorded electric bass, a nasal reed piano and console-to-tape: common knowledge, not verified here.
- **80s electro-funk and boogie:** drum machines with a clap layered on the snare, reverb on the clap, 4:1 on the drums, tight hats ([MusicRadar](https://www.musicradar.com/tuition/tech/how-to-program-an-80s-electro-funk-drum-machine-beat-using-plug-ins-569248)); affordable polysynths and FM keyboards, samplers, digital reverb and a mix-bus compressor ([SOS, 80s home studio](https://www.soundonsound.com/techniques/recreating-80s-home-studio-experience)). Mono analogue synth bass and leads: common knowledge, not verified here.
- **Cool jazz:** an acoustic kit on brushes and ride, upright bass and grand, together in one room. The era's best-known jazz engineer worked in a room with dry acoustics and close-miked to limit bleed ([Wikipedia](https://en.wikipedia.org/wiki/Rudy_Van_Gelder)): a small, dry, shared space, not a hall.

**Frequency slotting:**
- Give one source the low end and high-pass the others, full-range keyboards especially: raise the filter until the warmth below about 300 Hz thins, then back off. A bass stays audible on small speakers through its harmonics around 1 kHz ([Senior, Mixing Bass](https://www.soundonsound.com/techniques/mixing-bass)).

**Panning:**
- In a jazz trio mix Senior spread the piano's mics, narrowed the overheads to 50% and put the bass 20% right to balance the piano ([SOS, Mix Rescue: Jazz Trio](https://www.soundonsound.com/techniques/mix-rescue-jazz-trio)). Keeping bass, kick and snare central and keys and cymbals off-centre leaves the centre for the lead.

**Per-part processing:**
- **EQ:** small moves in the jazz rescue: a notch on the bass's boom, a 1 dB shelf cut at 1.5 kHz on the piano, a 2.5 dB shelf cut at 2.5 kHz on the cymbals, 1.4:1 above 5 kHz for stick noise. Hearing is most sensitive at 2–5 kHz ([Wikipedia, Equal-loudness contour](https://en.wikipedia.org/wiki/Equal-loudness_contour)), so a small cut there goes a long way.
- **Compression:** light, often parallel: in the jazz rescue bass 2:1, piano 1.7:1.
- **Saturation:** on kick and snare it rounds transients "in quite a graceful way"; pushed harder it levels dynamics and builds low-mid mud ([Rogers, Saturation Strategies](https://www.soundonsound.com/techniques/saturation-strategies)). Tape adds soft saturation, a low "head bump" and some high-frequency compression (search summaries only: uncertain).

**Glue:**
- **One shared room** puts parts in one space. Heimer sends the whole mix to three instances of one short room, with more pre-delay and less top for "far" sends and 100–220 Hz low cuts on the returns ([SOS, Depth of field](https://www.soundonsound.com/techniques/how-create-depth-field-your-mixes)). The jazz rescue shares one "club" convolution reverb across the trio, its return high-passed below about 200 Hz and cut 2 dB at 4.8 kHz so the cymbals don't brighten it.
- **Bus compression:** a common start is 2:1, 30 ms attack, auto or about 100 ms release, and 2–4 dB of gain reduction ([Waves](https://www.waves.com/how-to-use-ssl-bus-compressor-classic-mix-glue)). The jazz rescue used far less: 1.1:1.

**Mastering a backing for live playing:**
- AES TD1008 recommends −16 LUFS for music distribution ([Production Advice](https://productionadvice.co.uk/td1008/)); a −1 dBTP ceiling is common, some advise −3 (search summaries, unverified). Katz's K-System gives jazz and acoustic music 20 dB of headroom (K-20), most pop and R&B 14 ([MeterPlugs](https://www.meterplugs.com/blog/2016/10/14/k-system-metering-101.html)).
- **No published target for a practice backing was found.** Reasoned: it is the band minus the soloist, so it should leave the soloist's level and dynamic room free, like a K-20 master, not chase streaming loudness.

**Harsh brushes, synthesized or sampled:**
- Direct sources are thin. Drum machines shape snare noise with high-pass or band-pass filters and separate envelopes ([Reid, Practical Snare Drum Synthesis](https://www.soundonsound.com/techniques/practical-snare-drum-synthesis)). A CCRMA brush patch uses high-passed noise whose envelope builds quickly (about 5% of the note, some 25 ms) then decays on a strong curve ([Dill, CCRMA](https://ccrma.stanford.edu/~sdill/220A-project/drums.html)). FM square clusters are the classic metal source, and a convincing ride needs more than one simple patch ([Reid, Practical Cymbal Synthesis](https://www.soundonsound.com/techniques/practical-cymbal-synthesis)).
- **Inference, not verified:** a brush turns harsh when its noise sits narrowly in 2–5 kHz, its onset is a click rather than a swell, it is level-matched to stick drums, and it has no air above 6 kHz to read as texture. Engineers fix harsh cymbals and brushes with gentle high-mid cuts, softer transients and a little ambience, not heavy EQ.

**Feasibility in Tone.js:** `Tone.Limiter` is a Compressor at maximum ratio ([docs](https://tonejs.github.io/docs/15.1.22/classes/Limiter.html)); no true-peak option was found (not verified further). `Tone.Reverb` plays a noise-generated impulse response through a ConvolverNode, built asynchronously ([docs](https://tonejs.github.io/docs/15.1.22/classes/Reverb.html)); `Tone.Freeverb` is an AudioWorklet that Tone warns may cost performance ([docs](https://tonejs.github.io/docs/15.1.22/classes/Freeverb.html)). MDN doesn't say whether WaveShaper oversampling adds delay ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WaveShaperNode/oversample)), so use `'none'` on anything timed. StereoPannerNode is equal-power ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/StereoPannerNode)): a mono source at centre comes out about 3 dB lower per side than it does unpanned.

## Recommendations

Smallest and surest first. "Objective": the direction follows from a measurement or mixing rule. "Taste": 3–4 candidates for one listening round. Each adds a few fixed nodes, none per voice (CPU unmeasured). Only a compressor adds delay (6 ms, the repo's measurement).

**1. Soften the Club brushes (objective direction, taste amount).** Everything is in `BRUSHES.club` in `drums.ts`:
- The swish's band-pass from 2.2 kHz to about 1.2–1.5 kHz, its attack from 4 ms to 10–20 ms.
- The tap 3 dB down, moved from 3.2 kHz toward 5–6 kHz: bristle "air", not bite.
- One peaking cut, −3 to −6 dB at about 3.5 kHz (Q 0.7), on the kit bus before its clip (one `Tone.Filter`).
- Optionally the ride 2–3 dB down with a lower `resonance`.
- 3 candidates differing in how far these go, plus today's brushes as control. The jazz grooves' `TARGET.drums.at` (−35 to −38 dBFS) will move past its 1 dB spread: re-measure them in the same task.

**2. One shared room for the band (objective structure, taste amount).**
- One send bus: a `Tone.Reverb` (native convolution) of about 0.8–1.2 s, 10–20 ms pre-delay, its return high-passed at about 200 Hz and low-passed at about 5 kHz. Sends: jazz, drums and keys most, bass little or none; funk, snare, clap and keys a little, kick and bass dry.
- It **replaces** the kits' Freeverb inserts and the comping grand's own reverb (the ear-prompt grand keeps its room), so on Club CPU likely drops (one convolver for a worklet plus the grand's convolver); on the default funk kits, which have no room, it adds one convolver. The dry path is unchanged: no latency.
- A small send from `you` (taste) puts your lead in the same room without touching its timing.
- Caveat: the noise-generated impulse response differs per build, as the grand's room already does.

**3. Clear the low mids under the bass (objective).**
- One high-pass (12 dB/oct, about 100–130 Hz) on the chords bus, and the backing Mellow EP's 200 Hz body boost from +4 dB to 0.
- The backing Mellow EP's Brightness from 1 to about 0.5 (peak FM index 6.5 to about 3.5): the most direct reading of "cleaner", but the amount is taste, so it goes in the candidates. Re-level it against `TARGET` after. Your own Warm Tines can stay.

**4. Pan the band off the centre line (objective direction, taste width).**
- One `Tone.Panner` on the chords bus and one in the kit for the cymbal voices (tap, ride, hats); bass, kick, snare and your synth stay central. Starting widths, after the jazz trio mix: jazz chords 30–40% one side, cymbals 20–30% the other; funk half that. It frees the centre for the live lead.
- First make the audit measure both channels: `src/dev/audit.ts` reads channel 0 only, so panning would shift `drums.at`, `above` and tilt. Re-level for the panner's centre drop of about 3 dB.
- The limiter's input is pinned to 2 channels, so the Firefox crackle shouldn't return; the dropout render test would catch it.

**5. Measure loudness like mastering does, and keep the headroom (objective).**
- Add K-weighted loudness (ITU BS.1770, offline; filter details to be checked against the standard) to `src/dev/signal.ts` and hold every groove's mix within ±1 LU of the others. The brushes ballad's drums sit 3.6–6.6 dB under the funk grooves' (`drums.at`): right for a ballad, perhaps, but make it a stated target.
- **Don't raise the level toward −16 LUFS.** A groove mix is about −27 dBFS RMS before the limiter (P10-T3's built line; LUFS unmeasured), the lead 2–8 dB above, and the target lets the two together reach at most 3 dB past the −6 dBFS threshold (`overLimiterDb`). That is roughly K-20-like headroom, right for jazz and a played lead. The master decision stays.
- The safety clip at 0.9 (about −0.9 dBFS sample peak) is the ceiling; inter-sample peaks are unmeasured.

**6. Light tape-style glue on the groove bus (taste).**
- One `WaveShaper` (gentle tanh, `oversample: 'none'`) touching only peaks by about 0.5–1 dB, plus an optional −1 dB shelf at 8 kHz. Trivial cost, no lookahead. Candidates: off, light, warm; funk takes more, jazz little. Set the drive against the kits' own clip.

**7. Not now: groove-bus compression.**
- A DynamicsCompressor there delays the groove and count-in about 6 ms against your synth, making the timing calibration stale (a must-pass check), for little gain on synthesized parts with set velocities. If wanted later: 2:1, 30 ms attack, about 100 ms release, 1–2 dB of reduction, the groove scheduled 6 ms early to compensate.

**Per genre, where the advice differs:**

| | Electro-funk / boogie | Soul | Cool jazz (Club) |
|---|---|---|---|
| Room send | snare and clap only, short | a little on drums and keys | the whole band; bass least |
| Panning width | narrow | narrow to medium | wider, like a stage |
| Glue saturation | light to warm | warm | off or light |
**One listening round.**
- #1, #2 (send amount), #3 (Brightness) and #4 (width) audition together: 3 jazz mix candidates ("Close", "Club room", "Warm room") plus the current sound as control, selectable in the drawer over a jazz groove. Funk takes the same structure with its own sends. #5 is automated; #6 is a later round.

## Sources

Fetched and read for this report (2026-12-10):
- Mike Senior, "Mix Rescue: Jazz Trio", Sound On Sound, April 2008: https://www.soundonsound.com/techniques/mix-rescue-jazz-trio
- Mike Senior, "Mixing Bass", Sound On Sound, September 2012: https://www.soundonsound.com/techniques/mixing-bass
- Christopher Heimer, "How to create depth of field in your mixes", Sound On Sound, April 2025: https://www.soundonsound.com/techniques/how-create-depth-field-your-mixes
- Neil Rogers, "Saturation Strategies", Sound On Sound, May 2021: https://www.soundonsound.com/techniques/saturation-strategies
- Gordon Reid, "Practical Snare Drum Synthesis", Sound On Sound, April 2002: https://www.soundonsound.com/techniques/practical-snare-drum-synthesis
- Gordon Reid, "Practical Cymbal Synthesis", Sound On Sound, July 2002: https://www.soundonsound.com/techniques/practical-cymbal-synthesis
- Sam Inglis, "Recreating the 80s home studio experience", Sound On Sound, November 2015: https://www.soundonsound.com/techniques/recreating-80s-home-studio-experience
- Paul Ward, Native Instruments Elektrik Piano review, Sound On Sound, December 2004: https://www.soundonsound.com/reviews/native-instruments-elektrik-piano
- MusicRadar, "How to program an 80s electro-funk drum machine beat": https://www.musicradar.com/tuition/tech/how-to-program-an-80s-electro-funk-drum-machine-beat-using-plug-ins-569248
- Waves, "How to use an SSL bus compressor": https://www.waves.com/how-to-use-ssl-bus-compressor-classic-mix-glue
- Production Advice, on AES TD1008: https://productionadvice.co.uk/td1008/
- MeterPlugs, "K-System metering 101": https://www.meterplugs.com/blog/2016/10/14/k-system-metering-101.html
- Wikipedia, "Equal-loudness contour": https://en.wikipedia.org/wiki/Equal-loudness_contour
- Wikipedia, "Rudy Van Gelder": https://en.wikipedia.org/wiki/Rudy_Van_Gelder
- Stephen Dill, "Percussion Synthesis", CCRMA: https://ccrma.stanford.edu/~sdill/220A-project/drums.html
- Tone.js docs: Limiter https://tonejs.github.io/docs/15.1.22/classes/Limiter.html, Reverb https://tonejs.github.io/docs/15.1.22/classes/Reverb.html, Freeverb https://tonejs.github.io/docs/15.1.22/classes/Freeverb.html
- MDN, WaveShaperNode.oversample: https://developer.mozilla.org/en-US/docs/Web/API/WaveShaperNode/oversample; StereoPannerNode: https://developer.mozilla.org/en-US/docs/Web/API/StereoPannerNode

Search summaries only (uncertain): the −1 / −3 dBTP advice and the tape descriptions.

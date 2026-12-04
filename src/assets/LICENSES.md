# Asset licenses

Every font, icon, image or sample that ships with Keyflow, with its source and license. Anything not MIT, Apache-2.0, BSD or ISC needs a decisions-log line in `PLAN.md`.

| File | What | Source | License |
|---|---|---|---|
| `fonts/big-shoulders-display-latin-800.woff2` | Big Shoulders Display ExtraBold, Latin subset: the display face for the wordmark and card tabs | Fontsource 5.3.0 (`cdn.jsdelivr.net/fontsource/fonts/big-shoulders-display@latest/latin-800-normal.woff2`), from The Big Shoulders Project | SIL Open Font License 1.1, full text in [`fonts/OFL.txt`](fonts/OFL.txt). Copyright 2019 The Big Shoulders Project Authors. Decision logged 2026-11-25. |
| `fonts/source-sans-3-latin-wght.woff2` | Source Sans 3, variable weight 200–900, Latin subset: the text face (`--text`, P2-T42) | Fontsource (`cdn.jsdelivr.net/fontsource/fonts/source-sans-3:vf@latest/latin-wght-normal.woff2`, v20, 28,872 bytes), from Adobe | SIL Open Font License 1.1, full text in [`fonts/OFL.txt`](fonts/OFL.txt). Copyright 2010-2024 Adobe, with Reserved Font Name 'Source'. Shipped as Fontsource distributes it (a Latin subset under the same family name; the Reserved Font Name question rests on that redistribution). Decision logged 2026-12-04 (P2-T42). |
| `public/samples/piano/*.mp3` | Grand Piano for the ear prompts (P4-T10): 19 samples of the Mp layer, one every 3–4 semitones over MIDI 37–94, each named by its MIDI note | Splendid Grand Piano, an Akai Steinway set, as converted by kinwie at `github.com/sfzinstruments/SplendidGrandPiano`, commit `1c595d827b7fd7f0be3134aaed0f90b3662a09cf` | Public domain per that repo's README ("released as public domain in early 2000 by Akai") and its SFZ header ("Public Domain by AKAI"); not checked at an Akai source. Edited: trimmed to 8 s with a 1 s fade out and re-encoded to MP3 at 96 kbps by [`scripts/encode-piano.sh`](../../scripts/encode-piano.sh); the FLACs aren't kept. Decision logged 2026-12-04 (P4-T10). |

Drawn for this project, no third-party source: the sleeve art (`src/ui/Sleeve.tsx`), the step check mark (`src/ui/SetupSteps.tsx`), the favicon (`public/favicon.svg`) and the mood board (`docs/design/`).

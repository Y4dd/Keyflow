---
name: Keyflow
description: Synth soloing and comping over funk and soul grooves, played on a MIDI keyboard in a dim room.
colors:
  bin: "#140e0b"
  well: "#0b0806"
  card: "#221a15"
  card-raised: "#2c221c"
  rule: "#382c24"
  line: "#8a7462"
  kraft: "#c8a271"
  bone: "#f1e8da"
  bone-muted: "#bfb09c"
  key-white: "#e4dacb"
  key-letter: "#6b5a4c"
  funk: "#ff7b2e"
  wobble: "#ff7fae"
  keys: "#7cc4f2"
  round: "#a28bff"
  tines: "#3fcfc0"
  lab: "#d27cff"
  now: "#ffd25a"
  done: "#7fd49b"
  deg-r: "#fba952"
  deg-3: "#fd95dc"
  deg-5: "#73edfa"
  deg-7: "#d2f66b"
  deg-9: "#688fe8"
  deg-ext: "#ccb1a0"
typography:
  display:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "44px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
  display-bar:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "24px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
  headline:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "0.02em"
  headline-tab:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "0.02em"
  prompt:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(36px, 7vh, 60px)"
    fontWeight: 650
    lineHeight: 1.1
  title-name:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "32px"
    fontWeight: 650
    lineHeight: 1.15
  result:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(22px, 3.2vh, 28px)"
    fontWeight: 400
    lineHeight: 1.25
  title-readout:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label-step:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Source Sans 3, Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sleeve: "3px"
  card: "4px"
  input: "6px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  tab-gap: "28px"
  2xl: "32px"
  3xl: "48px"
  keys: "220px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.bone}"
    rounded: "{rounded.pill}"
    padding: "8px 20px"
  button-hover:
    backgroundColor: "{colors.card-raised}"
  button-primary:
    backgroundColor: "{colors.now}"
    textColor: "{colors.bin}"
    rounded: "{rounded.pill}"
    padding: "8px 20px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.bone}"
    rounded: "{rounded.card}"
    padding: "26px 20px 18px"
  card-tab:
    backgroundColor: "transparent"
    textColor: "{colors.kraft}"
    typography: "{typography.headline-tab}"
    padding: "0"
  select:
    backgroundColor: "{colors.card-raised}"
    textColor: "{colors.bone}"
    rounded: "{rounded.input}"
    padding: "6px 10px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.bone}"
    rounded: "{rounded.pill}"
    padding: "6px 16px"
  chip-selected:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.bin}"
  step:
    backgroundColor: "{colors.card-raised}"
    textColor: "{colors.bone}"
    rounded: "{rounded.pill}"
    padding: "5px 16px 5px 5px"
  sticker-now:
    backgroundColor: "{colors.now}"
    textColor: "{colors.bin}"
    size: "30px"
  sticker-done:
    backgroundColor: "{colors.done}"
    textColor: "{colors.bin}"
    size: "30px"
  hint:
    textColor: "{colors.bone}"
    rounded: "{rounded.input}"
    padding: "10px 14px"
---

# Design System: Keyflow

The approved theme is [docs/design/theme.md](docs/design/theme.md) (Crate Dig, chosen 2026-11-25), with its [mood board](docs/design/mood-board.html), in its **after hours** direction since P3-T15 (the user's pick in P3-T10's round, 2026-12-04: [audit](docs/design/audit-2026-12-04.md) section 5). This file records what the build ships; where the two differ, this file follows the code (`src/index.css`, `src/ui/`, `src/ui/canvas/keyboard.ts`). A change to the theme is the user's call.

## Overview

**Creative North Star: "Crate Dig, after hours"**

A neighbourhood record shop after closing, the lights down: warm dark bins, the kraft dividers' condensed capitals standing out as lettering, a few bright price stickers, and the record you are about to play pulled up out of the crate. Colour shows as light, and only a few things glow: the next step, the view you are in, and the keyboard's stage in its sound's colour. The app is played in a dim room from a stand's distance, so it is dark only, roomy, and set in text large enough to read from there.

The world lends colour, type, density and one signature move (the lifted sleeve), and nothing else. Controls stay ordinary native web controls styled in the palette; the page stays a plain single column. There are no crate graphics, wood grain or paper textures, no gradients outside sleeve art, and no shadow except the lifted sleeve's floor and the three glows (Elevation). Nothing moves while you play except the canvas keyboard, and in Jam the groove's chord in the readout, once per chord (P2-T29).

It must never read as childish or gamified (badges, mascots, confetti, scores), as intimidating pro gear (DAW, rack, bezel, VU meters), or as generic SaaS (floating cards, gradients, a blue button).

**Key Characteristics:**
- A flat espresso-dark ground with flat brown cards a step above it, each named by kraft lettering over its edge.
- Each sound owns one colour everywhere: sleeve, zone strip, lit keys, its sliders.
- Yellow marks the next thing to do (plus the ON sticker and focus); green marks done.
- Round stickers carry state, and state always shows in shape as well as colour.
- Native controls (buttons, selects, checkboxes, radios, ranges) restyled, never replaced.
- The 61-key canvas keyboard sits full width in a dark well, in one fixed place.

## Colors

A restrained warm-dark ground with a few committed sticker colours; every colour has one job.

### Primary
- **Price-Sticker Yellow** (`now`): the next thing to do. The current setup step's sticker and ring, the primary button on the view's one next step (the card whose setup step is "now", Jam's Play, Practice's Start), and the hint box's edge and tint. It has two further fixed jobs: the ON sticker on a chosen sleeve (as on the approved mood board) and every focus outline.

### Secondary
- **Connected Green** (`done`): a done setup step's sticker. Never used as a button or for decoration.

### Tertiary (sound colours)
- **Funk Orange** (`funk`): Funk Lead.
- **Wobble Pink** (`wobble`): Wobble Bass.
- **EP Blue** (`keys`): EP Keys.
- **Round Violet** (`round`): Round Bass, the grooves' bass and the default left sound (P1-T3b).
- **Tine Teal** (`tines`): Warm Tines (P1-T3b, still being auditioned).
- **Lab Orchid** (`lab`): Lab Synth, the sound lab's synth (P6-T1); between Round Violet and Wobble Pink, kept off the green of `done` and the degree colours.

Each fills its sleeve art, its zone strip over the keyboard, the keys it lights, and the accent of its sliders (via `--sound` set by `data-sound`). The sleeve art may use one deeper shade of its own colour plus `bone` and `bin` (`src/ui/Sleeve.tsx`).

### Degree colours (P4-T7)
- **`deg-r`, `deg-3`, `deg-5`, `deg-7`, `deg-9`, `deg-ext`:** a chord tone's tag on the canvas keyboard, by its degree in the chord (or a scale's tone in Learn and a scale drill: a 2nd takes the 9th's, a 4th and 6th the extensions'), wherever a tag shows, and the key of them in Groove options. Light stickers with `bin` text (4.5:1 or more), none red, each apart from every sound colour and from each other (`palette.test.ts`). Nothing else wears them. One set, Neon, at `:root`.

### Neutral
- **Crate Wood** (`bin`): page ground, a warm dark (P3-T15: After hours' black, softened so it belongs with the kraft and bone); also the text on every sticker and the primary button.
- **Keyboard Well** (`well`): the inset behind the canvas keyboard; the dev log.
- **Divider Card** (`card`): every panel.
- **Raised Card** (`card-raised`): selects, button hover, step pills, `kbd` keys.
- **Hairline** (`rule`): decorative rules only (the top bar's bottom edge). Never a control outline.
- **Control Line** (`line`): button, chip and select outlines, dashed "to do" stickers, the scrollbar thumb, and the one structural edge: a 1px rule along the top of the dock and of the sound drawer (P2-T16, 2026-11-28), since the instrument's boundary needs 3:1 and no tonal step reaches it (`line` is 3.9:1 on `card`, 3.5:1 on `card-raised` and 4.3:1 on `bin`).
- **Kraft** (`kraft`): the cards' tab lettering, the current view, the wordmark, text selection.
- **Bone** (`bone`): text, and links (underlined in `line`, in `bone` on hover; P2-T19), so no link wears the browser's violet, which reads as Round Bass; the selected chip's fill; the native accent colour.
- **Faded Bone** (`bone-muted`): secondary text, unselected sleeve names, readout labels.
- **Ivory Key** (`key-white`) and **Key Letter** (`key-letter`): the canvas's idle white keys and the computer-key letters on them. Idle black keys use `card`.

### Named Rules
**The No Red Rule.** There is no red anywhere. A problem (sound failed, MIDI refused) is a yellow hint with one clear next step. Out-of-scale notes are dimmed toward `well`, never red.

**The Next Step Rule.** Yellow means the view's one next step. At most one yellow button and one yellow ring show at a time: a button gets the primary style only as that step (the card whose setup step is "now", Practice's Start today's practice, Jam's Play while the groove is stopped and sound is on; P2-T29), and loses it once the step is taken. Yellow's only other jobs are the ON sticker, hints and the focus outline.

**The One Colour Per Sound Rule.** A sound's colour belongs to that sound and follows it everywhere it appears in the UI. No other control or state borrows a sound colour, and a new sound gets a new colour.

**The Shape Too Rule.** Meaning never rides on colour alone: a done step shows a check mark, the current step a solid ring, a step to do a dashed outline; a chosen sleeve is raised and wears an ON sticker; a disabled control is dimmed to 55% (about 4.6:1, read from the stand; P2-T29).

**The Dark Only Rule.** There is one theme, dark (`color-scheme: dark`). No light theme is planned.

## Typography

**Display Font:** Big Shoulders Display ExtraBold (with Arial Narrow, sans-serif), self-hosted.
**Body Font:** Source Sans 3, self-hosted (Latin, variable weight 200–900; SIL OFL 1.1, P2-T42), so every system lays text out the same. Segoe UI Variable Text, Segoe UI, system-ui, -apple-system and sans-serif follow as fallbacks.

**Character:** Condensed hand-lettered capitals in kraft on the tabs against a plain, legible humanist face for everything you actually read.

### Hierarchy
- **Display** (800, 1, uppercase, +0.02em): the KEYFLOW wordmark only, 44px on the first visit and 24px in the top bar.
- **Headline** (800, 20px, 1.15, uppercase, +0.02em): the view tabs in the top bar. **Tab** (800, 18px): divider-tab names on cards. A tab may carry a key-range note in the body face (600, 14px, sentence case).
- **Title** (650, 20px, 1.3): a card's state line ("Connect your keyboard", "Sound is on").
- **Body** (400, 16px, 1.5): everything else. Long help text caps at 80ch.
- **Prompt** (650, `clamp(36px, 7vh, 60px)`, 1.1, balanced; 32px under 720px wide): the drill prompt and the session's end. Read from the stand.
- **Name** (650, 32px, 1.15): Learn's chord or scale name while everything is unfolded (folded, it is at prompt size, P13-T12).
- **Readout chord** (700, 22px, 1.2, body face): what is played, the dock readout's lead item, and the groove's chord beside it in Jam; read from the stand.
- **Lead** (18px): lines read from the stand: the hint, the result, the formula, the drill's detail, the transport's Play, and the top bar's line.
- **Label** (400, 14px): secondary notes, units, `kbd` keys. Step pills and sleeve names sit between label and body at 15px.
  15px is a named step (step pills, the zone pills, sleeve names, the drawer's head, heatmap row names); 12px is the ON sticker only.

Nothing in the DOM goes below 14px except the 12px ON sticker; the canvas labels are 11px (zone strip) and 12px (key letters).

Numbers that change (knob values, latency, held notes) use tabular figures. Strong text is 650.

### Named Rules
**The Tab-Only Display Rule.** Big Shoulders appears on the wordmark, the divider tabs and the view tabs in the top bar, and nowhere else.

**The Self-Hosted Fonts Rule.** Every font ships from `src/assets/fonts/` with its source and license listed in [`src/assets/LICENSES.md`](src/assets/LICENSES.md). No font CDN or runtime third-party request.

## Layout

The window is one screen, and nothing in it scrolls at 1280×720 or larger (P2-T23, P2-T24): a slim top bar, the current view, and the dock pinned at the bottom. A view fits the room the dock leaves; a component that can't must change shape (fit, or open over the dock like a drawer), never scroll. Under 540px tall (a laptop zoomed to 200%) the page scrolls as a whole instead, the view at its full height above the dock (P2-T16). Gutters are 24px at every width, with no content cap, so the keyboard spans the window. Spacing rides a 4px base (4, 8, 12, 16, 24, 28, 32). `tests/e2e/fit.ts` checks that a view doesn't scroll, at both sizes, with the keyboard at its one height.

**Budget at 1280×720 (1536×730 adds 10px to the view), measured with 220px keys:** top bar 45 (49 with the setup sticker), dock 347 in Jam and Comp (transport 44, readout 36, keys 220) and 297 elsewhere, view 324–328 in Jam and Comp and 374–378 elsewhere. Each 20px of keyboard comes out of the view. A change that takes height from the view says where it gives it back.

1. **Top bar:** 45px (49 with the setup sticker), padded 4px: the wordmark at 24px, then the five views (Jam, Comp, Practice, Learn, Song) as lettering in Big Shoulders 20px capitals: the current one kraft with a kraft glow (P3-T15), the others `bone-muted` (hover: `card` fill). In its middle, the view's one line, where a view has one (the Lead size, 18px 600, centred and ellipsised); at 1280 with the setup sticker it has 451px, and every wording of Jam's and Comp's line fits it with 8px to spare (P5-T9, `tests/e2e/topbar-line.spec.ts`). At the right end, in this order: a small "Stop groove" pill while a groove plays outside Jam and Comp (their transport has its own Stop), the setup sticker (the next of Keyboard and Sound as a step pill linking to Setup, only while one isn't done; it drops its yellow ring on Setup, since the card it points to carries the one; it hides while a Start audio is the yellow step, the same step (in place in Jam, so the top bar keeps its height): the dock's in Jam with sound off, Setup's Sound card (P2-T29); under any other yellow step (Jam's Play, Practice's Start, Next or Back to Learn, the session's end, a Setup card's button; P2-T36) it keeps its place but drops the ring, and its yellow disc turns to the dashed "to do" look), and the Setup gear (a 36px circle, kraft when Setup is open). A `rule` hairline beneath. Things that come and go sit at the right end, so the view tabs never move.
2. **View:** never scrolls. 30px above (clearing the first card's tab), 16px below. Cards keep 28px between them for their tabs. A view with one card drops the card's tab: the top bar's view tab names it (Learn).
3. **Dock:** on `card` with a 1px `line` top edge, padded 8px above, 10px below and 24px at the sides (the view's gutter, so the transport and readout line up with the cards; P2-T29), pinned at the bottom of every view and mounted once: Jam's transport strip (Jam only, one 44px row from 1280px wide), the readout line, then the canvas keyboard (`keys`, 220px, fixed: every stand check passed there, and label crowding is the same at every height; P2-T38, review D5) in its well, pulled out 8px each side so the keys keep the window's width less 48px.
   - **Readout:** always one line, 36px high (Start audio is padded to fit it), so nothing moves while you play (it wraps only under 960px wide). Start audio while sound is off (the yellow next step only in Jam; outlined in the other views, whose own next step keeps the yellow), then what is played (the readout chord, 22px), held notes spelled as the screen spells them (an open drill's own names, Learn's key in Learn, else the groove's key; P2-T28) with no MIDI numbers ("D4 F4 A4", ellipsised if they run long), in Jam the groove's chord and the next ("Groove Dm7 → G7": a 16px `bone-muted` label like the readout's others, the chord in the readout chord's 22px `bone`, the arrow and the next in `bone-muted`; P2-T29) in a fixed 16.5em box so a change moves nothing, written only when the chord moves on (half a beat ahead, with the keyboard's tags), announced through a polite `aria-live`, and blank while the groove is stopped (gone while Start audio shows, which needs its room at 1280px; P2-T38), then the Pedal pill (placed by CSS `order` after the groove's box, so it sits right before the zone pills and Start audio going moves nothing; P2-T39), and a pill per zone naming its sound with a dot in the sound's colour, pushed right. When notes arrive with sound off, one hint ("…click or press a computer key to hear it") takes the live items' place instead of wrapping beside them.
   - **Pedal pill (P2-T38, review D2):** the zone pills' size and look, "Pedal: Sustain" (the mode), with a 12px dot that shows the pedal by shape as well as tone: a dashed `line` ring before first use, a 2px `bone` ring when up, filled `bone` when down. The readout's animation frame writes it (the dock's `data-pedal`), never React, so the pedal drawer's dot follows too. Screen readers hear "Pedal: Sustain, up". It opens the pedal drawer. On Setup the readout leaves out Start audio, since Setup's Sound card has its own; the zone pills and their drawer are there as everywhere, the only place sounds are chosen (P2-T27).
   - **Sound drawer:** a zone pill or the zone strip on the canvas opens that zone's sounds in a drawer that rises over the view from the dock's top edge, so the keys never move. It has its own `line` top edge and no card inside it: the zone's kraft tab (its keys beside it: "below G3"), and at the right of that row the split, the sound's dot and name, and "× Done" as a Leave button (named "Done with Main sound" for screen readers). The split (P2-T38, review D2) is "[✓] Split at [G3▾] [Set by a key]", or with split off "[ ] Split: a bass sound on the left"; while a key sets it, a yellow hint ("Press the lowest key for the main sound.") and × Cancel take the button's place, and any close cancels it. Turning split off in the Left drawer moves it to the Main one; under them the sleeves on the left and Octave and the knobs (two to a row) on the right, so it fits without scrolling at 1280×720 in Jam. It closes on Done, Escape (before any view's own Escape), a view switch, and a press anywhere outside the dock. Opened from the keyboard (Enter or Space on its pill) it focuses Done, so Tab walks it next, and focus returns to the pill when it closes; opened by a click, the pill lets go of focus, so Space keeps its bend job and Enter its Play or Next (P2-T28, P2-T38).
   - **Pedal drawer (P2-T38, review D2):** the sound drawer's shape and behaviour, opened from the Pedal pill, its kraft tab "Pedal & bend" and × Done ("Done with Pedal"). On the left the mode as chips (Sustain · Bend · Glide-hold) with its blurb, and Invert pedal beside the live dot that proves it; on the right Bend amount and Bend key as chips (a focused select would take the computer keys), Bend time, and the scroll note. Bend amount (after its chips) and Bend time (after its value) have a "?", their sentences opening leftward so they stay on the page (Bend time's upward, inside the drawer). Each chip row is named by a 14px `bone-muted` label before it, and its chips are the zone pills' size. One drawer over the keys at a time: a zone's, the pedal's, or Groove options.

Views:
- **Jam (P2-T17, P2-T25):** 12px above and below, and no row above the panel. Its one line is the top bar's middle: what's playing ("Electro-funk vamp: solo in D minor pentatonic.", the solo scale saying the key) or the one next step ("Press Play, then solo in D minor pentatonic."; "Start audio to solo in D minor pentatonic." while sound is off, one step at a time; P5-T9), ellipsised so Play and Stop never move anything. One panel, Takes, Licks (P6-T4) or Mix, fills the view as a card without a tab; the Takes · Licks · Mix switcher (native radios as chips) stands over its top right corner, level with the Takes head row, in the same place for both panels so the two never swap places. Takes shows first and again when a recording ends. With an exercise chosen, the line is "Start Three-note solo: 8 bars, checked." and the yellow button is the panel's, not Play (P13-T7). In a Today block the switcher and the Groove, Key and Exercise pickers are hidden; the transport names the groove and key in their place ("Electro-funk vamp in D minor"), and Tempo and Show the keys stay; after a run the line only names it ("Three-note solo: 8 bars, checked."), as Again and Next have the step. Free play hides nothing. The transport in the dock is one row from 1280px wide: Play (with its `Enter` key; the yellow step while the groove is stopped and sound is on, P2-T29), Record, Groove, Key, Tempo with its value beside the slider (which takes what the row leaves), and a Groove options pill at the right end holding the set-once Scale, Help on the keys (its description beside it), Loop and Count-in, each of those two with a "?" (a run's reason first while it holds them).
- **Comp (P3-T1):** the chord-along view, on `bin` with no card, filling the view like the drill stage (12px above, 16px below), over the same dock as Jam (its transport, Enter and Groove options; the readout leaves out the groove chord, which the view names larger). Its line is Jam's with "comp the chords" (or a scored run's "comp Dorian funk vamp in D minor", since a run's title names no key) in place of the solo scale; playing, it says the key once: "Soul groove in F♯ minor: comp the chords." or "Scored run: comp Dorian funk vamp in D minor." A head row: the chord sounding at prompt size (650, 7vh between 36 and 60px) with its numeral after it (18px `bone-muted`, ♭VII9), "Count-in" in `bone-muted` before the first chord; at the right "Next" (16px `bone-muted`), the next chord at Learn's name size (650, 32px) and the beats to go ("in 3 beats", 18px `bone-muted`, tabular). Under it the chord lane fills the room to the dock: a canvas, 16 beats wide with the playhead (a 2px `bone` line) 2 beats in, each chord a block (`card`, the one sounding `card-raised`) with its symbol in 28px bold (`bone` for the one sounding, named just past the playhead; `bone-muted` for the rest, dropped where under 48px is left), beat marks along the foot in `line` (a longer one at each bar), and the played part behind the playhead dimmed 55% toward `well`. The lane scrolls each frame while the groove plays (the one animation during play besides the keyboard and the groove chord), on the beat itself; the text is written only when it changes, and only the chord is announced (polite live region). Help on the keys fades the keyboard's suggested voicing here, and its description says so. Under the lane, while a scored run's marks or a pattern's hits can show, a one-line key (the P3-T10 audit) in 14px `bone-muted`: each mark and hit drawn small as the lane draws it, with its few words ("Right on the change", "Right, but early, late or off the rhythm", "Not the chord, or missed", "Accent", "Hit, as long as it’s held"). Over the head row, the run row (P3-T11): a Chords field (the groove's own, or a progression as a scored run, a due one marked "(due in B♭)"), its four options staying on one 38px line, so nothing moves at a run's end or on Play. After a finished run, "Again in E♭ minor" at the row's right end (an outlined Do button sized to the row's 36px, never yellow: Play, the same key again, stays the one next step) changes to the next key in the progressions' order (the grooves' keys, then around the circle of fifths) and starts the run. During a run each chord's block gets a mark once scored, a 24px sticker under its symbol in `bone`, never `done` green, by shape as well as tone (P3-T16): a filled `bone` disc with the Right check cut out of it (right on the change), a 2px `bone` ring (right but early, late or off the rhythm), a dashed 2px `line` ring (wrong or missed, its block's symbol kept in `bone` so the chord to check reads first). A finished run, stopped, fits the whole run into the lane, marked, and its result takes the head row's place (P3-T16): the lane's checks counted in 650 ("6 of 8 changes clean."), then the one suggestion, naming the bars it points at, and the ramp's line, at reading size (`clamp(22px, 3.2vh, 28px)`, 1.25 line height, `bone`) with no rating word; help on the keys is said as what it did ("…so it comes back sooner"). The head row holds two of those lines at any time, so the lane keeps its place, and the longest result fits them at 1280×720. The misses are a visually hidden list ("Bar 3, G7: late.") after the live line, since the lane is a canvas. Loop and Count-in are dimmed and checked as a run plays them (off, on). After Chords, a Rhythm field (P3-T5): "On the changes", or a pattern grouped Soul and Funk; with one chosen the rhythm takes its own 30px strip under the chord blocks (P3-T10: the blocks say what, the strip when), the beat marks hanging from its top and each change's edge running through it; a rounded pill per hit as long as it is held, standing on the strip's floor, an accent 18px tall in `bone`, the rest 10px in `bone-muted` (height and tone, never notation), each starting with a 1px gap and a 3px `bone` cap so held hits stay separate strikes, dimmed behind the playhead with the rest of the lane; the backing's own chord stabs drop out while a pattern is set. A "?" (P3-T13, Help tips) leads the run row, about comping itself, and follows each of Chords, Rhythm, Two hands and Ramp tempo; Rhythm's says the rhythm chosen ("Soul hold: Strike on 1 and hold…"), since a menu's options can't carry one.
- **Practice (P2-T13):** two states. The start screen is one card without a tab (P2-T26; the top bar's view tab names it), 12px below the top bar: Today (P7-T2), then Progress. Today is the Drills row (the one yellow step: Start today's practice, or "Next: <block>" beside an outlined Skip it while a day runs; one 14px line: how drills are answered while a drill is next, or "That’s today." with the next review; and at its right end "Today" and the minutes as 5, 15, 30 and 60 min chips, remembered, hidden while a day runs), then the day's blocks as a numbered list (a 24px sticker: dashed `line` with its number while it waits, a 2px `bone` ring when it's next, `done` with the check once done; the title in 600, its minutes in 14px `bone-muted` or "skipped", its one-line why in `bone-muted`), 4px apart. One row, not a head row of its own, so Progress's heatmap keeps its room. It never scrolls: the card shrinks with the view, and only the heatmap gives way, by fitting its cells. An open drill, or the session's end, replaces it with the drill stage, its top row pinned to the view's top (polish D3) and the drill centred in the room between that row and the keys (P2-T33), so the prompt, the hint and the marked keys are on screen together (checked at 1280×720 and 1536×730). The view's padding drops to 16px above and below while the stage shows.
- **Learn (P2-T24):** the library card, without a tab (its name stays for screen readers), 12px below the top bar, level with Jam's panel and Practice's start card (P2-T28). It opens folded on the groove being practised (P13-T12), one column read from the stand: a row with the groove and its key ("Electro-funk vamp in D minor", 18px 600), its chords and solo scale as chips, and at the right end "All keys and voicings"; then what's shown, its name at prompt size, its notes and degree stickers at result size, how it's built at 18px, and Hear it and Drill this. That button unfolds the rest in two columns: at the left the groove's picker with the same chips under it, the 12 roots, the key's mode and the Chord or scale menu, the key's chords and "Their own V7s", all in slim chips (2px padding), at the right what's shown with its inversions, progressions and voicings. It then reads "Just this groove" and folds back.
- **Song (P5-T1 to P5-T8, P14-T8, P14-T9):** one card without a tab, like Learn (the top bar's view tab names it), 12px below the top bar. The top bar's line is empty until a take over the song is saved, then "Your take is in Jam's Takes.", the last two words its link (P13-T11). Before a song, a dashed `line` drop area (the "to do" shape: a target, not a card inside the card): "Drop a song you own here" at 20px 650, one `bone-muted` line saying the file stays on this computer and that opening it again brings back its key, tempo, loop and chords (for a file that isn't audio, naming it and a format to try, never red), and the one yellow "Choose a song file"; a dragged file lights the area (`bone` edge on `card-raised`), and with a song in, a dashed `bone` outline on the card says a drop replaces it. With a song, five rows at 12px: the **head row** (P5-T12: three columns, the outer two equal: the file name at 20px 650 at the left, ellipsised; the time "0:47 / 2:30" in `bone-muted` at the right; between them the chart's readout at the playhead, big over the waveform's centre so it reads from the stand: the chord now in the centre column at `clamp(32px, 5vh, 48px)` 650 `bone` with its numeral after it (18px `bone-muted`), "Bar 5 ·" before it (18px 600 `bone-muted`) and "→ Bb7 IV7" after it (20px 600 `bone-muted`); over opening bars left empty, "Bar 2" and the first chord coming; the row keeps the chord's height with no chart, so adding one moves nothing; all tabular and written by an animation frame, never React); the **waveform** (Components, Waveform); the **key line** (P5-T3: "Key", the three likeliest keys as chips with none chosen, a key picked from Another key gaining its own chip, and one `bone-muted` line, which says a take needs the key until one is confirmed, then names the scale: "Solo in G minor pentatonic."); the **tempo line** (P5-T4: the Tempo field with "BPM", Tap, Half, Double, then "A guess: play the song and tap along to check it." in `bone-muted` until the tempo is touched, and "Back to <estimate>" once anything changed; at the row's right end "Line up the grid" (first in tab order, so Tab goes on to what it reveals), which swaps Tap, Half and Double for Grid and Beat 1, each a 14px `bone-muted` label before its Earlier and Later, its edge `bone` while open; both sets at once don't fit at 1280, and most songs need neither); and the **controls row**: Play (yellow, the next step, with its `Enter`; Pause the same width; Enter works wherever a click was, since a pointer lets go of the button it pressed), Record (from the loop's start and round it until Save take, which it reads while recording, the same width, P5-T8; with sound off a press turns it on as it records, so it dims only before a key is confirmed, or when sound failed or the browser has none), Speed as chips (100 to 50%), the loop ("Drag the waveform to loop" in `bone-muted` with a "?" telling the waveform's keys, its sentence opening upward clear of the dock; or "Loop 0:44–1:07" and Clear, named Clear loop), the Chords pill, and Another song pushed right. The row stays one line at 1280 even while recording a loop past 10:00 (12px between its groups, about 10px to spare; P14-T8). The Chords pill (P5-T5) opens a panel on `card` rising over the key and tempo lines, flush under the waveform so it stays free to seek, in three 32px rows (P9-T2: its pills and fields 4px above and below at 1.25 line height, so they fit between the waveform and the controls at 720 high). **Bar cells:** in the order to take them, "Sharper guesses (18 MB)" (the chord model's ask; its slot keeps its width as it listens and once it has answered) and "Use all" (then "Undo", until the chart is edited), both outlined, since Play keeps the yellow; then "‹", eight bars, "›"; each cell a 6px-cornered button, the bar number (14px `bone-muted`) then its chords across its four beats, a change split by a 1px `line` rule; a written bar `bone` on `card-raised`, the suggester's guess `bone-muted` on a `bone` fill of 4–20% by its confidence (the fill carries the confidence, never the text's alpha); the selected bar's edge `bone`, as an open pill's, never yellow. **The bar's edits:** "Bar 5" and its field (the bar as shown is its placeholder; Enter writes the typed chords or the guess and moves on, ← and → move while it's empty), "or" and the guess's two runners-up as pills (one press writes one), Change on (no change, beat 2, 3 or 4), Hear it (the bar through the synth at the song's tempo; Stop while it plays; Record stops it and dims it), and after a confirm "Apply bar 5 to the 3 similar bars" ("to similar bar 9" for one; the bars the suggester heard as repeats, unwritten ones only, offered until the text changes). **The text:** the chart's one-row field (its label visually hidden: the pill names it), its "?", the line saying what's wrong or how the chart sits on the song, and Help on the keys at the right. While open, the waveform marks the strip's bars (Components, Waveform). Escape (back to the pill) or a press outside closes it, except on the waveform and the controls row, so a bar can be found and played while charting. Once a key is confirmed the keys show its pentatonic, highlighted as Jam does over its home chord; a chart that reads takes over from its first chord, with the chord at the playhead (P5-T6).
- **Sound lab (P6-T1):** `#/lab`, with no top-bar tab (the six would squeeze Jam's line): opened from a zone's sound drawer ("Build your own in the Sound lab" beside Octave; for Lab Synth itself, "Shape it in the Sound lab" in place of its knobs, which are many and taught a step at a time). One card without a tab, like Learn, 12px below the top bar, in Lab Synth's colour (`data-sound`): the seven steps as chips (a step played through this visit gets a check in its sound's colour), then two columns. Left: the step's name (24px 650), its intro at reading size, and only its knobs, two to a row, a choice knob on a row of its own with its chips beside its name. Right: "Listen for" (the 14px `bone-muted` chip-row label) and its line, Play the groove on the wobble step, the challenge as a numbered list of setup-step stickers (done: `done` check; now: `now`; to do: dashed), then Start again, ← Back and → Next: <step>, which turns yellow only once the challenge is played through (until then the current part's sticker is the yellow), and on the last step → Jam with this sound. The sound drawer's sleeve column is 560px (was 480), so six sleeves stay one row.
- **Your sound (P6-T2):** the lab's eighth chip. Six columns under the chips, no step text: five of knobs (Oscillator, Filter, Envelopes, Wobble with Play the groove under it, Drive and sub: the steps' own words), each headed by the 14px `bone-muted` label, Filter's with a "?" (Help tips) whose sentence names Filter env and Filter decay, which no step teaches, and what to listen for (P6-T11; a visible line pushed the editor past the card at 1280×720), every knob's name and value (14px) on one line over its full-width slider, choice chips on their own line under the name, slimmer (2px 10px); and a wider sixth (1.3fr) headed by its field's label, "Name your sound": the name field with Save beside it (yellow only when there's something to save; "Replace" when the name is taken, "Saved" once saved), "Load" with the saved sounds' native select and a trash icon button, then Export and Import, and a status hint under them. Delete's question takes the Export and Import row's place, Keep first. In the sound drawer, Lab Synth's row shows "Your sounds" (a native select, any number fits) beside Octave once one is saved, and "Shape it in the Sound lab" opens this chip.
- **Match a sound (P6-T7):** the lab's ninth chip, in the steps' two columns. Left: "Match the sound" (24px 650), one intro line, and only the knob or two asked, as a step shows them. Right: the stage's one line on top (20px 650: a miss's direction, "That’s it: yours matches.", or the shown answer, with one smaller line under it at most), then Hear the sound (yellow until heard), Hear yours, Check (disabled until the sound was heard, then yellow) and, after a miss, Show me; once the round ends, Next sound is the yellow.
- **Setup (P2-T21, P2-T27, P2-T38):** setup only, four cards with each action inline and no folds: Keyboard (twice as wide, with its two settings: "Computer-key letters without a keyboard" and "Name the chord or interval you play", and the computer-key help while no keyboard is connected), Sound, Timing ("Calibrated, +40 ms" and Calibrate again once calibrated; the whole card while a run or its fresh result shows, or before the first: what to do, then Calibrate and its result, then the tips and the latency, so the button is in sight on a short laptop) and Your data (Export backup and Import backup; "Backup imported" heads the card once, on the page an import reloaded). From 1208px they share one row; under it they wrap at 380px. The split, the sounds and the pedal are where their effect is, in the drawers over the keys. A settled Setup (a keyboard connected, sound on, calibrated) doesn't scroll at 1280×720 with the Keyboard card's "nothing arrived yet" hint; one not yet settled may, since its open steps are the walk-through's job. While it scrolls, a "More below ↓" pill sits over the view's bottom edge until the cards' end is in sight; it takes no room. The card whose step is "now" carries the yellow ring and button.
- **First visit:** a full-screen walk-through on `bin`, 640px wide: wordmark, a tagline across the card's width naming the job ("Solo and comp over funk and soul grooves, with your MIDI keyboard."), the Keyboard and Sound step pills (no ring: the screen's card carries it), the Keyboard card, then the Sound card, each with Next (Go to Practice on the last) first, then a Leave button pushed right: × Skip setup (← Back on the last; P2-T36). Both ways out open Practice. On the first screen, one line under the card while no keyboard is connected says the computer's keys and the on-screen piano can play, and a 14px line under the buttons says where a backup is imported. Next is yellow only when the card shows no yellow button of its own, so each screen has one.

Grids use 28px row and 16px column gaps; the extra row gap leaves room for each card's tab.

## Elevation & Depth

Flat. Depth comes from tonal steps (`well` below `bin` below `card` below `card-raised`), not shadows. The one structural edge is the 1px `line` rule along the top of the dock and the sound drawer, where the instrument meets the view. Rings that mark state are inset 2px yellow outlines, not elevation. Colour as light (After hours, P3-T15): a few things glow, each a zero-offset soft halo in its own colour, and none moves.

### Shadow Vocabulary
- **Sleeve floor** (`box-shadow: 0 12px 16px -8px rgb(0 0 0 / 0.7)`): under the chosen sleeve only, as it lifts 12px out of the row.
- **Next-step glow:** the yellow button while enabled (`0 0 22px`, `now` at 40%) and the now card's ring (`now` at 30%), so it is still the one yellow thing.
- **Current-view glow:** `text-shadow: 0 0 14px`, `kraft` at 60%, on the current view's name in the top bar.
- **Stage glow:** `0 -1px 24px` in the main sound's colour at 22% around the keyboard's well (`--sound`, from `data-sound`), the one place a sound's colour lights the room.

### Named Rules
**The Few Glows Rule.** Three things glow, and only they: the next step, the current view and the keyboard's stage. The lifted sleeve's floor is the one shadow. Nothing else gets a glow or shadow (not the wordmark, tabs, zone dots or chips), and a glow never animates.

## Shapes

- **Cards:** gently squared (4px), flat, no border.
- **Tabs:** lettering with no fill, sitting 24px above the card's top edge, clear of the now card's ring.
- **Sleeves:** square (1:1), 3px corners, original geometric art in the sound's colour.
- **Stickers:** circles (30px for steps, 40px for the ON sticker).
- **Buttons, chips, step pills:** full pills (999px).
- **Selects and hints:** 6px corners.

Motion: 160ms `cubic-bezier(0.16, 1, 0.3, 1)` for a sleeve lifting, the ON sticker appearing, and control hover colours. `prefers-reduced-motion` removes all transitions.

## Components

### Named Rules
**The Native Controls Rule.** Every control is a native button, select, checkbox, radio or range, restyled with the tokens. Chips and sleeves are hidden native radios under a label; no custom widget, knob or fader replaces one.

**The No Notation Rule.** No sheet music or notation anywhere. Prompts and labels use note names (spelled by key), chord symbols and Roman numerals.

**The Role Shape Rule (P2-T36, review D1).** A button's shape says what it does: outlined to act, no outline to leave, a trash icon to destroy. Two buttons with different jobs never share a shape in one row.

**The Redraw On Change Rule.** The canvas keyboard and the live readout redraw in one animation frame scheduled only after a change, never per note through React, and nothing else on screen moves while you play. While a groove plays, the keyboard and Jam's groove chord check each frame whether the shown chord moved on and redraw only when it did.

### Buttons
Ordinary native buttons, outlined pills.
- **Shape:** pill (999px), 2px `line` border, 600 weight, 8px 20px.
- **Default:** transparent with `bone` text. Hover: border `bone-muted`, fill `card-raised`.
- **Primary:** `now` fill and border, `bin` text, 700 weight; hover mixes 35% `bone` in. Used only per the Next Step Rule.
- **Disabled:** 55% opacity (P2-T29: about 4.6:1, since disabled Play and Record are read from the stand). Every disabled select, and a disabled checkbox with its label, dims the same (P3-T13); a disabled option's "?" says why it's off.
- **Focus:** 2px `now` outline, 2px offset (global).
- **Roles (P2-T36, the Role Shape Rule).** Each role has two cues, with no new colour and nothing that already means something (dashed = to do, `bone` fill = chosen or running, 55% = disabled). Icons are 14px inline SVG (`src/ui/icons.tsx`), one 2px `currentColor` stroke, leading a label that always stays.
  - **Do** (a move inside the task): the outlined pill above, first in its row; a → only where it moves you on (Skip this one, Next). Label: a verb and its object.
  - **Leave** (end, close, cancel, back; class `leave`): no outline (the 2px border goes transparent, so nothing shifts), `bone-muted` text; hover `card-raised` with `bone` text. × ends or closes here, ← goes back; its `Esc` key wherever Escape does it. Last in its row, pushed right (`margin-left: auto`). Its label says what ends or where it goes: End drills, Back to Learn, Done, Cancel, Skip setup, Back; calibration's Stop.
  - **Remove** (destroys data; class `remove`): the Do outline with the trash, 24px after the row's other actions, last among them. Its label names what goes (Delete take). It asks inline, never with `window.confirm`: the question, **Keep** (first, focused when asked from the keyboard), then the Remove button.
  - **Step** is an overlay, not a role: `.primary` keeps its role's icon and place (← Back to Learn can be the step) and carries `Enter`.
  - Open (a chevron) and Run (fill and ■) are later (review D9).
- **Names (audit A2).** A short label gets an `aria-label` that starts with the visible word: Delete this take, Keep this take, Done with Main sound, Cancel setting the split, Drill this chord (or scale).
- **Toggles (audit A1).** Play/Stop, Record/Save take and Replay/Stop replay flip their label, so they carry no `aria-pressed` (a reader would say "Stop, pressed"); the running look rides on `data-on`.
- **Sizes.** One size (8px 20px) with these exceptions: the transport's Play (6px 22px at 18px), the zone pills (4px 14px, 15px), the readout's Start audio and the drawer's Done (4px 18px), Stop groove (38px).

### Chips (pedal mode, bend amount and key, training wheels)
- **Style:** native radios hidden over a pill label, 2px `line` border, 6px 16px.
- **Selected:** solid `bone` fill, `bin` text, 650 weight. Focus shows the yellow outline on the chip.

### Help tips (P3-T13, `src/ui/HelpTip.tsx`)
A "?" beside a control that a newcomer might not know, with one plain sentence about it.
- **Shape:** a native button, a 24px outlined disc (1px `line`, `bone-muted` 14px 700 "?"); `bone` with a `bone-muted` edge on hover and focus. Named "About <the control>", the sentence its description.
- **Place:** 8px after its control (`.tipped`), never inside the control's `<label>`; dimming a disabled control leaves its "?" at full strength.
- **The sentence:** on `card-raised` in a 1px `line` edge (P3-T15: without it the sentence blurred into the card or lane under it), 16px `bone` at 1.4, up to 34ch, 8px under the "?", 4px corners, no shadow or yellow; shown on hover (the pointer can move onto it) and on keyboard focus, never on a pointer click's focus, which the "?" lets go of so Space and Enter keep their jobs. Escape hides it while focused. A disabled control's sentence starts with why ("Choose a progression in Chords to use this.").

### Cards / Containers (divider cards)
- **Corner Style:** 4px.
- **Background:** `card`, no border, no shadow.
- **Tab:** a kraft label on the top edge naming the card in display capitals, ellipsised if it would overflow.
- **Internal Padding:** 26px top (clears the tab), 20px sides, 18px bottom; 16–18px top on a card without a tab.
- **State:** the card whose setup step is "now" gets a 2px inset `now` ring.
- Sections built from fieldsets use the tab as their `legend`.

### Inputs / Fields
- **Select:** `card-raised` fill, 1px `line` border, 6px corners, 6px 10px.
- **Number field (P5-T8, the Song view's Tempo):** the select's look (font inherited, `card-raised`, 1px `line`, 6px corners, 6px 10px), 5.5em wide with tabular figures. It is the app's only one.
- **Textarea (P5-T5, the Song view's chord chart):** the same look, one 32px row that scrolls sideways (P9-T2), no resize handle.
- **Checkbox and radio:** native, 18px, tinted by `accent-color: bone`.
- **Range (knobs):** native, full width, accent in the card's sound colour (`bone-muted` outside a sound). Knobs lay out as label, slider, right-aligned tabular value.
- **Mix rows (Jam's Mix panel, P1-T6):** four rows, the knob layout plus a Mute checkbox per row, at most 720px wide, with You play bass and its 14px `bone-muted` note beside them, 48px down so Jam's chips stand over the corner above it (under them on a narrow window). The panel has no tab (P2-T25). The groove bass and chords rows take Round Bass and EP Keys colours; Drums and Your synth stay `bone-muted`. A silent row says "Muted" (or "Yours" when you play bass) in `bone-muted` in place of its level.
- **Hint:** a `now`-edged box (55% yellow border, 10% yellow tint over `card`) holding one next step; used for problems as well as guidance.

### Navigation (P2-T12)
- **Views:** see Layout. The view tabs are links to hash routes, `aria-current="page"` on the current one.
- **Step pills:** a 30px sticker plus a label. Done = green sticker with a drawn check mark and the past-tense label; now = yellow sticker with the step number and an inset yellow ring; to do = dashed `line` outline with the number in `bone-muted`. The top bar shows one (the setup sticker); the walk-through shows Keyboard and Sound, the screen shown being "now". The ring shows only where nothing else on screen carries the yellow step: the top bar's sticker off Setup, and in Jam only while the groove plays (with sound off the dock's yellow Start audio is the step and the sticker hides; stopped with sound on, Play is; P2-T29).
- **Drawers:** native `details` whose summary is an outlined pill (a `bone` outline when open). Jam's Groove options open over the view from the dock's top edge, like the sound drawer (its own `line` edge, closed by Escape or a press outside, and never open with it). The pedal drawer is the sound drawer's shape, not a `details`.
- **Details (P2-T21):** a browser's raw error (MIDI refused) sits behind a native 14px `bone-muted` "Details" disclosure under the card's action, never in the copy.

### Sleeves (signature)
The preset picker. Each preset is a square sleeve of original art over a hidden native radio. Unchosen sleeves sit at 50% opacity (80% on hover) with a muted name. The chosen one lifts 12px, goes full opacity, gains the floor shadow, and an ON sticker in `now` pops in at its top right.

### Canvas keyboard (signature)
- **Colours (P3-T10):** the canvases read every colour token from the root (`src/ui/canvas/palette.ts`) once the theme is set, and Comp's lane again when it changes; no canvas holds a copy of a token.
- **Keys:** `key-white` whites with a half-opacity `bin` hairline; `card` blacks; all in the `well`.
- **Zone strip:** 20px band over the keys in each zone's sound colour, named in 11px bold capitals in `bin`.
- **Split point:** a 2px `bin` line through strip and keys.
- **Held key:** filled toward the sound playing it, from 30% (soft) to full colour (hard).
- **Letters:** `key-letter` on idle whites, `bin` on other light fills (dimmed, lit), `bone` on dark fills; letters and C-octave names only when a white key is at least 14px wide. The computer-key letters show only while no MIDI keyboard is connected (P2-T37, D6), so they never read as note names under a learner playing the real keys; plugging or unplugging redraws at once. A checkbox in Setup's Keyboard card ("Computer-key letters without a keyboard", a saved setting) hides them even then; the C-octave names stay. A key carrying a drill hint's or Learn's label drops its letter, so the texts never stack (P2-T16).
- **Suggested voicing (P3-T1):** in Comp the keys show the chord's voice-led voicing (`src/music/voicing.ts`) as a hint's keys are shown, in place of the groove's highlighting: tags with names at Help 3, tags at 2, only the guide tones (the 3rd and 7th) at 1, none at 0. It sits in the main zone (F3 up, or from the split), and changes half a beat before the chord, with the tags.
- **Half-step ruler (P3-T8, review D7):** hint step 2 lights only its anchor (the root, or C or F in Find the note) and counts 1…n on every key above it, black and white, in the label font at the names' height, so the counts run in a row with the anchor's tag and the letters stay below them. The ruler runs to the octave, or one key past a shape that reaches over it (9ths), so its end never singles out the answer. The counts take the letters' colours and are squeezed to the key, so "12" fits a black one. Under the 14px gate they aren't drawn.
- **Highlighting (jam mode, P1-T4b):** shown only in Jam (P2-T16; elsewhere the keys would advertise the groove's key), and off while a drill is open. Two looks, chosen in Help on the keys; the look and the training-wheels level are both saved (P2-T37). Both dim notes outside the scale toward `well`, never red, and a held key's fill covers every mark.
  - **Tags** (default): a chord tone wears a pill centred 40px (whites) or 26px (blacks) above the key's bottom, a sticker in its degree's colour (P4-T7: `deg-r`… `deg-ext`) ringed 1.5px in `bin` on whites so its edge holds on the ivory, unringed on blacks. At Names it holds the note name (13px bold on whites, 12px bold on blacks, in `bin`); otherwise it's a 9px-tall pill. The name stays the text, so the colour is a second cue; Groove options shows the key ("Tag colours by degree:", one sticker per degree with its number, "11 13" for the extensions) while tags show. A tag with no degree (Find the note's C or F anchor, chord in key's tonic at step 1, whose degree would answer it) stays `bin` on whites and `bone` on blacks. Spotlight has no tags and no degree colours. A scale tone shows its 12px name at Names, else a 4px dash in `key-letter` (whites) or `kraft` (blacks). Other whites dim 55%, blacks 50%.
  - **Spotlight:** no marks, three brightness steps. Chord tones are lit (whites `#fffbf3`, blacks 90% toward `kraft`), scale tones mid (whites 40% toward `well`, blacks 40% toward `kraft`), the rest dark (whites 70% toward `well`, blacks 50%). At Chord tones every non-chord white sits at 50%. Names at Names sit 32px (whites) or 24px (blacks) above the key's bottom, chord tones in bold.
  - Names are spelled by the scale and then the key, dark on light fills and `bone` on dark ones.
- **Help on the keys (P2-T12):** one select in Jam's Groove options joining the training-wheels level and the look: Tags with names, Tags, Spotlight with names, Spotlight, Chord tones only, Off. Beside a Scale select that offers only the groove's own scales, and a 14px `bone-muted` line describing the choice.
- **Redraw:** in an animation frame scheduled only after a change, never per note through React.
- **Accessibility (P2-T29):** the canvas is `aria-hidden` and answers the pointer only. It is an instrument, not a control: it is played through MIDI or the computer keys, whose notes the readout names in text (what is played, held notes); the groove's chord is named in the readout and Learn lists its notes. shortcut: a hint's last step ("These keys, in order") names its notes only on the keys; say them in the hint line if a screen-reader user ever drills.

### Waveform (P5-T1, P5-T2, P5-T4)
The Song view's canvas, 96px tall (110 until P5-T12's readout took the room) on `well` with 4px corners, across the card. One bar per slice of the song (1600 min/max pairs, scaled to the loudest so a quiet master still shows its shape; silence a 1px hairline): `bone` where played, `line` ahead. The playhead is a 2px `bone` line with a 1px `well` keyline each side, the strongest mark on any bar (P5-T12). The A/B loop is a `bone` band at 12% with 2px `bone-muted` edges, its unplayed bars `bone-muted` so it reads through a loud master; never yellow, which means the next step. The beat grid draws over the bars, two-tone so it keeps 3:1 or more on whatever it crosses (P5-T12): `bone-muted` at 60% off the bars (on the well or the loop's band), cut into a bar in `well` (on played, looped and unplayed bars alike); every 4th bar a line full height (every 4th mark once thinned past bars), the other bars 16px ticks and beats 8px ticks at the top and bottom edges (so a long song's bars read as a ruler, not a barcode), thinned to bars, then every 2nd, 4th… bar while marks would sit under 6px apart. It is a slider ("Play <song> from", the time as its value text): a click plays from there, a drag of 4px or more loops that part (its ends snapping to a beat within 8px), the arrows step 5 s, Home and End go to the ends, `[` and `]` set the loop's ends at the playhead, Delete clears it; focused, a 2px `now` ring 2px out. While the chart editor is open (P9-T2) a lens marks the bars its strip shows: 2px `bone-muted` rules along the top and bottom edges, and a 4px one under the selected bar, all weaker than the playhead. An animation frame redraws it only when the time, size, loop, grid or lens moved.

### Takes (P1-T7)
- **Record:** an ordinary pill button beside Play (smaller, so the transport keeps one row), with a filled `bone` dot (no red: the dot is the shape). While recording it reads "Save take", filled `bone` like Play's Stop, and the Groove, Key and Tempo controls dim to 55% (locked for the take, and during a replay). Saving shows the Takes panel.
- **Takes card:** Jam's Takes panel, no tab (P2-T25). Empty, a dashed `line` frame (the "to do" shape, as Song's drop area) fills the room the roll will take, with one 16px `bone-muted` line centred in it, balanced, saying how to record. Otherwise: a head row with the take as a native select labelled Take (date, time, length, groove, key and tempo; an exercise's run date, time, length, exercise and groove; tabular figures, and whole beside Save as lick's row at 1280; every saved take, grouped **Free takes**, **Earlier takes, free or an exercise** (saved before P13-T11) and **Exercise runs**, the newest first in each; it opens on the first and gives way before the buttons), Replay (running: "Stop replay"; its note on replaying is its description and tooltip) and Export .mid as outlined pills, then Delete as a Remove (the trash, 24px after them; P2-T36), with the chips at its right. Delete has no key (polish D12): it asks on the same row, its 600-weight question "Delete this take for good?" with Keep, then Delete take, taking the action pills' place (inline, never `window.confirm`, which blocks the page's scripts while it's open). Asked from the keyboard, Keep takes focus and Escape keeps; answered, focus returns to Delete, and an Enter held through the answer doesn't ask again. Delete is dimmed while the take replays. A deleted take goes from storage and the next in the list shows (the one before, if it was last), or the empty line. Under it the piano roll fills the room the card leaves, with the three stats in a 230px column at its right; then the one suggestion across the card. An exercise run's verdict (P4-T13) is the suggestion read from the stand: at Comp's result size (`clamp(22px, 3.2vh, 28px)`, 1.25 line height), "Space: not yet." in 650, two lines held whatever it says, under the roll only, the stats running down beside both; it is announced from a live region that stays mounted. While a run plays, its goal takes the take's place at the same size ("**Space.** At most 4 notes in any bar… Then it stops and checks the take."), so the top bar's line can stay short. While a free take records (P13-T11), its time takes the take's place, the first one's too: "0:42" at prompt size, the length it will be listed with, and "The take lands here once it's saved." under it at the result size. Before its run (P13-T7) a chosen exercise's goal takes the take's place: a few words at prompt size ("Solo on three notes."), how to play it under them at the result size, and at the right, where a block's Again will be, **Start Three-note solo**, yellow with its `Enter` while nothing plays (Play is then an outlined warm-up). Once a take is recorded it shows again, and Start moves up beside the Exercise picker at the picker's height. Everything fits Jam's view at 1280×720 and 1536×730, for any take, with nothing scrolled.
- **Today block's result (P13-T6):** once a run ends in a Today block, its verdict and two buttons are what the view is for. The verdict's first words ("Three-note solo: not yet.", "6 of 8 changes clean.", "From memory: not yet.") are at prompt size on a line of their own, the one suggestion under them at the result size. At the right, one under the other, 456px wide (both keys' room, P14-T1) and 44px tall with 18px labels: **Again**, or the step it plays ("Play Shells", "Play along at 108 BPM"), and **Next: <block>**, or "Finish today" on the last. One is yellow with its `Enter`: Again until the goal is met or the block's minutes are up, then Next; Play in the dock is outlined meanwhile. In Jam's Takes panel it takes the take's place (no roll and no stats: one suggestion, not a report card), centred. In Comp it is the head row, and in Licks the foot, where the lane or the lick's grid shares the view, so there the verdict takes prompt size less 14px (36px at 1280×720, `--prompt-tight`); Licks hides its line on where the lick fits to make the room. The buttons go while anything plays, and Three-note solo's question (18px here) is answered or gone before they come.
- **Piano roll (canvas):** in a `well` like the keyboard. One row per note of the scale across the range played, reaching to a scale note each side and an octave at least, plus a row for each outside note played (and for the blue note's ghost): scale rows `card` (P3-T10: `bin` was faint from the stand) with a 1px `well` gap between them, an outside note's row left `well`, a 60% `line` hairline under each root. The rows are squeezed to whatever height the panel gives (about 8px for a 2½-octave take at 1280×720), never scrolled; the canvas sits out of flow so its pixels never size the panel. The gutter, spelled by the key, names every row while rows are 10px or more (12px type, 11px under 12px rows); thinner, it names the lowest and highest notes played (the take's range), then roots, then Cs, skipping any that would crowd one before it. Ends, roots and Cs carry their octave; played rows are `bone`, others `bone-muted`. Along the top a 24px strip of chord symbols (13px bold `bone`) on alternating `card` and `card-raised`, a `rule` line down at each chord change, and "Count-in" over the count-in bar. Notes are marked by shape as well as tone, by what the take stats count (P2-T11's flags): a chord tone on beat 1 or 3 is a `bone` bar in a 1.5px `bone` ring with a gap, another scale tone a solid `bone-muted` bar, a note outside the scale a 2px hollow `line` outline, 8px wide at least so a short one keeps its hole (dimmed, never red). Velocity isn't drawn, so a soft chord tone never looks like a lesser note. Bar lines (`line`) and beat 3 (`rule`) behind them, the longest rest shaded in `card-raised`. The suggestion's evidence in dashed `bone`. Pointing at a stat fades the notes it doesn't count to 18%. Redrawn only when the take, the size or the focus changes. Its accessible name says the notes, their range, the groove and length. There are no look chips.
- **Take stats (P1-T8, P2-T25):** beside the roll, label-over-value pairs in one column, 10px apart (14px `bone-muted` label over a 16px 650 `bone` value, tabular figures): In the scale, Chord tones on 1 and 3, Longest rest. Notes and Range went: the roll shows both. A stat that can be pointed at has a dotted `line` underline on its label, which turns `bone` while pointed at. **Chord tones on 1 and 3** (P2-T18; named "Landed on a tag" until the jargon side job, 2026-12-05) is a count ("6 of 8 notes"), or "Too few notes yet" below four; pointing at it puts one line saying what a chord tone is ("A chord tone is a note of the chord playing then…") in the suggestion's place, so nothing above it moves. No big numbers, no score and no colour for good or bad. Under the roll and the stats, the one suggestion as a plain 16px `bone` sentence across the card's width (not a yellow hint: it isn't a setup step).
- **Save as lick (P6-T5, `src/ui/LickCut.tsx`):** an outlined pill after Replay. Pressed, its choice takes the action pills' place in the head (as Delete's question): From bar (a select), Length as chips (1 bar · 2 bars), Name (a text field in the menus' look), Save lick and Cancel as outlined pills; Escape cancels. The bars chosen are framed on the roll: a `bone` wash at 10% and a 2px `bone` frame, no yellow; pressing a bar on the roll chooses it, dragging on takes the next (pointer cursor while choosing). Under the head, one plain `bone` line says how it went ("Saved “My lick”: learn it in Licks, in any key, over Electro-funk vamp.") or why not, never a yellow hint.

### Licks (P6-T4, `src/ui/LicksPanel.tsx`)
- **Licks card:** Jam's third panel (the switcher reads Takes · Licks · Mix), in the Takes card's language. A head row with the lick as a native select labelled Lick (the licks that fit the groove, easiest first, " (due)" after a due one) and its help tip, which says what a slide and a bend look like; under it one `bone-muted` line, the lick's tags in 600 `bone` then where it fits ("Fits from bar 2 of the loop, over Dm7 then G7."). Then the ladder as chips (Listen, Slowly, At tempo, From memory, Jam), any of them chosen by hand. Empty (no lick fits the groove), one line says so and to pick another groove. Your licks (P6-T5) follow the shipped ones in the select under an optgroup, **Yours**, and "Yours, from a take." stands where a shipped lick's tags do; a Remove pill, Delete, sits after the step's buttons, its question inline ("Delete this lick for good?", Keep, Delete lick).
- **The lick:** its bars on a 16th grid, one row per bar (rows 40–72px, giving way so two bars fit at 1280×720), beat numbers over `rule` beat lines (`line` on each downbeat). Each note is a `card-raised` block across its 16ths with its name at 22px 650, spelled by key, a slide or bend icon beside it; the step says how many names show (all, the first only, none from memory). Graded, the shape says how it went, never red: solid `bone` on time, a `bone` ring with "early" or "late" in 14px, the dashed `line` to-do frame with "wrong key" or "missed". The key to play next is marked on the canvas keyboard after a miss. While a pass plays (P6-T12), a playhead (Song's: a 2px `bone` line with a 1px `well` keyline) crosses its bar's row, the note sounding takes a `bone` ring on a 14% `bone` wash, notes ended dim to 45%, and a miss or a wrong key takes the dashed frame as soon as its window closes (its word waits for the pass's end); the keyboard marks only the next key, ahead of its time, where the step shows the keys.
- **Foot:** the step's button (Listen / Play along at 76 BPM / Play from memory / Jam with it, with its `Enter` key), yellow only while sound is on and the panel shows (the dock's Play goes outlined then: one next step); Stop beside it while a pass plays, "Show the first key" from memory. The one line at Comp's result size, two lines held, live: the one action first, on the keys ("Note 3: play D, not E."), then what's next. Nothing scrolls at 1280×720 or 1536×730.

### Drills (P2-T3)
- **Drills row:** the top of Practice's start card, one row (P2-T19): the yellow Start today's practice (with its `Enter` key), then one 14px `bone-muted` paragraph on how a drill moves on (by itself, Enter or a pedal tap) and where to drill one chord or scale (Learn). If the session can't be built, a line under the row says so, Start turns outlined and Reload is the one yellow step. Once the day is done, Start gives way to an outlined "Practice more" (no yellow, no Enter), which reviews the least-known items and opens nothing new.
- **Drill stage (P2-T13):** no card, on `bin`, filling the view. Its top row is pinned to the view's top, so its buttons hold still between drills of different heights (polish D3); the drill below it stands centred in the room between that row and the keys (`margin-block: auto`, so a stage taller than a short screen still scrolls from its top; P2-T33). The top row holds where you are and the move on at the left (the session's dots, "Drill 2 of 7" in 14px capitals, then Skip this one; nothing for a drill opened from Learn), and the one exit at the right; then the prompt, its formula line, the result line and the hint line, one block centred vertically between the top row and the keys, left-aligned at the gutter. The hint line is read from the stand, so it is the result line's 18px in `bone` (P2-T26), after its step label ("Hint 2", 14px kraft capitals). Session dots are 12px, with shape as well as tone: done solid `bone`, now a 3px `bone` ring, to come a dashed `line` ring. A scale drill in time, opened before Timing is calibrated, shows one yellow hint linking to Setup until it's answered, then keeps its room hidden so the prompt doesn't drop (leaving for Setup pauses the session). After the last drill the stage shows "Drills done." at prompt size, one 18px line on how it went ("7 drills: 5 right on your own, 2 with hints."), and the next step in yellow, with its `Enter` and `Pedal` keys (P14-T5): the day's next block, else the Jam offer, else Back to progress.
- **Keys on buttons (P2-T19):** a button that a key also presses shows the key as a `kbd` inside it, 14px, outlined in the button's own text colour (`Enter`, `Esc`). In Practice, Enter takes the one yellow step, Escape is the stage's one exit (End drills, or Back to Learn for a drill from Learn), and a pedal tap is Next once the answer is right. In Jam, Enter plays and stops the groove (P2-T29), unless the sound drawer is open (as in Practice) or a link, button, disclosure or field has focus, which keeps its own Enter; with sound off the press starts sound, as any key does, and Play comes next. Enter is no note key and no bend key, so it never clashes with Space or the computer-piano letters. Where a pedal tap takes the step too (P14-T1: Start, Again and Next in Jam and Comp), the button shows `Pedal` after `Enter` once a pedal has been pressed; Comp's Play keeps the room for both, so the transport holds still as it plays.
- **Prompt:** the largest DOM text, in the body face, because it is read from the stand: on the stage 650, 7vh between 36 and 60px, line height 1.1, balanced, up to 46ch so every prompt a session asks holds one line from 1280 and the stage keeps its height between drill kinds (32px under 720px wide). A formula line (18px `bone`) sits under it for Build it.
- **Result line:** always one line high (18px), so nothing shifts while you play. A wrong try shows one `bone-muted` sentence ("You played G6."); a held triad is named in full as prompts name it ("You played E major.", polish D9), while the readout keeps the bare symbol. A right answer shows a 30px sticker ringed in `bone` with the drawn check, then "**Right**, in 1.4 s". There is no red and no score, and yellow and green keep their setup jobs.
- **Actions (P2-T36, review D3):** in a session, **→ Skip this one** on the left after the count (a Do, 10em wide), which reads **→ Next** with `Enter` once the answer is right and turns yellow while the next drill waits its beat; the one exit on the right, **× End drills** with `Esc` (a Leave). A drill opened from Learn has one button, **← Back to Learn** with `Esc` (yellow with `Enter` once right), and Escape goes back to Learn.

### Learn (P2-T10)
- **Library card:** in Learn, over the pinned keyboard, in two columns (one under 960px). Left, what to show, top to bottom: the key (12 root chips in curriculum spellings, then, on one row (P4-T11), Major and Minor chips after an inline 14px `bone-muted` "Key" label (the groove's key until one is picked) and a "Chord or scale" select grouped Triads ("Minor triad", "Major triad"…), 7th chords, Scales, which changes what's shown on the current root, then, for a chord only, the key's seven diatonic triads labelled "In E♭ minor" (numeral in `bone` with the symbol in `bone-muted`; the one shown is checked, filled `bone`). Every chip row is native radios, so arrow keys walk it, and digits 1–7 pick the key's chords by degree while that row has focus. The key is spelled as Jam spells it (C♯ minor, not D♭ minor). Choosing one of the key's chords changes only what's shown, never the key. A new key keeps the degree shown (iv stays iv); a chord outside the key moves to the new root, and a scale always sits on the key's tonic. Last on the left, the groove's own chords under its picker (P3-T9, P3-T14; moved here from the right by P4-T11). Right, what it is: the name (650, 32px; a chord of the key reads "Fm, the iv chord in C minor"), a chord's inversion chips after an inline "Inversion" label (Root, 1st, 2nd, 3rd for 7ths; P4-T11 moved them here from the left), the notes low to high (650 name, then the degree as a sticker in its tag's colour, P4-T7's `--deg-*` with `bin` text; 4px between a name and its sticker, 12px between notes, so a 7-note scale and its octave hold one line at 1280, D♭ minor's too), then how it's built (P4-T11): one 16px `bone` paragraph at 1.35 line height, at most three lines in the column at 1280×720 (a unit test caps its length), in place of the formula line (Build it's words stay in the drill). Voicings (P8-T7) takes the notes' and explanation's place: slim pin chips, then a slot per pin (`card-raised`, its name over its notes), the one the keys hold ringed 2px `bone` with its notes in `bone` (never the pin chips' fill), then Hear each beside that voicing's words, with room held for the longest pinned one's (two lines at least). Then Hear it (Stop while playing) and Drill this as outlined pills. No yellow: nothing here is a setup step.
- **On the keys:** the shown notes marked like a drill hint, the note name in the tag and its degree (R, ♭3, 5…) above it, lifted by octaves above the split so the main sound plays them.

### Progress (P2-T7, P2-T26)
- **Progress:** in Practice's start card, 16px under the Drills row; hidden while a drill has the stage. One row holds the days and the legend, kept to one line at 1280px: 14 dots, 6px apart, for the last 14 days, oldest first (a practised day is a solid `bone` 14px dot, any other a dashed `line` ring), one 16px `bone-muted` line ("Practised on 5 of the last 14 days, 3 in a row."; before any practice, where the days will show), and the legend at the right, then a "?" saying what the boxes' fill and known cold mean, its sentence opening leftward. There is no streak to lose: a missed day is an empty ring, "days in a row" shows only from two, and a day not yet played doesn't end it.
- **Empty state (P2-T13):** until a chord or scale is open, the legend and grid give way to one 14px `bone-muted` line saying they fill in from the drills, instead of 204 dashed squares. It shows only once the database has answered, so a returning learner never sees it flash.
- **Legend:** the four marks (18px here) with their names and counts (14px `bone-muted` names, 650 `bone` tabular counts), wrapping. "Not open yet" has no count: what's learnt is counted, what's still to open only shown (the P3-T10 audit: its 317 led the row).
- **Heatmap:** native tables, one per track (Scales, Triads, 7th chords), side by side in one row, each with 12 key columns (650 `bone-muted` 14px names, flats and sharps as ♭ and ♯) and one row per chord or scale type **with something open** (15px `bone` names in a 192px column, whose head names the track in 650 `bone-muted` capitals). A track with nothing open has no table. Under them, one 14px `bone-muted` line counts the types still to open ("14 more types open as you go."). Cells are 30px with 22px marks while they fit, and shrink to the height and width left, never under 16px, so nothing scrolls. **One track at a time** (the P3-T10 audit's full grid of about 300 marks): while the open tracks are two at most, each of five rows at most, they all show side by side; past that one track shows, its rows split over two tables side by side past five (the second's head blank but for screen readers), and a column of chips at the left (native radios, 29px, the shown track filled `bone`) picks another; from a day's second block on they stand three to a column. **The day's plan comes first** (P13-T3): in a window under 820px tall a fourth block takes the count line's room and a fifth the whole heatmap's (the days and the legend stay), and for a track of more than five rows a table the second takes the line's and the third the tables', the chips staying; a shorter day shows them again. It opens on the track today's new items come from, else the newest open; the pick holds while the card stays. At 1280×720, under a day of two blocks, that keeps cells at 17px for the tallest track and 20px or more for the rest. Below the size the fit is promised for (under 720px tall, or 1208px wide) they stay 30px, the tables wrap and the card stays whole, and the view scrolls, as it may there. Bone ramp only (no red, yellow, green or sound colour), and every level is a shape too: not open yet = dashed `line` outline at full strength (3.9:1; P2-T36, audit A3); new = solid `line` outline; shaky = a `bone-muted` outline partly filled by stability; known cold = solid `bone` with a drawn `bin` check. Each cell also carries its level as hidden text. Nothing animates.
- **Look:** Fill (squares filling from the bottom, the cell less 8px), picked in P2-T7's taste step.

## Do's and Don'ts

### Do:
- **Do** give every new sound its own colour and use it on its sleeve, zone strip, lit keys and sliders.
- **Do** keep exactly one yellow action on screen: the view's one next step.
- **Do** show state in shape as well as colour (check mark, solid ring, dashed outline, raised sleeve, dimming).
- **Do** use native controls (button, select, checkbox, radio, range) restyled with the tokens.
- **Do** redraw the canvas keyboard only in an animation frame after a change.
- **Do** dim out-of-scale notes toward `well` in jam mode.
- **Do** put text on stickers and the primary button in `bin`, never white.
- **Do** self-host every font and list it in `src/assets/LICENSES.md`.
- **Do** give height back: a change that adds to a view says where its height comes from, against the budget in Layout.

### Don't:
- **Don't** use red anywhere, for errors, wrong notes or anything else.
- **Don't** show sheet music or notation; use note names, chord symbols and Roman numerals.
- **Don't** replace native controls with custom widgets, knobs or faders.
- **Don't** use yellow for decoration, emphasis or a second action; its jobs are the next step, the ON sticker, hints and focus.
- **Don't** add a light theme.
- **Don't** add shadows, glows, gradients, borders on cards, wood grain or paper textures. The sleeve's floor and the Few Glows Rule's three are the only ones; the dock's and the sound drawer's top edge is the one structural border.
- **Don't** animate anything during play except the canvas keyboard (and Jam's groove chord, which changes once per chord, Comp's chord lane, which scrolls with the beat, and the Licks playhead, which crosses the lick while a pass plays).
- **Don't** use Big Shoulders outside the wordmark and tabs, or set new DOM text below 14px.
- **Don't** add badges, mascots, confetti or scores, or a DAW, rack or VU-meter look.
- **Don't** let a view, a card or a canvas scroll at 1280×720 or larger; fit it, or open it over the dock. Setup alone may, before it is settled (P2-T38); in Jam, Practice and Learn an overflow is a test failure (`tests/e2e/fit.ts`), and the view keeps its scroll only as a net, so a missed one never clips a control out of reach.

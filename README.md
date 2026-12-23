# Keyflow

Learn to play **synth solos and chords over grooves** (electro-funk, soul and some jazz) on a MIDI keyboard, in your browser.

**[Open Keyflow](https://y4dd.github.io/Keyflow/)**

It is for adults who know a bit of theory but can't yet play it without thinking. It has a built-in synth, uses no sheet music and needs no account. There is no backend: your data stays in your browser.

## What's in it

- **Jam:** solo over the built-in grooves or your own chord chart, with the notes that fit lit on the on-screen keys. Learn short licks, try soloing exercises, record takes and export them as MIDI.
- **Comp:** play the chord changes in time. A run is scored on chords and timing, plus rhythm if you pick one, and you get one suggestion.
- **Practice:** a daily plan for the time you have, 5 to 60 minutes: drills on what is due and new (notes, chords, scales, ear training), and on longer days soloing and comping over the grooves.
- **Learn:** look up chords and scales in every key, see and hear them, then drill them.
- **Song:** load a song you own, loop it, slow it down, get suggestions for its key and chords, and jam over it. The file never leaves your computer.
- **Sounds:** split the keyboard into bass and lead, set what the sustain pedal does, and build your own sounds in the sound lab.

## What you need

- A MIDI keyboard. Without one you can try it with your computer keys or the on-screen piano.
- Chrome or Firefox on a computer. Firefox asks you to install a small generated add-on the first time a site uses MIDI. That's expected.

## Run it locally

You need Node 26 (see `.nvmrc`).

```sh
npm install
npm run dev
```

`npm run check` runs the local checks and unit tests. `npm run test:e2e` runs the browser tests (first: `npx playwright install chromium firefox`).

Project docs: [PLAN.md](PLAN.md), [docs/architecture.md](docs/architecture.md), [docs/learning-design.md](docs/learning-design.md), [docs/phases/](docs/phases/).

## License

[MIT](LICENSE). The grooves, licks and synth presets are original. The fonts and piano samples ([asset licenses](src/assets/LICENSES.md)) and the chord model ([its licenses](public/models/chordmini-8ab85fc/LICENSE.md)) keep their own.

# Critique, round 4 (2026-12-23): a practice day in Firefox

Part of the standing critique loop (`PLAN.md`, 2026-12-22). Every earlier walk used Chromium. A critic played two practice days on bb3c82b in headless Firefox with simulated keys, and checked round 3's changes.

**Verdict: Firefox isn't ready.** One bug mis-scores the first groove after every page load. The rest of the daily path worked. Until it's fixed, practise in Chrome, where it didn't happen in 6 loads.

## Bugs

1. **The first groove after a load is timed 46 to 91 ms late (P13-T13),** so notes on the beat read as early: 20 of 20 first grooves; later ones were within about 10 ms. A perfect Comp run scored "0 of 8 changes clean, early, about 50 ms" and was logged Hard; the next scored 8 of 8. A take recorded first is stored early, which spoils comparing day 1 with day 10. The Main Agent traced it: `contextToPerfMs(engine.clock(), start)` runs in the same task that built the groove's sounds, and Firefox holds the audio clock still during a task while `performance.now()` moves on.
2. **Corrected after a closer look: a reload always opens Jam on the vamp** in D minor at 108, replay or not, because Jam’s groove, key and tempo have never been saved. The real fault beside it was that replaying a take over your own chart saved the take’s key as the chart’s. Fixed in b48f007.

## What works in Firefox

A 30-minute day from Start to its end screen, twice; Comp's kept tempo, 6 of 6; unplugging the keyboard mid-run; 45 takes with the free one first; a backup round trip; Learn; the welcome and Setup. After 11.5 minutes of groove the clocks were 62 ms apart, but each run lines up again and scored 8 of 8.

## Hesitations on day 1

None is a bug, so they wait until after the ten days (backlog).
1. Three-note solo doesn't say which notes to choose from.
2. Comp's Roots step shows "Dm7" and "comp", not "play only D".
3. After a goal is met, Again stays yellow with no reason given.

**Not checked:** the real keyboard, Firefox's MIDI and storage prompts, anything by ear, and a learner who has calibrated.

// Which of a Today block's two buttons is the yellow step after a run (P13-T6).

/**
 * Whether Next is, not Again: the block's goal is met or its planned minutes are up. Once it is,
 * it stays (`was`), so a later run that misses doesn't take the way on back.
 */
export const nextIsStep = (was: boolean, met: boolean, ms: number, minutes: number): boolean =>
  was || met || ms >= minutes * 60_000

/** Why help on the keys held a run back; a repeat moves no card, so it comes back no sooner. */
export const helpLine = (repeat: boolean) =>
  `Help on the keys was on${repeat ? '' : ', so it comes back sooner'}.`

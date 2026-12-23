// Which of a Today block's two buttons is the yellow step after a run (P13-T6).

/** The share of a block's planned minutes played before a met goal makes Next the step (P13-T10). */
export const TO_PLAY = 1 / 3

/**
 * Whether Next is, not Again, `ms` into the block: its goal was met, in this run or an earlier one
 * (`met`), and TO_PLAY of its planned minutes have passed, or all of them have. So one good run
 * doesn't end the playing, and a later miss doesn't take the way on back.
 */
export const nextIsStep = (met: boolean, ms: number, minutes: number): boolean =>
  ms >= minutes * 60_000 * (met ? TO_PLAY : 1)

/** Why help on the keys held a run back; a repeat moves no card, so it comes back no sooner. */
export const helpLine = (repeat: boolean) =>
  `Help on the keys was on${repeat ? '' : ', so it comes back sooner'}.`

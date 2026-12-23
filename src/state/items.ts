// Recording an attempt at an item (P2-T1): schedule its card from the rating, then save the card
// and the attempt's log. Grading the attempt into a rating is P2-T4's.

import type { Grade } from 'ts-fsrs'
import { newItem, review, type AttemptResult, type Item } from '../practice/items.ts'
import { addReviewLog, loadItem, saveReview } from '../storage/db.ts'

/**
 * Resolves to the item as rescheduled. A practised item counts as unlocked from now if it
 * wasn't already: one with no row yet (drills are picked at random until P2-T6) gets one, and a
 * locked one is unlocked.
 */
export async function recordAttempt(
  id: string,
  rating: Grade,
  attempt: AttemptResult,
  now = new Date(),
): Promise<Item> {
  return saveReview(id, (stored) => {
    const item = stored ?? newItem(id, now)
    return review({ ...item, unlocked: item.unlocked ?? now }, rating, attempt, now)
  })
}

/**
 * Logs a repeat later in the same session (P11-T2): practice, not a review, so the item's card
 * stays as its first try left it. The log carries what FSRS would have logged, marked `repeat`,
 * and `run` for a Today block's whole run (P13-T6).
 */
export async function recordRepeat(
  id: string,
  rating: Grade,
  attempt: AttemptResult,
  now = new Date(),
  run = false,
): Promise<void> {
  const item = (await loadItem(id)) ?? newItem(id, now)
  await addReviewLog({
    ...review(item, rating, attempt, now).log,
    repeat: true,
    ...(run && { run: true }),
  })
}

/** Records a mode's run: rated, or a repeat (src/state/blockRuns.ts says which). */
export const recordRun = (
  id: string,
  rating: Grade,
  attempt: AttemptResult,
  repeat: boolean,
): Promise<unknown> =>
  repeat ? recordRepeat(id, rating, attempt, new Date(), true) : recordAttempt(id, rating, attempt)

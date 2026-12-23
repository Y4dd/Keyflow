// The items a Today practice block has rated (P13-T6). An item's first run in the block is rated;
// a later one is logged as a repeat, which moves no card. Per item, so another key or progression
// chosen in the block still gets its card. A module of its own, as the modes and apply.ts share it.

let rated: Set<string> | null = null

export const blockRuns = {
  start: () => void (rated = new Set()),
  end: () => void (rated = null),
  /** A practice block is open. */
  on: () => rated !== null,
  /**
   * Whether a run of `item` is a repeat, and counts it. Ask as the run ends, not once it's saved:
   * the block can close in between.
   */
  repeats(item: string): boolean {
    if (!rated) return false
    if (rated.has(item)) return true
    rated.add(item)
    return false
  },
}

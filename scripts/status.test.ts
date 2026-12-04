import { describe, expect, it } from 'vitest'
import { summarize } from './status.ts'

describe('summarize', () => {
  it('tallies markers, lists open tasks and the queue', () => {
    const phase = [
      '### P2-T1: Items [done 2026-11-27]',
      '### P2-T2: Recognition',
      '### P2-T3: Drills [built 2026-11-28, manual check pending]',
      '### P2-T4: Roll [dropped 2026-11-29]',
      '### P2-T5: Theme [moved later 2026-11-30]',
    ].join('\n')
    const check = '# P2-T3\n\n**Queue:** must-pass 1, 2 · taste 3 · blocks none · Chrome · 5 min\n'
    expect(summarize([{ file: 'phase-2.md', text: phase }], [{ file: 'P2-T3.md', text: check }]))
      .toBe(`phase-2.md: 1 done, 1 not started, 1 built, 1 dropped, 1 moved
  open: P2-T2 (not started), P2-T3 (built)

Manual checks waiting:
- P2-T3: must-pass 1, 2 · taste 3 · blocks none · Chrome · 5 min`)
  })

  it('says when nothing waits', () => {
    expect(summarize([{ file: 'phase-3.md', text: '### P3-T1: Lane' }], [])).toBe(
      'phase-3.md: 1 not started\n\nManual checks waiting: none',
    )
  })
})

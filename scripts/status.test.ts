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

  it('marks a taste-only check at least 7 days old as expired, never a must-pass one', () => {
    const doc = (file: string, queue: string, added: string) => ({
      file,
      text: `# x\n\n**Queue:** ${queue}\n`,
      added,
    })
    const out = summarize(
      [],
      [
        doc('P1-T1.md', 'taste 1 · blocks none · Chrome · 3 min', '2026-11-27'),
        doc('P1-T2.md', 'taste 1 · blocks none · Chrome · 3 min', '2026-11-29'),
        doc('P1-T3.md', 'must-pass 1 · taste 2 · blocks none · Chrome · 3 min', '2026-11-01'),
      ],
      new Date('2026-12-05'),
    )
    expect(out).toContain(
      'P1-T1: taste 1 · blocks none · Chrome · 3 min — EXPIRED (taste only, 8 days)',
    )
    expect(out.match(/EXPIRED/g)).toHaveLength(1)
  })

  it('says when nothing waits', () => {
    expect(summarize([{ file: 'phase-3.md', text: '### P3-T1: Lane' }], [])).toBe(
      'phase-3.md: 1 not started\n\nManual checks waiting: none',
    )
  })
})

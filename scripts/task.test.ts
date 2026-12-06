import { describe, expect, it } from 'vitest'
import { taskContext } from './task.ts'

const phase = {
  file: 'phase-9.md',
  text: [
    '# Phase 9: Demo',
    '## Goal',
    'Do the thing.',
    '## Out of scope',
    'Everything else.',
    '## Tasks',
    '**Order:** noise.',
    '### P9-T1: First [done 2026-12-01]',
    '**Depends on:** none.',
    'First body.',
    '### P9-T2: Second',
    '**Depends on:** P9-T1 and P9-T3 (shapes). **Model:** Opus.',
    'Second body.',
    '### P9-T3: Third',
    '**Depends on:** none.',
    'Third body.',
    '## Open questions',
    'Later.',
  ].join('\n'),
}

describe('taskContext', () => {
  it('gives the intro, the task and its dependencies only', () => {
    const out = taskContext('P9-T2', [phase])
    expect(out).toContain('Everything else.')
    expect(out).not.toContain('noise')
    expect(out).toContain('Second body.')
    expect(out).toContain('First body.')
    expect(out).toContain('Third body.')
    expect(out).not.toContain('Later.')
  })

  it('stops a section at the next heading and skips "none"', () => {
    const out = taskContext('P9-T1', [phase])
    expect(out).toContain('First body.')
    expect(out).not.toContain('Second body.')
    expect(out).not.toContain('# Depends on')
  })

  it('throws on an unknown task and names a missing dependency', () => {
    expect(() => taskContext('P9-T9', [phase])).toThrow('P9-T9')
    const text = phase.text.replace('P9-T1 and', 'P8-T4 and')
    expect(taskContext('P9-T2', [{ file: 'p.md', text }])).toContain('no section found for P8-T4')
  })
})

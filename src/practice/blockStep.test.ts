import { describe, expect, it } from 'vitest'
import { answerRun } from './answer.ts'
import { nextIsStep } from './blockStep.ts'
import { exerciseResult } from './exercises.ts'

describe('nextIsStep', () => {
  it('keeps Again the step while the goal is missed and minutes are left', () => {
    expect(nextIsStep(false, false, 7.9 * 60_000, 8)).toBe(false)
  })
  it('makes Next the step once the goal is met or the minutes are up', () => {
    expect(nextIsStep(false, true, 20_000, 8)).toBe(true)
    expect(nextIsStep(false, false, 8 * 60_000, 8)).toBe(true)
  })
  it('stays at Next after a later miss', () => {
    expect(nextIsStep(true, false, 60_000, 8)).toBe(true)
  })
})

describe('a repeat with help on the keys', () => {
  it('says so without a sooner return, as it moves no card', () => {
    const met = { met: true, misses: 0, text: 'Met.' }
    expect(exerciseResult(met, 2, true).text).toBe('Met. Help on the keys was on.')
    expect(answerRun([{ right: true, slips: 0 }], 2, true).text).toBe(
      '1 of 1 calls played back. Help on the keys was on.',
    )
  })
})

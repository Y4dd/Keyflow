import { describe, expect, it } from 'vitest'
import { answerRun } from './answer.ts'
import { nextIsStep } from './blockStep.ts'
import { ELECTRO_FUNK_VAMP } from '../grooves/library.ts'
import { rampStart } from './comprun.ts'
import { exerciseResult } from './exercises.ts'
import { TODAY } from './today.ts'

describe('nextIsStep', () => {
  it.each([
    ['missed, minutes left', false, 8.9, false],
    ['missed, the minutes up', false, 9, true],
    ['met early', true, 0.5, false],
    ['met, just short of a third', true, 2.9, false],
    ['met, a third in', true, 3, true],
    ['met late', true, 8, true],
    ['met, the minutes up', true, 9, true],
  ])('%s', (_name, met, min, next) => {
    expect(nextIsStep(met, min * 60_000, 9)).toBe(next)
  })
  it('leaves room for a few runs in the shortest block', () => {
    // a count-in and 8 bars of the first groove at its tempo ramp's start
    const run = (9 * 4 * 60_000) / rampStart(ELECTRO_FUNK_VAMP.tempo)
    expect(nextIsStep(true, 3 * run, TODAY.apply.min)).toBe(false)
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

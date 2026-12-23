import { afterEach, expect, it } from 'vitest'
import { blockRuns } from './blockRuns.ts'

afterEach(() => blockRuns.end())

it('rates each item’s first run in a block and repeats the rest', () => {
  blockRuns.start()
  expect(blockRuns.repeats('prog:dorian-vamp:D')).toBe(false)
  expect(blockRuns.repeats('prog:dorian-vamp:D')).toBe(true)
  expect(blockRuns.repeats('prog:dorian-vamp:Eb')).toBe(false) // another key: its own card
})

it('rates every run outside a block, and starts each block afresh', () => {
  expect(blockRuns.repeats('solo:three')).toBe(false)
  expect(blockRuns.repeats('solo:three')).toBe(false)
  blockRuns.start()
  expect(blockRuns.repeats('solo:three')).toBe(false)
  blockRuns.end()
  blockRuns.start()
  expect(blockRuns.repeats('solo:three')).toBe(false)
})

import { describe, expect, it } from 'vitest'
import { parseHex } from './palette.ts'

describe('palette', () => {
  it('parses 6-digit hex only, so a token in another form keeps its default', () => {
    expect(parseHex(' #1C1512 ')).toEqual([28, 21, 18])
    expect(parseHex('rgb(1, 2, 3)')).toBeNull()
    expect(parseHex('#abc')).toBeNull()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepStorage } from './persist.ts'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/150.0 Safari/537.36'
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; rv:150.0) Gecko/20100101 Firefox/150.0'

/** A browser whose persist() answers `grants`, with storage already kept or not. */
function browser(userAgent: string, grants: boolean, kept = false) {
  const persist = vi.fn(async () => grants)
  vi.stubGlobal('navigator', {
    userAgent,
    storage: { persist, persisted: async () => kept },
  })
  return persist
}

beforeEach(() => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('keepStorage', () => {
  it('asks to keep the data, and not again once it is kept', async () => {
    const persist = browser(CHROME, true)
    await keepStorage()
    expect(persist).toHaveBeenCalledTimes(1)
    const later = browser(CHROME, true, true)
    await keepStorage()
    expect(later).not.toHaveBeenCalled()
  })

  it('asks Firefox once: a refusal there is a question you answered', async () => {
    const persist = browser(FIREFOX, false)
    await keepStorage()
    await keepStorage()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('asks Chrome again after a refusal: it decides without a question', async () => {
    const persist = browser(CHROME, false)
    await keepStorage()
    await keepStorage()
    expect(persist).toHaveBeenCalledTimes(2)
  })

  it('carries on in a browser without it, or one that throws', async () => {
    vi.stubGlobal('navigator', { userAgent: CHROME })
    await expect(keepStorage()).resolves.toBeUndefined()
    vi.stubGlobal('navigator', {
      userAgent: CHROME,
      storage: {
        persisted: async () => false,
        persist: async () => {
          throw new TypeError('no shelf')
        },
      },
    })
    await expect(keepStorage()).resolves.toBeUndefined()
  })
})

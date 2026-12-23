import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Block } from '../practice/today.ts'

// The groove Learn opens on (P13-T12) in each state of the day. The rule for the set is unit-tested
// with the planner (blockSet, src/practice/today.test.ts).
let goals: { item: string; rating: number }[] = []
let items: object[] = []
vi.mock('../storage/db.ts', () => ({
  loadItems: async () => items,
  loadReviewLogsOf: async () => goals,
}))
const store = { getState: () => ({}), subscribe: () => () => {} }
vi.mock('./apply.ts', () => ({ apply: {} }))
vi.mock('./audio.ts', () => ({ audio: {}, useAudioStore: store }))
vi.mock('./groove.ts', () => ({ groove: {}, useGrooveStore: store }))
vi.mock('./licks.ts', () => ({ licks: {}, useLickStore: store }))
vi.mock('./mylicks.ts', () => ({ allLicks: () => [], myLicks: {} }))
vi.mock('./route.ts', () => ({ useShellStore: store }))
vi.mock('./session.ts', () => ({ session: {}, useSessionStore: store }))
vi.mock('./takes.ts', () => ({ LAND_QUESTION: '', takes: {}, useTakesStore: store }))
const { CURRICULUM } = await import('../practice/curriculum.ts')
const { FIRST_GOALS } = await import('../practice/today.ts')
const { today, useTodayStore } = await import('./today.ts')

const block = (opens: object) => ({ kind: 'apply', minutes: 5, opens }) as unknown as Block
const core = block({ route: 'practice' })
const lab = block({ route: 'lab', step: null })
const jam = (grooveId: string, tonic: number) => block({ route: 'jam', grooveId, tonic })
const vamp = { id: 'electro-funk-vamp', tonic: 2 }
const day = (blocks: Block[], ended = 0, status: 'on' | 'done' = 'on') =>
  useTodayStore.setState({ status, blocks, ends: Array(ended).fill('done') })

/** Every item of these groove sets, settled. */
const settled = (...sets: string[]) =>
  CURRICULUM.filter((u) => u.set && sets.includes(u.set))
    .flatMap((u) => u.items)
    .map((id) => ({ id, unlocked: new Date(1), card: { reps: 4, lastReviewAt: new Date() } }))

beforeEach(() => {
  goals = []
  items = settled('electro-funk-vamp')
  useTodayStore.setState({ status: 'off', blocks: [], ends: [] })
})

describe('the groove being practised', () => {
  it('is the vamp until both goals are Good, whatever a day’s block is on', async () => {
    expect(await today.groove()).toEqual(vamp)
    day([core, jam('soul-groove', 3)], 1) // a leads block, on a lick rated in E♭
    expect(await today.groove()).toEqual(vamp)
    day([core, jam('electro-funk-vamp', 4)], 1)
    expect(await today.groove()).toEqual(vamp)
  })

  it('is then a running day’s, from the block it is at, and never changes the day', async () => {
    goals = FIRST_GOALS.map((item) => ({ item, rating: 3 }))
    const soul = { id: 'soul-groove', tonic: 3 }
    expect(await today.groove()).toEqual(soul)
    const blocks = [core, jam('electro-funk-vamp', 2), jam('slow-jam', 1), lab]
    day(blocks)
    const was = useTodayStore.getState()
    expect(await today.groove()).toEqual(vamp) // at Core: the first, the goals met since Start
    expect(useTodayStore.getState()).toBe(was)
    day(blocks, 2)
    expect(await today.groove()).toEqual({ id: 'slow-jam', tonic: 1 })
    day(blocks, 3)
    expect(await today.groove()).toEqual(vamp) // the lab has none
    day([core])
    expect(await today.groove()).toEqual(soul)
    day(blocks, 4, 'done')
    expect(await today.groove()).toEqual(soul)
  })

  it('is Jam’s past the sets, unless a day is running', async () => {
    goals = FIRST_GOALS.map((item) => ({ item, rating: 3 }))
    items = settled('electro-funk-vamp', 'soul-groove')
    expect(await today.groove()).toBeNull()
    day([core, jam('slow-jam', 4)])
    expect(await today.groove()).toEqual({ id: 'slow-jam', tonic: 4 })
  })
})

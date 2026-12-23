import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { EXERCISES } from '../src/practice/exercises.ts'
import { newItem, review } from '../src/practice/items.ts'
import { newestBackup, SOLO_NAMES, summarize } from './usage.ts'

// A made-up export, never the user's. Local dates, so practice days read the same in any zone.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute)
const tried = (
  id: string,
  when: Date,
  rating: 1 | 2 | 3 | 4,
  { ms = null as number | null, hintLevel = 0, repeat = false } = {},
) => {
  const item = newItem(id, when, when)
  const r = review(item, rating, { ms, hintLevel, wrongNotes: 0 }, when)
  return { item: r.item, log: { ...r.log, ...(repeat && { repeat: true }) } }
}
const tries = [
  tried('geo:C', at(1, 10), 3, { ms: 1000 }),
  tried('geo:D', at(1, 10, 5), 1, { ms: 3000, hintLevel: 2 }),
  tried('geo:D', at(1, 10, 6), 3, { ms: 9000, repeat: true }),
  tried('prog:dorian-vamp:D', at(1, 18), 3, { ms: 40 }),
  tried('solo:third', at(3, 9), 3),
  tried('solo:third', at(4, 9), 3, { hintLevel: 1 }),
]
const backup = JSON.parse(
  JSON.stringify({
    app: 'keyflow',
    version: 6,
    exportedAt: at(4, 12).toISOString(),
    settings: {},
    takes: [{ createdAt: at(6, 20).getTime() }],
    items: [tries[0]!.item, tries[1]!.item, tries[5]!.item],
    reviewLogs: tries.map((t) => t.log),
  }),
)

const dir = mkdtempSync(join(tmpdir(), 'keyflow-usage-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('summarize', () => {
  const report = summarize(backup, at(14, 9))!

  it('says the export’s age, the days and the sittings', () => {
    expect(report).toContain('Exported 2026-12-04, 10 days ago.')
    // 1 Dec twice (10:00 and 18:00), 3 and 4 Dec, and a take on 6 Dec
    expect(report).toContain('Practice: 4 days, 5 sittings (2026-12-01 to 2026-12-06).')
  })

  it('counts items and attempts, leaving repeats out of the ratings', () => {
    expect(report).toMatch(/geography +2 open, 0 stable, of \d+/)
    expect(report).toContain('outside the stages: solo 1')
    expect(report).toMatch(/nothing open in: .*scales \d+/)
    expect(report).toContain('geo    2 rated (1/0/1/0), median 2.0 s, hints 0:1 2:1, repeats 1')
    expect(report).toContain('prog   1 rated (0/0/1/0), median 40 ms off beat')
  })

  it('counts the days each exercise and run was Good with no help', () => {
    expect(report).toContain('solo:third (Target the 3rd): 2 rated, Good with no help on 1 day\n')
    expect(report).toContain('prog:dorian-vamp:D: 1 rated, Good with no help on 1 day\n')
  })

  it('lists the features with no trace', () => {
    const line = report.split('\n').find((l) => l.startsWith('Never logged:'))!
    expect(line).toContain('Answer the groove')
    expect(line).toContain('saved sounds')
    expect(line).not.toContain('Target the 3rd')
    expect(line).not.toContain('saved takes')
  })

  it('replays ten practice days of what the planner opens', () => {
    const days = report.slice(report.indexOf('New in the next 10')).split('\n').slice(1)
    expect(days).toHaveLength(10)
    expect(days[0]).not.toBe('  1: nothing new')
    // each day starts from the last one's cards, so what opened can't open again
    expect(days[1]!.slice(5)).not.toBe(days[0]!.slice(5))
  })

  it('leaves a damaged row out and says so', () => {
    const damaged = { ...backup, items: [...backup.items, { id: 'geo:E' }] }
    expect(summarize(damaged, at(14, 9))).toContain('Damaged rows left out: 1.')
  })

  it('reads an export with nothing in it', () => {
    const empty = { app: 'keyflow', items: [], reviewLogs: [] }
    const out = summarize(empty, at(14, 9))!
    expect(out).toContain('Export date unknown.')
    expect(out).toContain('Practice: nothing logged.')
    expect(out).toContain('Solo and comping: nothing rated.')
  })

  it('refuses anything that isn’t a backup', () => {
    const sound = { ...backup, kind: 'sound' }
    for (const raw of [null, 'x', [], {}, { app: 'keyflow' }, sound])
      expect(summarize(raw, at(14, 9))).toBeNull()
  })

  it('has the app’s exercise names', () => {
    expect(SOLO_NAMES).toEqual(Object.fromEntries(EXERCISES.map((e) => [e.id, e.name])))
  })
})

describe('newestBackup', () => {
  it('takes the newest in the first folder that has one', () => {
    const [local, downloads] = [join(dir, 'local'), dir]
    const put = (path: string, mtime: Date) => {
      writeFileSync(path, '{}')
      utimesSync(path, mtime, mtime)
      return path
    }
    put(join(downloads, 'other.json'), at(9, 1))
    put(join(downloads, 'keyflow-backup-2026-12-01.json'), at(1, 1))
    const newer = put(join(downloads, 'keyflow-backup-2026-12-01 (1).json'), at(2, 1))
    expect(newestBackup([local, downloads])).toBe(newer) // no local/ yet
    expect(newestBackup([local])).toBeNull()
    // local/ comes first, even when Downloads holds a newer one
    mkdirSync(local)
    const kept = put(join(local, 'keyflow-backup-2026-11-30.json'), at(1, 0))
    expect(newestBackup([local, downloads])).toBe(kept)
  })
})

// plain Node, which Vitest isn't: an import it can't load must fail here
describe('npm run usage', () => {
  const run = (name: string, text: string) => {
    writeFileSync(join(dir, name), text)
    const script = fileURLToPath(new URL('./usage.ts', import.meta.url))
    return spawnSync(process.execPath, [script, join(dir, name)], { encoding: 'utf8' })
  }

  it('prints the screen for an export', () => {
    const out = run('made-up.json', JSON.stringify(backup))
    expect(out.stderr).toBe('')
    expect(out.stdout).toContain('made-up.json')
    expect(out.stdout).toContain('Never logged:')
  }, 30_000)

  it('says plainly that another file isn’t a backup', () => {
    for (const text of ['{"a":1}', 'not json']) {
      const out = run('other-file.json', text)
      expect(out.status).toBe(1)
      expect(out.stderr.trim()).toBe(`${join(dir, 'other-file.json')} isn’t a Keyflow backup.`)
    }
  }, 30_000)
})

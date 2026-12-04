// Prints the project's status from the files that hold it, so nobody copies it by hand: each
// phase's task markers (`### P2-T3: Title [done 2026-11-27]`) and the waiting manual checks, one
// per file in docs/manual-tests/ with a `**Queue:**` line. Run with `npm run status`.

import { readdirSync, readFileSync } from 'node:fs'

export interface Doc {
  file: string
  text: string
}

const TASK = /^### (P\d+-T\d+):.*?(?:\[([^\]]*)\])?\s*$/gm
// The first word of a marker: done, built, dropped, moved, in (progress); none means not started.
const kindOf = (marker: string | undefined) => marker?.split(/[\s,]/)[0] ?? 'not started'
const CLOSED = new Set(['done', 'dropped', 'moved'])

export function summarize(phases: Doc[], tests: Doc[]): string {
  const lines = phases.map(({ file, text }) => {
    const tasks = [...text.matchAll(TASK)].map(([, id, marker]) => ({ id, kind: kindOf(marker) }))
    const counts = new Map<string, number>()
    for (const t of tasks) counts.set(t.kind, (counts.get(t.kind) ?? 0) + 1)
    const tally = [...counts].map(([kind, n]) => `${n} ${kind}`).join(', ')
    // A phase nobody has started lists no open tasks: all of them are.
    const started = tasks.some((t) => t.kind !== 'not started')
    const open = started
      ? tasks.filter((t) => !CLOSED.has(t.kind)).map((t) => `${t.id} (${t.kind})`)
      : []
    return `${file}: ${tally || 'no tasks'}${open.length ? `\n  open: ${open.join(', ')}` : ''}`
  })
  const queue = tests.map(({ file, text }) => {
    const row = text.match(/^\*\*Queue:\*\*\s*(.+)$/m)?.[1] ?? 'no **Queue:** line'
    return `- ${file.replace(/\.md$/, '')}: ${row}`
  })
  return [
    ...lines,
    '',
    queue.length ? 'Manual checks waiting:' : 'Manual checks waiting: none',
    ...queue,
  ].join('\n')
}

const read = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .sort()
    .map((file) => ({ file, text: readFileSync(`${dir}/${file}`, 'utf8') }))

if (import.meta.main) console.log(summarize(read('docs/phases'), read('docs/manual-tests')))

// Dev tools only: makes a screen throw as it draws, so e2e can see what catches it (App.tsx).

import { useBreakStore } from './devtools.ts'

export function Break({ at }: { at: string }) {
  if (useBreakStore((s) => s.at) === at) throw new Error(`Keyflow dev: ${at} threw as it drew`)
  return null
}

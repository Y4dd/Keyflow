import type { ReactNode } from 'react'
import type { Choices } from '../practice/suits.ts'

/** A menu's options, what suits the groove first (P14-T6); one plain list when nothing stands out. */
export function GroupedOptions<T>({
  choices: { first, rest },
  option,
}: {
  choices: Choices<T>
  option: (x: T) => ReactNode
}) {
  if (!first.length) return rest.map(option)
  return (
    <>
      <optgroup label="For this groove">{first.map(option)}</optgroup>
      <optgroup label="More">{rest.map(option)}</optgroup>
    </>
  )
}

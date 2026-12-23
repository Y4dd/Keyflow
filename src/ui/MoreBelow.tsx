import { useEffect, useRef, useState } from 'react'

/** Put after a view's content: says there's more below while its end is out of sight. */
export function MoreBelow() {
  const end = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = end.current!
    // The window as root: it counts the view's clipping, and still works in a short window, where
    // the whole page scrolls instead of the view.
    // The last entry: several can be queued, and the oldest may be stale.
    const seen = new IntersectionObserver((all) => setMore(!all.at(-1)!.isIntersecting))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return (
    <>
      <div className="view-end" ref={end} />
      {more && (
        <div className="more-below" aria-hidden="true">
          <span>More below ↓</span>
        </div>
      )}
    </>
  )
}

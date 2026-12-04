import { useId } from 'react'

/**
 * A "?" beside a control (P3-T13): its one plain sentence, shown on hover and on keyboard focus
 * (CSS only), and read as the button's description. Put it beside the control, never inside its
 * `<label>`, which would take the button as what it labels. A pointer click lets go of focus, so
 * Space keeps bending and Enter keeps playing; Escape hides it while it has focus.
 * shortcut: Escape doesn't hide a tip shown by hover alone (WCAG 1.4.13), add a window listener
 * if a tip ever covers something needed while pointed at.
 */
export function HelpTip({ about, text }: { about: string; text: string }) {
  const id = useId()
  return (
    <span className="help-tip">
      <button
        type="button"
        aria-label={`About ${about}`}
        aria-describedby={id}
        onClick={(e) => {
          if (e.detail !== 0) e.currentTarget.blur() // a pointer click, not a key press
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || e.currentTarget.parentElement!.hasAttribute('data-hidden'))
            return
          e.currentTarget.parentElement!.setAttribute('data-hidden', '')
          e.stopPropagation() // hiding the tip is this Escape's one job
        }}
        onBlur={(e) => e.currentTarget.parentElement!.removeAttribute('data-hidden')}
      >
        ?
      </button>
      <span role="tooltip" id={id}>
        {text}
      </span>
    </span>
  )
}

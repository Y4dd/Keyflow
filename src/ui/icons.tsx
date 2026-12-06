/**
 * The button roles' icons (P2-T36, review D1): 14px, one 2px stroke in `currentColor`, beside a
 * label that always stays. × ends or closes here, ← goes back, → moves on, the trash destroys.
 */
const icon = (d: string) => (
  <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const CloseIcon = () => icon('M4 4l8 8M12 4l-8 8')
export const BackIcon = () => icon('M13 8H3.5M7.5 4L3.5 8l4 4')
export const NextIcon = () => icon('M3 8h9.5M8.5 4l4 4-4 4')
/** A lick's markings (P6-T4): slide into the note, bend it up. */
export const SlideIcon = () => icon('M2 12.5c5 0 6-9 12-9')
export const BendIcon = () => icon('M8 13.5V3M4 7l4-4 4 4')
export const TrashIcon = () =>
  icon('M2.5 4.5h11M6.5 4.5V2.5h3v2M4 4.5l.7 9h6.6l.7-9M6.8 7v4.5M9.2 7v4.5')

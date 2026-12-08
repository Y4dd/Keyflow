import type { JSX } from 'react'
import type { PresetId } from '../audio/presets/types.ts'

// Original sleeve art for each preset, drawn in its sound colour (docs/design/theme.md).
const ART: Record<PresetId, JSX.Element> = {
  'funk-lead': (
    <>
      <rect width="140" height="140" fill="#ff7b2e" />
      <path d="M0 140 L140 30 L140 140 Z" fill="#d95f17" />
      <path d="M0 112 L140 2" stroke="#f1e8da" strokeWidth="6" />
    </>
  ),
  'wobble-bass': (
    <>
      <rect width="140" height="140" fill="#ff7fae" />
      <path
        d="M0 50 Q17.5 30 35 50 T70 50 T105 50 T140 50 V80 Q122.5 100 105 80 T70 80 T35 80 T0 80 Z"
        fill="#d9578a"
      />
      <path
        d="M0 104 Q17.5 84 35 104 T70 104 T105 104 T140 104"
        stroke="#f1e8da"
        strokeWidth="5"
        fill="none"
      />
    </>
  ),
  'ep-keys': (
    <>
      <rect width="140" height="140" fill="#7cc4f2" />
      <circle cx="92" cy="52" r="44" fill="#4f9fd4" />
      <circle cx="92" cy="52" r="26" fill="none" stroke="#f1e8da" strokeWidth="5" />
      <circle cx="92" cy="52" r="7" fill="#1c1512" />
    </>
  ),
  // Round Bass: soft rings blooming from a corner.
  'round-bass': (
    <>
      <rect width="140" height="140" fill="#a28bff" />
      <circle cx="0" cy="140" r="112" fill="#7a62d9" />
      <circle cx="0" cy="140" r="78" fill="none" stroke="#f1e8da" strokeWidth="6" />
      <circle cx="0" cy="140" r="40" fill="#1c1512" />
    </>
  ),
  // Warm Tines: a row of tines over the bar they ring against.
  'warm-tines': (
    <>
      <rect width="140" height="140" fill="#3fcfc0" />
      <rect y="96" width="140" height="44" fill="#25a397" />
      {[22, 52, 30, 66, 40, 80, 48].map((h, i) => (
        <rect key={i} x={12 + i * 18} y={96 - h} width="8" height={h} fill="#25a397" />
      ))}
      <rect y="96" width="140" height="6" fill="#f1e8da" />
      <circle cx="30" cy="30" r="10" fill="#1c1512" />
    </>
  ),
  // Lab Synth (P6-T1): one wave turning from sine to saw to square across the sleeve.
  'lab-synth': (
    <>
      <rect width="140" height="140" fill="#d27cff" />
      <rect y="84" width="140" height="56" fill="#a755d6" />
      <path
        d="M8 70 Q20 40 32 70 T56 70 L80 40 V70 L80 70 L104 40 V70 H112 V40 H124 V70 H132"
        stroke="#f1e8da"
        strokeWidth="5"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="112" cy="112" r="10" fill="#1c1512" />
    </>
  ),
  // Velvet Lead (P7-T6): one long, smooth swell across the sleeve.
  'velvet-lead': (
    <>
      <rect width="140" height="140" fill="#e864b8" />
      <path d="M0 140 V96 Q35 40 70 70 T140 52 V140 Z" fill="#b84a8f" />
      <path d="M0 78 Q35 22 70 52 T140 34" stroke="#f1e8da" strokeWidth="5" fill="none" />
      <circle cx="112" cy="104" r="10" fill="#1c1512" />
    </>
  ),
  // Rubber Bass (P7-T6): a ball bouncing lower each time.
  'rubber-bass': (
    <>
      <rect width="140" height="140" fill="#009cc0" />
      <rect y="112" width="140" height="28" fill="#007894" />
      <path
        d="M6 30 Q22 112 38 112 Q56 50 74 112 Q88 76 102 112 Q112 94 122 112"
        stroke="#f1e8da"
        strokeWidth="5"
        fill="none"
      />
      <circle cx="122" cy="100" r="12" fill="#1c1512" />
    </>
  ),
  // Funk Pluck (P7-T6): short strings, one just plucked.
  'funk-pluck': (
    <>
      <rect width="140" height="140" fill="#a8d818" />
      <rect y="104" width="140" height="36" fill="#85ab13" />
      {[20, 44, 92, 116].map((x) => (
        <rect key={x} x={x - 3} y="28" width="6" height="76" fill="#85ab13" />
      ))}
      <path d="M68 28 Q84 66 68 104" stroke="#f1e8da" strokeWidth="6" fill="none" />
      <circle cx="68" cy="28" r="8" fill="#1c1512" />
    </>
  ),
  // Soul Organ (P7-T6): a row of drawbars pulled out to different lengths.
  'drawbar-organ': (
    <>
      <rect width="140" height="140" fill="#34a47c" />
      {[64, 88, 56, 40, 14, 28, 8, 22].map((h, i) => (
        <g key={i}>
          <rect x={12 + i * 15} y="0" width="10" height={36 + h} fill="#267d5e" />
          <rect x={10 + i * 15} y={36 + h} width="14" height="10" fill="#f1e8da" />
        </g>
      ))}
      <circle cx="110" cy="116" r="10" fill="#1c1512" />
    </>
  ),
}

export function SleeveArt({ presetId }: { presetId: PresetId }) {
  return (
    <svg className="art" viewBox="0 0 140 140" aria-hidden="true">
      {ART[presetId]}
    </svg>
  )
}

import './MountainBackdrop.css'

/**
 * A quiet range of snowy peaks along the bottom of the TV, behind everything: two faint ridges
 * with snowcaps, so the whole game feels like it's on the mountain.
 */
export function MountainBackdrop() {
  return (
    <svg className="mountain-backdrop" viewBox="0 0 1600 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path
        className="mountain-backdrop__far"
        d="M0 320 V210 L120 150 L210 190 L330 90 L450 170 L560 120 L690 200 L820 80 L960 180 L1080 110 L1200 190 L1330 100 L1460 170 L1600 120 V320 Z"
      />
      <path
        className="mountain-backdrop__caps"
        d="M330 90 L362 112 L345 110 L322 122 L304 108 Z M820 80 L856 104 L836 101 L812 114 L792 99 Z M1330 100 L1362 122 L1344 119 L1322 131 L1305 118 Z M560 120 L585 137 L570 135 L552 144 L540 134 Z M1080 110 L1104 127 L1090 125 L1072 135 L1060 125 Z"
      />
      <path
        className="mountain-backdrop__near"
        d="M0 320 V260 L160 210 L300 250 L470 190 L640 250 L780 215 L930 260 L1110 200 L1270 255 L1420 220 L1600 255 V320 Z"
      />
      <path
        className="mountain-backdrop__snow"
        d="M0 320 V292 C200 280 400 300 600 288 C800 276 1000 298 1200 286 C1380 276 1500 292 1600 284 V320 Z"
      />
    </svg>
  )
}

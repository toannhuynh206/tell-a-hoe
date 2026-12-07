import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'
import { useTween } from '../../hooks/useTween'
import { BASE, LANE_GAP, pointAt, slopeLine, snowShape, SUMMIT, VIEW } from './slope'


export interface Racer {
  readonly team: Team
  readonly index: number
  /** 0 at the summit, 1 at the lodge. */
  readonly progress: number
  /** Changes each time this team wipes out, to replay the tumble. */
  readonly wipeoutKey: string | null
  /** How long this sledder's slide takes: longer for a deeper cut. */
  readonly slideMs: number
}

/** Pines dotted down the mountainside, below the sled lanes. t = position along the slope. */
const TREES: readonly { t: number; depth: number; scale: number }[] = [
  { t: 0.04, depth: 110, scale: 1.1 },
  { t: 0.14, depth: 150, scale: 0.9 },
  { t: 0.27, depth: 105, scale: 1.2 },
  { t: 0.41, depth: 140, scale: 0.8 },
  { t: 0.52, depth: 100, scale: 1 },
  { t: 0.66, depth: 120, scale: 1.15 },
  { t: 0.79, depth: 95, scale: 0.85 },
]

function Pine({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} className="mountain__tree">
      <rect x="-3" y="0" width="6" height="10" fill="#4a2e19" />
      <path d="M0 -46 L18 -14 H-18 Z" />
      <path d="M0 -32 L22 0 H-22 Z" />
      <path d="M0 -46 L7 -34 H-7 Z" fill="#fbfaf7" opacity="0.85" />
    </g>
  )
}

function Lodge() {
  const x = BASE.x + 42
  const y = BASE.y
  return (
    <g className="mountain__lodge" transform={`translate(${x} ${y})`}>
      <rect x="-34" y="-38" width="68" height="38" fill="#6b3e1f" />
      <path d="M-42 -36 L0 -66 L42 -36 Z" fill="#4a2e19" />
      <path d="M-44 -36 L0 -68 L44 -36 L36 -36 L0 -60 L-36 -36 Z" fill="#fbfaf7" />
      <rect x="-22" y="-28" width="14" height="12" fill="#f2c14e" />
      <rect x="8" y="-28" width="14" height="12" fill="#f2c14e" />
      <text x="0" y="22" textAnchor="middle" className="mountain__label">
        Lodge
      </text>
    </g>
  )
}

function StartGate({ label }: { label: string }) {
  return (
    <g transform={`translate(${SUMMIT.x - 30} ${SUMMIT.y})`}>
      <line x1="0" y1="0" x2="0" y2="-46" stroke="#fbfaf7" strokeWidth="3" />
      <path d="M1 -46 L28 -38 L1 -30 Z" fill="#e0475f" />
      <text x="0" y="-54" textAnchor="middle" className="mountain__label">
        {label}
      </text>
    </g>
  )
}

/** A rider on a wooden sled, facing downhill, scarf flying behind. */
function SledderFigure() {
  return (
    <g>
      <path d="M-14 -16 q-14 2 -20 10" stroke="var(--cranberry-bright)" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M-24 0 H18 q9 0 9 -9" stroke="#7a4a21" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <rect x="-22" y="-7" width="38" height="6" rx="2.5" fill="#b06d32" />
      <path d="M-14 -7 q1 -19 12 -20 q8 0 8 9 v11 z" fill="var(--team)" />
      <rect x="2" y="-12" width="16" height="6" rx="3" fill="#1f5040" />
      <circle cx="-4" cy="-31" r="7.5" fill="#f3dcc5" />
      <path d="M-12 -32 q8 -14 16 0 z" fill="var(--team)" />
      <circle cx="-12" cy="-35" r="3.2" fill="#fbfaf7" />
    </g>
  )
}

function Sledder({ racer, lane }: { racer: Racer; lane: number }) {
  const p = pointAt(useTween(racer.progress, racer.slideMs))
  const y = p.y + lane * LANE_GAP
  return (
    <g className="mountain__racer" style={teamStyle(racer.index)}>
      <g transform={`translate(${p.x} ${y}) rotate(${p.angle * 0.8}) scale(1.35)`}>
        <g key={racer.wipeoutKey ?? 'steady'} className={racer.wipeoutKey ? 'sledder sledder--wipeout' : 'sledder'}>
          <SledderFigure />
        </g>
      </g>
    </g>
  )
}

interface Props {
  readonly racers: readonly Racer[]
  /** What the flag at the top says: the mountain's name. */
  readonly summit: string
}

/** The Sled Run hill. Each team's sledder slides down as its answers prove rare. */
export function Mountain({ racers, summit }: Props) {
  const description = racers
    .map((r) => `${r.team.name} ${Math.round(r.progress * 100)}% of the way down`)
    .join(', ')

  return (
    <svg className="mountain" viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} role="img" aria-label={`Sled Run mountain: ${description}`}>
      <defs>
        <linearGradient id="snow-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbfaf7" />
          <stop offset="1" stopColor="#b9d3dc" />
        </linearGradient>
        {/* Fade the scenery's edges into the night instead of ending in hard lines. */}
        <linearGradient id="fade-x" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="black" />
          <stop offset="0.05" stopColor="white" />
          <stop offset="0.95" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <linearGradient id="fade-y" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.78" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id="fade-sides" maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW.width} height={VIEW.height}>
          <rect width={VIEW.width} height={VIEW.height} fill="url(#fade-x)" />
        </mask>
        <mask id="fade-bottom" maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW.width} height={VIEW.height}>
          <rect width={VIEW.width} height={VIEW.height} fill="url(#fade-y)" />
        </mask>
      </defs>
      <circle cx="930" cy="58" r="24" className="mountain__moon" />
      <g mask="url(#fade-sides)">
        <g mask="url(#fade-bottom)">
          <path d="M380 400 L610 118 L760 260 L830 150 L1000 330 V400 Z" className="mountain__range" />
          <path d="M610 118 L645 160 L625 155 L600 170 L585 150 Z M830 150 L860 184 L838 180 L815 190 Z" fill="#fbfaf7" opacity="0.8" />
          <path d={snowShape()} fill="url(#snow-shade)" />
          <path d={slopeLine()} className="mountain__ridge" />
          {TREES.map((tree) => {
            const p = pointAt(tree.t)
            return <Pine key={tree.t} x={p.x + 30} y={p.y + tree.depth} scale={tree.scale} />
          })}
        </g>
      </g>
      <StartGate label={summit} />
      <Lodge />
      {racers.map((racer, lane) => (
        <Sledder key={racer.team.id} racer={racer} lane={lane} />
      ))}
    </svg>
  )
}

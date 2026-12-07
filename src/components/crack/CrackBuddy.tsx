import type { ReactNode } from 'react'
import type { CrackSubject } from '../../game/types'

/** idle: bobbing. think: eyes up while teams answer. happy: jumps when a team snags it. sad: nobody got it. */
export type BuddyMood = 'idle' | 'think' | 'happy' | 'sad'

interface Props {
  readonly subject: CrackSubject
  readonly mood: BuddyMood
  readonly className?: string
}

const INK = '#1d1530'

/** Where each body puts its face. */
const FACE_Y: Readonly<Record<CrackSubject, number>> = { math: 72, science: 86, geography: 74, history: 74 }

function Eyes({ y, mood }: { y: number; mood: BuddyMood }) {
  if (mood === 'happy') {
    // Squeezed shut with joy: two little arches.
    return (
      <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round">
        <path d={`M38 ${y + 2} q8 -10 16 0`} />
        <path d={`M66 ${y + 2} q8 -10 16 0`} />
      </g>
    )
  }
  const look = mood === 'think' ? -3.5 : mood === 'sad' ? 2.5 : 0
  return (
    <g>
      {[46, 74].map((x) => (
        <g key={x}>
          <circle cx={x} cy={y} r="9.5" fill="#fff" />
          <circle cx={x + (mood === 'think' ? 2 : 0)} cy={y + look} r="5" fill={INK} />
          <circle cx={x + 2 + (mood === 'think' ? 2 : 0)} cy={y + look - 2} r="1.6" fill="#fff" />
        </g>
      ))}
      {mood === 'sad' && (
        <g stroke={INK} strokeWidth="3" strokeLinecap="round">
          <path d={`M37 ${y - 14} l12 4`} />
          <path d={`M83 ${y - 14} l-12 4`} />
        </g>
      )}
    </g>
  )
}

function Mouth({ y, mood }: { y: number; mood: BuddyMood }) {
  const m = y + 17
  if (mood === 'happy') return <path d={`M47 ${m - 3} q13 16 26 0 z`} fill={INK} />
  if (mood === 'sad') return <path d={`M50 ${m + 4} q10 -8 20 0`} fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
  if (mood === 'think') return <ellipse cx="62" cy={m} rx="4" ry="3.5" fill={INK} />
  return <path d={`M50 ${m - 2} q10 9 20 0`} fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
}

function Face({ subject, mood }: { subject: CrackSubject; mood: BuddyMood }) {
  const y = FACE_Y[subject]
  return (
    <g>
      <ellipse cx="34" cy={y + 12} rx="6" ry="3.5" fill="#ff7fa8" opacity="0.7" />
      <ellipse cx="86" cy={y + 12} rx="6" ry="3.5" fill="#ff7fa8" opacity="0.7" />
      <Eyes y={y} mood={mood} />
      <Mouth y={y} mood={mood} />
    </g>
  )
}

/** Math, "Digit": a blue block with square specs and a plus-sign antenna. */
function DigitBody() {
  return (
    <g>
      <line x1="60" y1="34" x2="60" y2="20" stroke="#2f5fd0" strokeWidth="4" />
      <path d="M60 6 v14 M53 13 h14" stroke="#ffd34d" strokeWidth="5" strokeLinecap="round" />
      <rect x="20" y="32" width="80" height="84" rx="24" fill="#4f8cff" />
      <rect x="28" y="40" width="20" height="10" rx="5" fill="#fff" opacity="0.25" />
      <g fill="none" stroke={INK} strokeWidth="3">
        <rect x="34" y="60" width="24" height="22" rx="5" />
        <rect x="62" y="60" width="24" height="22" rx="5" />
        <path d="M58 70 h4" />
      </g>
    </g>
  )
}

/** Science, "Fizz": a bubbling green potion flask. */
function FizzBody() {
  return (
    <g>
      <circle className="buddy__bubble" cx="54" cy="12" r="4" fill="#9cf5c3" />
      <circle className="buddy__bubble buddy__bubble--late" cx="67" cy="6" r="3" fill="#9cf5c3" />
      <rect x="46" y="16" width="28" height="10" rx="4" fill="#c9b49a" />
      <path d="M50 26 h20 v22 l26 52 q6 16 -12 16 h-48 q-18 0 -12 -16 l26 -52 z" fill="#d9fbe9" opacity="0.9" />
      <path d="M33 78 h54 l9 22 q6 16 -12 16 h-48 q-18 0 -12 -16 z" fill="#3ddc84" />
      <circle cx="46" cy="98" r="3" fill="#b6ffd6" />
      <circle cx="76" cy="92" r="2.5" fill="#b6ffd6" />
    </g>
  )
}

/** Geography, "Globe": a round little world with green continents and an orbit band. */
function GlobeBody() {
  return (
    <g>
      <circle cx="60" cy="74" r="44" fill="#2bb3e0" />
      <path d="M30 50 q14 -10 26 -2 q6 8 -4 14 q-12 6 -10 16 q-10 -2 -14 -12 q-4 -8 2 -16z" fill="#4cd07d" />
      <path d="M78 40 q14 4 20 18 q-8 4 -14 -2 q-6 -6 -6 -16z" fill="#4cd07d" />
      <path d="M70 102 q10 -8 20 -2 q-4 10 -16 12 q-6 -2 -4 -10z" fill="#4cd07d" />
      <ellipse cx="60" cy="74" rx="58" ry="12" fill="none" stroke="#ffd34d" strokeWidth="3.5" opacity="0.85" />
    </g>
  )
}

/** History, "Scroll": a rolled parchment with a feather quill tucked in. */
function ScrollBody() {
  return (
    <g>
      <rect x="26" y="30" width="68" height="86" rx="6" fill="#f3d9a4" />
      <rect x="18" y="22" width="84" height="16" rx="8" fill="#c98b3c" />
      <rect x="18" y="108" width="84" height="16" rx="8" fill="#c98b3c" />
      <circle cx="18" cy="30" r="8" fill="#a8702c" />
      <circle cx="102" cy="116" r="8" fill="#a8702c" />
      <path d="M96 30 q14 -20 22 -24 q-2 14 -16 30 z" fill="#e35d6a" />
      <line x1="96" y1="44" x2="112" y2="10" stroke={INK} strokeWidth="2" />
    </g>
  )
}

const BODIES: Readonly<Record<CrackSubject, () => ReactNode>> = {
  math: DigitBody,
  science: FizzBody,
  geography: GlobeBody,
  history: ScrollBody,
}

/** One of the four Trivia Crack characters, an original little cast with one buddy per subject. */
export function CrackBuddy({ subject, mood, className = '' }: Props) {
  const Body = BODIES[subject]
  return (
    <svg className={`buddy buddy--${mood} ${className}`} viewBox="-4 0 128 144" aria-hidden="true">
      <g className="buddy__legs" stroke={INK} strokeWidth="5" strokeLinecap="round">
        <path d="M46 116 v20 h-6" />
        <path d="M74 116 v20 h6" />
      </g>
      <g className="buddy__arms" stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none">
        <path className="buddy__arm buddy__arm--left" d={mood === 'happy' ? 'M22 80 q-14 -14 -12 -30' : 'M22 82 q-12 6 -14 20'} />
        <path className="buddy__arm buddy__arm--right" d={mood === 'happy' ? 'M98 80 q14 -14 12 -30' : 'M98 82 q12 6 14 20'} />
      </g>
      <g className="buddy__body">
        <Body />
        <Face subject={subject} mood={mood} />
      </g>
    </svg>
  )
}

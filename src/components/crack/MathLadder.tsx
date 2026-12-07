import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { playClimb, playSlip, playTick, playTimeUp } from '../../audio/sounds'
import type { LadderStatus } from '../../game/crack'
import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'
import { useReportTimer } from '../../remote/commandBus'
import { CrackBuddy } from './CrackBuddy'
import './ladder.css'

const TICK_FROM_SECONDS = 5
/** The ladders always show at least this many rungs, and grow when someone gets near the top. */
const MIN_RUNGS = 20
const HEADROOM = 4

interface Props {
  readonly ladder: LadderStatus
  readonly teams: readonly Team[]
  readonly order: readonly string[]
  readonly onTimeUp: () => void
}

/** Seconds left on the ladder, from when it started (the TV's own clock), ticking every quarter second. */
function useLadderClock(startedAt: number | null, seconds: number, onTimeUp: () => void): number {
  const [now, setNow] = useState(() => Date.now())
  const doneRef = useRef(onTimeUp)
  useEffect(() => {
    doneRef.current = onTimeUp
  })
  useEffect(() => {
    if (startedAt === null) return undefined
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [startedAt])
  const left = startedAt === null ? seconds : Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))
  const heard = useRef(left)
  useEffect(() => {
    if (startedAt === null || left === heard.current) return
    heard.current = left
    if (left === 0) playTimeUp()
    else if (left <= TICK_FROM_SECONDS) playTick()
  }, [left, startedAt])
  // Also ends a ladder whose time ran out while the TV was refreshing (ending twice does nothing).
  useEffect(() => {
    if (startedAt !== null && left === 0) doneRef.current()
  }, [left, startedAt])
  return left
}

/** What a team just did, keyed by `id` so the same reaction can replay. `oops` is a miss on the ground. */
interface Bump {
  readonly kind: 'up' | 'down' | 'oops'
  readonly id: number
  readonly rung: number
}

const BUMP_TEXT: Readonly<Record<Bump['kind'], string>> = { up: '+1', down: '−1', oops: 'Oops!' }
const SPARKS = 8
const BIG_EVERY = 5

/** Watches the ladders for climbs and misses: plays a sound and hands back a reaction per team. */
function useLadderReactions(ladder: LadderStatus, order: readonly string[]): Readonly<Record<string, Bump>> {
  const [bumps, setBumps] = useState<Readonly<Record<string, Bump>>>({})
  const seen = useRef({ heights: ladder.heights, stuck: ladder.stuck })
  const counter = useRef(0)
  const { heights, stuck, state } = ladder
  useEffect(() => {
    const before = seen.current
    seen.current = { heights, stuck }
    if (state !== 'climbing') return
    const changes = order.flatMap((teamId): [string, Bump][] => {
      const now = heights[teamId] ?? 0
      const was = before.heights[teamId] ?? 0
      if (now > was) {
        playClimb(now)
        counter.current += 1
        return [[teamId, { kind: 'up', id: counter.current, rung: now }]]
      }
      if (stuck.includes(teamId) && !before.stuck.includes(teamId)) {
        playSlip()
        counter.current += 1
        return [[teamId, { kind: now < was ? 'down' : 'oops', id: counter.current, rung: now }]]
      }
      return []
    })
    if (changes.length > 0) setBumps((current) => ({ ...current, ...Object.fromEntries(changes) }))
  }, [heights, stuck, state, order])
  return bumps
}

/** The burst on a climb: "+1" floating up and sparks flying out (more of them every 5 rungs). */
function Reaction({ bump }: { bump: Bump }) {
  const big = bump.kind === 'up' && bump.rung % BIG_EVERY === 0
  const sparks = big ? SPARKS * 2 : SPARKS
  return (
    <span className={`ladder__reaction ladder__reaction--${bump.kind} ${big ? 'ladder__reaction--big' : ''}`} aria-hidden="true">
      <span className="ladder__pop">{BUMP_TEXT[bump.kind]}</span>
      {bump.kind === 'up' &&
        Array.from({ length: sparks }, (_, i) => (
          <span key={i} className="ladder__spark" style={{ '--angle': `${(360 / sparks) * i}deg` } as CSSProperties} />
        ))}
    </span>
  )
}

const nameOf = (teams: readonly Team[], id: string) => teams.find((t) => t.id === id)?.name ?? id

/** Before the clock starts: who plays, and how. */
function LadderIntro({ ladder }: { ladder: LadderStatus }) {
  return (
    <div className="ladder-intro">
      <p className="ladder-intro__badge">Daily Double</p>
      <h3 className="ladder-intro__title">Math Ladder</h3>
      <CrackBuddy subject="math" mood="idle" className="ladder-intro__buddy" />
      <ol className="crack-rules ladder-intro__rules" aria-label="Math Ladder rules">
        <li>Hand your phone to your team's fastest math person.</li>
        <li>Everyone gets the same quick sums. Type the answer to climb a rung.</li>
        <li>A wrong answer slips you down one rung, and you're stuck until you fix it.</li>
        <li>
          {ladder.seconds} seconds. Highest on the ladder wins {ladder.points}!
        </li>
      </ol>
    </div>
  )
}

/** One team's ladder: a climber in the team color, with the rung it just reached flashing green. */
function Ladder({ team, index, height, rungs, stuck, won, bump }: { team: Team; index: number; height: number; rungs: number; stuck: boolean; won: boolean; bump?: Bump }) {
  const style = { ...teamStyle(index), '--rungs': rungs, '--height': height } as CSSProperties
  return (
    <li className={`ladder ${stuck ? 'ladder--stuck' : ''} ${won ? 'ladder--won' : ''}`} style={style} aria-label={`${team.name}: ${height} rungs${stuck ? ', stuck' : ''}`}>
      <div className="ladder__rails">
        {Array.from({ length: rungs }, (_, i) => (
          <span key={i} className={i < height ? 'ladder__rung ladder__rung--climbed' : 'ladder__rung'} />
        ))}
        {/* Keyed on the height, so each new rung replays the green flash. */}
        {height > 0 && <span key={height} className="ladder__flash" />}
        <span className="ladder__climber" aria-hidden="true">
          {/* Keyed on the reaction, so each climb or slip replays its bounce or squash. */}
          <span key={`pose-${bump?.id ?? 0}`} className={`ladder__climber-pose ${bump ? `ladder__climber-pose--${bump.kind}` : ''}`}>
            <span className="ladder__climber-head" />
            <span className="ladder__climber-body" />
          </span>
          {bump && <Reaction key={`reaction-${bump.id}`} bump={bump} />}
        </span>
      </div>
      <p key={height} className={`ladder__score ${bump ? 'ladder__score--pop' : ''}`}>
        {height}
      </p>
      <p className="ladder__name">{team.name}</p>
    </li>
  )
}

/**
 * The Math Ladder on the TV: three ladders side by side and a big countdown. It never shows the
 * sums or answers, so peeking at the TV doesn't help; it only shows who's climbing and who's stuck.
 */
export function MathLadder({ ladder, teams, order, onTimeUp }: Props) {
  const left = useLadderClock(ladder.startedAt, ladder.seconds, onTimeUp)
  useReportTimer({ running: ladder.state === 'climbing', remaining: left })
  const bumps = useLadderReactions(ladder, order)
  if (ladder.state === 'waiting') return <LadderIntro ladder={ladder} />

  const top = Math.max(0, ...Object.values(ladder.heights))
  const rungs = Math.max(MIN_RUNGS, top + HEADROOM)
  const best = ladder.state === 'over' && top > 0 ? top : null
  const winners = best === null ? [] : order.filter((id) => ladder.heights[id] === best)

  return (
    <div className="math-ladder">
      <div className="math-ladder__head">
        <p className="ladder-intro__badge">Daily Double · Math Ladder · {ladder.points}</p>
        {ladder.state === 'over' ? (
          <p className="math-ladder__result">
            {winners.length > 0 ? `${winners.map((id) => nameOf(teams, id)).join(' & ')} climbed highest!` : 'Nobody climbed'}
          </p>
        ) : (
          <p className={`math-ladder__clock ${left <= TICK_FROM_SECONDS ? 'math-ladder__clock--late' : ''}`} aria-label={`${left} seconds left`}>
            {left}
          </p>
        )}
      </div>
      <ul className="math-ladder__ladders" aria-label="Ladders">
        {order.map((teamId) => {
          const index = teams.findIndex((t) => t.id === teamId)
          return (
            <Ladder
              key={teamId}
              team={teams[index]}
              index={index}
              height={ladder.heights[teamId] ?? 0}
              rungs={rungs}
              stuck={ladder.state === 'climbing' && ladder.stuck.includes(teamId)}
              won={winners.includes(teamId)}
              bump={ladder.state === 'climbing' ? bumps[teamId] : undefined}
            />
          )
        })}
      </ul>
    </div>
  )
}

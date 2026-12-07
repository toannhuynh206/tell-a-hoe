import { describeRun, type SledStanding } from '../../game/sled'
import { teamStyle } from '../../game/teams'
import type { CSSProperties } from 'react'
import type { Team } from '../../game/types'
import type { Award } from '../question/AwardPanel'
import { TrailSign } from './TrailSign'

interface RaceBoardProps {
  readonly teams: readonly Team[]
  readonly standings: readonly SledStanding[]
  readonly stage: number
  /** Answering is over: cards show "hidden" until the host reveals each one. */
  readonly closed: boolean
  readonly answers: Readonly<Record<string, string>>
  /** Teams that have sent in an answer for this run. */
  readonly submitted: readonly string[]
  /** How long a slide for this many points takes, so the result pops as the sled stops. */
  readonly slideMsFor: (points: number) => number
}

const pts = (n: number) => `${n} pts`

/**
 * One card per sledder under the hill. While answering it shows who has answered; after time's
 * up each card stays face down until revealed, then shows the answer, and the trail rating and
 * distance pop in as the sled comes to a stop.
 */
export function RaceBoard({ teams, standings, stage, closed, answers, submitted, slideMsFor }: RaceBoardProps) {
  return (
    <ul className="race-board" aria-label="Sled race">
      {teams.map((team, i) => {
        const standing = standings.find((s) => s.teamId === team.id)
        const result = standing?.results[stage]
        const shown = closed && result !== undefined && result.outcome !== 'hidden'
        const landing = { '--slide-ms': `${shown && result ? slideMsFor(result.points) : 0}ms` } as CSSProperties
        return (
          <li
            key={team.id}
            className={`race-board__team ${closed && !shown ? 'race-board__team--hidden' : ''}`}
            style={{ ...teamStyle(i), ...landing }}
          >
            <span className="race-board__name">{team.name}</span>
            <span key={standing?.points} className={`race-board__total ${shown ? 'race-board__total--landing' : ''}`}>
              {pts(standing?.points ?? 0)}
            </span>
            {shown && result ? (
              <span className={`race-board__run race-board__run--${result.outcome}`}>
                <span className="race-board__answer">{result.matched ?? (answers[team.id] || 'No answer')}</span>
                <span className="race-board__landing">
                  {result.tier ? <TrailSign tier={result.tier} /> : result.outcome === 'wipeout' && <TrailSign tier="wipeout" />}
                  {result.outcome !== 'empty' && <span className="race-board__detail">{describeRun(result)}</span>}
                </span>
              </span>
            ) : (
              <span className="race-board__status">
                {closed ? 'Answer hidden' : submitted.includes(team.id) ? '✓ Locked in' : 'Thinking…'}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Shown before the race starts, while the host explains the game. */
export function SledIntro({ runs, value }: { runs: number; value: number }) {
  return (
    <ol className="sled-intro" aria-label="How to play">
      <li>{runs} races, each down a different real mountain. Every team locks in one answer per race.</li>
      <li>Rarer answers send your sled further down. A Double Black goes all the way to the lodge.</li>
      <li>
        Most points after {runs} races wins {value}.
      </li>
    </ol>
  )
}

interface FinalProps {
  readonly teams: readonly Team[]
  readonly standings: readonly SledStanding[]
  readonly awards: readonly Award[]
}

/** Race points across all four races. Only the winner gets game points: the whole tile. */
export function SledFinal({ teams, standings, awards }: FinalProps) {
  const ranked = [...standings].sort((a, b) => b.points - a.points)
  return (
    <ol className="sled-final" aria-label="Final standings">
      {ranked.map((s) => {
        const index = teams.findIndex((t) => t.id === s.teamId)
        const points = awards.find((a) => a.teamId === s.teamId)?.value ?? 0
        return (
          <li key={s.teamId} className="sled-final__row" style={teamStyle(index)}>
            <span className="sled-final__team">{teams[index]?.name}</span>
            <span className="sled-final__total">{pts(s.points)}</span>
            {points > 0 && <span className="sled-final__points">Wins {points}</span>}
          </li>
        )
      })}
    </ol>
  )
}

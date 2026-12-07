import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { playCorrect, playWrong } from '../../audio/sounds'
import { barsAwards, barsStatus } from '../../game/bars'
import { bonusOutcome, type BonusStep } from '../../game/barsBonus'
import { teamStyle } from '../../game/teams'
import type { BarsProgress, BarsQuestion, BarsSong, Category, Team } from '../../game/types'
import { parseYouTube } from '../../game/youtube'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useRemoteCommands } from '../../remote/commandBus'
import type { Award } from '../question/AwardPanel'
import { YouTubePlayer } from '../video/YouTubePlayer'
import { BarsBonusStage } from './BarsBonusStage'
import { BarsIntro } from './BarsIntro'
import { BarsScores } from './BarsScores'
import { SongWheel } from './SongWheel'
import { pickRandom } from './wheel'
import '../question/QuestionView.css'
import './bars.css'

interface Props {
  readonly category: Category
  readonly question: BarsQuestion
  readonly teams: readonly Team[]
  readonly progress: BarsProgress
  readonly onStart: () => void
  readonly onLyrics: (shown: boolean) => void
  readonly onResult: (correct: boolean, turns: number) => void
  readonly onBackTurn: () => void
  /** The wheel picked song `song` (an index in the level) for turn `turn`. */
  readonly onPick: (turn: number, song: number) => void
  readonly onBonus: (step: BonusStep) => void
  readonly onReset: () => void
  /** The team that picked this tile: they usually win a tie for the bonus. */
  readonly pickerId: string | null
  readonly onAwardMany: (awards: readonly Award[]) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

/** Rounds, team by team (spin, play, pause, sing), then the leader's double-or-nothing bonus. */
export function BarsView(props: Props) {
  const { category, question, teams, progress } = props
  const teamIds = teams.map((t) => t.id)
  const status = barsStatus(question, progress, teamIds)
  const turn = status.current
  const bonus = status.bonus
  const inBonus = turn === null && ['team', 'offer', 'category', 'spin', 'sing'].includes(bonus.stage)
  const bonusSongs = bonus.category !== null ? (question.bonus?.categories[bonus.category]?.songs ?? []) : []

  // The wheel: a round turn's pool, or the bonus category's songs. Keyed so each spin is its own.
  const wheelKey = turn ? turn.index : status.turns.length
  const pool = turn ? turn.remaining : bonus.remaining
  const poolSongs: readonly BarsSong[] = turn ? question.levels[turn.level].songs : bonusSongs
  const needsSpin = turn ? turn.needsSpin : bonus.stage === 'spin'
  const [spinning, setSpinning] = useState<{ turn: number; song: number } | null>(null)
  const [landedTurn, setLandedTurn] = useState<number | null>(null)
  const spinningNow = spinning !== null && spinning.turn === wheelKey
  const showWheel = (turn !== null || bonus.stage === 'spin' || bonus.stage === 'sing') && (needsSpin || spinningNow)
  const singing = turn ? turn.song : bonus.stage === 'sing' ? bonus.song : null
  const song = showWheel ? null : singing
  const video = song?.youtube ? parseYouTube(song.youtube) : null
  const upTeam = turn?.teamId ?? (inBonus ? bonus.teamId : null)
  const awards = status.finished ? barsAwards(question, progress, teamIds) : []
  const dialogRef = useRef<HTMLElement>(null)
  const name = (id: string | null) => teams.find((t) => t.id === id)?.name ?? ''

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  /** Spins the wheel. The host can choose where it lands from the remote; otherwise it's random. */
  const spin = (chosen?: number) => {
    if (!needsSpin || spinningNow) return
    const pick = chosen !== undefined && pool.includes(chosen) ? chosen : pickRandom(pool)
    setSpinning({ turn: wheelKey, song: pick })
    if (turn) props.onPick(turn.index, pick)
    else props.onBonus({ kind: 'song', song: pick })
  }
  const stopped = useCallback(() => setSpinning(null), [])

  const result = (correct: boolean) => {
    if (showWheel) return
    if (turn) {
      props.onResult(correct, status.turns.length)
      if (correct) playCorrect(turn.points)
      else playWrong()
    } else if (bonus.stage === 'sing') {
      props.onBonus({ kind: 'result', correct })
      if (correct) playCorrect(bonus.stake * 2)
      else playWrong()
    }
  }
  const gamble = (yes: boolean) => bonus.stage === 'offer' && props.onBonus({ kind: 'gamble', gamble: yes })
  const chooseCategory = (index: number) =>
    bonus.stage === 'category' && index >= 0 && index < bonus.categories.length && props.onBonus({ kind: 'category', category: index })
  const chooseTeam = (teamId: string) => bonus.stage === 'team' && bonus.tied.includes(teamId) && props.onBonus({ kind: 'team', teamId })

  const giveOut = () => (awards.length > 0 ? props.onAwardMany(awards) : props.onNobody())
  // Leaving a finished round always pays it out, so the present opens with the scores.
  const back = status.finished ? giveOut : props.onBack
  const hasLyrics = (song?.lyrics.length ?? 0) > 0
  const step = !progress.started
    ? props.onStart
    : status.finished
      ? giveOut
      : needsSpin
        ? () => spin()
        : hasLyrics && !progress.lyricsShown
          ? () => props.onLyrics(true)
          : () => undefined

  useRemoteCommands({
    back,
    'bars-start': () => !progress.started && props.onStart(),
    'bars-lyrics': ({ shown }) => props.onLyrics(shown),
    'bars-result': ({ correct }) => result(correct),
    'bars-back': props.onBackTurn,
    'bars-spin': ({ song: chosen }) => spin(chosen),
    'bars-bonus-team': ({ teamId }) => chooseTeam(teamId),
    'bars-reset': () => {
      setSpinning(null)
      props.onReset()
    },
    'bars-bonus-gamble': ({ gamble: yes }) => gamble(yes),
    'bars-bonus-category': ({ category: index }) => chooseCategory(index),
    'give-out': () => status.finished && awards.length > 0 && props.onAwardMany(awards),
    nobody: () => status.finished && awards.length === 0 && props.onNobody(),
  })
  useHotkeys({
    Escape: back,
    ' ': step,
    Enter: step,
    y: () => result(true),
    x: () => result(false),
    // Laptop fallbacks for the bonus: G gamble, K keep, 1-3 pick a category (or a tied team).
    g: () => gamble(true),
    k: () => gamble(false),
    ...Object.fromEntries(
      [0, 1, 2].map((i) => [String(i + 1), () => (bonus.stage === 'team' ? chooseTeam(bonus.tied[i] ?? '') : chooseCategory(i))]),
    ),
    Backspace: props.onBackTurn,
  })

  const stateLabel = !progress.started ? 'Get ready' : status.finished ? 'Final' : inBonus ? bonus.title : (turn?.levelName ?? '')
  const compact = Boolean(video) || showWheel
  const outcome = bonusOutcome(bonus, name(bonus.teamId))

  return (
    <div className="question-backdrop">
      <section ref={dialogRef} tabIndex={-1} className={compact ? 'question bars bars--video' : 'question bars'} role="dialog" aria-modal="true" aria-labelledby="bars-heading">
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={back}>
            Back to board
          </button>
          <p className="question__category">
            {category.title}
            <span className="question__kind">{question.title}</span>
            <span className="question__value">{question.value}</span>
          </p>
          <span className="bars__state">{stateLabel}</span>
        </header>

        <div className={compact ? 'bars__stage bars__stage--video' : 'bars__stage'}>
          {!progress.started ? (
            <BarsIntro question={question} />
          ) : status.finished ? (
            <>
              <h2 id="bars-heading" className="bars__title">
                Final scores
              </h2>
              {outcome && <p className="bars__outcome">{outcome}</p>}
            </>
          ) : inBonus && (bonus.stage === 'team' || bonus.stage === 'offer' || bonus.stage === 'category') ? (
            <BarsBonusStage bonus={bonus} teams={teams} pickerId={props.pickerId} />
          ) : (
            <>
              {turn && (
                <ol className="bars__ladder" aria-label="Levels">
                  {question.levels.map((l, i) => (
                    <li key={i} className={i === turn.level ? 'bars__rung bars__rung--now' : i < turn.level ? 'bars__rung bars__rung--done' : 'bars__rung'}>
                      {l.name ?? `Level ${i + 1}`} <strong>{l.points}</strong>
                    </li>
                  ))}
                </ol>
              )}
              <p className="bars__up" style={teamStyle(teams.findIndex((t) => t.id === upTeam))}>
                {turn ? `${name(upTeam)}'s rep is up` : `${name(upTeam)}: ${bonus.categoryName ?? ''} for ${bonus.stake * 2}`}
              </p>
              {showWheel ? (
                <>
                  <h2 id="bars-heading" className="bars__song">
                    {!spinningNow ? 'Spin for your song' : landedTurn === wheelKey ? 'Your song is…' : 'Spinning…'}
                  </h2>
                  <SongWheel
                    key={wheelKey}
                    labels={pool.map((i) => poolSongs[i].title)}
                    landOn={spinningNow && spinning ? pool.indexOf(spinning.song) : null}
                    onLanded={() => setLandedTurn(wheelKey)}
                    onStopped={stopped}
                  />
                </>
              ) : song ? (
                <SongStage song={song} videoKey={wheelKey} lyricsShown={progress.lyricsShown} />
              ) : (
                // A bonus category with no songs set yet: the host plays one of their choosing.
                <h2 id="bars-heading" className="bars__song">
                  {bonus.categoryName}
                  <span className="bars__artist">Host's pick</span>
                </h2>
              )}
            </>
          )}
        </div>

        {progress.started && <BarsScores question={question} teams={teams} status={status} upTeam={upTeam} />}
      </section>
    </div>
  )
}

function SongStage({ song, videoKey, lyricsShown }: { song: BarsSong; videoKey: number; lyricsShown: boolean }) {
  const video = song.youtube ? parseYouTube(song.youtube) : null
  return (
    <>
      <h2 id="bars-heading" className="bars__song">
        {song.title}
        <span className="bars__artist">{song.artist}</span>
      </h2>
      {video && <YouTubePlayer key={videoKey} video={video} />}
      {lyricsShown && song.lyrics.length > 0 ? (
        <div className="bars__lyrics" aria-label="Lyrics">
          {song.lyrics.map((line, i) => (
            <p key={i} className="bars__line" style={{ '--i': i } as CSSProperties}>
              {line}
            </p>
          ))}
        </div>
      ) : video ? null : (
        <p className="bars__listen" aria-live="polite">
          <span aria-hidden="true">♪</span> Listen… <span aria-hidden="true">♫</span>
        </p>
      )}
    </>
  )
}

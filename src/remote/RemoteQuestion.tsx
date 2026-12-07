import { TIERS, TRAIL_TIERS } from '../game/sled'
import { teamStyle } from '../game/teams'
import type { RemoteCommand, RemoteView } from '../shared/protocol'
import { BarsBonusControls } from './BarsBonusControls'
import { CrackControls } from './CrackControls'
import { VideoControls } from './VideoControls'

type Question = NonNullable<RemoteView['question']>
type Teams = RemoteView['teams']

interface Props {
  readonly question: Question
  readonly teams: Teams
  readonly send: (command: RemoteCommand) => void
}

/** The trails the host can give an unlisted answer, easiest first. */
const TRAIL_CHOICES = TRAIL_TIERS.map((tier) => ({ tier, ...TIERS[tier] }))

const nameOf = (teams: Teams, id: string) => teams.find((t) => t.id === id)?.name ?? id
const colorOf = (teams: Teams, id: string) => teamStyle(teams.findIndex((t) => t.id === id))

/** The big pause button: stops the countdown and its music once a team has their answer. */
function TimerControl({ question, send }: Omit<Props, 'teams'>) {
  const { timer } = question
  if (!timer || question.revealed) return null
  // Spelling runs its timer in silence.
  const music = question.kind === 'spelling' ? '' : ' & music'
  const label = timer.remaining === 0 ? 'Restart timer' : timer.running ? `Pause timer${music}` : `Start timer${music}`
  return (
    <button
      type="button"
      className={`remote__big remote__timer ${timer.running ? 'remote__timer--running' : ''}`}
      onClick={() => send({ type: 'timer' })}
    >
      {label} <span className="remote__timer-count">{timer.remaining}s</span>
    </button>
  )
}

function GiveOut({ question, teams, send }: Props) {
  if (question.autoAwards.length === 0) return null
  return (
    <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'give-out' })}>
      Give out points: {question.autoAwards.map((a) => `${nameOf(teams, a.teamId)} +${a.value}`).join(', ')}
    </button>
  )
}

/** Award any team directly, for steals out of turn or corrections. */
function AwardRow({ question, teams, send }: Props) {
  return (
    <div className="remote__award-row" role="group" aria-label="Award points">
      {teams.map((t, i) => (
        <button key={t.id} type="button" className="remote__award" style={teamStyle(i)} onClick={() => send({ type: 'award', teamId: t.id })}>
          {t.name} +{question.value}
        </button>
      ))}
    </div>
  )
}

/** Regular questions: the team whose turn it is gets Correct / Wrong. */
function TurnControls({ question, teams, send }: Props) {
  const up = question.answering
  return (
    <>
      {up && (
        <div className="remote__turn" style={colorOf(teams, up)}>
          <p className="remote__turn-name">{nameOf(teams, up)} is answering</p>
          <div className="remote__turn-buttons">
            <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'award', teamId: up })}>
              Correct +{question.value}
            </button>
            <button type="button" className="remote__big remote__big--no" onClick={() => send({ type: 'wrong', teamId: up })}>
              Wrong
            </button>
          </div>
        </div>
      )}
      {!question.revealed && (
        <button type="button" className="remote__big" onClick={() => send({ type: 'reveal' })}>
          Reveal answer
        </button>
      )}
      <AwardRow question={question} teams={teams} send={send} />
      <button type="button" className="remote__small" onClick={() => send({ type: 'nobody' })}>
        Nobody got it
      </button>
    </>
  )
}

/** Each team's typed answer (Fermi guesses, Sled Run answers). */
function Submissions({ question, teams }: Omit<Props, 'send'>) {
  return (
    <ul className="remote__subs" aria-label="Team answers">
      {teams.map((t, i) => (
        <li key={t.id} style={teamStyle(i)}>
          <span>{t.name}</span>
          <strong>{question.submissions[t.id] || (question.revealed ? 'no guess' : 'waiting…')}</strong>
        </li>
      ))}
    </ul>
  )
}

function FermiControls({ question, teams, send }: Props) {
  return (
    <>
      <Submissions question={question} teams={teams} />
      {!question.revealed ? (
        <button type="button" className="remote__big" onClick={() => send({ type: 'reveal' })}>
          Reveal the guesses
        </button>
      ) : (
        <GiveOut question={question} teams={teams} send={send} />
      )}
      <AwardRow question={question} teams={teams} send={send} />
      <button type="button" className="remote__small" onClick={() => send({ type: 'nobody' })}>
        Nobody got it
      </button>
    </>
  )
}

function SledControls({ question, teams, send }: Props) {
  const sled = question.sled
  if (!sled) return null
  if (sled.finished) {
    return question.autoAwards.length > 0 ? (
      <GiveOut question={question} teams={teams} send={send} />
    ) : (
      <button type="button" className="remote__big" onClick={() => send({ type: 'nobody' })}>
        Nobody left the summit
      </button>
    )
  }

  // Intro: the host explains the game, then starts it.
  if (sled.intro) {
    return (
      <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'sled-start' })}>
        Start the {question.prompt}
      </button>
    )
  }

  // Answering: teams are submitting; the timer closes it, or the host can close it early.
  if (!question.revealed) {
    return (
      <>
        <Submissions question={question} teams={teams} />
        <button type="button" className="remote__small" onClick={() => send({ type: 'reveal' })}>
          End answering now
        </button>
      </>
    )
  }

  // Revealing: one team at a time; each reveal sends that sledder down the hill.
  return (
    <>
      <Submissions question={question} teams={teams} />
      {sled.nextToShow ? (
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'sled-show' })}>
          Reveal {nameOf(teams, sled.nextToShow)}’s answer
        </button>
      ) : (
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'sled-next' })}>
          {sled.run < sled.runs ? 'Next run' : 'See the final standings'}
        </button>
      )}
      {/* Close enough? Accept it as the listed answer: it's corrected on the TV and scores that trail. */}
      {sled.suggestions.map((s) => (
        <button
          key={`fix-${s.teamId}`}
          type="button"
          className="remote__big remote__choice"
          style={colorOf(teams, s.teamId)}
          onClick={() => send({ type: 'sled-correct', teamId: s.teamId })}
        >
          Accept {nameOf(teams, s.teamId)}’s “{s.typed}” as {s.text}
          <span className="remote__meta">
            {s.label}, {s.points} pts
          </span>
        </button>
      ))}
      {/* Not on the list but valid? Give it a trail; tap another to change it. */}
      {sled.rateable.map((r) => (
        <div key={`rate-${r.teamId}`} className="remote__rate" style={colorOf(teams, r.teamId)}>
          <p className="remote__meta">
            Not on the list. Score {nameOf(teams, r.teamId)}’s “{r.typed}” as:
          </p>
          <div className="remote__rate-row" role="group" aria-label={`Score ${nameOf(teams, r.teamId)}'s answer`}>
            {TRAIL_CHOICES.map(({ tier, label, points }) => (
              <button
                key={tier}
                type="button"
                className="remote__award"
                aria-pressed={r.tier === tier}
                onClick={() => send({ type: 'sled-rate', teamId: r.teamId, tier })}
              >
                {label}
                <span className="remote__meta">{points}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

/** Bar for Bar on the host's phone: which song to play, where to pause, the lyrics to check. */
function BarsControls({ question, teams, send }: Props) {
  const bars = question.bars
  if (!bars) return null
  const turn = bars.turn
  const startOver = () => {
    if (window.confirm('Start Bar for Bar over? This clears every song and score in it.')) send({ type: 'bars-reset' })
  }
  const back = (
    <>
      {bars.canGoBack && (
        <button type="button" className="remote__small" onClick={() => send({ type: 'bars-back' })}>
          Previous step (redo it)
        </button>
      )}
      <button type="button" className="remote__small" onClick={startOver}>
        Start Bar for Bar over
      </button>
    </>
  )
  const scores = (
    <ul className="remote__subs" aria-label="Scores">
      {teams.map((t, i) => (
        <li key={t.id} style={teamStyle(i)}>
          <span>{t.name}</span>
          <strong>{bars.totals[t.id] ?? 0} pts</strong>
        </li>
      ))}
    </ul>
  )

  if (!bars.started) {
    return (
      <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-start' })}>
        Start Bar for Bar
      </button>
    )
  }
  // Double or nothing, between the last round and the payout.
  if (!turn && bars.bonus && ['team', 'offer', 'category', 'spin', 'sing'].includes(bars.bonus.stage)) {
    return (
      <>
        <BarsBonusControls bonus={bars.bonus} video={bars.bonusVideo} teams={teams} send={send} />
        {back}
        {scores}
      </>
    )
  }
  if (bars.finished || !turn) {
    return (
      <>
        {scores}
        {question.autoAwards.length > 0 ? (
          <GiveOut question={question} teams={teams} send={send} />
        ) : (
          <button type="button" className="remote__big" onClick={() => send({ type: 'nobody' })}>
            Nobody scored
          </button>
        )}
        {back}
      </>
    )
  }
  return (
    <>
      <div className="remote__turn" style={colorOf(teams, turn.teamId)}>
        <p className="remote__turn-name">
          {turn.levelName}: {nameOf(teams, turn.teamId)} for {turn.points}
        </p>
        {turn.needsSpin && (
          <>
            <p className="remote__meta">Pick the song the wheel lands on (the TV still spins):</p>
            <div className="remote__choices" role="group" aria-label="Land the wheel on">
              {turn.choices.map((c) => (
                <button key={c.song} type="button" className="remote__big remote__choice" onClick={() => send({ type: 'bars-spin', song: c.song })}>
                  {c.title}
                  <span className="remote__meta">{c.artist}</span>
                </button>
              ))}
            </div>
            <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-spin' })}>
              Random spin
            </button>
          </>
        )}
        {!turn.needsSpin && (
          <p className="remote__prompt">
            Play “{turn.title}”{turn.artist ? ` by ${turn.artist}` : ''}
          </p>
        )}
        {turn.cue && <p className="remote__meta">Pause after: “{turn.cue}”</p>}
      </div>
      {turn.hasVideo && <VideoControls video={turn.video} send={send} />}
      {turn.lyrics.length > 0 && (
        <>
          <p className="remote__answer">
            <span>They need to sing</span>
            {turn.lyrics.join(' / ')}
          </p>
          <button
            type="button"
            className="remote__big"
            aria-pressed={bars.lyricsShown}
            onClick={() => send({ type: 'bars-lyrics', shown: !bars.lyricsShown })}
          >
            {bars.lyricsShown ? 'Hide lyrics on the TV' : 'Show lyrics on the TV'}
          </button>
        </>
      )}
      {/* Scoring waits until the wheel has picked a song. */}
      {!turn.needsSpin && (
        <div className="remote__turn-buttons">
          <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-result', correct: true })}>
            Got it +{turn.points}
          </button>
          <button type="button" className="remote__big remote__big--no" onClick={() => send({ type: 'bars-result', correct: false })}>
            Missed
          </button>
        </div>
      )}
      {back}
      {scores}
    </>
  )
}

/** Daily Tens on the host's phone: the full list, each team's answers and lives, and the controls. */
function TensControls({ question, teams, send }: Props) {
  const tens = question.tens
  if (!tens) return null
  return (
    <>
      {!tens.started ? (
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'tens-start' })}>
          Start Daily Tens
        </button>
      ) : tens.over ? (
        question.autoAwards.length > 0 ? (
          <GiveOut question={question} teams={teams} send={send} />
        ) : (
          <button type="button" className="remote__big" onClick={() => send({ type: 'nobody' })}>
            Nobody found any
          </button>
        )
      ) : (
        <button type="button" className="remote__small" onClick={() => send({ type: 'tens-end' })}>
          End the round now (most found wins)
        </button>
      )}
      <ul className="remote__subs" aria-label="Team progress">
        {teams.map((t, i) => {
          const p = tens.teams[t.id]
          return (
            <li key={t.id} style={teamStyle(i)}>
              <span>{t.name}</span>
              <strong>
                {p?.found.length ?? 0}/{tens.list.length} found, {p?.out ? 'out' : `${'♥'.repeat(p?.livesLeft ?? 0)}`}
              </strong>
            </li>
          )
        })}
      </ul>
      <ol className="remote__notes" aria-label="The list">
        {tens.list.map((text, i) => {
          const who = teams.filter((t) => tens.teams[t.id]?.found.includes(i + 1)).map((t) => t.name)
          return (
            <li key={text}>
              {i + 1}. {text}
              {who.length > 0 && ` (${who.join(', ')})`}
            </li>
          )
        })}
      </ol>
    </>
  )
}

export function RemoteQuestion({ question, teams, send }: Props) {
  // A finished game pays out when you leave it, and the button says so.
  const roundOver = Boolean(question.tens?.over || question.bars?.finished || question.sled?.finished || question.crack?.stage === 'done')
  const heading =
    question.kind === 'sled' && question.sled && !question.sled.finished && !question.sled.intro
      ? `Race ${question.sled.run} of ${question.sled.runs}`
      : `${question.category} for ${question.value}`

  return (
    <section className="remote__section" aria-label="Question">
      <div className="remote__question-head">
        <button type="button" className="remote__small" onClick={() => send({ type: 'back' })}>
          {roundOver ? 'Give out points & back to board' : 'Back to board'}
        </button>
        <p className="remote__meta">{heading}</p>
      </div>

      <p className="remote__prompt">{question.prompt}</p>
      {question.kind !== 'sled' && question.kind !== 'event' && question.kind !== 'tens' && question.kind !== 'bars' && question.kind !== 'crack' && (
        <p className="remote__answer">
          <span>Answer</span>
          {question.answer}
        </p>
      )}
      {question.notes.length > 0 && (
        <ul className="remote__notes">
          {question.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {question.kind !== 'crack' && <TimerControl question={question} send={send} />}
      {question.kind === 'crack' ? (
        <CrackControls question={question} teams={teams} send={send} />
      ) : question.kind === 'bars' ? (
        <BarsControls question={question} teams={teams} send={send} />
      ) : question.kind === 'tens' ? (
        <TensControls question={question} teams={teams} send={send} />
      ) : question.kind === 'event' ? (
        <>
          <p className="remote__meta">Who won?</p>
          <AwardRow question={question} teams={teams} send={send} />
          <button type="button" className="remote__small" onClick={() => send({ type: 'nobody' })}>
            Nobody won
          </button>
        </>
      ) : question.kind === 'fermi' ? (
        <FermiControls question={question} teams={teams} send={send} />
      ) : question.kind === 'sled' ? (
        <SledControls question={question} teams={teams} send={send} />
      ) : (
        <TurnControls question={question} teams={teams} send={send} />
      )}
    </section>
  )
}

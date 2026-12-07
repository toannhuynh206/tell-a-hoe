import { teamStyle } from '../game/teams'
import type { RemoteCommand, RemoteView } from '../shared/protocol'

type Question = NonNullable<RemoteView['question']>
type Teams = RemoteView['teams']
type Round = NonNullable<Question['crack']>['rounds'][number]

interface Props {
  readonly question: Question
  readonly teams: Teams
  readonly send: (command: RemoteCommand) => void
}

const nameOf = (teams: Teams, id: string) => teams.find((t) => t.id === id)?.name ?? id
const styleOf = (teams: Teams, id: string) => teamStyle(teams.findIndex((t) => t.id === id))

function verdict(round: Round, teams: Teams): string {
  if (!round.decided) return 'Waiting for your calls'
  return round.winner ? `${nameOf(teams, round.winner)} takes it` : 'Nobody gets it'
}

/** One subject: the right answer, then each team's answer (in turn order) with ✓ / ✗. */
function RoundCard({ round, order, piece, teams, send }: { round: Round; order: readonly string[]; piece: number; teams: Teams; send: Props['send'] }) {
  return (
    <li className={`remote__crack-round ${round.revealed ? 'remote__crack-round--done' : ''}`}>
      <p className="remote__crack-subject">
        {round.label} · {piece} {round.revealed && <span>(revealed)</span>}
      </p>
      <p className="remote__crack-prompt">{round.prompt}</p>
      <p className="remote__answer">
        <span>Answer</span>
        {round.answer}
      </p>
      <ul className="remote__crack-teams">
        {order.map((teamId) => {
          const said = round.answers[teamId]
          const mark = round.marks[teamId]
          return (
            <li key={teamId} className="remote__crack-team" style={styleOf(teams, teamId)}>
              <span className="remote__crack-name">{nameOf(teams, teamId)}</span>
              <span className="remote__crack-said">{round.aloud ? 'Out loud: listen to their rep' : said || '(blank, counts as wrong)'}</span>
              {(said || round.aloud) && (
                <span className="remote__crack-calls" role="group" aria-label={`${nameOf(teams, teamId)}'s ${round.label} answer`}>
                  <button
                    type="button"
                    className="remote__award remote__crack-call remote__crack-call--right"
                    aria-pressed={mark === true}
                    disabled={round.revealed}
                    onClick={() => send({ type: 'crack-mark', subject: round.subject, teamId, correct: true })}
                  >
                    ✓ Right
                  </button>
                  <button
                    type="button"
                    className="remote__award remote__crack-call remote__crack-call--wrong"
                    aria-pressed={mark === false}
                    disabled={round.revealed}
                    onClick={() => send({ type: 'crack-mark', subject: round.subject, teamId, correct: false })}
                  >
                    ✗ Wrong
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="remote__crack-verdict">{verdict(round, teams)}</p>
    </li>
  )
}

/** Trivia Crack on the host's phone: start, close answering, call every answer, reveal subject by subject. */
export function CrackControls({ question, teams, send }: Props) {
  const crack = question.crack
  if (!crack) return null
  const next = crack.next !== null ? crack.rounds[crack.next] : null

  if (crack.stage === 'ready') {
    return (
      <>
        {crack.intro && <p className="remote__meta">The rules are on the TV. Read them out, then start.</p>}
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'crack-start' })}>
          Start Trivia Crack
        </button>
      </>
    )
  }

  if (crack.stage === 'answering') {
    return (
      <>
        <ul className="remote__subs" aria-label="Locked in">
          {question.answerOrder.map((teamId) => (
            <li key={teamId} style={styleOf(teams, teamId)}>
              <span>{nameOf(teams, teamId)}</span>
              <strong>{crack.locked.includes(teamId) ? 'Locked in ✓' : 'Answering…'}</strong>
            </li>
          ))}
        </ul>
        <button type="button" className="remote__small" onClick={() => send({ type: 'crack-close' })}>
          Close answers now
        </button>
      </>
    )
  }

  if (crack.stage === 'ladder' && crack.ladder) {
    const { ladder } = crack
    return (
      <>
        <p className="remote__meta">Daily Double · Math Ladder · {ladder.points}</p>
        {ladder.state === 'waiting' ? (
          <>
            <p className="remote__meta">Each team hands its phone to its fastest math person.</p>
            <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'crack-ladder-start' })}>
              Start the Math Ladder ({ladder.seconds}s)
            </button>
          </>
        ) : (
          <>
            <p className="remote__big remote__timer remote__timer--running" aria-live="polite">
              {question.timer?.remaining ?? ladder.seconds}s left
            </p>
            <button type="button" className="remote__small" onClick={() => send({ type: 'crack-ladder-end' })}>
              End the ladder now
            </button>
          </>
        )}
        <ul className="remote__subs" aria-label="Ladder">
          {question.answerOrder.map((teamId) => (
            <li key={teamId} style={styleOf(teams, teamId)}>
              <span>{nameOf(teams, teamId)}</span>
              <strong>
                {ladder.heights[teamId] ?? 0} rungs{ladder.stuck.includes(teamId) ? ' (stuck)' : ''}
              </strong>
            </li>
          ))}
        </ul>
      </>
    )
  }

  return (
    <>
      {next && (
        <button
          type="button"
          className="remote__big remote__big--go"
          disabled={!crack.canReveal}
          onClick={() => send({ type: 'crack-reveal' })}
        >
          {crack.canReveal ? `Reveal ${next.label}` : `Call the ${next.label} answers to reveal it`}
        </button>
      )}
      {crack.stage === 'done' &&
        (question.autoAwards.length > 0 ? (
          <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'give-out' })}>
            Give out points: {question.autoAwards.map((a) => `${nameOf(teams, a.teamId)} +${a.value}`).join(', ')}
          </button>
        ) : (
          <button type="button" className="remote__big" onClick={() => send({ type: 'nobody' })}>
            Nobody got any
          </button>
        ))}
      <ol className="remote__crack" aria-label="Answers to call">
        {crack.rounds.map((round) =>
          round.ladder ? (
            <li key={round.subject} className="remote__crack-round">
              <p className="remote__crack-subject">
                Math Ladder · {round.points} {round.revealed && <span>(done)</span>}
              </p>
              <p className="remote__crack-verdict">
                {round.revealed
                  ? round.winners.length > 0
                    ? `${round.winners.map((id) => nameOf(teams, id)).join(' & ')} climbed highest`
                    : 'Nobody climbed'
                  : 'Comes up after the other subjects are revealed'}
              </p>
            </li>
          ) : (
            <RoundCard key={round.subject} round={round} order={question.answerOrder} piece={round.points} teams={teams} send={send} />
          ),
        )}
      </ol>
    </>
  )
}

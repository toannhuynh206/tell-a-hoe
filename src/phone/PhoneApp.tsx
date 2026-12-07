import { standings } from '../game/selectors'
import { teamStyle } from '../game/teams'
import { Wordmark } from '../components/Wordmark'
import { PickTeam } from './PickTeam'
import { QuestionPanel } from './QuestionPanel'
import { TeamHeader } from './TeamHeader'
import { usePhoneParty, type PhoneParty } from './usePhoneParty'
import './phone.css'

function Body({ party, teamId }: { party: PhoneParty; teamId: string }) {
  const { view } = party
  if (!view) return <p className="phone__message">Waiting for the host screen to open.</p>

  if (view.phase === 'setup') {
    return <p className="phone__message">You're in! Give your team a name above. The game starts on the TV.</p>
  }

  if (view.phase === 'finished') {
    const ranked = standings(view.teams)
    const place = ranked.findIndex((t) => t.id === teamId) + 1
    return (
      <div className="phone__final">
        <p className="phone__big">{place === 1 ? 'You won!' : `You finished #${place}`}</p>
        <ol className="phone__standings">
          {ranked.map((t) => (
            <li key={t.id} style={teamStyle(view.teams.findIndex((x) => x.id === t.id))}>
              <span>{t.name}</span>
              <span>{t.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      </div>
    )
  }

  if (!view.question) {
    const picker = view.teams.find((t) => t.id === view.pickerId)
    return view.pickerId === teamId ? (
      <p className="phone__big phone__floor">Your team's pick! Tell the host which present you want.</p>
    ) : (
      <p className="phone__message">{picker ? `${picker.name} is picking a present.` : 'Eyes on the TV.'}</p>
    )
  }

  return <QuestionPanel key={view.question.id} question={view.question} teamId={teamId} party={party} />
}

/** The page team captains open on their phones. */
export function PhoneApp() {
  const party = usePhoneParty()
  const { status, teamId, view, problem } = party
  const teamIndex = view?.teams.findIndex((t) => t.id === teamId) ?? -1
  const team = teamIndex >= 0 ? view?.teams[teamIndex] : undefined

  return (
    <main className="phone" style={teamIndex >= 0 ? teamStyle(teamIndex) : undefined}>
      {status === 'offline' && (
        <p className="phone__banner" role="status">
          Can't reach the game. Check you're on the same Wi-Fi as the TV laptop. Retrying…
        </p>
      )}
      {problem && (
        <p className="phone__banner phone__banner--problem" role="alert">
          {problem}
        </p>
      )}

      {!teamId || !view || !team ? (
        <>
          <Wordmark size="small" />
          {status === 'connecting' ? (
            <p className="phone__message">Connecting to the game…</p>
          ) : (
            <PickTeam teams={view?.teams ?? []} currentTeamId={teamId} onPick={party.claim} />
          )}
        </>
      ) : (
        <>
          <TeamHeader team={team} teams={view.teams} onRename={party.rename} onLeave={party.leave} />
          <Body party={party} teamId={team.id} />
        </>
      )}
    </main>
  )
}

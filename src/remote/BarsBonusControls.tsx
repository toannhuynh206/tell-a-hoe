import { teamStyle } from '../game/teams'
import type { RemoteCommand, RemoteView } from '../shared/protocol'
import { VideoControls } from './VideoControls'

type Bars = NonNullable<NonNullable<RemoteView['question']>['bars']>

interface Props {
  readonly bonus: NonNullable<Bars['bonus']>
  readonly video: Bars['bonusVideo']
  readonly teams: RemoteView['teams']
  readonly send: (command: RemoteCommand) => void
}

/** The host's buttons for double or nothing: tie-break, gamble or keep, category, spin, then score. */
export function BarsBonusControls({ bonus, video, teams, send }: Props) {
  const index = (id: string | null) => teams.findIndex((t) => t.id === id)
  const name = (id: string | null) => teams[index(id)]?.name ?? ''
  const style = teamStyle(index(bonus.teamId))

  if (bonus.stage === 'team') {
    return (
      <div className="remote__turn">
        <p className="remote__turn-name">{bonus.title}: tie for the lead at {bonus.stake}</p>
        <p className="remote__meta">
          {bonus.picker !== null && bonus.tied.includes(bonus.picker)
            ? `${name(bonus.picker)} picked this tile, so it's usually theirs. Or play rock, paper, scissors and tap the winner.`
            : 'Play rock, paper, scissors and tap the winner.'}
        </p>
        <div className="remote__choices" role="group" aria-label="Who gambles">
          {bonus.tied.map((id) => (
            <button key={id} type="button" className="remote__big remote__choice" style={teamStyle(index(id))} onClick={() => send({ type: 'bars-bonus-team', teamId: id })}>
              {name(id)}
              {id === bonus.picker && <span className="remote__meta">Picked this tile</span>}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (bonus.stage === 'offer') {
    return (
      <div className="remote__turn" style={style}>
        <p className="remote__turn-name">
          {name(bonus.teamId)} leads with {bonus.stake}. Double or nothing?
        </p>
        <div className="remote__turn-buttons">
          <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-bonus-gamble', gamble: true })}>
            Gamble for {bonus.stake * 2}
          </button>
          <button type="button" className="remote__big" onClick={() => send({ type: 'bars-bonus-gamble', gamble: false })}>
            Keep {bonus.stake}
          </button>
        </div>
      </div>
    )
  }

  if (bonus.stage === 'category') {
    return (
      <div className="remote__turn" style={style}>
        <p className="remote__turn-name">{name(bonus.teamId)} picks a category</p>
        <div className="remote__choices" role="group" aria-label="Bonus category">
          {bonus.categories.map((c, i) => (
            <button key={c} type="button" className="remote__big remote__choice" onClick={() => send({ type: 'bars-bonus-category', category: i })}>
              {c}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (bonus.stage === 'spin') {
    return (
      <div className="remote__turn" style={style}>
        <p className="remote__turn-name">
          {bonus.category}: {name(bonus.teamId)} for {bonus.stake * 2}
        </p>
        <p className="remote__meta">Pick the song the wheel lands on (the TV still spins):</p>
        <div className="remote__choices" role="group" aria-label="Land the wheel on">
          {bonus.choices.map((c) => (
            <button key={c.song} type="button" className="remote__big remote__choice" onClick={() => send({ type: 'bars-spin', song: c.song })}>
              {c.title}
              <span className="remote__meta">{c.artist}</span>
            </button>
          ))}
        </div>
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-spin' })}>
          Random spin
        </button>
      </div>
    )
  }

  // Singing the bonus song.
  return (
    <>
      <div className="remote__turn" style={style}>
        <p className="remote__turn-name">
          {bonus.category}: {name(bonus.teamId)} for {bonus.stake * 2}
        </p>
        <p className="remote__prompt">
          {bonus.song ? `Play “${bonus.song.title}”${bonus.song.artist ? ` by ${bonus.song.artist}` : ''}` : `Play a ${bonus.category} song of your choice`}
        </p>
      </div>
      {bonus.song?.hasVideo && <VideoControls video={video} send={send} />}
      <div className="remote__turn-buttons">
        <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'bars-result', correct: true })}>
          Got it: {bonus.stake * 2}
        </button>
        <button type="button" className="remote__big remote__big--no" onClick={() => send({ type: 'bars-result', correct: false })}>
          Missed: 0
        </button>
      </div>
    </>
  )
}

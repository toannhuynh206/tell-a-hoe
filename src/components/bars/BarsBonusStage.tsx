import type { BonusStatus } from '../../game/barsBonus'
import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'

interface Props {
  readonly bonus: BonusStatus
  readonly teams: readonly Team[]
  /** The team that picked this tile: they usually win a tie. */
  readonly pickerId: string | null
}

/**
 * The bonus screens on the TV before the song: who's gambling (the host breaks a tie), double or
 * nothing, and which category. The host makes every choice from the remote.
 */
export function BarsBonusStage({ bonus, teams, pickerId }: Props) {
  const name = (id: string | null) => teams.find((t) => t.id === id)?.name ?? ''
  const style = (id: string | null) => teamStyle(teams.findIndex((t) => t.id === id))

  if (bonus.stage === 'team') {
    return (
      <div className="bonus">
        <h2 id="bars-heading" className="bars__title">
          {bonus.title}
        </h2>
        <p className="bonus__lead">It's a tie for the lead at {bonus.stake}!</p>
        <ul className="bonus__tied" aria-label="Tied teams">
          {bonus.tied.map((id) => (
            <li key={id} style={style(id)}>
              {name(id)}
            </li>
          ))}
        </ul>
        <p className="bonus__note">
          {pickerId !== null && bonus.tied.includes(pickerId)
            ? `${name(pickerId)} picked this tile, so it's theirs, or settle it with rock, paper, scissors!`
            : 'Settle it with rock, paper, scissors!'}
        </p>
      </div>
    )
  }

  if (bonus.stage === 'offer') {
    return (
      <div className="bonus">
        <h2 id="bars-heading" className="bars__title">
          {bonus.title}
        </h2>
        <p className="bonus__lead" style={style(bonus.teamId)}>
          <span className="bonus__team">{name(bonus.teamId)}</span> is in the lead with {bonus.stake}
        </p>
        <div className="bonus__choice">
          <p className="bonus__option bonus__option--gamble">
            <span>Sing one more right</span>
            <strong>{bonus.stake * 2}</strong>
          </p>
          <p className="bonus__or">or</p>
          <p className="bonus__option">
            <span>Keep it safe</span>
            <strong>{bonus.stake}</strong>
          </p>
        </div>
        <p className="bonus__note">Miss the bonus and you lose all {bonus.stake}.</p>
      </div>
    )
  }

  if (bonus.stage === 'category') {
    return (
      <div className="bonus">
        <h2 id="bars-heading" className="bars__title">
          Pick a category
        </h2>
        <p className="bonus__lead" style={style(bonus.teamId)}>
          <span className="bonus__team">{name(bonus.teamId)}</span> is going for {bonus.stake * 2}
        </p>
        <ul className="bars__levels bonus__categories" aria-label="Bonus categories">
          {bonus.categories.map((c) => (
            <li key={c} className="bars__level">
              <span className="bars__level-points bonus__category">{c}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return null
}

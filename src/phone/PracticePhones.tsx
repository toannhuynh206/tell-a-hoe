import { TEAM_COUNT } from '../game/constants'
import { teamStyle } from '../game/teams'
import { PHONE_PATH } from '../shared/protocol'
import './practice.css'

/**
 * For testing on one laptop: three phone screens side by side, each already joined to its own
 * team. Open it in a second window next to the TV.
 */
export function PracticePhones() {
  const seats = Array.from({ length: TEAM_COUNT }, (_, i) => i + 1)
  return (
    <main className="practice">
      <h1 className="practice__title">Practice phones</h1>
      <p className="practice__hint">Each screen below is one team's phone. Play all three to test a round.</p>
      <div className="practice__phones">
        {seats.map((seat) => (
          <figure key={seat} className="practice__phone" style={teamStyle(seat - 1)}>
            <iframe title={`Team ${seat} phone`} src={`${PHONE_PATH}?player=${seat}&team=team-${seat}`} />
            <figcaption>Team {seat}</figcaption>
          </figure>
        ))}
      </div>
    </main>
  )
}

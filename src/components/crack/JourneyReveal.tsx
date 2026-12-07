import type { JourneyStop } from '../../game/types'
import { JourneyMap } from '../journey/JourneyMap'

/** The route, drawn across a map of Europe, with the stops in order underneath. */
export function JourneyReveal({ stops, onClose }: { stops: readonly JourneyStop[]; onClose: () => void }) {
  return (
    <div className="crack-journey" role="figure" aria-label="The route">
      <div className="crack-journey__map">
        <JourneyMap stops={stops} />
      </div>
      <p className="crack-journey__route">{stops.map((s) => s.country).join(' → ')}</p>
      <button type="button" className="button button--ghost crack-journey__close" onClick={onClose}>
        Back to the cards
      </button>
    </div>
  )
}

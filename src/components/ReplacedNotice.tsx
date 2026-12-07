import { PHONE_PATH } from '../shared/protocol'

/** Shown when the TV page is opened on a phone or another computer instead of the laptop. */
export function NotTheTvNotice() {
  return (
    <div className="join-overlay" role="alertdialog" aria-modal="true" aria-labelledby="not-tv-title">
      <div className="join-overlay__inner replaced">
        <h2 id="not-tv-title" className="replaced__title">
          This is the TV screen
        </h2>
        <p className="replaced__text">
          The game screen only runs on the laptop connected to the TV. To play on this device, join your team instead.
        </p>
        <a className="button button--primary" href={PHONE_PATH}>
          Join a team
        </a>
      </div>
    </div>
  )
}

/** Shown on a TV tab after another TV screen took over the game. */
export function ReplacedNotice({ onTakeOver }: { onTakeOver: () => void }) {
  return (
    <div className="join-overlay" role="alertdialog" aria-modal="true" aria-labelledby="replaced-title">
      <div className="join-overlay__inner replaced">
        <h2 id="replaced-title" className="replaced__title">
          Another screen is running the game
        </h2>
        <p className="replaced__text">
          The game moved to a newer TV screen, so this one has stopped sending anything to phones. You can close this tab.
        </p>
        <button type="button" className="button" onClick={onTakeOver}>
          Run the game on this screen instead
        </button>
      </div>
    </div>
  )
}

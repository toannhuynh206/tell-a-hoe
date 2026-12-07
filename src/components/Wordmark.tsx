import './Wordmark.css'

export const GAME_TITLE = 'Tell a Hoe to Tell a Hoe'

/** The game title, set as stacked retro-card lettering. */
export function Wordmark({ size = 'large' }: { size?: 'large' | 'small' }) {
  return (
    <h1 className={`wordmark wordmark--${size}`} aria-label={GAME_TITLE}>
      <span className="wordmark__line" aria-hidden="true">Tell a Hoe</span>
      <span className="wordmark__joiner" aria-hidden="true">to</span>
      <span className="wordmark__line" aria-hidden="true">Tell a Hoe</span>
    </h1>
  )
}

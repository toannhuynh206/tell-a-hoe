import './SoundPrompt.css'

/** Shown on the TV until the browser lets it play sound (it needs one click or key press first). */
export function SoundPrompt() {
  return (
    <p className="sound-prompt" role="status">
      Click anywhere on this screen once to turn on the sound
    </p>
  )
}

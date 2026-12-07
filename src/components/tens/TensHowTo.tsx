interface Props {
  readonly size: number
  readonly lives: number
  readonly value: number
  /** A sample pick for the pretend phone. A decoy, so the example gives nothing away. */
  readonly example: string
  /** A few more decoys to fill out the pretend picker around the example. */
  readonly others: readonly string[]
}

/** Before Daily Tens starts: the rules, with a pretend phone showing the pick-then-lock-in step. */
export function TensHowTo({ size, lives, value, example, others }: Props) {
  return (
    <div className="tens-howto">
      <ol className="tens-howto__steps" aria-label="How to play">
        <li>
          <span>The captain plays on your team's phone.</span>
        </li>
        <li>
          <span>Tap a guess from the list.</span>
        </li>
        <li>
          <span>
            Tap <strong>Lock it in</strong>. Nothing counts until you do!
          </span>
        </li>
        <li>
          <span>
            Right: it fills its spot on your list. Wrong: you lose a <span className="tens-life">♥</span> ({lives} each).
          </span>
        </li>
        <li>
          <span>
            First team to find all {size} wins {value}.
          </span>
        </li>
      </ol>

      <figure className="tens-howto__phone" aria-label="Example phone">
        <p className="tens-howto__status">
          <span aria-hidden="true">
            {Array.from({ length: lives }, (_, i) => (
              <span key={i} className="tens-life">
                ♥
              </span>
            ))}
          </span>
          <strong>0/{size} found</strong>
        </p>
        <p className="tens-howto__label">Tap your guess</p>
        <ul className="tens-howto__grid" aria-label="Example picks">
          {[example, ...others].map((word) => (
            <li key={word} className={word === example ? 'tens-howto__chip tens-howto__chip--picked' : 'tens-howto__chip'}>
              {word}
            </li>
          ))}
        </ul>
        <p className="tens-howto__lock">Lock in {example}</p>
        <figcaption className="tens-howto__tap">
          <span aria-hidden="true">👆</span> Tap to send it!
        </figcaption>
      </figure>
    </div>
  )
}

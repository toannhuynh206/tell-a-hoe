import type { BarsQuestion } from '../../game/types'

/** The rules slide, shown before the first spin. */
export function BarsIntro({ question }: { question: BarsQuestion }) {
  const rounds = question.levels.length
  return (
    <>
      <h2 id="bars-heading" className="bars__title">
        {question.title}
      </h2>
      <p className="bars__tagline">Finish the lyrics. Win the points.</p>
      <ol className="bars__steps" aria-label="How to play">
        <li>Each team sends one singer up.</li>
        <li>Spin the wheel to get your song.</li>
        <li>We play it, then hit pause. You sing what comes next.</li>
        <li>Get it right to score. Miss and you're still in for the next round.</li>
        {question.bonus && <li>After {rounds} rounds, the leader can go double or nothing.</li>}
      </ol>
      <ul className="bars__levels" aria-label="Levels">
        {question.levels.map((l, i) => (
          <li key={i} className="bars__level">
            <span className="bars__level-name">{l.name ?? `Round ${i + 1}`}</span>
            <strong className="bars__level-points">{l.points}</strong>
          </li>
        ))}
        {question.bonus && (
          <li className="bars__level bars__level--bonus">
            <span className="bars__level-name">Bonus</span>
            <strong className="bars__level-points">×2</strong>
          </li>
        )}
      </ul>
      {question.bonus && <p className="bars__max">Bonus categories: {question.bonus.categories.map((c) => c.name).join(' · ')}</p>}
    </>
  )
}

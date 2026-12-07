import { useState, type CSSProperties } from 'react'
import type { Board as BoardData, Team } from '../game/types'
import { Tile } from './Tile'
import './Board.css'

interface Props {
  readonly board: BoardData
  readonly teams: readonly Team[]
  readonly usedQuestionIds: readonly string[]
  readonly winners: Readonly<Record<string, readonly string[]>>
  readonly onOpen: (questionId: string) => void
}

export function Board({ board, teams, usedQuestionIds, winners, onOpen }: Props) {
  const columns = board.categories.length
  // Presents already open when the board appears (e.g. after a refresh) stay still; only ones
  // opened while the board is on screen play the unwrap.
  const [openedBefore] = useState(() => new Set(usedQuestionIds))

  const rows = Math.max(...board.categories.map((c) => c.questions.length))

  return (
    <section className="board" aria-label="Game board" style={{ '--cols': columns, '--rows': rows } as CSSProperties}>
      {board.categories.map((category, col) => (
        <div key={category.id} className="board__column" role="group" aria-labelledby={`cat-${category.id}`}>
          <header className="board__category">
            <h2 id={`cat-${category.id}`}>{category.title}</h2>
            <p>{category.blurb}</p>
          </header>
          {category.questions.map((question, row) => {
            const won = (winners[question.id] ?? []).flatMap((teamId) => {
              const index = teams.findIndex((t) => t.id === teamId)
              return index >= 0 ? [{ name: teams[index].name, index }] : []
            })
            return (
              <Tile
                key={question.id}
                category={category.title}
                value={question.value}
                used={usedQuestionIds.includes(question.id)}
                unwrap={!openedBefore.has(question.id)}
                winners={won}
                delayIndex={row * columns + col}
                onOpen={() => onOpen(question.id)}
              />
            )
          })}
        </div>
      ))}
    </section>
  )
}

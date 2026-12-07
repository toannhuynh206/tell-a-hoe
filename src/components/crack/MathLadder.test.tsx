import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LadderStatus } from '../../game/crack'
import type { Team } from '../../game/types'
import { MathLadder } from './MathLadder'

const sounds = vi.hoisted(() => ({ playClimb: vi.fn(), playSlip: vi.fn(), playTick: vi.fn(), playTimeUp: vi.fn() }))
vi.mock('../../audio/sounds', () => sounds)

const teams: Team[] = [
  { id: 'grinch', name: 'Team Grinch', score: 0 },
  { id: 'eggnog', name: 'Team Eggnog', score: 0 },
]
const order = ['grinch', 'eggnog']

const ladder = (over: Partial<LadderStatus> = {}): LadderStatus => ({
  position: 3,
  state: 'climbing',
  seconds: 60,
  points: 300,
  startedAt: Date.now(),
  heights: { grinch: 0, eggnog: 0 },
  steps: { grinch: 0, eggnog: 0 },
  stuck: [],
  ...over,
})

const show = (status: LadderStatus) => <MathLadder ladder={status} teams={teams} order={order} onTimeUp={() => undefined} />
const ladderOf = (name: string) => screen.getByRole('listitem', { name: new RegExp(`^${name}:`) })

beforeEach(() => vi.clearAllMocks())

describe('MathLadder reactions', () => {
  it('pops a +1 and plays the climb when a team goes up a rung', () => {
    const { rerender } = render(show(ladder()))
    rerender(show(ladder({ heights: { grinch: 1, eggnog: 0 }, steps: { grinch: 1, eggnog: 0 } })))
    expect(within(ladderOf('Team Grinch')).getByText('+1')).toBeInTheDocument()
    expect(within(ladderOf('Team Eggnog')).queryByText('+1')).not.toBeInTheDocument()
    expect(sounds.playClimb).toHaveBeenCalledWith(1)
  })

  it('pops a −1 and plays the slip when a team misses', () => {
    const { rerender } = render(show(ladder({ heights: { grinch: 3, eggnog: 0 } })))
    rerender(show(ladder({ heights: { grinch: 2, eggnog: 0 }, stuck: ['grinch'] })))
    expect(within(ladderOf('Team Grinch')).getByText('−1')).toBeInTheDocument()
    expect(sounds.playSlip).toHaveBeenCalledTimes(1)
  })

  it('still reacts to a miss on the ground (no rung to lose, but now stuck)', () => {
    const { rerender } = render(show(ladder()))
    rerender(show(ladder({ stuck: ['eggnog'] })))
    expect(sounds.playSlip).toHaveBeenCalledTimes(1)
    expect(within(ladderOf('Team Eggnog')).getByText('Oops!')).toBeInTheDocument()
  })

  it('keeps exactly one climber per ladder through several climbs', () => {
    const { rerender, container } = render(show(ladder()))
    for (const h of [1, 2, 3]) rerender(show(ladder({ heights: { grinch: h, eggnog: 0 } })))
    expect(container.querySelectorAll('.ladder__climber-head')).toHaveLength(2)
    expect(container.querySelectorAll('.ladder__reaction')).toHaveLength(1)
  })

  it('stays quiet when nothing changed', () => {
    const { rerender } = render(show(ladder({ heights: { grinch: 2, eggnog: 1 } })))
    rerender(show(ladder({ heights: { grinch: 2, eggnog: 1 } })))
    expect(sounds.playClimb).not.toHaveBeenCalled()
    expect(sounds.playSlip).not.toHaveBeenCalled()
  })
})

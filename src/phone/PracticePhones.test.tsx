import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PracticePhones } from './PracticePhones'

describe('PracticePhones', () => {
  it('shows one phone per team, each joined to its own team with its own identity', () => {
    render(<PracticePhones />)
    const phones = [1, 2, 3].map((n) => screen.getByTitle(`Team ${n} phone`))
    expect(phones.map((p) => p.getAttribute('src'))).toEqual([
      '/play?player=1&team=team-1',
      '/play?player=2&team=team-2',
      '/play?player=3&team=team-3',
    ])
  })
})

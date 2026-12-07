import type { CSSProperties } from 'react'

/** Team colors in team order: green, gold, and a bright red that stays distinct from the cranberry gift tiles. */
export const TEAM_COLORS = ['#4CC38A', '#F2C14E', '#FF5C6C'] as const

export const teamColor = (index: number): string => TEAM_COLORS[index % TEAM_COLORS.length]

/** Exposes the team color to CSS as `var(--team)`. */
export const teamStyle = (index: number): CSSProperties => ({ '--team': teamColor(index) }) as CSSProperties

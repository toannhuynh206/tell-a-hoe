import type { GameSettings } from './types.ts'

export const TEAM_COUNT = 3
export const MAX_TEAM_NAME_LENGTH = 24
export const DEFAULT_TEAM_NAMES = ['Team Grinch', 'Team Eggnog', 'Team Mistletoe'] as const

/** Names each team used to have by default; a saved game still on one gets the current default. */
export const RETIRED_TEAM_NAMES: readonly (readonly string[])[] = [['Team Tinsel', 'Team Gingerbread'], [], []]

/** Step used by the host's manual score correction buttons. */
export const MANUAL_ADJUST_STEP = 100

export const DEFAULT_SETTINGS: GameSettings = {
  wrongAnswersLosePoints: false,
  soundOn: true,
  timerSeconds: 30,
  autoStartTimer: true,
}

export const TIMER_CHOICES = [15, 30, 45, 60] as const

export const STORAGE_KEY = 'tell-a-hoe:game:v1'

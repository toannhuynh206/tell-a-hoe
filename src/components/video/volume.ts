/** Video volume, 0 to 100, nudged up and down from the host remote. */
export const VOLUME_STEP = 10
export const DEFAULT_VOLUME = 80

export const clampVolume = (volume: number): number => Math.min(100, Math.max(0, Math.round(volume)))

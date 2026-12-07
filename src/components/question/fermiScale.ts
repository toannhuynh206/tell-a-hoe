/** A log-scale number line for showing Fermi guesses against the real answer. */

const UNITS: readonly [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
]

/** Room either side of the outermost values, as a multiple. */
const PADDING = 2.5
const MAX_TICKS = 7

const trim = (n: number) => String(Number(n.toPrecision(3)))

/** 1200 -> "1.2K", 25,000,000 -> "25M". */
export function formatShort(value: number): string {
  const unit = UNITS.find(([size]) => Math.abs(value) >= size)
  return unit ? `${trim(value / unit[0])}${unit[1]}` : trim(value)
}

export interface Tick {
  readonly label: string
  /** 0–1 along the line. */
  readonly at: number
}

export interface FermiScale {
  readonly at: (value: number) => number
  readonly ticks: readonly Tick[]
}

export function fermiScale(values: readonly number[]): FermiScale {
  const positive = values.filter((v) => v > 0)
  const min = Math.min(...positive)
  const max = Math.max(...positive)
  const lo = Math.log10(min / (min === max ? 10 : PADDING))
  const hi = Math.log10(max * (min === max ? 10 : PADDING))
  const at = (value: number) => Math.min(1, Math.max(0, (Math.log10(Math.max(value, 1e-12)) - lo) / (hi - lo)))

  const powers = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i)
  const stride = Math.ceil(powers.length / MAX_TICKS)
  const ticks = powers
    .filter((_, i) => i % stride === 0)
    .map((p) => ({ label: formatShort(10 ** p), at: at(10 ** p) }))

  return { at, ticks }
}

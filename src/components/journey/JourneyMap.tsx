import { useEffect, useState, type CSSProperties } from 'react'
import type { Topology } from 'topojson-specification'
import type { JourneyStop } from '../../game/types'
import { HOP_SECONDS, layoutJourney, worldCountries, type CountryFeature } from './journeyLayout'
import './journey.css'

const WIDTH = 1000
const HEIGHT = 640

/** The world map is big, so it loads only when a journey is about to play (then stays cached). */
let countriesCache: Promise<CountryFeature[]> | null = null
const loadCountries = () => {
  countriesCache ??= import('world-atlas/countries-50m.json').then((m) => worldCountries(m.default as unknown as Topology))
  return countriesCache
}

interface Props {
  readonly stops: readonly JourneyStop[]
}

/**
 * A map of Europe where a little traveler drives the route stop by stop: each country lights up
 * as it's reached, with its number and name pinned on.
 */
/** Where each stop's name sits around its pin. */
const LABEL_AT = {
  above: { y: -24 },
  below: { y: 44 },
  left: { x: -24, dy: 9 },
  right: { x: 24, dy: 9 },
} as const

export function JourneyMap({ stops }: Props) {
  const [countries, setCountries] = useState<CountryFeature[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    loadCountries()
      .then((list) => live && setCountries(list))
      .catch((error: unknown) => {
        console.error('Could not load the map', error)
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [])

  if (failed) return <p className="journey__fallback">{stops.map((s) => s.country).join(' → ')}</p>
  if (!countries) return <div className="journey journey--loading" aria-label="Loading the map" />

  const layout = layoutJourney(countries, stops, WIDTH, HEIGHT)
  const trip = HOP_SECONDS * (stops.length - 1)
  const at = (i: number) => ({ '--at': `${layout.arrivals[i] * trip}s` }) as CSSProperties

  return (
    <svg className="journey" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Route: ${stops.map((s) => s.country).join(', ')}`}>
      <rect width={WIDTH} height={HEIGHT} className="journey__sea" />
      {layout.countries.map((c) => (
        <path
          key={c.name}
          d={c.d}
          className={c.stop === null ? 'journey__country' : 'journey__country journey__country--stop'}
          style={c.stop === null ? undefined : at(c.stop)}
        />
      ))}
      {layout.legs.map((d, i) => (
        <path key={d} d={d} pathLength={1} className="journey__leg" style={{ '--from': `${layout.arrivals[i] * trip}s`, '--hop': `${(layout.arrivals[i + 1] - layout.arrivals[i]) * trip}s` } as CSSProperties} />
      ))}
      {layout.stops.map((s, i) => (
        <g key={s.country} transform={`translate(${s.x} ${s.y})`}>
          <g className="journey__stop" style={at(i)}>
            <circle r="15" />
            <text className="journey__number" dy="6">
              {i + 1}
            </text>
            <text className={`journey__name journey__name--${s.label}`} {...LABEL_AT[s.label]}>
              {s.country}
            </text>
          </g>
        </g>
      ))}
      <g className="journey__traveler">
        <circle r="13" />
        <text dy="7">🚗</text>
        <animateMotion dur={`${trip}s`} path={layout.route} fill="freeze" calcMode="paced" />
      </g>
    </svg>
  )
}

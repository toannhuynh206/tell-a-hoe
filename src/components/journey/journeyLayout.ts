import { geoConicConformal, geoPath } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { JourneyStop } from '../../game/types'
import { labelSides, type LabelSide } from './labelSide'

/** How long the traveler takes per hop. */
export const HOP_SECONDS = 1.5

export type CountryFeature = Feature<Geometry, { name: string }>

/** The map's frame: from Portugal and Ireland in the west to Belarus and Ukraine in the east. */
const EUROPE_FRAME: readonly (readonly [number, number])[] = [
  [-11, 36],
  [34, 36],
  [34, 59],
  [-11, 59],
]

/** Every country on the world map, from a world-atlas topology. */
export function worldCountries(topology: Topology): CountryFeature[] {
  const layer = topology.objects.countries as GeometryCollection<{ name: string }>
  return feature(topology, layer).features as CountryFeature[]
}

export interface JourneyLayout {
  /** Each country's outline, and its place in the route (null when the route doesn't stop there). */
  readonly countries: readonly { readonly name: string; readonly d: string; readonly stop: number | null }[]
  readonly stops: readonly { readonly country: string; readonly x: number; readonly y: number; readonly label: LabelSide }[]
  /** One gently curved line per hop between stops. */
  readonly legs: readonly string[]
  /** The whole trip as one path, for the traveler to follow. */
  readonly route: string
  /** When the traveler reaches each stop, as a fraction of the whole trip. */
  readonly arrivals: readonly number[]
}

const round = (n: number) => Math.round(n * 10) / 10

/** A curve that bows a little to one side, like a flight path. */
function leg(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const mx = (from.x + to.x) / 2
  const my = (from.y + to.y) / 2
  const bow = 0.08
  const cx = mx - (to.y - from.y) * bow
  const cy = my + (to.x - from.x) * bow * -1
  return `M${round(from.x)},${round(from.y)}Q${round(cx)},${round(cy)} ${round(to.x)},${round(to.y)}`
}

/** Lays the route out on a map of Europe `width` × `height`, north up. */
export function layoutJourney(
  countries: readonly CountryFeature[],
  stops: readonly JourneyStop[],
  width: number,
  height: number,
): JourneyLayout {
  const frame: Feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: EUROPE_FRAME.map((p) => [...p]) } }
  const projection = geoConicConformal().rotate([-12, 0]).parallels([40, 58]).fitExtent(
    [
      [width * 0.04, height * 0.06],
      [width * 0.96, height * 0.94],
    ],
    frame,
  )
  const path = geoPath(projection)
  const stopIndex = new Map(stops.map((s, i) => [s.country, i]))

  // Only what's in view, so faraway countries don't clutter the page.
  const inView = (c: CountryFeature) => {
    const [[x0, y0], [x1, y1]] = path.bounds(c)
    return x1 > 0 && x0 < width && y1 > 0 && y0 < height
  }
  const drawn = countries.filter(inView).flatMap((c) => {
    const d = path(c)
    return d ? [{ name: c.properties.name, d, stop: stopIndex.get(c.properties.name) ?? null }] : []
  })
  const pinned = stops.map((s) => {
    const [x, y] = projection([s.at[0], s.at[1]]) ?? [0, 0]
    return { country: s.country, x: round(x), y: round(y) }
  })
  const sides = labelSides(pinned)
  const labelled = pinned.map((p, i) => ({ ...p, label: sides[i] }))
  const legs = pinned.slice(1).map((to, i) => leg(pinned[i], to))
  // How far along the whole trip (0 to 1) each stop is reached, so the highlights keep pace with the traveler.
  const hops = pinned.slice(1).map((to, i) => Math.hypot(to.x - pinned[i].x, to.y - pinned[i].y))
  const total = hops.reduce((a, b) => a + b, 0) || 1
  const arrivals = pinned.map((_, i) => hops.slice(0, i).reduce((a, b) => a + b, 0) / total)
  const route = legs.map((d, i) => (i === 0 ? d : d.replace(/^M[^Q]+/, ''))).join(' ')
  return { countries: drawn, stops: labelled, legs, route, arrivals }
}

import { describe, expect, it } from 'vitest'
import world from 'world-atlas/countries-50m.json'
import type { Topology } from 'topojson-specification'
import { layoutJourney, worldCountries } from './journeyLayout'

const STOPS = [
  { country: 'Spain', at: [-3.7, 40.4] as const },
  { country: 'France', at: [2.35, 48.86] as const },
  { country: 'Belarus', at: [27.56, 53.9] as const },
]

describe('layoutJourney', () => {
  const countries = worldCountries(world as unknown as Topology)
  const layout = layoutJourney(countries, STOPS, 800, 600)

  it('draws the countries of Europe, marking each stop with its place in the route', () => {
    expect(countries.length).toBeGreaterThan(200)
    const marked = layout.countries.filter((c) => c.stop !== null).map((c) => [c.name, c.stop])
    expect(marked).toEqual(expect.arrayContaining([['Spain', 0], ['France', 1], ['Belarus', 2]]))
    expect(marked).toHaveLength(3)
    expect(layout.countries.every((c) => c.d.startsWith('M'))).toBe(true)
  })

  it('pins every stop inside the frame, west to east for this route', () => {
    expect(layout.stops.map((s) => s.country)).toEqual(['Spain', 'France', 'Belarus'])
    for (const s of layout.stops) {
      expect(s.x).toBeGreaterThan(0)
      expect(s.x).toBeLessThan(800)
      expect(s.y).toBeGreaterThan(0)
      expect(s.y).toBeLessThan(600)
    }
    expect(layout.stops[0].x).toBeLessThan(layout.stops[2].x)
    // North is up: Spain sits below Belarus.
    expect(layout.stops[0].y).toBeGreaterThan(layout.stops[2].y)
  })

  it('gives every stop a label side clear of its lines', () => {
    expect(layout.stops.map((s) => s.label)).toEqual(['below', 'above', 'right'])
  })

  it('joins the stops with one leg per hop', () => {
    expect(layout.legs).toHaveLength(2)
    expect(layout.legs[0]).toMatch(/^M[\d.]+,[\d.]+Q/)
    expect(layout.route.match(/M/g)).toHaveLength(1)
    expect(layout.route.match(/Q/g)).toHaveLength(2)
  })

  it('times each arrival by distance, from 0 at the start to 1 at the end', () => {
    expect(layout.arrivals[0]).toBe(0)
    expect(layout.arrivals[2]).toBe(1)
    expect(layout.arrivals[1]).toBeGreaterThan(0.2)
    expect(layout.arrivals[1]).toBeLessThan(0.6)
  })

  it('leaves out countries far from Europe', () => {
    const names = layout.countries.map((c) => c.name)
    expect(names).toContain('Germany')
    expect(names).not.toContain('Australia')
  })
})

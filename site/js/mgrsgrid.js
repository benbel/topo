import { zoneOf, toUtmInZone, fromUtm } from "./mgrs.js"

const spacingFor = (zoom) => {
  if (zoom >= 15) {
    return 100
    }
  if (zoom >= 11) {
    return 1000
    }
  if (zoom >= 8) {
    return 10000
    }
  return 100000
  }

const labelDigits = {
  100: 3,
  1000: 2,
  10000: 1,
  100000: 0,
  }

const multiples = (low, high, step) => {
  const values = []
  for (let value = Math.ceil(low / step) * step; value <= high; value += step) {
    values.push(value)
    }
  return values
  }

export const labelOf = (value, spacing) => {
  const digits = labelDigits[spacing]
  return digits === 0 ? "" : String(Math.floor((value % 100000) / spacing)).padStart(digits, "0")
  }

export const gridLines = (bounds, zoom) => {
  const spacing = spacingFor(zoom)
  const center = { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 }
  const zone = zoneOf(center)
  const corners = [
    { lat: bounds.south, lng: bounds.west },
    { lat: bounds.south, lng: bounds.east },
    { lat: bounds.north, lng: bounds.west },
    { lat: bounds.north, lng: bounds.east },
    ].map((latLng) => toUtmInZone(latLng, zone))
  const south = center.lat < 0
  const east = { low: Math.min(...corners.map((c) => c.easting)), high: Math.max(...corners.map((c) => c.easting)) }
  const north = { low: Math.min(...corners.map((c) => c.northing)), high: Math.max(...corners.map((c) => c.northing)) }
  const along = (low, high) => Array.from({ length: 21 }, (_, k) => low + (high - low) * k / 20)
  const eastings = multiples(east.low, east.high, spacing)
  const northings = multiples(north.low, north.high, spacing)
  if (eastings.length > 80 || northings.length > 80) {
    return { spacing, verticals: [], horizontals: [] }
    }
  const verticals = eastings.map((easting) => ({
    label: labelOf(easting, spacing),
    points: along(north.low, north.high).map((northing) => fromUtm({ zone, south, easting, northing })),
    }))
  const horizontals = northings.map((northing) => ({
    label: labelOf(northing, spacing),
    points: along(east.low, east.high).map((easting) => fromUtm({ zone, south, easting, northing })),
    }))
  return { spacing, verticals, horizontals }
  }

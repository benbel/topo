const a = 6378137
const f = 1 / 298.257223563
const e2 = f * (2 - f)
const ep2 = e2 / (1 - e2)
const k0 = 0.9996
const bands = "CDEFGHJKLMNPQRSTUVWX"
const columnSets = ["STUVWXYZ", "ABCDEFGH", "JKLMNPQR"]
const rowLetters = "ABCDEFGHJKLMNPQRSTUV"
const pattern = /^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d*)$/

const radians = (degrees) => degrees * Math.PI / 180
const degrees = (radians) => radians * 180 / Math.PI

const svalbardZone = (lng) => {
  if (lng < 9) {
    return 31
    }
  if (lng < 21) {
    return 33
    }
  if (lng < 33) {
    return 35
    }
  return 37
  }

export const zoneOf = (latLng) => {
  if (latLng.lat >= 56 && latLng.lat < 64 && latLng.lng >= 3 && latLng.lng < 12) {
    return 32
    }
  if (latLng.lat >= 72 && latLng.lng >= 0 && latLng.lng < 42) {
    return svalbardZone(latLng.lng)
    }
  return Math.min(60, Math.floor((latLng.lng + 180) / 6) + 1)
  }

const centralMeridian = (zone) => (zone - 1) * 6 - 180 + 3

const meridianArc = (phi) => a * (
  (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
  - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
  + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
  - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi)
  )

export const toUtmInZone = (latLng, zone) => {
  const phi = radians(latLng.lat)
  const n = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2)
  const t = Math.tan(phi) ** 2
  const c = ep2 * Math.cos(phi) ** 2
  const A = Math.cos(phi) * radians(latLng.lng - centralMeridian(zone))
  const easting = 500000 + k0 * n * (
    A
    + (1 - t + c) * A ** 3 / 6
    + (5 - 18 * t + t ** 2 + 72 * c - 58 * ep2) * A ** 5 / 120
    )
  const northing = k0 * (
    meridianArc(phi)
    + n * Math.tan(phi) * (
      A ** 2 / 2
      + (5 - t + 9 * c + 4 * c ** 2) * A ** 4 / 24
      + (61 - 58 * t + t ** 2 + 600 * c - 330 * ep2) * A ** 6 / 720
      )
    )
  const south = latLng.lat < 0
  return {
    zone,
    south,
    easting,
    northing: south ? northing + 10000000 : northing,
    }
  }

export const toUtm = (latLng) => toUtmInZone(latLng, zoneOf(latLng))

export const fromUtm = (utm) => {
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))
  const arc = (utm.south ? utm.northing - 10000000 : utm.northing) / k0
  const mu = arc / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
  const phi1 = (
    mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
    + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu)
    )
  const n1 = a / Math.sqrt(1 - e2 * Math.sin(phi1) ** 2)
  const t1 = Math.tan(phi1) ** 2
  const c1 = ep2 * Math.cos(phi1) ** 2
  const r1 = a * (1 - e2) / (1 - e2 * Math.sin(phi1) ** 2) ** 1.5
  const d = (utm.easting - 500000) / (n1 * k0)
  const phi = phi1 - (n1 * Math.tan(phi1) / r1) * (
    d ** 2 / 2
    - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24
    + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720
    )
  const lambda = (
    d
    - (1 + 2 * t1 + c1) * d ** 3 / 6
    + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120
    ) / Math.cos(phi1)
  return {
    lat: degrees(phi),
    lng: centralMeridian(utm.zone) + degrees(lambda),
    }
  }

const bandOf = (lat) => bands[Math.min(19, Math.floor((lat + 80) / 8))]

const rowShift = (zone) => (zone % 2 === 0 ? 5 : 0)

const digitsOf = (value, precision) => (
  String(Math.floor((value % 100000) / 10 ** (5 - precision)))
  .padStart(precision, "0")
  )

export const toMgrs = (latLng, precision = 5) => {
  if (latLng.lat < -80 || latLng.lat >= 84) {
    return ""
    }
  const utm = toUtm(latLng)
  const column = columnSets[utm.zone % 3][Math.floor(utm.easting / 100000) - 1]
  const row = rowLetters[(Math.floor(utm.northing / 100000) + rowShift(utm.zone)) % 20]
  return [
    String(utm.zone) + bandOf(latLng.lat),
    column + row,
    digitsOf(utm.easting, precision),
    digitsOf(utm.northing, precision),
    ].join(" ")
  }

export const fromMgrs = (text) => {
  const match = pattern.exec(text.toUpperCase().replace(/\s+/g, ""))
  if (match === null || match[5].length % 2 !== 0 || match[5].length > 10) {
    return null
    }
  const zone = Number(match[1])
  const band = match[2]
  const columnIndex = columnSets[zone % 3].indexOf(match[3])
  const rowIndex = rowLetters.indexOf(match[4])
  if (zone < 1 || zone > 60 || columnIndex < 0) {
    return null
    }
  const precision = match[5].length / 2
  const unit = 10 ** (5 - precision)
  const easting = (columnIndex + 1) * 100000 + (Number(match[5].slice(0, precision)) + 0.5) * unit
  const partial = ((rowIndex - rowShift(zone) + 20) % 20) * 100000 + (Number(match[5].slice(precision)) + 0.5) * unit
  const south = band < "N"
  const bandSouth = -80 + bands.indexOf(band) * 8
  const lowest = toUtmInZone({ lat: bandSouth, lng: centralMeridian(zone) }, zone).northing - 100000
  const cycles = Math.max(0, Math.ceil((lowest - partial) / 2000000))
  return fromUtm({ zone, south, easting, northing: partial + cycles * 2000000 })
  }

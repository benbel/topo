const a = 6378137
const f = 1 / 298.257222101
const e = Math.sqrt(f * (2 - f))
const lng0 = 3 * Math.PI / 180
const x0 = 700000
const y0 = 6600000

const radians = (degrees) => degrees * Math.PI / 180

const mFactor = (phi) => Math.cos(phi) / Math.sqrt(1 - (e * Math.sin(phi)) ** 2)

const tFactor = (phi) => (
  Math.tan(Math.PI / 4 - phi / 2)
  / ((1 - e * Math.sin(phi)) / (1 + e * Math.sin(phi))) ** (e / 2)
  )

const phi1 = radians(49)
const phi2 = radians(44)
const phi0 = radians(46.5)
const n = (Math.log(mFactor(phi1)) - Math.log(mFactor(phi2))) / (Math.log(tFactor(phi1)) - Math.log(tFactor(phi2)))
const big = a * mFactor(phi1) / (n * tFactor(phi1) ** n)
const rho0 = big * tFactor(phi0) ** n

export const toLambert = (latLng) => {
  const rho = big * tFactor(radians(latLng.lat)) ** n
  const theta = n * (radians(latLng.lng) - lng0)
  return {
    x: x0 + rho * Math.sin(theta),
    y: y0 + rho0 - rho * Math.cos(theta),
    }
  }

const latitudeFrom = (t) => {
  let phi = Math.PI / 2 - 2 * Math.atan(t)
  for (let k = 0; k < 8; k += 1) {
    phi = Math.PI / 2 - 2 * Math.atan(t * ((1 - e * Math.sin(phi)) / (1 + e * Math.sin(phi))) ** (e / 2))
    }
  return phi
  }

export const fromLambert = (point) => {
  const dx = point.x - x0
  const dy = rho0 - (point.y - y0)
  const rho = Math.hypot(dx, dy)
  const theta = Math.atan2(dx, dy)
  return {
    lat: latitudeFrom((rho / big) ** (1 / n)) * 180 / Math.PI,
    lng: (theta / n + lng0) * 180 / Math.PI,
    }
  }

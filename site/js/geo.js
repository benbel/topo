const earthRadius = 6378137

export const toMercator = (latLng) => ({
  x: earthRadius * latLng.lng * Math.PI / 180,
  y: earthRadius * Math.log(Math.tan(Math.PI / 4 + latLng.lat * Math.PI / 360)),
  })

export const fromMercator = (point) => ({
  lat: (2 * Math.atan(Math.exp(point.y / earthRadius)) - Math.PI / 2) * 180 / Math.PI,
  lng: point.x / earthRadius * 180 / Math.PI,
  })

const edges = (polygon) => (
  polygon
  .map((point, index) => [point, polygon[(index + 1) % polygon.length]])
  )

const crossings = (polygon, y) => (
  edges(polygon)
  .filter(([a, b]) => (a.y > y) !== (b.y > y))
  .map(([a, b]) => a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y))
  .sort((p, q) => p - q)
  )

export const insidePolygon = (point, polygon) => (
  crossings(polygon, point.y)
  .filter((x) => x > point.x)
  .length % 2 === 1
  )

export const polygonArea = (polygon) => {
  const twice = (
    edges(polygon)
    .map(([a, b]) => a.x * b.y - b.x * a.y)
    .reduce((sum, value) => sum + value, 0)
    )
  return Math.abs(twice) / 2
  }

export const boundsOf = (points) => ({
  xmin: Math.min(...points.map((point) => point.x)),
  ymin: Math.min(...points.map((point) => point.y)),
  xmax: Math.max(...points.map((point) => point.x)),
  ymax: Math.max(...points.map((point) => point.y)),
  })

export const expand = (bounds, margin) => ({
  xmin: bounds.xmin - margin,
  ymin: bounds.ymin - margin,
  xmax: bounds.xmax + margin,
  ymax: bounds.ymax + margin,
  })

export const makeGrid = (bounds, cell) => {
  const xmin = Math.floor(bounds.xmin / cell) * cell
  const ymax = Math.ceil(bounds.ymax / cell) * cell
  const width = Math.ceil((bounds.xmax - xmin) / cell)
  const height = Math.ceil((ymax - bounds.ymin) / cell)
  return {
    xmin,
    ymax,
    xmax: xmin + width * cell,
    ymin: ymax - height * cell,
    cell,
    width,
    height,
    }
  }

export const cellOf = (grid, point) => ({
  col: Math.floor((point.x - grid.xmin) / grid.cell),
  row: Math.floor((grid.ymax - point.y) / grid.cell),
  })

export const insideGrid = (grid, cell) => (
  cell.col >= 0
  && cell.row >= 0
  && cell.col < grid.width
  && cell.row < grid.height
  )

export const polygonMask = (grid, polygon) => {
  const mask = new Uint8Array(grid.width * grid.height)
  for (let row = 0; row < grid.height; row += 1) {
    const xs = crossings(polygon, grid.ymax - (row + 0.5) * grid.cell)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const first = Math.max(0, Math.ceil((xs[k] - grid.xmin) / grid.cell - 0.5))
      const last = Math.min(grid.width - 1, Math.floor((xs[k + 1] - grid.xmin) / grid.cell - 0.5))
      for (let col = first; col <= last; col += 1) {
        mask[row * grid.width + col] = 1
        }
      }
    }
  return mask
  }

export const rectOf = (grid, bounds) => {
  const low = cellOf(grid, { x: bounds.xmin, y: bounds.ymin })
  const high = cellOf(grid, { x: bounds.xmax, y: bounds.ymax })
  return {
    c0: Math.max(0, low.col),
    r0: Math.max(0, high.row),
    c1: Math.min(grid.width - 1, high.col),
    r1: Math.min(grid.height - 1, low.row),
    }
  }

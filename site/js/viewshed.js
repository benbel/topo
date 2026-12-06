const refraction = 0.13
const earthRadius = 6371000
export const curvature = (1 - refraction) / (2 * earthRadius)

const range = (first, last) => Array.from(
  { length: Math.max(0, last - first + 1) },
  (_, k) => first + k,
  )

export const perimeter = (rect) => [
  ...range(rect.c0, rect.c1).map((col) => ({ col, row: rect.r0 })),
  ...range(rect.c0, rect.c1).map((col) => ({ col, row: rect.r1 })),
  ...range(rect.r0 + 1, rect.r1 - 1).map((row) => ({ col: rect.c0, row })),
  ...range(rect.r0 + 1, rect.r1 - 1).map((row) => ({ col: rect.c1, row })),
  ]

export const sample = (values, width, height, col, row) => {
  const c0 = Math.floor(col)
  const r0 = Math.floor(row)
  const c1 = Math.min(c0 + 1, width - 1)
  const r1 = Math.min(r0 + 1, height - 1)
  const fc = col - c0
  const fr = row - r0
  return (
    (1 - fc) * (1 - fr) * values[r0 * width + c0]
    + fc * (1 - fr) * values[r0 * width + c1]
    + (1 - fc) * fr * values[r1 * width + c0]
    + fc * fr * values[r1 * width + c1]
    )
  }

export const walk = (scene, origin, end, mark) => {
  const dc = end.col - origin.col
  const dr = end.row - origin.row
  const steps = Math.max(Math.abs(dc), Math.abs(dr))
  let horizon = -Infinity
  for (let t = 1; t <= steps; t += 1) {
    const col = origin.col + dc * t / steps
    const row = origin.row + dr * t / steps
    const distance = scene.cell * t / steps * Math.hypot(dc, dr)
    if (distance > scene.radius) {
      return
      }
    const drop = distance * distance * curvature
    const target = sample(scene.targetBase, scene.width, scene.height, col, row) + scene.targetOffset
    if ((target - drop - origin.z) / distance >= horizon) {
      mark(Math.round(row) * scene.width + Math.round(col))
      }
    const obstacle = sample(scene.top, scene.width, scene.height, col, row)
    horizon = Math.max(horizon, (obstacle - drop - origin.z) / distance)
    }
  }

export const sweep = (scene, origin, rect, mark) => (
  perimeter(rect)
  .forEach((end) => walk(scene, origin, end, mark))
  )

export const squareAround = (scene, origin) => {
  const reach = Math.ceil(scene.radius / scene.cell)
  return {
    c0: Math.max(0, origin.col - reach),
    r0: Math.max(0, origin.row - reach),
    c1: Math.min(scene.width - 1, origin.col + reach),
    r1: Math.min(scene.height - 1, origin.row + reach),
    }
  }

export const enclose = (rect, origin) => ({
  c0: Math.min(rect.c0, origin.col),
  r0: Math.min(rect.r0, origin.row),
  c1: Math.max(rect.c1, origin.col),
  r1: Math.max(rect.r1, origin.row),
  })

export const viewshed = (scene, origin) => {
  const visible = new Uint8Array(scene.width * scene.height)
  visible[origin.row * scene.width + origin.col] = 1
  sweep(scene, origin, squareAround(scene, origin), (index) => {
    visible[index] = 1
    })
  return visible
  }

export const countVisible = (scene, origin, mask, rect, stamp, id, weight) => {
  const start = origin.row * scene.width + origin.col
  const total = { count: mask[start], score: mask[start] * weight(0) }
  stamp[start] = id
  sweep(scene, origin, enclose(rect, origin), (index) => {
    if (mask[index] === 1 && stamp[index] !== id) {
      const col = index % scene.width
      const row = Math.floor(index / scene.width)
      stamp[index] = id
      total.count += 1
      total.score += weight(scene.cell * Math.hypot(col - origin.col, row - origin.row))
      }
    })
  return total
  }

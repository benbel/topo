import { sample, curvature } from "./viewshed.js"

export const profileAlong = (grid, elevation, a, b, heights) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const steps = Math.max(2, Math.ceil(2 * length / grid.cell))
  const at = (values, point) => sample(
    values,
    grid.width,
    grid.height,
    (point.x - grid.xmin) / grid.cell - 0.5,
    (grid.ymax - point.y) / grid.cell - 0.5,
    )
  const points = Array.from({ length: steps + 1 }, (_, k) => ({
    x: a.x + (b.x - a.x) * k / steps,
    y: a.y + (b.y - a.y) * k / steps,
    distance: length * k / steps,
    }))
  const eye = at(elevation.ground, a) + heights.observer
  const samples = points.map((point) => ({
    ...point,
    ground: at(elevation.ground, point),
    top: at(elevation.top, point),
    drop: point.distance * point.distance * curvature,
    }))
  const target = samples[steps].top + heights.target - samples[steps].drop
  const withSight = samples.map((point) => ({
    ...point,
    sight: eye + (target - eye) * point.distance / length + point.drop,
    }))
  let horizon = -Infinity
  const marked = withSight.map((point, k) => {
    if (k === 0) {
      return { ...point, visible: true }
      }
    const slope = (point.top - point.drop - eye) / point.distance
    const seen = slope >= horizon
    horizon = Math.max(horizon, slope)
    return { ...point, visible: seen }
    })
  const between = marked.slice(1, steps)
  const clearances = between.map((point) => point.sight - point.top)
  const lowest = Math.min(...clearances)
  return {
    samples: marked,
    length,
    eye,
    clear: lowest >= 0,
    clearance: lowest,
    obstacle: between[clearances.indexOf(lowest)],
    }
  }

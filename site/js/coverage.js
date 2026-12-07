import { viewshed } from "./viewshed.js"

export const hidden = 1
export const visible = 2

export const distanceBands = [500, 1000, 2000, 5000, Infinity]

export const weights = {
  area: () => 1,
  near: (distance) => 1000 / Math.max(distance, 100),
  }

const distanceOf = (scene, index, origin) => scene.cell * Math.hypot(
  index % scene.width - origin.col,
  Math.floor(index / scene.width) - origin.row,
  )

export const coverage = (scene, origins) => {
  const size = scene.width * scene.height
  const count = new Uint8Array(size)
  const nearest = new Float32Array(size).fill(Infinity)
  origins.forEach((origin) => {
    viewshed(scene, origin).forEach((value, index) => {
      if (value === 1) {
        count[index] = Math.min(255, count[index] + 1)
        nearest[index] = Math.min(nearest[index], distanceOf(scene, index, origin))
        }
      })
    })
  return { count, nearest }
  }

export const withinReach = (scene, origins) => {
  const area = new Uint8Array(scene.width * scene.height)
  const reach = Math.ceil(scene.radius / scene.cell)
  origins.forEach((origin) => {
    for (let row = Math.max(0, origin.row - reach); row <= Math.min(scene.height - 1, origin.row + reach); row += 1) {
      for (let col = Math.max(0, origin.col - reach); col <= Math.min(scene.width - 1, origin.col + reach); col += 1) {
        if (scene.cell * Math.hypot(col - origin.col, row - origin.row) <= scene.radius) {
          area[row * scene.width + col] = 1
          }
        }
      }
    })
  return area
  }

const bandOf = (distance) => distanceBands.findIndex((limit) => distance < limit)

const visibleClass = {
  plain: () => visible,
  distance: (count, nearest) => visible + bandOf(nearest),
  count: (count) => visible + Math.min(count, 4) - 1,
  layers: (count, nearest, lowCount) => (lowCount > 0 ? visible + 1 : visible),
  }

export const classify = (result, area, colouring, low) => result.count.map((count, index) => {
  if (area[index] === 0) {
    return 0
    }
  if (count === 0) {
    return hidden
    }
  return visibleClass[colouring](count, result.nearest[index], low === null ? 0 : low.count[index])
  })

export const summarize = (result, area, pointCount, low) => {
  const totals = { area: 0, seen: 0, seenByAll: 0, lowSeen: 0 }
  area.forEach((inside, index) => {
    if (inside === 1) {
      totals.area += 1
      totals.seen += result.count[index] > 0 ? 1 : 0
      totals.seenByAll += result.count[index] >= pointCount ? 1 : 0
      totals.lowSeen += low !== null && low.count[index] > 0 ? 1 : 0
      }
    })
  return totals
  }

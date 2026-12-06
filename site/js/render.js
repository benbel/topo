import { toMercator, fromMercator, boundsOf, cellOf, insideGrid } from "./geo.js"
import { fromLambert, toLambert } from "./lambert.js"

const corners = (grid) => [
  { x: grid.xmin, y: grid.ymin },
  { x: grid.xmax, y: grid.ymin },
  { x: grid.xmin, y: grid.ymax },
  { x: grid.xmax, y: grid.ymax },
  ]

export const reproject = (grid, values, color) => {
  const latLngs = corners(grid).map(fromLambert)
  const mercator = boundsOf(latLngs.map(toMercator))
  const middle = (latLngs[0].lat + latLngs[3].lat) / 2
  const step = grid.cell / Math.cos(middle * Math.PI / 180)
  const width = Math.ceil((mercator.xmax - mercator.xmin) / step)
  const height = Math.ceil((mercator.ymax - mercator.ymin) / step)
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const point = {
        x: mercator.xmin + (col + 0.5) * step,
        y: mercator.ymax - (row + 0.5) * step,
        }
      const cell = cellOf(grid, toLambert(fromMercator(point)))
      if (insideGrid(grid, cell) && values[cell.row * grid.width + cell.col] === 1) {
        pixels.set(color, (row * width + col) * 4)
        }
      }
    }
  return {
    width,
    height,
    pixels,
    southWest: fromMercator({ x: mercator.xmin, y: mercator.ymax - height * step }),
    northEast: fromMercator({ x: mercator.xmin + width * step, y: mercator.ymax }),
    }
  }

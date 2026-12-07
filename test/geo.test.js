import { test } from "node:test"
import assert from "node:assert/strict"
import {
  toMercator,
  fromMercator,
  insidePolygon,
  polygonArea,
  makeGrid,
  polygonMask,
  cellOf,
  } from "../site/js/geo.js"

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
  ]

test("mercator round trip", () => {
  const back = fromMercator(toMercator({ lat: 45.83, lng: 6.86 }))
  assert.ok(Math.abs(back.lat - 45.83) < 1e-9)
  assert.ok(Math.abs(back.lng - 6.86) < 1e-9)
  })

test("point in polygon", () => {
  assert.equal(insidePolygon({ x: 5, y: 5 }, square), true)
  assert.equal(insidePolygon({ x: 15, y: 5 }, square), false)
  assert.equal(insidePolygon({ x: -1, y: 5 }, square), false)
  })

test("grid snaps to whole cells and covers the bounds", () => {
  const grid = makeGrid({ xmin: 3, ymin: 4, xmax: 27, ymax: 26 }, 10)
  assert.deepEqual(
    [grid.xmin, grid.ymin, grid.xmax, grid.ymax, grid.width, grid.height],
    [0, 0, 30, 30, 3, 3],
    )
  })

test("polygon area", () => {
  assert.equal(polygonArea(square), 100)
  })

test("polygon mask covers the polygon cells", () => {
  const grid = makeGrid({ xmin: -5, ymin: -5, xmax: 15, ymax: 15 }, 1)
  const mask = polygonMask(grid, square)
  const inside = cellOf(grid, { x: 5.5, y: 5.5 })
  const outside = cellOf(grid, { x: 12.5, y: 5.5 })
  assert.equal(mask.reduce((sum, value) => sum + value, 0), 100)
  assert.equal(mask[inside.row * grid.width + inside.col], 1)
  assert.equal(mask[outside.row * grid.width + outside.col], 0)
  })

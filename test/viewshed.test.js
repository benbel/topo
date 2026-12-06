import { test } from "node:test"
import assert from "node:assert/strict"
import { viewshed, countVisible } from "../site/js/viewshed.js"

const size = 101

const terrain = (height) => Float32Array.from(
  { length: size * size },
  (_, index) => height(index % size, Math.floor(index / size)),
  )

const sceneOf = (top, options) => ({
  width: size,
  height: size,
  cell: 10,
  radius: Infinity,
  top,
  targetBase: top,
  targetOffset: 0,
  ...options,
  })

const at = (visible, col, row) => visible[row * size + col]

test("flat ground is visible everywhere within the radius", () => {
  const scene = sceneOf(terrain(() => 100), { radius: 400 })
  const visible = viewshed(scene, { col: 50, row: 50, z: 102 })
  assert.equal(at(visible, 50, 10), 1)
  assert.equal(at(visible, 75, 75), 1)
  assert.equal(at(visible, 50, 0), 0)
  assert.equal(at(visible, 100, 100), 0)
  })

test("a wall hides what is behind it", () => {
  const scene = sceneOf(terrain((col) => (col === 60 ? 150 : 100)))
  const visible = viewshed(scene, { col: 50, row: 50, z: 102 })
  assert.equal(at(visible, 59, 50), 1)
  assert.equal(at(visible, 60, 50), 1)
  assert.equal(at(visible, 70, 50), 0)
  assert.equal(at(visible, 40, 50), 1)
  })

test("a tall target behind a wall is seen", () => {
  const top = terrain((col) => (col === 60 ? 150 : 100))
  const scene = sceneOf(top, { targetOffset: 200 })
  const visible = viewshed(scene, { col: 50, row: 50, z: 102 })
  assert.equal(at(visible, 70, 50), 1)
  })

test("earth curvature hides distant flat ground for a low observer", () => {
  const scene = sceneOf(terrain((col) => (col === 51 ? 100.5 : 100)), { cell: 200 })
  const visible = viewshed(scene, { col: 50, row: 50, z: 101 })
  assert.equal(at(visible, 52, 50), 0)
  })

test("counting visible cells of a zone", () => {
  const top = terrain((col) => (col === 60 ? 150 : 100))
  const scene = sceneOf(top)
  const mask = Uint8Array.from({ length: size * size }, (_, index) => (index % size >= 70 && index % size <= 79 ? 1 : 0))
  const stamp = new Int32Array(size * size)
  const rect = { c0: 70, r0: 0, c1: 79, r1: size - 1 }
  const low = countVisible(scene, { col: 50, row: 50, z: 102 }, mask, rect, stamp, 1, () => 1)
  const high = countVisible(scene, { col: 50, row: 50, z: 2000 }, mask, rect, stamp, 2, () => 1)
  const weighted = countVisible(scene, { col: 50, row: 50, z: 2000 }, mask, rect, stamp, 3, (distance) => distance)
  assert.equal(low.count, 0)
  assert.equal(high.count, 10 * size)
  assert.equal(high.score, 10 * size)
  assert.ok(weighted.score > 200 * 10 * size)
  })

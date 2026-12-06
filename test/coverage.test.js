import { test } from "node:test"
import assert from "node:assert/strict"
import { coverage, withinReach, classify, summarize, hidden, visible } from "../site/js/coverage.js"

const size = 41

const flatWithWall = Float32Array.from(
  { length: size * size },
  (_, index) => (index % size === 20 ? 200 : 100),
  )

const scene = {
  width: size,
  height: size,
  cell: 10,
  radius: 150,
  top: flatWithWall,
  targetBase: flatWithWall,
  targetOffset: 0,
  }

const west = { col: 10, row: 20, z: 102 }
const east = { col: 30, row: 20, z: 102 }

test("two observers each side of a wall cover both sides", () => {
  const one = coverage(scene, [west])
  const both = coverage(scene, [west, east])
  assert.equal(one.count[20 * size + 35], 0)
  assert.equal(both.count[20 * size + 35], 1)
  assert.equal(both.count[20 * size + 20], 2)
  })

test("nearest distance is kept for visible cells", () => {
  const result = coverage(scene, [west, east])
  assert.equal(result.nearest[20 * size + 12], 20)
  assert.equal(result.nearest[20 * size + 33], 30)
  })

test("classes separate outside, hidden and visible", () => {
  const area = withinReach(scene, [west])
  const classes = classify(coverage(scene, [west]), area, "plain")
  assert.equal(classes[20 * size + 12], visible)
  assert.equal(classes[20 * size + 24], hidden)
  assert.equal(classes[20 * size + 40], 0)
  })

test("distance and count classes", () => {
  const area = withinReach(scene, [west, east])
  const result = coverage(scene, [west, east])
  assert.equal(classify(result, area, "distance")[20 * size + 12], visible)
  assert.equal(classify(result, area, "count")[20 * size + 20], visible + 1)
  })

test("summary counts the area, seen and seen by all", () => {
  const area = withinReach(scene, [west, east])
  const both = summarize(coverage(scene, [west, east]), area, 2)
  const one = summarize(coverage(scene, [west]), area, 1)
  assert.equal(both.seen, both.area)
  assert.ok(both.seenByAll > 0 && both.seenByAll < both.seen)
  assert.ok(one.seen < one.area)
  })

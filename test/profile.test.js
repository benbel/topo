import { test } from "node:test"
import assert from "node:assert/strict"
import { makeGrid } from "../site/js/geo.js"
import { profileAlong } from "../site/js/profile.js"
import { profileSvg } from "../site/js/profilechart.js"

const grid = makeGrid({ xmin: 0, ymin: 0, xmax: 1000, ymax: 100 }, 10)

const terrain = (height) => Float32Array.from(
  { length: grid.width * grid.height },
  (_, index) => height((index % grid.width + 0.5) * grid.cell),
  )

const a = { x: 50, y: 50 }
const b = { x: 950, y: 50 }
const heights = { observer: 2, target: 0 }

test("flat ground: B is visible with positive clearance", () => {
  const flat = terrain(() => 100)
  const profile = profileAlong(grid, { ground: flat, top: flat }, a, b, heights)
  assert.equal(profile.clear, true)
  assert.ok(Math.abs(profile.length - 900) < 1e-9)
  assert.ok(profile.clearance > 0)
  })

test("a ridge blocks B and is reported", () => {
  const ridge = terrain((x) => (x > 480 && x < 520 ? 140 : 100))
  const profile = profileAlong(grid, { ground: ridge, top: ridge }, a, b, heights)
  assert.equal(profile.clear, false)
  assert.ok(Math.abs(profile.obstacle.distance - 450) < 20)
  assert.equal(profile.samples[profile.samples.length - 1].visible, false)
  })

test("chart renders an svg", () => {
  const flat = terrain(() => 100)
  const svg = profileSvg(profileAlong(grid, { ground: flat, top: flat }, a, b, heights), false)
  assert.ok(svg.startsWith("<svg"))
  assert.ok(svg.includes("900 m"))
  })

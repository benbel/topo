import { test } from "node:test"
import assert from "node:assert/strict"
import { gridLines, labelOf } from "../site/js/mgrsgrid.js"
import { toUtmInZone } from "../site/js/mgrs.js"

test("labels use the digits within the 100 km square", () => {
  assert.equal(labelOf(434000, 1000), "34")
  assert.equal(labelOf(434100, 100), "341")
  assert.equal(labelOf(430000, 10000), "3")
  })

test("1 km lines fall on whole kilometres", () => {
  const lines = gridLines({ south: 45.80, north: 45.86, west: 6.82, east: 6.90 }, 13)
  assert.equal(lines.spacing, 1000)
  assert.ok(lines.verticals.length >= 5)
  const point = lines.verticals[0].points[10]
  const easting = toUtmInZone(point, 32).easting
  assert.ok(Math.abs(easting - Math.round(easting / 1000) * 1000) < 0.01)
  })

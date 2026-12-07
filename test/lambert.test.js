import { test } from "node:test"
import assert from "node:assert/strict"
import { toLambert, fromLambert } from "../site/js/lambert.js"

const references = [
  { lat: 48.8584, lng: 2.2945, x: 648237.302, y: 6862271.682 },
  { lat: 45.8326, lng: 6.8652, x: 999929.385, y: 6533226.240 },
  { lat: 43.2965, lng: 5.3698, x: 892390.222, y: 6247035.257 },
  { lat: 46.0, lng: -1.5, x: 351920.215, y: 6554394.918 },
  { lat: 42.5, lng: 9.3, x: 1218053.736, y: 6176252.434 },
  ]

test("projects to Lambert-93 within a centimetre", () => {
  references.forEach((reference) => {
    const point = toLambert(reference)
    assert.ok(Math.hypot(point.x - reference.x, point.y - reference.y) < 0.01)
    })
  })

test("unprojects from Lambert-93 within a centimetre", () => {
  references.forEach((reference) => {
    const back = fromLambert(reference)
    const metres = 111000 * Math.hypot(
      back.lat - reference.lat,
      (back.lng - reference.lng) * Math.cos(reference.lat * Math.PI / 180),
      )
    assert.ok(metres < 0.01)
    })
  })

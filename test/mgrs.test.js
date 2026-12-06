import { test } from "node:test"
import assert from "node:assert/strict"
import { toMgrs, fromMgrs } from "../site/js/mgrs.js"

const references = [
  { lat: 48.8584, lng: 2.2945, mgrs: "31U DQ 48252 11954" },
  { lat: 45.8326, lng: 6.8652, mgrs: "32T LR 34200 77664" },
  { lat: 43.2965, lng: 5.3698, mgrs: "31T FH 92230 96468" },
  { lat: 46.0, lng: -1.5, mgrs: "30T XR 16148 95141" },
  { lat: 60.0, lng: 5.0, mgrs: "32V KM 76979 58157" },
  { lat: -33.86, lng: 151.21, mgrs: "56H LH 34416 51925" },
  { lat: 78.2, lng: 15.6, mgrs: "33X WG 13696 80760" },
  ]

test("matches reference MGRS values", () => {
  references.forEach((reference) => {
    assert.equal(toMgrs(reference), reference.mgrs)
    })
  })

test("parses MGRS back to within one metre", () => {
  references.forEach((reference) => {
    const back = fromMgrs(reference.mgrs)
    const metres = 111000 * Math.hypot(
      back.lat - reference.lat,
      (back.lng - reference.lng) * Math.cos(reference.lat * Math.PI / 180),
      )
    assert.ok(metres < 1, reference.mgrs + " is off by " + metres)
    })
  })

test("rejects invalid references", () => {
  assert.equal(fromMgrs("hello"), null)
  assert.equal(fromMgrs("31U DQ 123 4567"), null)
  assert.equal(fromMgrs("31U IQ 12345 12345"), null)
  })

import {
  boundsOf,
  expand,
  makeGrid,
  cellOf,
  insideGrid,
  insidePolygon,
  polygonArea,
  polygonMask,
  rectOf,
  } from "./geo.js"
import { toLambert, fromLambert } from "./lambert.js"
import { loadElevation, checkSize } from "./elevation.js"
import { toMgrs, fromMgrs } from "./mgrs.js"
import { baseLayers, overlayLayers } from "./layers.js"

const colors = {
  sees: [0, 160, 60, 140],
  seen: [230, 110, 0, 150],
  best: [0, 160, 60, 170],
  }

const zoneStyles = {
  a: { color: "#1d4ed8", weight: 2, fillOpacity: 0.08 },
  b: { color: "#7e22ce", weight: 2, fillOpacity: 0.08 },
  }

const hints = {
  sees: "Click on the map to place the observer.",
  seen: "Click on the map to place the target.",
  best: "Draw zone A (to look at) and zone B (where to stand), then compute.",
  }

const element = (id) => document.getElementById(id)
const numberOf = (id) => Number(element(id).value)
const currentMode = () => document.querySelector("input[name=mode]:checked").value
const setStatus = (text) => {
  element("status").textContent = text
  }

const readSettings = () => ({
  surface: element("surface").checked,
  observer: numberOf("observer"),
  target: numberOf("target"),
  radius: numberOf("radius"),
  cell: numberOf("cell"),
  zoneCell: numberOf("zone-cell"),
  candidates: numberOf("candidates"),
  })

const map = (
  L.map("map", { zoomControl: false, doubleClickZoom: false })
  .setView([46.6, 2.5], 6)
  )

const layers = baseLayers()
layers["Map"].addTo(map)
L.control.layers(layers, overlayLayers()).addTo(map)
L.control.zoom({ position: "bottomright" }).addTo(map)
L.control.scale({ position: "bottomleft", imperial: false }).addTo(map)

const state = {
  run: 0,
  worker: null,
  drawing: null,
  stroke: null,
  zones: { a: [], b: [] },
  shapes: { a: null, b: null },
  results: L.layerGroup().addTo(map),
  }

const formatArea = (squareMetres) => (
  squareMetres >= 1000000
  ? (squareMetres / 1000000).toFixed(2) + " km²"
  : (squareMetres / 10000).toFixed(1) + " ha"
  )

const current = (run) => run === state.run

const startRun = () => {
  state.run += 1
  if (state.worker !== null) {
    state.worker.terminate()
    state.worker = null
    }
  return state.run
  }

const statusFor = (run) => (text) => {
  if (current(run)) {
    setStatus(text)
    }
  }

const loadingProgress = (run) => (done, total) => statusFor(run)("Loading elevation " + done + " / " + total + "…")

const percent = (part, whole) => (100 * part / whole).toFixed(1) + "%"

const showImage = (image) => {
  const canvas = document.createElement("canvas")
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext("2d").putImageData(new ImageData(image.pixels, image.width, image.height), 0, 0)
  return (
    L.imageOverlay(canvas.toDataURL(), [image.southWest, image.northEast], { className: "viewshed" })
    .addTo(state.results)
    )
  }

const runJob = (job, onProgress) => new Promise((resolve, reject) => {
  const worker = new Worker("js/worker.js", { type: "module" })
  state.worker = worker
  worker.addEventListener("message", (event) => {
    if (event.data.kind === "progress") {
      onProgress(event.data)
      return
      }
    worker.terminate()
    resolve(event.data)
    })
  worker.addEventListener("error", (event) => {
    worker.terminate()
    reject(new Error(event.message))
    })
  worker.postMessage(job)
  })

const sceneOf = (grid, elevation, targetBase, targetOffset, radius) => ({
  width: grid.width,
  height: grid.height,
  cell: grid.cell,
  radius,
  top: elevation.top,
  targetBase,
  targetOffset,
  })

const computePoint = async (run, latLng) => {
  const settings = readSettings()
  const sees = currentMode() === "sees"
  const center = toLambert(latLng)
  const grid = makeGrid(expand(boundsOf([center]), settings.radius + settings.cell), settings.cell)
  checkSize(grid)
  state.results.clearLayers()
  L.marker(latLng).addTo(state.results)
  L.circle(latLng, { radius: settings.radius, color: "#333", weight: 1, fill: false }).addTo(state.results)
  setStatus("Loading elevation…")
  const elevation = await loadElevation(grid, settings.surface, loadingProgress(run))
  if (!current(run)) {
    return
    }
  const cell = cellOf(grid, center)
  const index = cell.row * grid.width + cell.col
  const scene = (
    sees
    ? sceneOf(grid, elevation, elevation.top, settings.target, settings.radius)
    : sceneOf(grid, elevation, elevation.ground, settings.observer, settings.radius)
    )
  const origin = {
    col: cell.col,
    row: cell.row,
    z: sees ? elevation.ground[index] + settings.observer : elevation.top[index] + settings.target,
    }
  setStatus("Computing…")
  const color = sees ? colors.sees : colors.seen
  const result = await runJob({ kind: "viewshed", scene, origin, grid, color, mask: null }, () => null)
  if (!current(run)) {
    return
    }
  showImage(result.image)
  setStatus([
    toMgrs(latLng) + " — ground " + elevation.ground[index].toFixed(0) + " m",
    (sees ? "Visible: " : "Seen from: ") + formatArea(result.count * settings.cell ** 2),
    ].join("\n"))
  }

const range = (length) => Array.from({ length }, (_, k) => k)

const lattice = (bounds, spacing) => {
  const cols = Math.max(1, Math.round((bounds.xmax - bounds.xmin) / spacing))
  const rows = Math.max(1, Math.round((bounds.ymax - bounds.ymin) / spacing))
  return (
    range(rows)
    .flatMap((row) => range(cols).map((col) => ({
      x: bounds.xmin + (col + 0.5) * (bounds.xmax - bounds.xmin) / cols,
      y: bounds.ymin + (row + 0.5) * (bounds.ymax - bounds.ymin) / rows,
      })))
    )
  }

const heatColor = (ratio) => "hsl(" + 60 * (1 - ratio) + ", 95%, " + (85 - 45 * ratio) + "%)"

const squareAround = (point, half) => (
  [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  .map(([sx, sy]) => fromLambert({ x: point.x + sx * half, y: point.y + sy * half }))
  )

const showCandidates = (candidates, counts, spacing, cellArea, total) => {
  const best = Math.max(...counts)
  candidates.forEach((candidate, index) => {
    const label = [
      toMgrs(fromLambert(candidate.point)),
      formatArea(counts[index] * cellArea) + " (" + percent(counts[index], total) + " of A)",
      ].join("<br>")
    L.polygon(squareAround(candidate.point, spacing / 2), {
      stroke: false,
      fillColor: heatColor(best === 0 ? 0 : counts[index] / best),
      fillOpacity: 0.75,
      })
    .bindTooltip(label)
    .addTo(state.results)
    })
  }

const computeBest = async (run) => {
  const settings = readSettings()
  if (state.zones.a.length < 3 || state.zones.b.length < 3) {
    setStatus("Draw zones A and B first.")
    return
    }
  const zoneA = state.zones.a.map(toLambert)
  const zoneB = state.zones.b.map(toLambert)
  const grid = makeGrid(expand(boundsOf([...zoneA, ...zoneB]), settings.zoneCell), settings.zoneCell)
  checkSize(grid)
  const spacing = Math.sqrt(polygonArea(zoneB) / settings.candidates)
  const candidates = (
    lattice(boundsOf(zoneB), spacing)
    .filter((point) => insidePolygon(point, zoneB))
    .map((point) => ({ point, cell: cellOf(grid, point) }))
    .filter((candidate) => insideGrid(grid, candidate.cell))
    )
  const mask = polygonMask(grid, zoneA)
  const total = mask.reduce((sum, value) => sum + value, 0)
  if (candidates.length === 0 || total === 0) {
    setStatus("Zones are too small for this cell size.")
    return
    }
  state.results.clearLayers()
  setStatus("Loading elevation…")
  const elevation = await loadElevation(grid, settings.surface, loadingProgress(run))
  if (!current(run)) {
    return
    }
  const scene = sceneOf(grid, elevation, elevation.top, settings.target, Infinity)
  const origins = candidates.map((candidate) => ({
    col: candidate.cell.col,
    row: candidate.cell.row,
    z: elevation.ground[candidate.cell.row * grid.width + candidate.cell.col] + settings.observer,
    }))
  const result = await runJob(
    { kind: "best", scene, mask, rect: rectOf(grid, boundsOf(zoneA)), candidates: origins },
    (progress) => statusFor(run)("Computing " + progress.done + " / " + progress.total + "…"),
    )
  if (!current(run)) {
    return
    }
  const cellArea = settings.zoneCell ** 2
  showCandidates(candidates, result.counts, spacing, cellArea, total)
  const bestIndex = result.counts.indexOf(Math.max(...result.counts))
  const bestLatLng = fromLambert(candidates[bestIndex].point)
  const view = await runJob(
    { kind: "viewshed", scene, origin: origins[bestIndex], grid, color: colors.best, mask },
    () => null,
    )
  if (!current(run)) {
    return
    }
  showImage(view.image)
  const summary = [
    "Best: " + toMgrs(bestLatLng),
    "Sees " + formatArea(result.counts[bestIndex] * cellArea) + " of A (" + percent(result.counts[bestIndex], total) + ")",
    ]
  L.marker(bestLatLng).bindPopup(summary.join("<br>")).addTo(state.results)
  setStatus([...summary, candidates.length + " candidates tested"].join("\n"))
  }

const exclusive = (action) => async (...args) => {
  const run = startRun()
  try {
    await action(run, ...args)
    }
  catch (error) {
    statusFor(run)("Error: " + error.message)
    }
  }

const redrawZone = (zone) => {
  if (state.shapes[zone] !== null) {
    state.shapes[zone].remove()
    }
  state.shapes[zone] = L.polygon(state.zones[zone], zoneStyles[zone]).addTo(map)
  }

const stopDrawing = () => {
  state.drawing = null
  state.stroke = null
  map.dragging.enable()
  map.getContainer().classList.remove("drawing")
  }

const startDrawing = (zone) => {
  state.drawing = zone
  state.zones[zone] = []
  redrawZone(zone)
  map.dragging.disable()
  map.getContainer().classList.add("drawing")
  setStatus("Zone " + zone.toUpperCase() + ": drag to draw freehand, or click points and double-click to finish.")
  }

const farFrom = (last, latLng) => (
  last === undefined
  || map.latLngToContainerPoint(last).distanceTo(map.latLngToContainerPoint(latLng)) >= 5
  )

const addVertex = (latLng) => {
  const vertices = state.zones[state.drawing]
  if (farFrom(vertices[vertices.length - 1], latLng)) {
    vertices.push(latLng)
    redrawZone(state.drawing)
    }
  }

const finishDrawing = () => {
  const zone = state.drawing
  stopDrawing()
  setStatus(
    state.zones[zone].length < 3
    ? "Zone " + zone.toUpperCase() + " needs at least 3 points."
    : "Zone " + zone.toUpperCase() + " done. " + hints.best
    )
  }

const computePointNow = exclusive(computePoint)
const computeBestNow = exclusive(computeBest)

map.on("click", (event) => {
  if (state.drawing !== null) {
    addVertex(event.latlng)
    return
    }
  if (currentMode() !== "best") {
    computePointNow(event.latlng)
    }
  })

map.on("dblclick", () => {
  if (state.drawing !== null) {
    finishDrawing()
    }
  })

map.on("mousedown", (event) => {
  if (state.drawing !== null) {
    state.stroke = 0
    addVertex(event.latlng)
    }
  })

map.on("mousemove", (event) => {
  element("cursor").textContent = toMgrs(event.latlng)
  if (state.drawing !== null && state.stroke !== null) {
    state.stroke += 1
    addVertex(event.latlng)
    }
  })

map.on("mouseup", () => {
  if (state.drawing !== null && state.stroke !== null) {
    const dragged = state.stroke > 2
    state.stroke = null
    if (dragged) {
      finishDrawing()
      }
    }
  })

const clearAll = () => {
  startRun()
  stopDrawing()
  state.results.clearLayers()
  state.zones = { a: [], b: [] }
  redrawZone("a")
  redrawZone("b")
  setStatus(hints[currentMode()])
  }

const goTo = () => {
  const latLng = fromMgrs(element("goto").value)
  if (latLng === null) {
    setStatus("Invalid MGRS reference.")
    return
    }
  map.setView(latLng, Math.max(map.getZoom(), 14))
  if (currentMode() === "best") {
    L.marker(latLng).addTo(state.results)
    return
    }
  computePointNow(latLng)
  }

document.querySelectorAll("input[name=mode]").forEach((input) => input.addEventListener("change", () => {
  const best = currentMode() === "best"
  startRun()
  stopDrawing()
  element("point-settings").hidden = best
  element("zone-settings").hidden = !best
  setStatus(hints[currentMode()])
  }))

element("draw-a").addEventListener("click", () => startDrawing("a"))
element("draw-b").addEventListener("click", () => startDrawing("b"))
element("compute").addEventListener("click", () => computeBestNow())
element("clear").addEventListener("click", clearAll)
element("go").addEventListener("click", goTo)
element("goto").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    goTo()
    }
  })

L.DomEvent.disableClickPropagation(element("panel"))
L.DomEvent.disableScrollPropagation(element("panel"))
setStatus(hints.sees)

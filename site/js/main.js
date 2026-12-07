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
import { loadElevation, checkSize, elevationAt } from "./elevation.js"
import { toMgrs, fromMgrs } from "./mgrs.js"
import { baseLayers, overlayLayers } from "./layers.js"
import { distanceBands } from "./coverage.js"
import { profileAlong } from "./profile.js"
import { profileSvg } from "./profilechart.js"
import { gridLines } from "./mgrsgrid.js"
import { screenshot } from "./screenshot.js"

const transparent = [0, 0, 0, 0]
const hiddenColour = [60, 60, 60, 80]
const plainColours = {
  sees: [0, 160, 60, 150],
  seen: [230, 110, 0, 160],
  best: [0, 160, 60, 170],
  }
const distanceColours = [
  [253, 231, 37, 170],
  [94, 201, 98, 170],
  [33, 145, 140, 170],
  [59, 82, 139, 170],
  [68, 1, 84, 170],
  ]
const groundColour = [0, 110, 45, 180]
const targetOnlyColour = [140, 215, 125, 160]
const countColours = [
  [161, 217, 155, 170],
  [65, 171, 93, 170],
  [0, 109, 44, 170],
  [0, 68, 27, 190],
  ]

const zoneStyles = {
  a: { color: "#1d4ed8", weight: 2, fillOpacity: 0.08 },
  b: { color: "#7e22ce", weight: 2, fillOpacity: 0.08 },
  }

const hints = {
  sees: "Click on the map to place the observer.",
  seen: "Click on the map to place the target.",
  profile: "Click point A (observer), then point B (target).",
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
  several: element("several").checked,
  colouring: element("colouring").value,
  zoneCell: numberOf("zone-cell"),
  candidates: numberOf("candidates"),
  weighting: element("weighting").value,
  })

const map = (
  L.map("map", { zoomControl: false, doubleClickZoom: false })
  .setView([46.6, 2.5], 6)
  )

const mgrsGrid = L.layerGroup()
const layers = baseLayers()
layers["Map"].addTo(map)
L.control.layers(layers, { ...overlayLayers(), "MGRS grid": mgrsGrid }).addTo(map)
L.control.zoom({ position: "bottomright" }).addTo(map)
L.control.scale({ position: "bottomleft", imperial: false }).addTo(map)

const state = {
  run: 0,
  worker: null,
  points: [],
  profile: [],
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

const formatDistance = (metres) => (
  metres >= 1000
  ? (metres / 1000).toFixed(2) + " km"
  : metres.toFixed(0) + " m"
  )

const percent = (part, whole) => (100 * part / whole).toFixed(1) + "%"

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

const rgba = (colour) => "rgba(" + colour.slice(0, 3).join(", ") + ", " + (colour[3] / 255).toFixed(2) + ")"

const setLegend = (entries) => {
  element("legend").innerHTML = (
    entries
    .map((entry) => "<span><i style=\"background: " + rgba(entry.colour) + "\"></i>" + entry.label + "</span>")
    .join("")
    )
  }

const bandLabels = distanceBands.map((limit, index) => (
  index === 0
  ? "< " + formatDistance(limit)
  : limit === Infinity
    ? "> " + formatDistance(distanceBands[index - 1])
    : formatDistance(distanceBands[index - 1]) + "–" + formatDistance(limit)
  ))

const countLabels = ["1 point", "2 points", "3 points", "4+ points"]

const paletteFor = (colouring, plain, targetHeight) => {
  if (colouring === "layers") {
    return {
      palette: [transparent, hiddenColour, targetOnlyColour, groundColour],
      legend: [
        { colour: groundColour, label: "at ground level" },
        { colour: targetOnlyColour, label: "only at " + targetHeight + " m" },
        ],
      }
    }
  if (colouring === "distance") {
    return {
      palette: [transparent, hiddenColour, ...distanceColours],
      legend: distanceColours.map((colour, index) => ({ colour, label: bandLabels[index] })),
      }
    }
  if (colouring === "count") {
    return {
      palette: [transparent, hiddenColour, ...countColours],
      legend: countColours.map((colour, index) => ({ colour, label: countLabels[index] })),
      }
    }
  return {
    palette: [transparent, hiddenColour, plain],
    legend: [{ colour: plain, label: "visible" }],
    }
  }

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

const indexOf = (grid, cell) => cell.row * grid.width + cell.col

const hasData = (elevation, index) => elevation.missing[index] === 0

const computePoints = async (run) => {
  const settings = readSettings()
  const sees = currentMode() === "sees"
  const centers = state.points.map(toLambert)
  const grid = makeGrid(expand(boundsOf(centers), settings.radius + settings.cell), settings.cell)
  checkSize(grid)
  state.results.clearLayers()
  state.points.forEach((latLng) => {
    L.marker(latLng).addTo(state.results)
    L.circle(latLng, { radius: settings.radius, color: "#333", weight: 1, fill: false }).addTo(state.results)
    })
  setStatus("Loading elevation…")
  const elevation = await loadElevation(grid, settings.surface, loadingProgress(run))
  if (!current(run)) {
    return
    }
  const cells = centers.map((center) => cellOf(grid, center))
  if (!cells.every((cell) => hasData(elevation, indexOf(grid, cell)))) {
    setStatus("No IGN elevation data at this point (outside France or at sea).")
    return
    }
  const scene = (
    sees
    ? sceneOf(grid, elevation, elevation.top, settings.target, settings.radius)
    : sceneOf(grid, elevation, elevation.ground, settings.observer, settings.radius)
    )
  const origins = cells.map((cell) => ({
    col: cell.col,
    row: cell.row,
    z: sees ? elevation.ground[indexOf(grid, cell)] + settings.observer : elevation.top[indexOf(grid, cell)] + settings.target,
    }))
  const colours = paletteFor(settings.colouring, sees ? plainColours.sees : plainColours.seen, settings.target)
  const low = (
    settings.colouring !== "layers"
    ? null
    : sees
      ? { scene: { ...scene, targetOffset: 0 }, origins }
      : { scene, origins: origins.map((origin) => ({ ...origin, z: origin.z - settings.target })) }
    )
  setStatus("Computing…")
  const result = await runJob(
    { kind: "coverage", scene, origins, grid, area: null, colouring: settings.colouring, palette: colours.palette, low },
    () => null,
    )
  if (!current(run)) {
    return
    }
  showImage(result.image)
  setLegend([...colours.legend, { colour: hiddenColour, label: "hidden" }])
  const cellArea = settings.cell ** 2
  const last = cells[cells.length - 1]
  const lines = [
    toMgrs(state.points[state.points.length - 1]) + " — ground " + elevation.ground[indexOf(grid, last)].toFixed(0) + " m",
    (settings.colouring === "layers" ? "At " + settings.target + " m: " : sees ? "Visible: " : "Seen from: ") + formatArea(result.totals.seen * cellArea) + " (" + percent(result.totals.seen, result.totals.area) + " of the area)",
    ]
  const layered = (
    settings.colouring === "layers"
    ? ["At ground level: " + formatArea(result.totals.lowSeen * cellArea)]
    : []
    )
  const several = state.points.length > 1 ? ["By all " + state.points.length + " points: " + formatArea(result.totals.seenByAll * cellArea)] : []
  setStatus([...lines, ...layered, ...several].join("\n"))
  }

const segmentsOf = (samples) => {
  const segments = []
  samples.forEach((point) => {
    const last = segments[segments.length - 1]
    if (last === undefined || last.visible !== point.visible) {
      const start = last === undefined ? [] : [last.points[last.points.length - 1]]
      segments.push({ visible: point.visible, points: [...start, point] })
      return
      }
    last.points.push(point)
    })
  return segments
  }

const hideChart = () => {
  element("chart").hidden = true
  }

const computeProfile = async (run) => {
  const settings = readSettings()
  const [a, b] = state.profile.map(toLambert)
  const grid = makeGrid(expand(boundsOf([a, b]), 3 * settings.cell), settings.cell)
  checkSize(grid)
  setStatus("Loading elevation…")
  const elevation = await loadElevation(grid, settings.surface, loadingProgress(run))
  if (!current(run)) {
    return
    }
  const profile = profileAlong(grid, elevation, a, b, settings)
  segmentsOf(profile.samples).forEach((segment) => {
    L.polyline(segment.points.map(fromLambert), {
      color: segment.visible ? "#15803d" : "#dc2626",
      weight: 4,
      opacity: 0.8,
      })
    .addTo(state.results)
    })
  if (!profile.clear) {
    L.circleMarker(fromLambert(profile.obstacle), { radius: 6, color: "#dc2626", fillOpacity: 0.9 }).addTo(state.results)
    }
  element("chart-body").innerHTML = profileSvg(profile, settings.surface)
  element("chart").hidden = false
  setLegend([
    { colour: [21, 128, 61, 255], label: "ground seen from A" },
    { colour: [220, 38, 38, 255], label: "hidden from A" },
    ])
  setStatus([
    "A → B: " + formatDistance(profile.length),
    profile.clear
    ? "B is visible from A, lowest clearance " + profile.clearance.toFixed(1) + " m"
    : "B is hidden: blocked at " + formatDistance(profile.obstacle.distance) + " from A, by " + (-profile.clearance).toFixed(1) + " m",
    ].join("\n"))
  }

const addProfilePoint = (run, latLng) => {
  if (state.profile.length === 2) {
    state.profile = []
    }
  if (state.profile.length === 0) {
    state.results.clearLayers()
    hideChart()
    }
  state.profile.push(latLng)
  L.marker(latLng, { title: state.profile.length === 1 ? "A" : "B" }).addTo(state.results)
  if (state.profile.length === 1) {
    setStatus("Now click point B.")
    return Promise.resolve()
    }
  return computeProfile(run)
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

const neighbourhood = (point, spacing) => (
  [-2, -1, 0, 1, 2]
  .flatMap((i) => [-2, -1, 0, 1, 2].map((j) => ({ x: point.x + i * spacing / 5, y: point.y + j * spacing / 5 })))
  .filter((candidate) => candidate.x !== point.x || candidate.y !== point.y)
  )

const heatColor = (ratio) => "hsl(" + 60 * (1 - ratio) + ", 95%, " + (85 - 45 * ratio) + "%)"

const squareAround = (point, half) => (
  [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  .map(([sx, sy]) => fromLambert({ x: point.x + sx * half, y: point.y + sy * half }))
  )

const describe = (candidate, total, cellArea) => (
  toMgrs(fromLambert(candidate.point))
  + " — " + formatArea(candidate.count * cellArea)
  + " (" + percent(candidate.count, total) + " of A)"
  )

const showCandidates = (candidates, spacing, total, cellArea) => {
  const best = Math.max(...candidates.map((candidate) => candidate.score))
  candidates.forEach((candidate) => {
    L.polygon(squareAround(candidate.point, spacing / 2), {
      stroke: false,
      fillColor: heatColor(best === 0 ? 0 : candidate.score / best),
      fillOpacity: 0.75,
      })
    .bindTooltip(describe(candidate, total, cellArea))
    .addTo(state.results)
    })
  }

const spreadTop = (candidates, separation, wanted) => (
  [...candidates]
  .sort((p, q) => q.score - p.score)
  .reduce((chosen, candidate) => (
    chosen.length < wanted && chosen.every((other) => Math.hypot(other.point.x - candidate.point.x, other.point.y - candidate.point.y) >= separation)
    ? [...chosen, candidate]
    : chosen
    ), [])
  )

const candidatesIn = (points, zone, grid, elevation, observer) => (
  points
  .filter((point) => insidePolygon(point, zone))
  .map((point) => ({ point, cell: cellOf(grid, point) }))
  .filter((candidate) => insideGrid(grid, candidate.cell))
  .map((candidate) => ({
    ...candidate,
    origin: {
      col: candidate.cell.col,
      row: candidate.cell.row,
      z: elevation.ground[indexOf(grid, candidate.cell)] + observer,
      },
    }))
  )

const scoreCandidates = async (run, context, candidates, label) => {
  const result = await runJob(
    {
      kind: "best",
      scene: context.scene,
      mask: context.mask,
      rect: context.rect,
      candidates: candidates.map((candidate) => candidate.origin),
      weighting: context.weighting,
    },
    (progress) => statusFor(run)(label + " " + progress.done + " / " + progress.total + "…"),
    )
  return candidates.map((candidate, index) => ({ ...candidate, ...result.results[index] }))
  }

const showView = async (run, context, candidate) => {
  const colours = paletteFor("plain", plainColours.best, 0)
  const result = await runJob(
    {
      kind: "coverage",
      scene: context.scene,
      origins: [candidate.origin],
      grid: context.grid,
      area: context.mask,
      colouring: "plain",
      palette: colours.palette,
      low: null,
      },
    () => null,
    )
  if (!current(run)) {
    return
    }
  if (context.view !== null) {
    context.view.remove()
    }
  context.view = showImage(result.image)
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
  const mask = polygonMask(grid, zoneA)
  const total = mask.reduce((sum, value) => sum + value, 0)
  state.results.clearLayers()
  setStatus("Loading elevation…")
  const elevation = await loadElevation(grid, settings.surface, loadingProgress(run))
  if (!current(run)) {
    return
    }
  const firstPass = candidatesIn(lattice(boundsOf(zoneB), spacing), zoneB, grid, elevation, settings.observer)
  if (firstPass.length === 0 || total === 0) {
    setStatus("Zones are too small for this cell size.")
    return
    }
  const context = {
    grid,
    mask,
    rect: rectOf(grid, boundsOf(zoneA)),
    scene: sceneOf(grid, elevation, elevation.top, settings.target, Infinity),
    weighting: settings.weighting,
    view: null,
    }
  const scored = await scoreCandidates(run, context, firstPass, "Computing")
  if (!current(run)) {
    return
    }
  const leaders = spreadTop(scored, 2 * spacing, 5)
  const refinements = candidatesIn(
    leaders.flatMap((leader) => neighbourhood(leader.point, spacing)),
    zoneB,
    grid,
    elevation,
    settings.observer,
    )
  const refined = await scoreCandidates(run, context, refinements, "Refining")
  if (!current(run)) {
    return
    }
  const cellArea = settings.zoneCell ** 2
  showCandidates(scored, spacing, total, cellArea)
  const top = spreadTop([...scored, ...refined], 2 * spacing, 3)
  top.forEach((candidate, index) => {
    L.marker(fromLambert(candidate.point), {
      icon: L.divIcon({ className: "map-label rank", html: String(index + 1), iconSize: [20, 20] }),
      title: describe(candidate, total, cellArea),
      })
    .on("click", () => showView(run, context, candidate))
    .addTo(state.results)
    })
  await showView(run, context, top[0])
  if (!current(run)) {
    return
    }
  setLegend([
    { colour: plainColours.best, label: "A seen from the selected spot" },
    { colour: hiddenColour, label: "A hidden" },
    ])
  setStatus([
    ...top.map((candidate, index) => (index + 1) + ". " + describe(candidate, total, cellArea)),
    scored.length + refined.length + " candidates tested. Click a number to see its view.",
    ].join("\n"))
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

const computePointsNow = exclusive(computePoints)
const addProfilePointNow = exclusive(addProfilePoint)
const computeBestNow = exclusive(computeBest)

const placePoint = (latLng) => {
  const mode = currentMode()
  if (mode === "profile") {
    addProfilePointNow(latLng)
    return
    }
  if (mode === "best") {
    return
    }
  state.points = element("several").checked ? [...state.points, latLng].slice(-20) : [latLng]
  computePointsNow()
  }

map.on("click", (event) => {
  if (state.drawing !== null) {
    addVertex(event.latlng)
    return
    }
  placePoint(event.latlng)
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
  const height = elevationAt(toLambert(event.latlng))
  element("cursor").textContent = toMgrs(event.latlng) + (height === null ? "" : " · " + height.toFixed(0) + " m")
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

const gridLabel = (latLng, text) => L.marker(latLng, {
  icon: L.divIcon({ className: "map-label grid-label", html: text, iconSize: [30, 14] }),
  interactive: false,
  })

const closestTo = (points, key, value) => (
  points
  .reduce((best, point) => (Math.abs(point[key] - value) < Math.abs(best[key] - value) ? point : best))
  )

const drawMgrsGrid = () => {
  mgrsGrid.clearLayers()
  const view = map.getBounds()
  const bounds = { south: view.getSouth(), north: view.getNorth(), west: view.getWest(), east: view.getEast() }
  const lines = gridLines(bounds, map.getZoom())
  const style = { color: "#0f172a", weight: 1, opacity: 0.6, interactive: false }
  const top = bounds.north - (bounds.north - bounds.south) * 0.03
  const left = bounds.west + (bounds.east - bounds.west) * 0.03
  lines.verticals.forEach((line) => {
    L.polyline(line.points, style).addTo(mgrsGrid)
    if (line.label !== "") {
      gridLabel(closestTo(line.points, "lat", top), line.label).addTo(mgrsGrid)
      }
    })
  lines.horizontals.forEach((line) => {
    L.polyline(line.points, style).addTo(mgrsGrid)
    if (line.label !== "") {
      gridLabel(closestTo(line.points, "lng", left), line.label).addTo(mgrsGrid)
      }
    })
  }

mgrsGrid.on("add", () => {
  drawMgrsGrid()
  map.on("moveend", drawMgrsGrid)
  })

mgrsGrid.on("remove", () => {
  map.off("moveend", drawMgrsGrid)
  })

const clearAll = () => {
  startRun()
  stopDrawing()
  hideChart()
  state.results.clearLayers()
  state.points = []
  state.profile = []
  state.zones = { a: [], b: [] }
  redrawZone("a")
  redrawZone("b")
  setLegend([])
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
  placePoint(latLng)
  }

const takeScreenshot = async () => {
  try {
    await screenshot(map)
    }
  catch (error) {
    setStatus("Screenshot failed: " + error.message)
    }
  }

const showSettingsFor = (mode) => {
  element("point-settings").hidden = mode !== "sees" && mode !== "seen"
  element("cell-settings").hidden = mode === "best"
  element("zone-settings").hidden = mode !== "best"
  }

document.querySelectorAll("input[name=mode]").forEach((input) => input.addEventListener("change", () => {
  clearAll()
  showSettingsFor(currentMode())
  }))

element("draw-a").addEventListener("click", () => startDrawing("a"))
element("draw-b").addEventListener("click", () => startDrawing("b"))
element("compute").addEventListener("click", () => computeBestNow())
element("clear").addEventListener("click", clearAll)
element("screenshot").addEventListener("click", takeScreenshot)
element("chart-close").addEventListener("click", hideChart)
element("go").addEventListener("click", goTo)
element("goto").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    goTo()
    }
  })

L.DomEvent.disableClickPropagation(element("panel"))
L.DomEvent.disableScrollPropagation(element("panel"))
showSettingsFor(currentMode())
setStatus(hints.sees)

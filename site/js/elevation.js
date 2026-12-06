const service = "https://data.geopf.fr/wms-r/wms?"
const maxSide = 5000
const noData = -1000
const tileSize = 500
const parallel = 12
const cacheLimit = 400

const layers = {
  ground: "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES",
  surface: "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS",
  }

const cache = new Map()

const tileUrl = (layer, tile) => service + new URLSearchParams({
  SERVICE: "WMS",
  VERSION: "1.3.0",
  REQUEST: "GetMap",
  LAYERS: layer,
  STYLES: "",
  CRS: "EPSG:2154",
  BBOX: [tile.xmin, tile.ymin, tile.xmin + tile.span, tile.ymin + tile.span].join(","),
  WIDTH: String(tileSize),
  HEIGHT: String(tileSize),
  FORMAT: "image/x-bil;bits=32",
  })

const downloadTile = async (layer, tile) => {
  const response = await fetch(tileUrl(layer, tile))
  const buffer = await response.arrayBuffer()
  if (!response.ok || buffer.byteLength !== tileSize * tileSize * 4) {
    throw new Error("elevation request failed (" + layer + ")")
    }
  return new Float32Array(buffer)
  }

const cachedTile = (layer, tile) => {
  const key = [layer, tile.span, tile.tx, tile.ty].join("/")
  if (!cache.has(key)) {
    cache.set(key, downloadTile(layer, tile).catch((error) => {
      cache.delete(key)
      throw error
      }))
    }
  if (cache.size > cacheLimit) {
    cache.delete(cache.keys().next().value)
    }
  return cache.get(key)
  }

const tilesFor = (grid) => {
  const span = tileSize * grid.cell
  const first = { tx: Math.floor(grid.xmin / span), ty: Math.floor(grid.ymin / span) }
  const last = { tx: Math.ceil(grid.xmax / span) - 1, ty: Math.ceil(grid.ymax / span) - 1 }
  const tiles = []
  for (let ty = first.ty; ty <= last.ty; ty += 1) {
    for (let tx = first.tx; tx <= last.tx; tx += 1) {
      tiles.push({ tx, ty, span, xmin: tx * span, ymin: ty * span })
      }
    }
  return tiles
  }

const pasteTile = (target, grid, tile, values) => {
  const colOffset = Math.round((tile.xmin - grid.xmin) / grid.cell)
  const rowOffset = Math.round((grid.ymax - tile.ymin - tile.span) / grid.cell)
  for (let row = 0; row < tileSize; row += 1) {
    const gridRow = row + rowOffset
    if (gridRow >= 0 && gridRow < grid.height) {
      const first = Math.max(0, -colOffset)
      const last = Math.min(tileSize, grid.width - colOffset)
      target.set(values.subarray(row * tileSize + first, row * tileSize + last), gridRow * grid.width + colOffset + first)
      }
    }
  }

const runPool = async (tasks, onDone) => {
  let next = 0
  let done = 0
  const lane = async () => {
    while (next < tasks.length) {
      const task = tasks[next]
      next += 1
      await task()
      done += 1
      onDone(done, tasks.length)
      }
    }
  await Promise.all(Array.from({ length: parallel }, lane))
  }

const loadLayer = (layer, grid, tiles) => {
  const values = new Float32Array(grid.width * grid.height)
  const tasks = tiles.map((tile) => async () => {
    pasteTile(values, grid, tile, await cachedTile(layer, tile))
    })
  return { values, tasks }
  }

export const checkSize = (grid) => {
  if (grid.width > maxSide || grid.height > maxSide) {
    throw new Error("area too large for this cell size (" + grid.width + " × " + grid.height + " cells, max " + maxSide + ")")
    }
  }

export const loadElevation = async (grid, withSurface, onProgress) => {
  checkSize(grid)
  const tiles = tilesFor(grid)
  const ground = loadLayer(layers.ground, grid, tiles)
  const surface = withSurface ? loadLayer(layers.surface, grid, tiles) : { values: null, tasks: [] }
  await runPool([...ground.tasks, ...surface.tasks], onProgress)
  const filledGround = ground.values.map((value) => (value < noData ? 0 : value))
  const top = (
    withSurface
    ? surface.values.map((value, index) => (value < noData ? filledGround[index] : value))
    : filledGround
    )
  return { ground: filledGround, top }
  }

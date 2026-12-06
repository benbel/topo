const service = "https://data.geopf.fr/wms-r/wms?"
const maxSide = 5000
const noData = -1000

const layers = {
  ground: "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES",
  surface: "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS",
  }

const elevationUrl = (layer, grid) => service + new URLSearchParams({
  SERVICE: "WMS",
  VERSION: "1.3.0",
  REQUEST: "GetMap",
  LAYERS: layer,
  STYLES: "",
  CRS: "EPSG:2154",
  BBOX: [grid.xmin, grid.ymin, grid.xmax, grid.ymax].join(","),
  WIDTH: String(grid.width),
  HEIGHT: String(grid.height),
  FORMAT: "image/x-bil;bits=32",
  })

const fetchLayer = async (layer, grid) => {
  const response = await fetch(elevationUrl(layer, grid))
  const buffer = await response.arrayBuffer()
  if (!response.ok || buffer.byteLength !== grid.width * grid.height * 4) {
    throw new Error("elevation request failed (" + layer + ")")
    }
  return new Float32Array(buffer)
  }

export const checkSize = (grid) => {
  if (grid.width > maxSide || grid.height > maxSide) {
    throw new Error("area too large for this cell size (" + grid.width + " × " + grid.height + " cells, max " + maxSide + ")")
    }
  }

export const loadElevation = async (grid, withSurface) => {
  checkSize(grid)
  const [rawGround, rawSurface] = await Promise.all([
    fetchLayer(layers.ground, grid),
    withSurface ? fetchLayer(layers.surface, grid) : null,
    ])
  const ground = rawGround.map((value) => (value < noData ? 0 : value))
  const top = (
    withSurface
    ? rawSurface.map((value, index) => (value < noData ? ground[index] : value))
    : ground
    )
  return { ground, top }
  }

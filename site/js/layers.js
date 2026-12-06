const wmts = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"
const attribution = "<a href=\"https://www.ign.fr/\">IGN</a>"

const ignLayer = (source) => L.tileLayer(
  wmts + "&LAYER=" + source.layer + "&STYLE=" + source.style + "&FORMAT=" + source.format,
  {
    attribution,
    maxZoom: 19,
    minNativeZoom: source.minZoom,
    maxNativeZoom: source.maxZoom,
    opacity: source.opacity,
    },
  )

export const baseLayers = () => ({
  "Map": ignLayer({
    layer: "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2",
    style: "normal",
    format: "image/png",
    minZoom: 0,
    maxZoom: 19,
    opacity: 1,
    }),
  "Photo": ignLayer({
    layer: "ORTHOIMAGERY.ORTHOPHOTOS",
    style: "normal",
    format: "image/jpeg",
    minZoom: 0,
    maxZoom: 19,
    opacity: 1,
    }),
  "Relief": ignLayer({
    layer: "ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    style: "estompage_grayscale",
    format: "image/png",
    minZoom: 0,
    maxZoom: 15,
    opacity: 1,
    }),
  })

export const overlayLayers = () => ({
  "Relief shading": ignLayer({
    layer: "ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    style: "estompage_grayscale",
    format: "image/png",
    minZoom: 0,
    maxZoom: 15,
    opacity: 0.4,
    }),
  "Contour lines": ignLayer({
    layer: "ELEVATION.CONTOUR.LINE",
    style: "normal",
    format: "image/png",
    minZoom: 6,
    maxZoom: 18,
    opacity: 1,
    }),
  })

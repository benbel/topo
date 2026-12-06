const wmts = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"
const attribution = "<a href=\"https://www.ign.fr/\">IGN</a>"

const ignLayer = (source) => L.tileLayer(
  wmts + "&LAYER=" + source.layer + "&STYLE=" + (source.style || "normal") + "&FORMAT=" + (source.format || "image/png"),
  {
    attribution,
    crossOrigin: "anonymous",
    maxZoom: 19,
    minNativeZoom: source.minZoom || 0,
    maxNativeZoom: source.maxZoom,
    opacity: source.opacity || 1,
    },
  )

export const baseLayers = () => ({
  "Map": ignLayer({
    layer: "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2",
    maxZoom: 19,
    }),
  "Map HD": ignLayer({
    layer: "IGNF_PLAN-IGN-HD",
    style: "PLAN-IGN-HD",
    format: "image/jpeg",
    minZoom: 6,
    maxZoom: 18,
    }),
  "Photo": ignLayer({
    layer: "ORTHOIMAGERY.ORTHOPHOTOS",
    format: "image/jpeg",
    maxZoom: 19,
    }),
  "Photo infrared": ignLayer({
    layer: "ORTHOIMAGERY.ORTHOPHOTOS.IRC",
    format: "image/jpeg",
    minZoom: 6,
    maxZoom: 19,
    }),
  "Relief": ignLayer({
    layer: "IGNF_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    minZoom: 6,
    maxZoom: 17,
    }),
  "Relief LiDAR terrain": ignLayer({
    layer: "IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    maxZoom: 18,
    }),
  "Relief LiDAR surface": ignLayer({
    layer: "IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    maxZoom: 18,
    }),
  })

export const overlayLayers = () => ({
  "Relief shading": ignLayer({
    layer: "IGNF_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW",
    minZoom: 6,
    maxZoom: 17,
    opacity: 0.4,
    }),
  "Contour lines": ignLayer({
    layer: "ELEVATION.CONTOUR.LINE",
    minZoom: 6,
    maxZoom: 18,
    }),
  "Drone restrictions": ignLayer({
    layer: "TRANSPORTS.DRONES.RESTRICTIONS",
    minZoom: 3,
    maxZoom: 15,
    opacity: 0.7,
    }),
  })

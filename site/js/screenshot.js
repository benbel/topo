const layersSelector = [
  ".leaflet-tile-pane img",
  ".leaflet-overlay-pane img",
  ".leaflet-overlay-pane svg",
  ".leaflet-shadow-pane img",
  ".leaflet-marker-pane img",
  ".leaflet-marker-pane .map-label",
  ].join(", ")

const opacityOf = (element, root) => {
  let opacity = 1
  let current = element
  while (current !== null && current !== root) {
    opacity *= Number(getComputedStyle(current).opacity)
    current = current.parentElement
    }
  return opacity
  }

const loadImage = (source) => new Promise((resolve, reject) => {
  const image = new Image()
  image.addEventListener("load", () => resolve(image))
  image.addEventListener("error", () => reject(new Error("could not render a map layer")))
  image.src = source
  })

const svgImage = (svg) => {
  const copy = svg.cloneNode(true)
  copy.removeAttribute("style")
  return loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy)))
  }

const drawLabel = (context, element, box) => {
  context.font = getComputedStyle(element).font
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.fillStyle = getComputedStyle(element).backgroundColor
  context.beginPath()
  context.roundRect(box.x, box.y, box.width, box.height, Math.min(box.width, box.height) / 2)
  context.fill()
  context.fillStyle = getComputedStyle(element).color
  context.fillText(element.textContent, box.x + box.width / 2, box.y + box.height / 2)
  }

const drawElement = async (context, element, root, origin) => {
  const rect = element.getBoundingClientRect()
  const box = { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height }
  if (box.width === 0 || box.height === 0) {
    return
    }
  context.globalAlpha = opacityOf(element, root)
  if (element.classList.contains("map-label")) {
    drawLabel(context, element, box)
    return
    }
  const isSvg = element.tagName.toLowerCase() === "svg"
  if (!isSvg && (!element.complete || element.naturalWidth === 0)) {
    return
    }
  const image = isSvg ? await svgImage(element) : element
  context.imageSmoothingEnabled = !element.classList.contains("viewshed")
  context.drawImage(image, box.x, box.y, box.width, box.height)
  }

export const screenshot = async (map) => {
  const root = map.getContainer()
  const origin = root.getBoundingClientRect()
  const ratio = window.devicePixelRatio || 1
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(origin.width * ratio)
  canvas.height = Math.round(origin.height * ratio)
  const context = canvas.getContext("2d")
  context.scale(ratio, ratio)
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, origin.width, origin.height)
  const elements = Array.from(root.querySelectorAll(layersSelector))
  for (const element of elements) {
    await drawElement(context, element, root, origin)
    }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"))
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = "topo-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".png"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

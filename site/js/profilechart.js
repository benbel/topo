const width = 800
const height = 170
const margin = { left: 46, right: 10, top: 10, bottom: 22 }

const scaleOf = (profile) => {
  const values = profile.samples.flatMap((point) => [point.ground, point.top, point.sight])
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = Math.max(5, (high - low) * 0.08)
  return {
    x: (distance) => margin.left + (width - margin.left - margin.right) * distance / profile.length,
    y: (value) => height - margin.bottom - (height - margin.top - margin.bottom) * (value - low + pad) / (high - low + 2 * pad),
    low,
    high,
    }
  }

const pointsOf = (samples, scale, key) => (
  samples
  .map((point) => scale.x(point.distance).toFixed(1) + "," + scale.y(point[key]).toFixed(1))
  .join(" ")
  )

const formatDistance = (metres) => (
  metres >= 1000
  ? (metres / 1000).toFixed(2) + " km"
  : metres.toFixed(0) + " m"
  )

export const profileSvg = (profile, withSurface) => {
  const scale = scaleOf(profile)
  const first = profile.samples[0]
  const last = profile.samples[profile.samples.length - 1]
  const base = height - margin.bottom
  const groundArea = [
    scale.x(0).toFixed(1) + "," + base,
    pointsOf(profile.samples, scale, "ground"),
    scale.x(profile.length).toFixed(1) + "," + base,
    ].join(" ")
  const sightColour = profile.clear ? "#15803d" : "#dc2626"
  const obstacle = (
    profile.clear || profile.obstacle === undefined
    ? ""
    : "<circle cx=\"" + scale.x(profile.obstacle.distance).toFixed(1) + "\" cy=\"" + scale.y(profile.obstacle.top).toFixed(1) + "\" r=\"4\" fill=\"#dc2626\"/>"
    )
  const surface = (
    withSurface
    ? "<polyline points=\"" + pointsOf(profile.samples, scale, "top") + "\" fill=\"none\" stroke=\"#3f6212\" stroke-width=\"1\"/>"
    : ""
    )
  return [
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " + width + " " + height + "\" preserveAspectRatio=\"none\">",
    "<polygon points=\"" + groundArea + "\" fill=\"#d6c7a8\" stroke=\"#8a7350\" stroke-width=\"1\"/>",
    surface,
    "<line x1=\"" + scale.x(0) + "\" y1=\"" + scale.y(first.sight) + "\" x2=\"" + scale.x(profile.length) + "\" y2=\"" + scale.y(last.sight) + "\" stroke=\"" + sightColour + "\" stroke-width=\"2\" stroke-dasharray=\"6 4\"/>",
    obstacle,
    "<text x=\"4\" y=\"" + (margin.top + 8) + "\" font-size=\"11\">" + scale.high.toFixed(0) + " m</text>",
    "<text x=\"4\" y=\"" + base + "\" font-size=\"11\">" + scale.low.toFixed(0) + " m</text>",
    "<text x=\"" + margin.left + "\" y=\"" + (height - 6) + "\" font-size=\"11\">A</text>",
    "<text x=\"" + (width - margin.right) + "\" y=\"" + (height - 6) + "\" font-size=\"11\" text-anchor=\"end\">B · " + formatDistance(profile.length) + "</text>",
    "</svg>",
    ].join("")
  }

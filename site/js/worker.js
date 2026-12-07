import { countVisible } from "./viewshed.js"
import { coverage, withinReach, classify, summarize, weights } from "./coverage.js"
import { reproject } from "./render.js"

const runCoverage = (job) => {
  const result = coverage(job.scene, job.origins)
  const area = job.area === null ? withinReach(job.scene, job.origins) : job.area
  const low = job.low === null ? null : coverage(job.low.scene, job.low.origins)
  const classes = classify(result, area, job.colouring, low)
  const totals = summarize(result, area, job.origins.length, low)
  const image = reproject(job.grid, classes, job.palette)
  postMessage({ kind: "done", totals, image }, [image.pixels.buffer])
  }

const runBest = (job) => {
  const stamp = new Int32Array(job.scene.width * job.scene.height)
  const weight = weights[job.weighting]
  const results = job.candidates.map((candidate, index) => {
    if (index % 10 === 0) {
      postMessage({ kind: "progress", done: index, total: job.candidates.length })
      }
    return countVisible(job.scene, candidate, job.mask, job.rect, stamp, index + 1, weight)
    })
  postMessage({ kind: "done", results })
  }

const jobs = {
  coverage: runCoverage,
  best: runBest,
  }

addEventListener("message", (event) => jobs[event.data.kind](event.data))

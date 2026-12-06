import { viewshed, countVisible } from "./viewshed.js"
import { reproject } from "./render.js"

const runViewshed = (job) => {
  const visible = (
    viewshed(job.scene, job.origin)
    .map((value, index) => (job.mask === null ? value : value * job.mask[index]))
    )
  const count = visible.reduce((sum, value) => sum + value, 0)
  const image = reproject(job.grid, visible, job.color)
  postMessage({ kind: "done", count, image }, [image.pixels.buffer])
  }

const runBest = (job) => {
  const stamp = new Int32Array(job.scene.width * job.scene.height)
  const counts = job.candidates.map((candidate, index) => {
    if (index % 10 === 0) {
      postMessage({ kind: "progress", done: index, total: job.candidates.length })
      }
    return countVisible(job.scene, candidate, job.mask, job.rect, stamp, index + 1)
    })
  postMessage({ kind: "done", counts })
  }

const jobs = {
  viewshed: runViewshed,
  best: runBest,
  }

addEventListener("message", (event) => jobs[event.data.kind](event.data))

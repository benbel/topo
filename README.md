# topo

Static line-of-sight tool on IGN data, for mainland France.

- Base layers: IGN map, aerial photos, relief shading, contour lines.
- What does a point see: viewshed from an observer standing on the ground.
- Where is a point seen from: reverse viewshed, observers standing on the ground anywhere around.
- Best spot in B to see A: tests a lattice of candidate points in zone B and ranks them by visible area of zone A.
- Terrain only, or terrain plus buildings and trees.
- Coordinates shown and entered in MGRS.

Elevation comes from the IGN Géoplateforme WMS (`data.geopf.fr/wms-r`) as raw 32-bit floats in Lambert-93:
`ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES` for the terrain, `ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS` for the surface.
Lines of sight account for earth curvature and atmospheric refraction (k = 0.13).

## Run locally

```bash
python3 -m http.server --directory site 8000
```

## Test

```bash
npm test
```

## Deploy

Pushing to `main` runs the tests and publishes `site/` to GitHub Pages.
In the repository settings, Pages must use "GitHub Actions" as its source.

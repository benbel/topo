# topo

Static line-of-sight tool on IGN data, for mainland France.

- Base layers: IGN map and map HD, aerial and infrared photos, HD relief, LiDAR HD terrain and surface relief; overlays for relief shading, contour lines, drone restrictions and an MGRS grid.
- What does a point see: viewshed from an observer standing on the ground, with hidden ground tinted and optional colouring by distance.
- Where is a point seen from: reverse viewshed, observers standing on the ground anywhere around.
- Several points: combined coverage, optionally coloured by how many points see each place.
- Profile between two points: terrain, line of sight, clearance and the obstacle if any.
- Best spot in B to see A: candidate lattice in zone B scored by visible area of zone A (optionally weighting closer ground more), refined around the leaders, top 3 spread-apart spots.
- Zones drawn freehand (drag) or as polygons (click, double-click).
- Terrain only, or terrain plus buildings and trees.
- MGRS coordinates and ground elevation under the cursor.
- Screenshot of the map without the interface.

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

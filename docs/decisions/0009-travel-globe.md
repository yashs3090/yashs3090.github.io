# 0009 — /travel is a lazy-loaded WebGL globe (react-globe.gl)

**Status:** Accepted
**Date:** 2026-12-24

## Context

`/travel` is a personal page: a 3D globe, like an in-flight map, with visited countries
filled and visited cities pinned. It has to look polished in both themes, run on phones, and
add nothing to the cost of `/resume`, the page recruiters load.

## Decision

- **react-globe.gl** (globe.gl on three.js) draws the globe. Every country is a polygon
  with its border stroked. Visited countries are filled (near-black in light mode, white in
  dark mode) and sit slightly raised. The overview has no pins and no route lines: it stays
  clean. Clicking a visited country, or picking it in the list, flies the camera in. The
  zoom level comes from the size of the country's main landmass. Only then do that
  country's markers drop in.
- **Markers are HTML, not WebGL.** They use globe.gl's `htmlElements` layer: cities get a
  gold map-tack (a ball on a steel needle) drawn in SVG, and special places (`landmarks`)
  get a round badge with their own icon from `components/travel/pin-icons.ts`. HTML was
  chosen because globe.gl's 3D text font has no accented glyphs (Málaga and Córdoba
  rendered broken), and because fixed-pixel DOM markers stay the same size at every zoom
  level. WebGL markers are sized in degrees, so a pin sized for the US view would cover
  Belgium.
- **The selection lives in the URL** (`/travel?country=Spain`), so a zoomed-in view can be
  linked to.
- **Code-split.** `routes/Travel.tsx` loads `components/travel/TravelGlobe.tsx` with
  `React.lazy`. three.js and globe.gl make up the `TravelGlobe-*.js` chunk (~570 KB gzipped),
  which only downloads on `/travel`. The main bundle is unchanged.
- **Map data: simplified first, detail on zoom.** We need world-atlas 50m, because 110m drops
  countries people actually visit (Singapore, Monaco, Hong Kong, Macao, Saint Lucia). But
  triangulating all ~80k points of 50m on the main thread was most of the time-to-globe. So
  `scripts/build-world.mjs` builds `src/assets/world-simplified.json` once: every country,
  ~15k points, 73 KB gzipped instead of 236 KB. That file is what gets drawn first. The full
  50m file loads in the background when the browser is idle, and then:
  - the **selected** country's shapes are swapped to full detail immediately;
  - the **rest of the globe** is upgraded to full detail progressively, which Yash asked
    for. Countries are swapped in batches of at most `UPGRADE_BATCH_POINTS` (5,000) points,
    one batch per idle period, and batches pause while the globe is being dragged. Swapping
    the whole world in one update was tried on paper and rejected: it repeats the full
    ~80k-point triangulation in one main-thread block, which shows up as a visible freeze a
    second or two after the globe appears, often mid-drag.
  globe.gl tracks each polygon by its own ID, so only swapped countries are rebuilt.
  Transitions are switched off while the upgrade runs, because a swapped country is a new
  object to globe.gl and would otherwise visibly grow in from the surface.
- **The download starts with the route, not the globe.** `components/travel/world-data.ts`
  has no heavy imports, so `routes/Travel.tsx` can start the simplified-map fetch the moment
  `/travel` opens, in parallel with the lazy globe chunk. Before this, the fetch only started
  after the chunk had loaded and mounted. Both maps are emitted as static assets (`?url`),
  because parsing JSON from a fetch is much cheaper than parsing it as a JS literal.
- **Colors are tokens.** WebGL cannot read `var()`, so the component reads the `--globe-*`
  tokens with `getComputedStyle` and reads them again when the theme changes. It watches
  `data-theme` with a MutationObserver plus the OS media query; see `useResolvedTheme` in
  `src/lib/use-media.ts`. Those tokens must stay `#rrggbb`, because the component builds the
  translucent variants itself: globe.gl's color parser does not understand `color-mix()`.
- **The list next to the globe is the accessible way in.** The canvas is `aria-hidden` and
  cannot be reached by keyboard, so every country is a real `<button aria-pressed>` that
  flies the globe to it.
- **Reduced motion** turns off auto-rotate, the marker drop-in, the intro animation and the
  fly-to transitions.

## Consequences

- Adding a trip is a data edit in `src/content/travel.ts`. `country` must exactly match a
  world-atlas `properties.name`. A mismatch does not throw: the country stays unfilled, and
  in dev the console names it.
- After upgrading `world-atlas`, re-run `node scripts/build-world.mjs`. The script fails if
  any country loses its shape; raise `KEEP` if it does. Polygon cap curvature is left at the
  library default (5°): a lower value means more triangles for no visible gain.
- `three` is a direct dependency only so its types and `MeshPhongMaterial` can be imported.
  It is pinned to the range globe.gl wants so npm dedupes it. **If the versions drift, two
  copies of three.js ship and the material may not render.** Check with `npm ls three` after
  upgrading either package.
- Every accessor passed to `<Globe>` is memoised. globe.gl rebuilds a layer whenever any of
  its accessor props changes identity, and the polygon layer holds every country on Earth.
  Passing inline lambdas makes every hover re-triangulate the whole world.
- World-atlas draws some territories separately (Hong Kong, Macao). A visit's `also` list
  fills them as part of the parent country without counting them as extra countries.
- Adding Travel to the header made a third nav link, which no longer fits on one line below
  ~30rem. Below that width the header wraps: the nav and the toggle move to a second row.

## Alternatives considered

- **Dotted land (hexPolygons) with arcs from home** was the first version. It was dropped at
  Yash's request: country borders were wanted, and route lines read as noise.
- **d3-geo orthographic projection on a 2D canvas.** About 50 KB and simple to theme, but it
  is a flat projection with no lighting, atmosphere or depth, so it does not have the 3D
  in-flight-map look this page is for.
- **cobe.** Tiny and attractive, but it can only show dots and markers. It cannot fill country
  shapes, which is the main thing this page needs.
- **Mapbox / Google globe views.** They need API keys, and nothing secret can go in this repo
  (CLAUDE.md, constraint 4). They would also add a third-party runtime dependency to a static
  site.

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
- **Map data is a fetched asset, not an import.** `world-atlas/countries-50m.json?url` makes
  Vite emit the file as a static asset, and the component fetches it. Inlining ~750 KB of JSON
  into the JS chunk would make the browser parse it as a JS literal. The 50m dataset is used
  instead of 110m because 110m leaves out small countries people actually visit (Singapore,
  Malta, Bahrain, Monaco…).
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

/**
 * Builds src/assets/world-simplified.json — the low-detail country map the
 * /travel globe draws first.
 *
 * Why: world-atlas 50m (~100k vertices) is the coarsest dataset that still
 * has Singapore, Monaco, Hong Kong, Macao, Saint Lucia… but triangulating
 * all of it on the main thread is what made the globe slow to appear. At
 * globe scale the detail is invisible, so we keep every country but drop
 * most vertices. The full 50m shape of a single country is swapped in when
 * it is zoomed into (see TravelGlobe.tsx).
 *
 * Run after upgrading world-atlas:  node scripts/build-world.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature, quantize } from 'topojson-client';
import { presimplify, quantile, simplify } from 'topojson-simplify';

const require = createRequire(import.meta.url);
const source = require.resolve('world-atlas/countries-50m.json');
const out = new URL('../src/assets/world-simplified.json', import.meta.url);

/**
 * Fraction of points to KEEP, by importance (quantile's p is the share kept,
 * not dropped). Arc endpoints are always kept, so tiny countries survive.
 */
const KEEP = 0.15;
/** Re-quantization grid: 1e5 steps ≈ 400 m, fine enough for Monaco. */
const QUANTIZE = 1e5;

const topology = JSON.parse(readFileSync(source, 'utf8'));
const prepared = presimplify(topology);
const simplified = simplify(prepared, quantile(prepared, KEEP));

// presimplify stores a weight as a third coordinate on every point; strip it.
for (const arc of simplified.arcs) {
  for (const point of arc) point.length = 2;
}
// presimplify also un-quantized the coordinates into absolute floats, which
// is what made a naive output larger than its input. Re-quantize so arcs are
// delta-encoded integers again.
delete simplified.transform;
const output = quantize(simplified, QUANTIZE);

// Every country must still have a drawable ring (≥ 4 points, closed).
for (const country of feature(output, output.objects.countries).features) {
  const g = country.geometry;
  const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : [];
  if (!rings.some((ring) => ring.length >= 4)) {
    throw new Error(`${country.properties.name} lost its shape — raise KEEP`);
  }
}

mkdirSync(new URL('.', out), { recursive: true });
writeFileSync(out, JSON.stringify(output));

const count = (t) => t.arcs.reduce((n, arc) => n + arc.length, 0);
console.log(
  `world-simplified.json: ${simplified.objects.countries.geometries.length} countries, ` +
    `${count(topology)} → ${count(output)} arc points, ` +
    `${(JSON.stringify(output).length / 1024).toFixed(0)} KB`,
);

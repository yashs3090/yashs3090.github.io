import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { MeshPhongMaterial } from 'three';
import { feature } from 'topojson-client';
import type { Feature, Geometry, Position } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

import type { City, LandmarkKind, PinIcon, Visit } from '../../content/travel';
import { usePrefersReducedMotion, useResolvedTheme } from '../../lib/use-media';
import { iconSvg } from './pin-icons';
import { loadDetailedWorld, loadSimplifiedWorld } from './world-data';

type CountryFeature = Feature<Geometry, { name: string }>;
type WorldTopology = Topology<{ countries: GeometryCollection<{ name: string }> }>;

function toCountries(data: unknown): CountryFeature[] {
  const topology = data as WorldTopology;
  return feature(topology, topology.objects.countries).features as CountryFeature[];
}

/** Run when the browser is idle, so background work never janks a drag. */
function whenIdle(task: () => void): () => void {
  // Safari only shipped requestIdleCallback recently; the DOM types assume
  // it always exists, hence the typeof check rather than `in`.
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, 1500);
  return () => window.clearTimeout(id);
}

interface Pin extends City {
  /** The visit this pin belongs to (its `country`). */
  country: string;
  kind: 'city' | LandmarkKind;
  icon?: PinIcon;
}

interface Focus {
  lat: number;
  lng: number;
  /** Camera altitude that frames the country. */
  altitude: number;
}

interface Palette {
  ocean: string;
  oceanGlow: string;
  land: string;
  border: string;
  visited: string;
  visitedSide: string;
  atmosphere: string;
}

export interface TravelGlobeProps {
  visits: Visit[];
  /** Where the globe faces on first load. */
  home: City;
  selected: string | null;
  onSelect: (country: string | null) => void;
}

const NO_PINS: Pin[] = [];
/** Max points re-triangulated per idle period during the background upgrade. */
const UPGRADE_BATCH_POINTS = 5000;

/** Camera distance in globe radii above the surface. */
const ALTITUDE_OVERVIEW = 1.9;
/** Zoom limits when framing a country: Singapore at the low end, the US at the high. */
const ALTITUDE_FOCUS_MIN = 0.12;
const ALTITUDE_FOCUS_MAX = 1.5;
const FLY_MS = 1200;
/** Auto-rotation resumes this long after the visitor lets go. */
const IDLE_RESUME_MS = 4000;

/**
 * WebGL cannot read CSS custom properties, so the palette is pulled out of
 * tokens.css by name and re-read whenever the theme flips. The tokens stay the
 * single source of truth; nothing here is a hardcoded color. (The pins are
 * HTML, so they are styled in global.css directly.)
 */
function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    ocean: token('--globe-ocean'),
    oceanGlow: token('--globe-ocean-glow'),
    land: token('--globe-land'),
    border: token('--globe-border'),
    visited: token('--globe-visited'),
    visitedSide: token('--globe-visited-side'),
    atmosphere: token('--globe-atmosphere'),
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/**
 * Where to point the camera for a country and how close to get. Framed on its
 * main landmass; a city average would be dragged off (Anchorage and Hawaii
 * pull the US centre into the Pacific). Altitude grows with the country's
 * extent so Singapore and the US both fill the view.
 */
function focusFor(visit: Visit, shape?: CountryFeature): Focus | null {
  const bounds = shape ? shapeBounds(shape) : null;
  if (bounds) {
    const span = Math.max(bounds.latSpan, bounds.lngSpan * Math.cos((bounds.lat * Math.PI) / 180));
    const altitude = Math.min(ALTITUDE_FOCUS_MAX, Math.max(ALTITUDE_FOCUS_MIN, span / 32));
    return { lat: bounds.lat, lng: bounds.lng, altitude };
  }
  const places: City[] = [...visit.cities, ...(visit.landmarks ?? [])];
  if (places.length === 0) return null;
  return {
    lat: places.reduce((sum, c) => sum + c.lat, 0) / places.length,
    lng: places.reduce((sum, c) => sum + c.lng, 0) / places.length,
    altitude: 0.6,
  };
}

/**
 * Bounding box of the ring with the most vertices — a cheap stand-in for
 * "main landmass" that keeps overseas territories (and anything across the
 * antimeridian) out of the frame.
 */
function shapeBounds(
  shape: CountryFeature,
): { lat: number; lng: number; latSpan: number; lngSpan: number } | null {
  const geometry = shape.geometry;
  const polygons: Position[][][] =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  const largest = polygons
    .map((polygon) => polygon[0] ?? [])
    .reduce<Position[]>((best, ring) => (ring.length > best.length ? ring : best), []);
  if (largest.length === 0) return null;

  const lngs = largest.map((p) => p[0]);
  const lats = largest.map((p) => p[1]);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  return {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
    latSpan: maxLat - minLat,
    lngSpan: maxLng - minLng,
  };
}

/**
 * Builds one marker as plain DOM — globe.gl's HTML layer positions elements
 * itself, outside React. The element is centred on the coordinate, so the
 * tack sits in its top half with the needle's point exactly at the centre,
 * and the name hangs in the bottom half.
 *
 * The tack is drawn in a 24×48 box: a gold ball (centre 12,11; r 10) on a
 * steel needle ending at (12,47). Gradients live in one shared <defs>.
 */
function buildPin(pin: Pin, index: number, onClick: (el: HTMLElement) => void): HTMLElement {
  const el = document.createElement('div');
  el.className = `travel-pin travel-pin--${pin.kind}${pin.icon ? ' travel-pin--icon' : ''}`;
  // Names stay hidden until a pin is clicked — permanent labels crowd the
  // map. stopPropagation keeps the click from reaching the globe, whose
  // click handler would zoom back out.
  el.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick(el);
  });
  el.style.setProperty('--i', String(index));
  const occasion = pin.occasion
    ? `<span class="travel-pin__occasion">${iconSvg(pin.occasion.icon)}${escapeHtml(pin.occasion.label)}</span>`
    : '';
  const name = `<span class="travel-pin__name">${escapeHtml(pin.name)}${occasion}</span>`;

  // Special places are marked by their own icon — a round badge with a
  // point at the bottom — rather than a tack, so they read as different
  // from cities at a glance.
  if (pin.icon) {
    el.innerHTML =
      '<span class="travel-pin__shadow"></span>' +
      `<span class="travel-pin__body"><span class="travel-pin__badge">${iconSvg(pin.icon)}</span></span>` +
      name;
    return el;
  }

  el.innerHTML =
    '<span class="travel-pin__shadow"></span>' +
    '<span class="travel-pin__body travel-pin__body--tack">' +
    '<svg class="travel-pin__shape" viewBox="0 0 24 48" aria-hidden="true">' +
    '<path d="M11.1 19h1.8l-.6 27.4c0 .8-.6.8-.6 0z" fill="url(#travel-pin-needle)"/>' +
    '<circle cx="12" cy="11" r="10" fill="url(#travel-pin-gold)"/>' +
    '<circle cx="12" cy="11" r="9.6" fill="none" stroke="url(#travel-pin-edge)" stroke-width="0.8"/>' +
    '<ellipse cx="8.4" cy="6.8" rx="3.6" ry="2.4" fill="url(#travel-pin-gloss)" transform="rotate(-30 8.4 6.8)"/>' +
    '</svg>' +
    '</span>' +
    name;
  return el;
}

export function TravelGlobe({ visits, home, selected, onSelect }: TravelGlobeProps) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const resumeTimer = useRef<number | undefined>(undefined);
  /** True while the visitor is dragging; background upgrades wait for it. */
  const interacting = useRef(false);
  // Read inside OrbitControls listeners, which are attached once and would
  // otherwise see a stale `selected` from the first render.
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [countries, setCountries] = useState<CountryFeature[]>([]);
  /** Full-detail shapes by name, once the background download lands. */
  const [detailed, setDetailed] = useState<Map<string, CountryFeature> | null>(null);
  /** Countries already swapped to full detail by the background upgrade. */
  const [upgraded, setUpgraded] = useState<ReadonlySet<string>>(() => new Set());
  const [loadFailed, setLoadFailed] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);

  const theme = useResolvedTheme();
  const reducedMotion = usePrefersReducedMotion();
  // Read during render on purpose: by the time the theme hook reports a
  // change, the new data-theme attribute is already on <html>. `theme` is
  // the cache key, not an input.
  const palette = useMemo(readPalette, [theme]);

  // ---- data ----
  // The simplified map is what gets drawn. The route usually started this
  // request already (see Travel.tsx); here it just picks up the result.
  useEffect(() => {
    let cancelled = false;
    loadSimplifiedWorld()
      .then((data) => {
        if (!cancelled) setCountries(toCountries(data));
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Once the globe is drawn, fetch the detailed map in the background. The
  // selected country is swapped to it immediately; every other country is
  // upgraded progressively below.
  const fetchDetailed = useCallback(() => {
    loadDetailedWorld()
      .then((data) => {
        setDetailed((current) => current ?? new Map(toCountries(data).map((c) => [c.properties.name, c])));
      })
      .catch(() => {
        // Not fatal: zoomed-in countries just keep their simplified borders.
      });
  }, []);

  useEffect(() => {
    if (countries.length === 0) return;
    return whenIdle(fetchDetailed);
  }, [countries, fetchDetailed]);

  // Progressive upgrade of the whole globe to full detail. Doing it in one go
  // re-triangulates ~80k points on the main thread — a visible freeze, very
  // likely while someone is dragging. Instead: small batches (by point
  // count, so Russia goes alone), one per idle period, skipped while the
  // globe is being dragged.
  useEffect(() => {
    if (!detailed || countries.length === 0) return;

    const pointCount = (c: CountryFeature) => {
      let n = 0;
      const walk = (a: unknown): void => {
        if (Array.isArray(a)) {
          if (typeof a[0] === 'number') n += 1;
          else a.forEach(walk);
        }
      };
      walk((c.geometry as { coordinates?: unknown }).coordinates);
      return n;
    };

    const queue = countries.map((c) => c.properties.name).filter((name) => detailed.has(name));
    let cancel: (() => void) | undefined;
    let next = 0;

    const step = () => {
      if (interacting.current) {
        cancel = whenIdle(step);
        return;
      }
      const batch: string[] = [];
      let budget = UPGRADE_BATCH_POINTS;
      while (next < queue.length && (batch.length === 0 || budget > 0)) {
        const name = queue[next++];
        batch.push(name);
        budget -= pointCount(detailed.get(name)!);
      }
      setUpgraded((current) => new Set([...current, ...batch]));
      if (next < queue.length) cancel = whenIdle(step);
    };

    cancel = whenIdle(step);
    return () => cancel?.();
  }, [detailed, countries]);

  const upgrading = detailed !== null && upgraded.size < detailed.size;

  // Someone picked a country before the idle fetch ran: start it now.
  useEffect(() => {
    if (selected && !detailed) fetchDetailed();
  }, [selected, detailed, fetchDetailed]);

  /** Shape name → the visit it belongs to (Hong Kong → China, etc.). */
  const visitByShape = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of visits) {
      map.set(v.country, v.country);
      for (const extra of v.also ?? []) map.set(extra, v.country);
    }
    return map;
  }, [visits]);

  // Catch typos in content/travel.ts early: a misspelt country silently stays
  // unfilled, which is easy to miss on a spinning globe.
  useEffect(() => {
    if (!import.meta.env.DEV || countries.length === 0) return;
    const known = new Set(countries.map((c) => c.properties.name));
    for (const name of visitByShape.keys()) {
      if (!known.has(name)) {
        console.warn(
          `[travel] "${name}" is not a world-atlas country name, so it will not be filled. ` +
            'See the note at the top of src/content/travel.ts.',
        );
      }
    }
  }, [countries, visitByShape]);

  // Shape names belonging to the selected visit (China → China, Hong Kong,
  // Macao).
  const selectedShapes = useMemo(() => {
    const visit = selected ? visits.find((v) => v.country === selected) : undefined;
    return new Set(visit ? [visit.country, ...(visit.also ?? [])] : []);
  }, [visits, selected]);

  // What the globe draws: the simplified world, with full-detail shapes for
  // the selected country and for everything the upgrade has reached. Every other feature keeps
  // its object identity, so globe.gl rebuilds only the swapped ones.
  const shownCountries = useMemo(() => {
    if (!detailed) return countries;
    return countries.map((c) => {
      const name = c.properties.name;
      return upgraded.has(name) || selectedShapes.has(name) ? (detailed.get(name) ?? c) : c;
    });
  }, [countries, detailed, upgraded, selectedShapes]);

  // Pins exist only for the selected country: the overview stays clean, and
  // a country's places drop in as the camera arrives. Landmarks come last so
  // their bigger icon pins draw over any city at the same spot (Colosseum
  // over Rome).
  const selectedPins = useMemo<Pin[]>(() => {
    const visit = selected ? visits.find((v) => v.country === selected) : undefined;
    if (!visit) return NO_PINS;
    return [
      ...visit.cities.map((c) => ({ ...c, country: visit.country, kind: 'city' as const })),
      ...(visit.landmarks ?? []).map((l) => ({ ...l, country: visit.country })),
    ];
  }, [visits, selected]);

  const focus = useMemo<Focus | null>(() => {
    if (!selected) return null;
    const visit = visits.find((v) => v.country === selected);
    const shape =
      detailed?.get(selected) ?? countries.find((c) => c.properties.name === selected);
    return visit ? focusFor(visit, shape) : null;
  }, [selected, visits, countries, detailed]);

  // ---- material ----
  // One material for the life of the component; the theme only changes its
  // colors. Recreating it would make the globe flash on every toggle.
  const material = useMemo(() => new MeshPhongMaterial({ shininess: 6 }), []);
  useEffect(() => {
    material.color.set(palette.ocean);
    material.emissive.set(palette.oceanGlow);
    material.emissiveIntensity = 0.25;
    material.needsUpdate = true;
  }, [material, palette]);
  useEffect(() => () => material.dispose(), [material]);

  // ---- sizing ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ---- motion ----
  const setAutoRotate = useCallback(
    (on: boolean) => {
      const controls = globeRef.current?.controls();
      if (controls) controls.autoRotate = on && !reducedMotion;
    },
    [reducedMotion],
  );

  const handleGlobeReady = useCallback(() => {
    const globe = globeRef.current;
    if (!globe) return;
    const controls = globe.controls();
    controls.autoRotateSpeed = 0.35;
    controls.enablePan = false;
    // Globe radius is 100 scene units; keep the camera from clipping into
    // the surface or drifting so far out the globe becomes a dot.
    controls.minDistance = 108;
    controls.maxDistance = 520;

    // Pause the spin while someone is holding the globe; resume once idle.
    controls.addEventListener('start', () => {
      interacting.current = true;
      window.clearTimeout(resumeTimer.current);
      controls.autoRotate = false;
    });
    controls.addEventListener('end', () => {
      interacting.current = false;
      window.clearTimeout(resumeTimer.current);
      // Stay put while a country is selected; spinning away from it would
      // undo the visitor's choice.
      resumeTimer.current = window.setTimeout(
        () => setAutoRotate(selectedRef.current === null),
        IDLE_RESUME_MS,
      );
    });

    // A deep link (?country=…) may already have chosen a country.
    if (!selectedRef.current) {
      globe.pointOfView({ lat: home.lat - 10, lng: home.lng, altitude: ALTITUDE_OVERVIEW }, 0);
      setAutoRotate(true);
    }
  }, [home, setAutoRotate]);

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  // Fly to the selected country; drift back out when cleared.
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    window.clearTimeout(resumeTimer.current);
    const duration = reducedMotion ? 0 : FLY_MS;

    if (!selected) {
      const { lat, lng } = globe.pointOfView();
      globe.pointOfView({ lat, lng, altitude: ALTITUDE_OVERVIEW }, duration);
      setAutoRotate(true);
      return;
    }

    if (!focus) return;
    setAutoRotate(false);
    globe.pointOfView(focus, duration);
  }, [selected, focus, reducedMotion, setAutoRotate, size.width]);

  // ---- accessors ----
  // globe.gl re-runs a layer whenever any of its accessor props changes
  // identity, and the polygon layer holds every country on Earth — so
  // everything is memoised, and hovering only re-runs the altitude accessor.
  const accessors = useMemo(() => {
    const shapeName = (d: object) => (d as CountryFeature).properties.name;
    const visitOf = (d: object) => visitByShape.get(shapeName(d));
    const tooltip = (title: string, detail: string) =>
      `<div class="travel-tooltip"><strong>${escapeHtml(title)}</strong>` +
      (detail ? `<span>${escapeHtml(detail)}</span>` : '') +
      '</div>';
    // Country tooltip: up to five place names, then a count, so the US
    // tooltip does not become a paragraph.
    const summary = (visit: Visit) => {
      const names = visit.cities.map((c) => c.name);
      const special = visit.landmarks?.length ?? 0;
      return [
        names.slice(0, 5).join(' · '),
        names.length > 5 ? `+${names.length - 5} more` : '',
        special ? `${special} special place${special === 1 ? '' : 's'}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    };

    return {
      visitOf,
      fill: (d: object) => (visitOf(d) ? palette.visited : palette.land),
      side: (d: object) => (visitOf(d) ? palette.visitedSide : palette.land),
      stroke: () => palette.border,
      countryLabel: (d: object) => {
        const country = visitOf(d);
        const visit = country ? visits.find((v) => v.country === country) : undefined;
        return visit
          ? tooltip(visit.label ?? visit.country, summary(visit))
          : tooltip(shapeName(d), '');
      },
      pinLat: (d: object) => (d as Pin).lat,
      pinLng: (d: object) => (d as Pin).lng,
    };
  }, [visits, visitByShape, palette]);

  // At most one name is shown at a time: clicking a pin opens its name and
  // closes any other; clicking the open pin again closes it.
  const openPin = useRef<HTMLElement | null>(null);
  const togglePinName = useCallback((el: HTMLElement) => {
    const previous = openPin.current;
    previous?.classList.remove('travel-pin--open');
    if (previous === el) {
      openPin.current = null;
      return;
    }
    el.classList.add('travel-pin--open');
    openPin.current = el;
  }, []);

  const pinElement = useMemo(() => {
    openPin.current = null;
    return (d: object) => buildPin(d as Pin, selectedPins.indexOf(d as Pin), togglePinName);
  }, [selectedPins, togglePinName]);

  const pinVisibility = useCallback((el: HTMLElement, visible: boolean) => {
    el.dataset.hidden = visible ? 'false' : 'true';
  }, []);

  // No tooltip on the country you are already zoomed into: you know where
  // you are, and it would sit on top of the pins you came to look at.
  const countryLabel = useCallback(
    (d: object) => (accessors.visitOf(d) === selected && selected ? '' : accessors.countryLabel(d)),
    [accessors, selected],
  );

  const polygonAltitude = useCallback(
    (d: object) => {
      const country = accessors.visitOf(d);
      if (!country) return 0.004;
      // Lifted less when zoomed in, or the extruded sides dominate the view.
      if (country === selected) return 0.008;
      return country === hovered ? 0.03 : 0.012;
    },
    [accessors, selected, hovered],
  );

  const handlePolygonHover = useCallback(
    (d: object | null) => setHovered(d ? (accessors.visitOf(d) ?? null) : null),
    [accessors],
  );

  const handlePolygonClick = useCallback(
    (d: object) => {
      // Only visited countries have anything to zoom into.
      const country = accessors.visitOf(d);
      if (!country) return;
      onSelect(country === selected ? null : country);
    },
    [accessors, onSelect, selected],
  );

  const handleGlobeClick = useCallback(() => onSelect(null), [onSelect]);

  return (
    <div className="travel-globe" ref={containerRef}>
      {/* Gradients for the gold pins. Defined once; every pin's SVG refers
          to them by id. Zero-size, not display:none, or some browsers drop
          the defs. */}
      <svg className="travel-globe__defs" width="0" height="0" aria-hidden="true">
        <defs>
          <radialGradient id="travel-pin-gold" cx="35%" cy="28%" r="75%">
            <stop offset="0%" style={{ stopColor: 'var(--globe-pin-gold-light)' }} />
            <stop offset="45%" style={{ stopColor: 'var(--globe-pin-gold)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--globe-pin-gold-dark)' }} />
          </radialGradient>
          <linearGradient id="travel-pin-edge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--globe-pin-gold-light)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--globe-pin-gold-dark)' }} />
          </linearGradient>
          <linearGradient id="travel-pin-needle" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--globe-pin-needle-dark)' }} />
            <stop offset="45%" style={{ stopColor: 'var(--globe-pin-needle-light)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--globe-pin-needle-dark)' }} />
          </linearGradient>
          <radialGradient id="travel-pin-gloss">
            <stop offset="0%" style={{ stopColor: 'var(--globe-pin-gloss)', stopOpacity: 0.85 }} />
            <stop offset="100%" style={{ stopColor: 'var(--globe-pin-gloss)', stopOpacity: 0 }} />
          </radialGradient>
        </defs>
      </svg>
      {loadFailed ? (
        <p className="travel-globe__status" role="status">
          The map data did not load. The list still has every place.
        </p>
      ) : null}
      {size.width > 0 && size.height > 0 ? (
        <Globe
          ref={globeRef}
          width={size.width}
          height={size.height}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          showAtmosphere
          atmosphereColor={palette.atmosphere}
          atmosphereAltitude={0.18}
          onGlobeReady={handleGlobeReady}
          animateIn={!reducedMotion}
          onGlobeClick={handleGlobeClick}
          // ---- every country, with borders; visited ones filled ----
          polygonsData={shownCountries}
          polygonCapColor={accessors.fill}
          polygonSideColor={accessors.side}
          polygonStrokeColor={accessors.stroke}
          polygonAltitude={polygonAltitude}
          // Instant while upgrading: swapped countries are new objects to
          // globe.gl and would otherwise visibly grow in from the surface.
          polygonsTransitionDuration={reducedMotion || upgrading ? 0 : 300}
          polygonLabel={countryLabel}
          onPolygonHover={handlePolygonHover}
          onPolygonClick={handlePolygonClick}
          // ---- the selected country's pins ----
          htmlElementsData={selectedPins}
          htmlLat={accessors.pinLat}
          htmlLng={accessors.pinLng}
          htmlAltitude={0.01}
          htmlElement={pinElement}
          htmlElementVisibilityModifier={pinVisibility}
          htmlTransitionDuration={0}
        />
      ) : null}
    </div>
  );
}

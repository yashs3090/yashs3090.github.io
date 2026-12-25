import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import { iconSvg } from '../components/travel/pin-icons';
import { loadSimplifiedWorld } from '../components/travel/world-data';
import { travel, visits, type City, type LandmarkKind } from '../content/travel';

/*
 * The globe pulls in three.js (~600 KB minified), so it is split into its own
 * chunk and only downloaded when someone opens /travel. /resume — the page
 * that actually has to load fast — never pays for it.
 */
const TravelGlobe = lazy(() =>
  import('../components/travel/TravelGlobe').then((m) => ({ default: m.TravelGlobe })),
);

const LANDMARK_GROUPS: { kind: LandmarkKind; label: string }[] = [
  { kind: 'wonder', label: 'Wonders' },
  { kind: 'park', label: 'Parks' },
  { kind: 'landmark', label: 'Landmarks' },
];

/**
 * The list is alphabetical by the name people see (label first, so "United
 * States" sorts under U by that spelling). Sorted here rather than in the
 * content module, so new trips can be appended there in any order.
 */
const displayName = (visit: (typeof visits)[number]) => visit.label ?? visit.country;
const sortedVisits = [...visits].sort((a, b) =>
  displayName(a).localeCompare(displayName(b), 'en', { sensitivity: 'base' }),
);

/** UN member states plus the two observer states. */
const WORLD_COUNTRIES = 195;

/**
 * Personal page — not part of the recruiter path. The globe is the
 * centrepiece, but the list beside it carries the same information as real
 * buttons: a WebGL canvas is not keyboard- or screen-reader-operable, so the
 * list is the accessible way to explore, and picking from it drives the globe.
 */
/** "· 🍁 Fall foliage" after a place's name, when the visit was well timed. */
function OccasionTag({ city }: { city: City }) {
  if (!city.occasion) return null;
  return (
    <span className="travel__occasion">
      {/* Static, first-party SVG markup from pin-icons.ts. */}
      <span
        className="travel__occasion-icon"
        dangerouslySetInnerHTML={{ __html: iconSvg(city.occasion.icon) }}
      />
      {city.occasion.label}
    </span>
  );
}

export function Travel() {
  // Start the map download now, alongside the lazy globe chunk, instead of
  // after the globe has loaded and mounted. Errors surface in the globe.
  useEffect(() => {
    loadSimplifiedWorld().catch(() => {});
  }, []);

  // The selection lives in the URL (?country=Spain) so a zoomed-in view can
  // be linked to directly. `replace` keeps each click out of the back stack.
  const [params, setParams] = useSearchParams();
  const requested = params.get('country');
  const selected = visits.some((v) => v.country === requested) ? requested : null;

  const setSelected = useCallback(
    (country: string | null) =>
      setParams(country ? { country } : {}, { replace: true, preventScrollReset: true }),
    [setParams],
  );
  // On phones the list sits below the globe, so opening a country from it
  // would zoom a globe that has been scrolled off screen. Bring it back
  // into view first. (Single-column layout = below the 56rem breakpoint.)
  const stageRef = useRef<HTMLDivElement>(null);
  const toggle = useCallback(
    (country: string) => {
      const opening = country !== selected;
      setSelected(opening ? country : null);
      if (opening && window.matchMedia('(max-width: 55.99rem)').matches) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        stageRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
    },
    [selected, setSelected],
  );

  const cityCount = visits.reduce((sum, v) => sum + v.cities.length, 0);
  const landmarks = visits.flatMap((v) => v.landmarks ?? []);
  const wonderCount = landmarks.filter((l) => l.kind === 'wonder').length;
  const parkCount = landmarks.filter((l) => l.kind === 'park').length;
  const share = Math.round((visits.length / WORLD_COUNTRIES) * 100);

  return (
    <section className="section travel" aria-labelledby="travel-heading">
      <div className="container">
        <header className="travel__header">
          <h1 id="travel-heading">Travel</h1>
          <p className="travel__lede">{travel.lede}</p>
          <dl className="travel__stats">
            <div>
              <dt>Countries</dt>
              <dd>{visits.length}</dd>
            </div>
            <div>
              <dt>Cities</dt>
              <dd>{cityCount}</dd>
            </div>
            {wonderCount > 0 ? (
              <div>
                <dt>Wonders</dt>
                <dd>{wonderCount}</dd>
              </div>
            ) : null}
            {parkCount > 0 ? (
              <div>
                <dt>Parks</dt>
                <dd>{parkCount}</dd>
              </div>
            ) : null}
            <div>
              <dt>Of the world</dt>
              <dd>{share}%</dd>
            </div>
          </dl>
        </header>

        <div className="travel__layout">
          <div className="travel__stage-wrap" ref={stageRef}>
            <div className="travel__stage" aria-hidden="true">
              <Suspense fallback={<div className="travel-globe travel-globe--loading" />}>
                <TravelGlobe
                  visits={visits}
                  home={travel.home}
                  selected={selected}
                  onSelect={setSelected}
                />
              </Suspense>
            </div>
            {/* On the globe itself, so zooming out is always within reach —
                on a phone the list can be a long scroll away. Outside the
                aria-hidden stage so it stays reachable by keyboard. */}
            {selected ? (
              <button
                type="button"
                className="button travel__zoom-out"
                onClick={() => setSelected(null)}
              >
                <span aria-hidden="true">←</span> All countries
              </button>
            ) : null}
          </div>

          <div className="travel__panel">
            <h2 className="travel__panel-title">Places</h2>
            <ul className="travel__list">
              {sortedVisits.map((visit) => {
                const active = visit.country === selected;
                const placeCount = visit.cities.length + (visit.landmarks?.length ?? 0);
                const panelId = `travel-places-${visit.country.replace(/\W+/g, '-').toLowerCase()}`;
                return (
                  <li key={visit.country}>
                    {/* One control does both jobs: expanding a country's places
                        here also zooms the globe to it, and collapsing zooms
                        back out — the list and the globe never disagree. */}
                    <button
                      type="button"
                      className="travel__country"
                      aria-expanded={placeCount > 0 ? active : undefined}
                      aria-pressed={placeCount > 0 ? undefined : active}
                      aria-controls={placeCount > 0 ? panelId : undefined}
                      onClick={() => toggle(visit.country)}
                    >
                      <span className="travel__country-name">{displayName(visit)}</span>
                      {placeCount > 0 ? (
                        <span className="travel__country-count">
                          {placeCount} {placeCount === 1 ? 'place' : 'places'}
                          <span className="travel__chevron" aria-hidden="true" />
                        </span>
                      ) : null}
                    </button>
                    {active && placeCount > 0 ? (
                      <div id={panelId} className="travel__places">
                      {visit.cities.length > 0 ? (
                        <ul className="travel__cities" aria-label="Cities">
                          {visit.cities.map((city) => (
                            <li key={city.name}>
                            {city.name}
                            <OccasionTag city={city} />
                          </li>
                          ))}
                        </ul>
                      ) : null}
                      {LANDMARK_GROUPS.map(({ kind, label }) => {
                        const group = visit.landmarks?.filter((l) => l.kind === kind) ?? [];
                        return group.length ? (
                          <ul key={kind} className="travel__landmarks" aria-label={label}>
                            {group.map((landmark) => (
                              <li key={landmark.name}>
                                {/* Static, first-party SVG markup from pin-icons.ts. */}
                                <span
                                  className="travel__landmark-icon"
                                  dangerouslySetInnerHTML={{ __html: iconSvg(landmark.icon) }}
                                />
                                {landmark.name}
                                <OccasionTag city={landmark} />
                              </li>
                            ))}
                          </ul>
                        ) : null;
                      })}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

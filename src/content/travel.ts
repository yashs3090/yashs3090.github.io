/**
 * Travel log, rendered as the globe on /travel.
 *
 * Adding a trip = appending to `visits` (or a place to an existing entry).
 *
 * `country` MUST match a `properties.name` in world-atlas/countries-50m.json
 * exactly — that is how the globe finds the shape to fill. Several differ
 * from everyday usage ("United States of America", "United Kingdom" not
 * "England", "Czechia", "Saint Lucia", "Bosnia and Herz."); use `label` for
 * a friendlier display name. A name that does not match is not an error:
 * the country simply stays unfilled, and in dev a console warning names it.
 * To list every valid name:
 *
 *   node -e "console.log(require('world-atlas/countries-50m.json').objects.countries.geometries.map(g=>g.properties.name).sort().join('\n'))"
 *
 * Coordinates are decimal degrees (south and west are negative). Two decimals
 * is plenty — that is ~1 km, far finer than a pin on a globe can show.
 *
 * PRIVACY: this ships in a public bundle. City-level is fine; do not add
 * anything finer (neighbourhoods, addresses, dates you were away from home).
 */

/** A named point on the map. */
export interface City {
  name: string;
  lat: number;
  lng: number;
  /** A well-timed visit, e.g. Oktoberfest or fall foliage. */
  occasion?: Occasion;
}

export interface Occasion {
  label: string;
  icon: PinIcon;
}

const OKTOBERFEST: Occasion = { label: 'Oktoberfest', icon: 'beer' };
const FALL_FOLIAGE: Occasion = { label: 'Fall foliage', icon: 'leaf' };

/** Icon drawn in the pin head — see src/components/travel/pin-icons.ts. */
export type PinIcon =
  | 'pisa'
  | 'colosseum'
  | 'pyramid'
  | 'great-wall'
  | 'tree'
  | 'mountain'
  | 'volcano'
  | 'dunes'
  | 'glacier'
  | 'ski'
  | 'coast'
  | 'joshua'
  | 'pitons'
  | 'palm'
  | 'rock'
  | 'waterfall'
  | 'stadium'
  | 'beer'
  | 'leaf';

export type LandmarkKind = 'wonder' | 'park' | 'landmark';

/** A special place: gets its own icon pin and its own group in the list. */
export interface Landmark extends City {
  kind: LandmarkKind;
  icon: PinIcon;
}

export interface Visit {
  /** Exact world-atlas country name — see the note at the top of this file. */
  country: string;
  /** Shown instead of `country`, e.g. 'United States'. */
  label?: string;
  /**
   * Extra world-atlas shapes to fill as part of this visit without counting
   * as separate countries — e.g. Hong Kong and Macao, which the dataset
   * draws separately from China.
   */
  also?: string[];
  cities: City[];
  landmarks?: Landmark[];
}

export interface TravelConfig {
  /** Where the globe faces on first load. */
  home: City;
  lede: string;
}

export const travel: TravelConfig = {
  home: { name: 'New York', lat: 40.71, lng: -74.01 },
  lede: 'Places I have been so far. Drag to spin the globe, or pick a country to zoom in.',
};

export const visits: Visit[] = [
  {
    country: 'United States of America',
    label: 'United States',
    cities: [
      { name: 'New York', lat: 40.71, lng: -74.01 },
      { name: 'Boston', lat: 42.36, lng: -71.06 },
      { name: 'Albany', lat: 42.65, lng: -73.76 },
      { name: 'Troy', lat: 42.73, lng: -73.69 },
      { name: 'Schenectady', lat: 42.81, lng: -73.94, occasion: FALL_FOLIAGE },
      { name: 'Buffalo', lat: 42.89, lng: -78.88 },
      { name: 'Burlington', lat: 44.48, lng: -73.21, occasion: FALL_FOLIAGE },
      { name: 'Bar Harbor', lat: 44.39, lng: -68.2 },
      { name: 'Norway, Maine', lat: 44.21, lng: -70.54 },
      { name: 'Atlanta', lat: 33.75, lng: -84.39 },
      { name: 'Savannah', lat: 32.08, lng: -81.09 },
      { name: 'Charleston', lat: 32.78, lng: -79.93 },
      { name: 'Greenville', lat: 34.85, lng: -82.4 },
      { name: 'Miami', lat: 25.76, lng: -80.19 },
      { name: 'Orlando', lat: 28.54, lng: -81.38 },
      { name: 'Chicago', lat: 41.88, lng: -87.63 },
      { name: 'New Orleans', lat: 29.95, lng: -90.07 },
      { name: 'Houston', lat: 29.76, lng: -95.37 },
      { name: 'Austin', lat: 30.27, lng: -97.74 },
      { name: 'Denver', lat: 39.74, lng: -104.99 },
      { name: 'Boulder', lat: 40.01, lng: -105.27 },
      { name: 'Cripple Creek', lat: 38.75, lng: -105.18 },
      { name: 'Phoenix', lat: 33.45, lng: -112.07 },
      { name: 'Las Vegas', lat: 36.17, lng: -115.14 },
      { name: 'Los Angeles', lat: 34.05, lng: -118.24 },
      { name: 'San Francisco', lat: 37.77, lng: -122.42 },
      { name: 'Anchorage', lat: 61.22, lng: -149.9 },
      { name: 'Big Island, Hawaii', lat: 19.6, lng: -155.52 },
    ],
    landmarks: [
      {
        name: 'Acadia',
        lat: 44.34,
        lng: -68.27,
        kind: 'park',
        icon: 'tree',
        occasion: FALL_FOLIAGE,
      },
      { name: 'Niagara Falls', lat: 43.08, lng: -79.07, kind: 'park', icon: 'waterfall' },
      { name: "Smugglers' Notch", lat: 44.55, lng: -72.79, kind: 'park', icon: 'mountain' },
      { name: 'Plattekill Mountain', lat: 42.29, lng: -74.65, kind: 'park', icon: 'ski' },
      { name: 'Congaree', lat: 33.78, lng: -80.78, kind: 'park', icon: 'tree' },
      { name: 'Stone Mountain', lat: 33.81, lng: -84.15, kind: 'park', icon: 'rock' },
      { name: 'Rocky Mountain', lat: 40.34, lng: -105.68, kind: 'park', icon: 'mountain' },
      { name: 'Flatirons', lat: 39.99, lng: -105.29, kind: 'park', icon: 'rock' },
      { name: 'Great Sand Dunes', lat: 37.79, lng: -105.59, kind: 'park', icon: 'dunes' },
      { name: 'Joshua Tree', lat: 33.87, lng: -115.9, kind: 'park', icon: 'joshua' },
      { name: 'Big Sur', lat: 36.27, lng: -121.81, kind: 'park', icon: 'coast' },
      { name: 'Portage Glacier', lat: 60.79, lng: -148.84, kind: 'park', icon: 'glacier' },
      { name: "Hawai'i Volcanoes", lat: 19.42, lng: -155.29, kind: 'park', icon: 'volcano' },
    ],
  },
  {
    country: 'Saint Lucia',
    cities: [],
    landmarks: [{ name: 'The Pitons', lat: 13.81, lng: -61.07, kind: 'park', icon: 'pitons' }],
  },
  {
    country: 'United Kingdom',
    cities: [
      { name: 'London', lat: 51.51, lng: -0.13 },
      { name: 'Cambridge', lat: 52.21, lng: 0.12 },
    ],
  },
  {
    country: 'France',
    cities: [
      { name: 'Paris', lat: 48.86, lng: 2.35 },
      { name: 'Lille', lat: 50.63, lng: 3.06 },
      { name: 'Nice', lat: 43.7, lng: 7.27 },
    ],
  },
  {
    country: 'Monaco',
    cities: [{ name: 'Monte Carlo', lat: 43.74, lng: 7.43 }],
  },
  {
    country: 'Belgium',
    cities: [
      { name: 'Brussels', lat: 50.85, lng: 4.35 },
      { name: 'Antwerp', lat: 51.22, lng: 4.4 },
      { name: 'Ghent', lat: 51.05, lng: 3.72 },
      { name: 'Bruges', lat: 51.21, lng: 3.22 },
    ],
  },
  {
    country: 'Netherlands',
    cities: [
      { name: 'Amsterdam', lat: 52.37, lng: 4.9 },
      { name: 'Rotterdam', lat: 51.92, lng: 4.48 },
    ],
  },
  {
    country: 'Germany',
    cities: [{ name: 'Munich', lat: 48.14, lng: 11.58, occasion: OKTOBERFEST }],
  },
  {
    country: 'Czechia',
    cities: [{ name: 'Prague', lat: 50.08, lng: 14.44 }],
  },
  {
    country: 'Spain',
    cities: [
      { name: 'Madrid', lat: 40.42, lng: -3.7 },
      { name: 'Barcelona', lat: 41.39, lng: 2.17 },
      { name: 'Valencia', lat: 39.47, lng: -0.38 },
      { name: 'Seville', lat: 37.39, lng: -5.98 },
      { name: 'Córdoba', lat: 37.88, lng: -4.78 },
      { name: 'Málaga', lat: 36.72, lng: -4.42 },
      { name: 'Nerja', lat: 36.76, lng: -3.87 },
      { name: 'Ibiza', lat: 38.91, lng: 1.43 },
    ],
    landmarks: [
      { name: 'Santiago Bernabéu', lat: 40.45, lng: -3.69, kind: 'landmark', icon: 'stadium' },
    ],
  },
  {
    country: 'Italy',
    cities: [
      { name: 'Rome', lat: 41.9, lng: 12.5 },
      { name: 'Naples', lat: 40.85, lng: 14.27 },
      { name: 'Capri', lat: 40.55, lng: 14.24 },
    ],
    landmarks: [
      { name: 'Leaning Tower of Pisa', lat: 43.72, lng: 10.4, kind: 'wonder', icon: 'pisa' },
      { name: 'Colosseum', lat: 41.89, lng: 12.49, kind: 'wonder', icon: 'colosseum' },
    ],
  },
  {
    country: 'India',
    cities: [
      { name: 'Mumbai', lat: 19.08, lng: 72.88 },
      { name: 'Delhi', lat: 28.61, lng: 77.21 },
      { name: 'Pune', lat: 18.52, lng: 73.86 },
      { name: 'Lonavala', lat: 18.75, lng: 73.41 },
      { name: 'Matheran', lat: 18.99, lng: 73.27 },
      { name: 'Palitana', lat: 21.52, lng: 71.83 },
      { name: 'Mysore', lat: 12.3, lng: 76.64 },
      { name: 'Ooty', lat: 11.41, lng: 76.7 },
      { name: 'Srinagar, Kashmir', lat: 34.08, lng: 74.8 },
    ],
  },
  {
    country: 'United Arab Emirates',
    cities: [{ name: 'Dubai', lat: 25.2, lng: 55.27 }],
    landmarks: [
      { name: 'Atlantis, The Palm', lat: 25.13, lng: 55.12, kind: 'landmark', icon: 'palm' },
    ],
  },
  {
    country: 'Malaysia',
    cities: [],
  },
  {
    country: 'Singapore',
    cities: [
      { name: 'Singapore', lat: 1.29, lng: 103.85 },
      { name: 'Sentosa', lat: 1.25, lng: 103.83 },
    ],
  },
  {
    country: 'Thailand',
    cities: [
      { name: 'Bangkok', lat: 13.76, lng: 100.5 },
      { name: 'Phuket', lat: 7.88, lng: 98.39 },
      { name: 'Krabi', lat: 8.09, lng: 98.91 },
    ],
  },
  {
    country: 'China',
    also: ['Hong Kong', 'Macao'],
    cities: [
      { name: 'Beijing', lat: 39.9, lng: 116.41 },
      { name: 'Guangzhou', lat: 23.13, lng: 113.26 },
      { name: 'Hong Kong', lat: 22.32, lng: 114.17 },
      { name: 'Macau', lat: 22.2, lng: 113.54 },
    ],
    landmarks: [
      { name: 'Great Wall of China', lat: 40.43, lng: 116.57, kind: 'wonder', icon: 'great-wall' },
    ],
  },
  {
    country: 'Japan',
    cities: [
      { name: 'Tokyo', lat: 35.68, lng: 139.69 },
      { name: 'Kyoto', lat: 35.01, lng: 135.77 },
      { name: 'Osaka', lat: 34.69, lng: 135.5 },
    ],
  },
  {
    country: 'Mexico',
    cities: [
      { name: 'Cancún', lat: 21.16, lng: -86.85 },
      { name: 'Playa del Carmen', lat: 20.63, lng: -87.08 },
      { name: 'Tulum', lat: 20.21, lng: -87.47 },
    ],
    landmarks: [
      { name: 'Chichén Itzá', lat: 20.68, lng: -88.57, kind: 'wonder', icon: 'pyramid' },
    ],
  },
  {
    country: 'Canada',
    cities: [{ name: 'Toronto', lat: 43.65, lng: -79.38 }],
  },
  {
    country: 'Brazil',
    cities: [{ name: 'São Paulo', lat: -23.55, lng: -46.63 }],
  },
];

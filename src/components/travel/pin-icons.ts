/**
 * Line icons drawn inside the head of a landmark pin, and beside landmarks in
 * the list. Original 24×24 drawings, stroked in `currentColor` so CSS picks
 * the color. Static strings, never user input, so they are safe to inject.
 *
 * Deliberately generic silhouettes: no agency logos (the NPS arrowhead is a
 * registered trademark), just the shape of the place.
 */

import type { PinIcon } from '../../content/travel';

const paths: Record<PinIcon, string> = {
  pisa:
    '<g transform="rotate(9 12 21)"><rect x="9" y="5" width="6" height="15" rx="1"/>' +
    '<path d="M9 9h6M9 12.5h6M9 16h6M10.5 5V3h3v2"/></g><path d="M5 21h14"/>',
  colosseum:
    '<path d="M3 20V10c3-3.5 15-3.5 18 0v10M3 20h18M3 14h18"/>' +
    '<path d="M6 20v-2.5a1.5 1.5 0 0 1 3 0V20M10.5 20v-2.5a1.5 1.5 0 0 1 3 0V20M15 20v-2.5a1.5 1.5 0 0 1 3 0V20"/>' +
    '<path d="M6.5 14v-2M10 14v-2.5M14 14v-2.5M17.5 14v-2"/>',
  pyramid: '<path d="M3 20h18M5 20v-3h14v3M7 17v-3h10v3M9 14v-3h6v3M11 11V8h2v3"/><path d="M12 20v-3"/>',
  'great-wall':
    '<path d="M2 21h20"/><path d="M2 17l6-4 6 3 8-5"/>' +
    '<path d="M14 16V9h1V7.5h1.5V9h1V7.5H19V9h1v5"/>',
  tree: '<path d="M12 3 7 10h3l-4 6h12l-4-6h3z"/><path d="M12 16v5"/>',
  mountain: '<path d="M2 20 9 8l4 6 2-3 7 9z"/><path d="m7.4 10.8 1.6 1 1.6-1"/>',
  volcano:
    '<path d="M3 20l6-9h6l6 9z"/><path d="M10 8c-.5-2 .5-3.5 2-5M14 8c.3-1.4-.2-2.6-1.4-3.6M12 11V9"/>',
  dunes: '<path d="M2 18c4-6 8-6 12 0M10 18c3-4 8-5 12-2M2 21h20"/><circle cx="17" cy="6" r="2"/>',
  glacier: '<path d="M2 20 8 9l3 4 3-7 8 14z"/><path d="m8 9 1.2 3.5M14 6l.8 4"/>',
  ski:
    '<circle cx="15" cy="4.5" r="1.5"/><path d="M4 17l16 4M8.5 13 11 9.5l4 1.5 2 3M11 9.5l-1 4.5 3 2"/>',
  coast:
    '<path d="M3 21V9l4-3 3 4v11"/><path d="M10 16.5c2-1.8 4-1.8 6 0s3.5 1.6 5 .5M10 20.5c2-1.8 4-1.8 6 0s3.5 1.6 5 .5"/>',
  joshua:
    '<path d="M12 21V9M12 14l-4-3V7M12 12l4-3V6"/>' +
    '<path d="m8 7-1.2-2M8 7l1.2-2M16 6l-1.2-2M16 6l1.2-2M12 9l-1.2-2M12 9l1.2-2"/>',
  pitons: '<path d="m3 18 4-11 3 11M11 18l5-13 4 13"/><path d="M2 21c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
  palm:
    '<path d="M12 21c0-5 .5-9 1-12"/>' +
    '<path d="M13 9c-2-3-6-3-8-1M13 9c2-3 6-3 8-1M13 9c-1-3-4-5-6-5M13 9c1-3 4-5 6-5"/>',
  waterfall:
    '<path d="M3 5h18M6 5v4c0 2 1 3 1 6M10 5v14M14 5v14M18 5v4c0 2-1 3-1 6"/>' +
    '<path d="M3 20c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
  stadium:
    '<ellipse cx="12" cy="9" rx="9" ry="3.5"/><path d="M3 9v6c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5V9"/>' +
    '<path d="M7 12.6V16M12 13v3.5M17 12.6V16"/>',
  beer:
    '<path d="M5 8h10v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M15 11h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2"/>' +
    '<path d="M5 8c0-2 1.5-3 3-3 .8-1.3 2-2 3.5-1.5C13 3 15 4 15 6v2M8.5 12v5M11.5 12v5"/>',
  leaf: '<path d="M12 21v-6"/><path d="M12 15c-5 0-8-4-8-10 6 0 8 3 8 6 0-3 2-6 8-6 0 6-3 10-8 10z"/>',
  rock: '<path d="m3 20 4-12 3 12M9 20l4-12 3 12M15 20l3-9 3 9"/>',
};

export function iconSvg(icon: PinIcon): string {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[icon]}</svg>`
  );
}

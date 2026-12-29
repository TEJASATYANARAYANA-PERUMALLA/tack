import { GLOBAL_ATTRACTIONS_DATA } from '../data/globalAttractionsData';
import { INDIA_DESTINATION_CATALOG } from '../data/indiaCatalog';
import { VERIFIED_INDIA_HUBS } from '../data/indiaHubs';
import { TEMPLES_DATA, SACRED_PLACES_DATA, HERITAGE_TYPE_LABELS } from '../data/indiaTemplesData';
import { DESTINATIONS } from '../data/demoData';
import type { Trip } from '../types/travel';
import { FEATURED_3D_CITIES, isValidCoord, type GlobePlace } from './globeExplorer';

let cachedCatalog: GlobePlace[] | null = null;

/**
 * Builds a unified, strictly local, zero-cost catalog of verified TripMate AI places
 * with real WGS84 coordinates (no invented coordinates, no paid API calls).
 */
export function getLocalGlobeCatalog(): GlobePlace[] {
  if (cachedCatalog) return cachedCatalog;

  const items: GlobePlace[] = [...FEATURED_3D_CITIES];

  for (const attr of GLOBAL_ATTRACTIONS_DATA) {
    if (!isValidCoord(attr.lat, attr.lng)) continue;
    items.push({
      id: `global-${attr.slug}`,
      name: attr.name,
      subtitle: `${attr.city} · ${attr.category}`,
      city: attr.city,
      country: attr.countryIsoCode,
      category: 'attraction',
      lat: attr.lat,
      lng: attr.lng,
      description: attr.shortDescription,
      bestSeason: attr.bestSeason,
      sourceName: attr.sourceName,
      sourceUrl: attr.sourceUrl,
      defaultZoom: 15.8,
      defaultPitch: 58,
    });
  }

  for (const temple of TEMPLES_DATA) {
    if (!isValidCoord(temple.lat, temple.lng)) continue;
    items.push({
      id: `temple-${temple.slug}`,
      name: temple.name,
      subtitle: `${temple.city}, ${temple.stateName}`,
      city: temple.city,
      region: temple.stateName,
      country: 'India',
      category: 'temple',
      lat: temple.lat,
      lng: temple.lng,
      description: temple.shortIntro,
      bestSeason: temple.bestSeason,
      sourceName: temple.tourismSourceName,
      sourceUrl: temple.tourismSourceUrl,
      detailRoute: `/temples/${temple.slug}`,
      defaultZoom: 16.0,
      defaultPitch: 56,
    });
  }

  for (const site of SACRED_PLACES_DATA) {
    if (!isValidCoord(site.lat, site.lng)) continue;
    items.push({
      id: `sacred-${site.slug}`,
      name: site.name,
      subtitle: `${HERITAGE_TYPE_LABELS[site.heritageType]} · ${site.city}`,
      city: site.city,
      region: site.stateName,
      country: 'India',
      category: 'sacred',
      lat: site.lat,
      lng: site.lng,
      description: site.shortIntro,
      bestSeason: site.bestSeason,
      sourceName: site.tourismSourceName,
      sourceUrl: site.tourismSourceUrl,
      defaultZoom: 15.8,
      defaultPitch: 56,
    });
  }

  for (const entry of INDIA_DESTINATION_CATALOG) {
    if (!isValidCoord(entry.lat, entry.lng)) continue;
    items.push({
      id: `india-${entry.slug}`,
      name: entry.name,
      subtitle: `${entry.district}, ${entry.stateName}`,
      city: entry.district,
      region: entry.stateName,
      country: 'India',
      category: 'destination',
      lat: entry.lat,
      lng: entry.lng,
      description: entry.summary,
      bestSeason: entry.bestTime,
      sourceName: 'TripMate India Catalog',
      defaultZoom: 13.8,
      defaultPitch: 52,
    });
  }

  for (const dest of DESTINATIONS) {
    for (const attraction of dest.attractions) {
      if (!isValidCoord(attraction.lat, attraction.lng)) continue;
      items.push({
        id: `dest-attr-${dest.id}-${attraction.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: attraction.name,
        subtitle: `${dest.name} · ${attraction.type}`,
        city: dest.name,
        country: dest.country ?? dest.stateOrCountry,
        category: 'attraction',
        lat: attraction.lat,
        lng: attraction.lng,
        description: `${attraction.type} in ${dest.name}. Typical visit duration: ${attraction.duration}.`,
        sourceName: 'TripMate Destinations Catalog',
        detailRoute: `/explore/${dest.id}`,
        defaultZoom: 16.0,
        defaultPitch: 58,
      });
    }
  }

  for (const hub of VERIFIED_INDIA_HUBS) {
    if (!isValidCoord(hub.lat, hub.lng)) continue;
    const category =
      hub.hubType === 'airport'
        ? 'airport'
        : hub.hubType === 'railway_station'
        ? 'railway'
        : hub.hubType === 'bus_terminal'
        ? 'bus'
        : 'ferry';
    items.push({
      id: `hub-${hub.id}`,
      name: `${hub.name} (${hub.code})`,
      subtitle: `${hub.city} · ${hub.hubType.replace('_', ' ')}`,
      city: hub.city,
      region: hub.stateCode,
      country: 'India',
      category,
      lat: hub.lat,
      lng: hub.lng,
      description: `Verified transport hub code ${hub.code} in ${hub.city}.`,
      sourceName: 'TripMate Verified India Hubs',
      defaultZoom: 14.8,
      defaultPitch: 50,
    });
  }

  cachedCatalog = items;
  return items;
}

export function searchLocalGlobePlaces(query: string, limit = 10): GlobePlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return FEATURED_3D_CITIES.slice(0, limit);
  const catalog = getLocalGlobeCatalog();
  const exact: GlobePlace[] = [];
  const startsWith: GlobePlace[] = [];
  const contains: GlobePlace[] = [];

  for (const item of catalog) {
    const nameLower = item.name.toLowerCase();
    const cityLower = (item.city ?? '').toLowerCase();
    const subLower = (item.subtitle ?? '').toLowerCase();
    if (nameLower === q || cityLower === q) {
      exact.push(item);
    } else if (nameLower.startsWith(q) || cityLower.startsWith(q)) {
      startsWith.push(item);
    } else if (nameLower.includes(q) || cityLower.includes(q) || subLower.includes(q)) {
      contains.push(item);
    }
    if (exact.length + startsWith.length + contains.length >= limit * 3) break;
  }

  return [...exact, ...startsWith, ...contains].slice(0, limit);
}

function findMatchingPlace(label: string, catalog: GlobePlace[]): GlobePlace | null {
  const cleaned = label.trim().toLowerCase();
  if (!cleaned) return null;

  const exact = catalog.find(
    (p) =>
      p.name.toLowerCase() === cleaned ||
      (p.city && p.city.toLowerCase() === cleaned)
  );
  if (exact) return exact;

  return (
    catalog.find(
      (p) =>
        p.name.toLowerCase().includes(cleaned) ||
        (p.city && cleaned.includes(p.city.toLowerCase()) && p.category === 'city')
    ) ?? null
  );
}

/**
 * Resolves a saved user Trip into real verified WGS84 stops without ever fabricating
 * coordinates for unmatched free-text activities.
 */
export function resolveTripStopsToGlobePlaces(
  trip: Pick<Trip, 'id' | 'title' | 'origin' | 'destinationName' | 'itinerary'>
): {
  stops: GlobePlace[];
  unmatchedCount: number;
} {
  const catalog = getLocalGlobeCatalog();
  const stops: GlobePlace[] = [];
  const seenKeys = new Set<string>();
  let unmatchedCount = 0;

  const pushUnique = (place: GlobePlace, customName?: string, subtitle?: string) => {
    const key = `${place.lat.toFixed(4)},${place.lng.toFixed(4)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    stops.push({
      ...place,
      id: `trip-${trip.id}-stop-${stops.length + 1}`,
      name: customName || place.name,
      subtitle: subtitle || place.subtitle,
      category: 'itinerary_stop',
      stopNumber: stops.length + 1,
    });
  };

  if (trip.origin) {
    const match = findMatchingPlace(trip.origin, catalog);
    if (match) pushUnique(match, `Start: ${trip.origin}`, `Trip Origin · ${trip.title}`);
    else unmatchedCount += 1;
  }

  if (trip.destinationName) {
    const match = findMatchingPlace(trip.destinationName, catalog);
    if (match) pushUnique(match, trip.destinationName, `Main Destination · ${trip.title}`);
    else unmatchedCount += 1;
  }

  for (const day of trip.itinerary ?? []) {
    for (const act of day.activities ?? []) {
      const match =
        findMatchingPlace(act.location, catalog) ?? findMatchingPlace(act.title, catalog);
      if (match) {
        pushUnique(
          match,
          act.title,
          `Day ${day.dayNumber} · ${act.time} · ${act.location}`
        );
      } else {
        unmatchedCount += 1;
      }
    }
  }

  return { stops, unmatchedCount };
}

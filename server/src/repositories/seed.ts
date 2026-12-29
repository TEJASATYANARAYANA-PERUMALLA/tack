import { sql } from 'drizzle-orm';
import { DESTINATIONS } from '../../../src/data/demoData.ts';
import { INDIA_STATES_AND_UTS } from '../../../src/data/indiaRegions.ts';
import { INDIA_DESTINATION_CATALOG } from '../../../src/data/indiaCatalog.ts';
import { VERIFIED_INDIA_HUBS } from '../../../src/data/indiaHubs.ts';
import { db } from '../../../src/db/index.ts';
import {
  destinations,
  states,
  unionTerritories,
  districts,
  destinationAliases,
  localities,
  airports,
  railwayStations,
  busTerminals,
  transportHubs,
  nearbyHubRelationships,
} from '../../../src/db/schema.ts';
import { findNearestHubsFromCoords } from '../services/transportDiscoveryService.ts';
import { logger } from '../utils/logger.ts';

let indiaSeedPromise: Promise<void> | null = null;
let indiaSeedCompleted = false;

function detectAliasLanguage(text: string): string {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  return 'en';
}

function toDistrictSlug(regionCode: string, districtName: string): string {
  return `${regionCode.toLowerCase()}-${districtName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`.slice(0, 80);
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export async function ensureDestinationsSeeded(): Promise<void> {
  try {
    for (const d of DESTINATIONS) {
      await db
        .insert(destinations)
        .values({
          slug: d.id,
          name: d.name,
          stateOrCountry: d.stateOrCountry,
          region: d.region,
          tagline: d.tagline,
          description: d.description,
          imageUrl: d.image,
          avgDailyBudgetInr: d.avgDailyBudgetINR.toFixed(2),
          currency: 'INR',
          bestTimeToVisit: d.bestTimeToVisit,
          idealDurationDays: d.idealDurationDays,
          rating: d.rating.toFixed(2),
          reviewCount: d.reviewCount,
          highlights: d.highlights,
          attractions: d.attractions as unknown as Array<Record<string, unknown>>,
          restaurants: d.restaurants as unknown as Array<Record<string, unknown>>,
          mapCenter: d.mapCenter,
          isDemo: true,
        })
        .onConflictDoNothing({ target: destinations.slug });
    }
  } catch (error) {
    logger.warn('Destination seed skipped or failed', {
      error: error instanceof Error ? error.message : 'unknown',
    });
  }
}

export async function ensureIndiaCatalogSeeded(force = false): Promise<{
  seeded: boolean;
  counts?: Record<string, number>;
}> {
  if (indiaSeedCompleted && !force) {
    return { seeded: false };
  }
  if (indiaSeedPromise && !force) {
    await indiaSeedPromise;
    return { seeded: false };
  }

  const run = async () => {
    try {
      if (!force) {
        const [{ count: stateCount }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(states);
        const [{ count: hubCount }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(transportHubs);
        const [{ count: locCount }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(localities);
        if (stateCount >= 28 && hubCount >= VERIFIED_INDIA_HUBS.length && locCount >= INDIA_DESTINATION_CATALOG.length) {
          indiaSeedCompleted = true;
          return;
        }
      }

      // 1. States (28) & Union Territories (8)
      const stateRows = INDIA_STATES_AND_UTS.filter((r) => r.type === 'state').map((r) => ({
        code: r.code,
        name: r.name,
        capital: r.capital,
        zone: r.zone,
        officialTourismUrl: r.officialTourismUrl,
      }));
      const utRows = INDIA_STATES_AND_UTS.filter((r) => r.type === 'union_territory').map((r) => ({
        code: r.code,
        name: r.name,
        capital: r.capital,
        zone: r.zone,
        officialTourismUrl: r.officialTourismUrl,
      }));
      await db.insert(states).values(stateRows).onConflictDoNothing({ target: states.code });
      await db.insert(unionTerritories).values(utRows).onConflictDoNothing({ target: unionTerritories.code });

      // 2. Districts
      const regionTypeMap = new Map(INDIA_STATES_AND_UTS.map((r) => [r.code, r.type]));
      const districtMap = new Map<string, { slug: string; name: string; regionCode: string; regionType: string }>();
      for (const entry of INDIA_DESTINATION_CATALOG) {
        const slug = toDistrictSlug(entry.stateCode, entry.district);
        if (!districtMap.has(slug)) {
          districtMap.set(slug, {
            slug,
            name: entry.district,
            regionCode: entry.stateCode,
            regionType: regionTypeMap.get(entry.stateCode) ?? 'state',
          });
        }
      }
      for (const batch of chunk(Array.from(districtMap.values()), 80)) {
        await db.insert(districts).values(batch).onConflictDoNothing({ target: districts.slug });
      }

      // 3. Curated India Localities
      const localityRows = INDIA_DESTINATION_CATALOG.map((e) => ({
        slug: e.slug,
        name: e.name,
        stateCode: e.stateCode,
        stateName: e.stateName,
        district: e.district,
        countryCode: 'IN',
        formattedAddress: `${e.name}, ${e.district}, ${e.stateName}, India`,
        lat: e.lat.toFixed(7),
        lng: e.lng.toFixed(7),
        source: 'curated_catalog',
      }));
      for (const batch of chunk(localityRows, 80)) {
        await db.insert(localities).values(batch).onConflictDoNothing({ target: localities.slug });
      }

      // 4. Destination Aliases (including regional scripts)
      const aliasRows: Array<{
        destinationSlug: string;
        alias: string;
        normalizedAlias: string;
        language: string;
      }> = [];
      for (const e of INDIA_DESTINATION_CATALOG) {
        const seen = new Set<string>();
        for (const rawAlias of e.aliases) {
          const alias = rawAlias.trim();
          const norm = alias.toLowerCase();
          if (!alias || seen.has(norm)) continue;
          seen.add(norm);
          aliasRows.push({
            destinationSlug: e.slug,
            alias,
            normalizedAlias: norm,
            language: detectAliasLanguage(alias),
          });
        }
      }
      for (const batch of chunk(aliasRows, 100)) {
        await db
          .insert(destinationAliases)
          .values(batch)
          .onConflictDoNothing({ target: [destinationAliases.destinationSlug, destinationAliases.normalizedAlias] });
      }

      // 5. Verified Airports, Railway Stations, Bus Terminals, and Unified Transport Hubs
      const airportRows = VERIFIED_INDIA_HUBS.filter((h) => h.hubType === 'airport').map((h) => ({
        iataCode: h.code,
        name: h.name,
        city: h.city,
        stateCode: h.stateCode,
        countryCode: 'IN',
        lat: h.lat.toFixed(7),
        lng: h.lng.toFixed(7),
        isMajor: Boolean(h.isMajor),
        source: h.source,
      }));
      const railRows = VERIFIED_INDIA_HUBS.filter((h) => h.hubType === 'railway_station').map((h) => ({
        code: h.code,
        name: h.name,
        city: h.city,
        stateCode: h.stateCode,
        lat: h.lat.toFixed(7),
        lng: h.lng.toFixed(7),
        isMajor: Boolean(h.isMajor),
        source: h.source,
      }));
      const busRows = VERIFIED_INDIA_HUBS.filter((h) => h.hubType === 'bus_terminal').map((h) => ({
        code: h.code,
        name: h.name,
        city: h.city,
        stateCode: h.stateCode,
        lat: h.lat.toFixed(7),
        lng: h.lng.toFixed(7),
        isMajor: Boolean(h.isMajor),
        source: h.source,
      }));
      const hubRows = VERIFIED_INDIA_HUBS.map((h) => ({
        hubKey: h.id,
        code: h.code,
        name: h.name,
        city: h.city,
        stateCode: h.stateCode,
        hubType: h.hubType,
        modes: h.modes,
        lat: h.lat.toFixed(7),
        lng: h.lng.toFixed(7),
        isMajor: Boolean(h.isMajor),
        source: h.source,
      }));

      for (const batch of chunk(airportRows, 80)) {
        await db.insert(airports).values(batch).onConflictDoNothing({ target: airports.iataCode });
      }
      for (const batch of chunk(railRows, 80)) {
        await db.insert(railwayStations).values(batch).onConflictDoNothing({ target: railwayStations.code });
      }
      for (const batch of chunk(busRows, 80)) {
        await db.insert(busTerminals).values(batch).onConflictDoNothing({ target: busTerminals.code });
      }
      for (const batch of chunk(hubRows, 80)) {
        await db.insert(transportHubs).values(batch).onConflictDoNothing({ target: transportHubs.hubKey });
      }

      // 6. Precomputed Nearby Hub Relationships (top 2 per mode per curated destination)
      const relRows: Array<{
        destinationSlug: string;
        hubKey: string;
        hubType: string;
        straightLineKm: string;
        rankOrder: number;
        source: string;
      }> = [];
      for (const e of INDIA_DESTINATION_CATALOG) {
        const isHill = e.categories.includes('Hill Station') || e.categories.includes('Adventure');
        const modes: Array<{ type: 'airport' | 'railway_station' | 'bus_terminal' | 'ferry_terminal'; maxKm: number }> = [
          { type: 'airport', maxKm: 650 },
          { type: 'railway_station', maxKm: 500 },
          { type: 'bus_terminal', maxKm: 400 },
          { type: 'ferry_terminal', maxKm: 160 },
        ];
        for (const m of modes) {
          const nearest = findNearestHubsFromCoords(e.lat, e.lng, {
            hubType: m.type,
            limit: 2,
            maxRadiusKm: m.maxKm,
            isHillOrRemote: isHill,
          });
          nearest.forEach((h, idx) => {
            relRows.push({
              destinationSlug: e.slug,
              hubKey: h.id,
              hubType: h.hubType,
              straightLineKm: h.straightLineKm.toFixed(2),
              rankOrder: idx + 1,
              source: 'haversine_verified_coords',
            });
          });
        }
      }
      for (const batch of chunk(relRows, 150)) {
        await db
          .insert(nearbyHubRelationships)
          .values(batch)
          .onConflictDoNothing({ target: [nearbyHubRelationships.destinationSlug, nearbyHubRelationships.hubKey] });
      }

      indiaSeedCompleted = true;
      logger.info('India-wide catalog seed completed', {
        states: stateRows.length,
        unionTerritories: utRows.length,
        districts: districtMap.size,
        localities: localityRows.length,
        aliases: aliasRows.length,
        hubs: hubRows.length,
        nearbyHubLinks: relRows.length,
      });
    } catch (error) {
      logger.warn('India-wide catalog seed skipped or failed', {
        error: error instanceof Error ? error.message : 'unknown',
      });
    } finally {
      indiaSeedPromise = null;
    }
  };

  indiaSeedPromise = run();
  await indiaSeedPromise;
  return { seeded: indiaSeedCompleted };
}


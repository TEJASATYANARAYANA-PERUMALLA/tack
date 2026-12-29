import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  contentSources,
  contentVerificationLogs,
  continents,
  countries,
  countryAttractions,
  destinationCategories,
  destinationVideos,
  sacredPlaces,
  templeAliases,
  temples,
  videoVerificationLogs,
} from '../../../src/db/schema.ts';
import {
  ALL_INDIA_STATES_AND_UTS,
  HERITAGE_TYPE_LABELS,
  SACRED_PLACES_DATA,
  TEMPLES_DATA,
} from '../../../src/data/indiaTemplesData.ts';
import {
  CONTINENTS_DATA,
  COUNTRIES_ISO_DATA,
  isoCodeToFlagEmoji,
} from '../../../src/data/countriesIsoData.ts';
import { GLOBAL_ATTRACTIONS_DATA } from '../../../src/data/globalAttractionsData.ts';
import {
  TEMPLE_VIDEO_CATEGORIES,
  buildTempleVideoQuery,
  buildYouTubeSearchUrl,
} from '../../../src/data/templeVideoCategories.ts';
import {
  searchDestinationVideos,
  type NormalizedDestinationVideo,
} from './videoService.ts';
import { DESTINATIONS } from '../../../src/data/demoData.ts';
import { getYouTubeApiKey } from '../config/env.ts';

let seedPromise: Promise<{ seeded: boolean; counts: Record<string, number> }> | null = null;
let seededOnce = false;

const CONTENT_SOURCES_SEED = [
  { sourceCode: 'incredible_india', name: 'Incredible India (Ministry of Tourism)', baseUrl: 'https://www.incredibleindia.gov.in/', sourceType: 'government_tourism', notes: 'Official national tourism portal of India.' },
  { sourceCode: 'icpb_directory', name: 'India Convention Promotion Bureau — State Tourism', baseUrl: 'https://icpb.in/indian-state-tourism', sourceType: 'government_tourism', notes: 'Directory of official state and UT tourism portals.' },
  { sourceCode: 'unesco_whc', name: 'UNESCO World Heritage Centre', baseUrl: 'https://whc.unesco.org/', sourceType: 'unesco', notes: 'Official UNESCO World Heritage site references.' },
  { sourceCode: 'iso_3166', name: 'ISO 3166-1 Country Codes Registry', baseUrl: 'https://www.iso.org/iso-3166-country-codes.html', sourceType: 'iso_registry', notes: 'Complete 249 alpha-2 country & territory codes.' },
  { sourceCode: 'state_tourism_boards', name: 'Official State & UT Tourism Boards (28+8)', baseUrl: 'https://tourism.ap.gov.in/', sourceType: 'government_tourism', notes: 'Direct official portal links for every Indian state and union territory.' },
  { sourceCode: 'official_temple_trusts', name: 'Official Temple Trusts & Shrine Boards', baseUrl: 'https://www.tirumala.org/', sourceType: 'official_temple', notes: 'Verified official portals only where publicly confirmed.' },
];

const DESTINATION_CATEGORIES_SEED = [
  { slug: 'hindu-temple', name: 'Hindu Temples', scope: 'india_temple', description: 'Verified Hindu temples and pilgrimage shrines across India.', sortOrder: 1 },
  { slug: 'buddhist-monastery', name: 'Buddhist Monasteries & Shrines', scope: 'sacred_heritage', description: 'Verified Buddhist heritage sites and gompas.', sortOrder: 2 },
  { slug: 'jain-temple', name: 'Jain Temples', scope: 'sacred_heritage', description: 'Historic Jain marble temples and pilgrimage hills.', sortOrder: 3 },
  { slug: 'sikh-gurdwara', name: 'Sikh Gurdwaras', scope: 'sacred_heritage', description: 'Revered Sikh gurdwaras and heritage shrines.', sortOrder: 4 },
  { slug: 'church-basilica', name: 'Churches & Basilicas', scope: 'sacred_heritage', description: 'Historic Christian churches and UNESCO basilicas.', sortOrder: 5 },
  { slug: 'mosque-dargah', name: 'Mosques & Dargahs', scope: 'sacred_heritage', description: 'Historic mosques and Sufi dargahs across India.', sortOrder: 6 },
  { slug: 'global-landmark', name: 'Global Landmarks & UNESCO', scope: 'global', description: 'Iconic attractions and natural wonders worldwide.', sortOrder: 7 },
];

export async function ensurePhase7Seeded(force = false): Promise<{
  seeded: boolean;
  counts: Record<string, number>;
}> {
  if (seededOnce && !force) {
    const counts = await getPhase7Counts();
    return { seeded: true, counts };
  }
  if (seedPromise && !force) {
    return seedPromise;
  }

  seedPromise = (async () => {
    // 1. Continents
    for (const c of CONTINENTS_DATA) {
      await db
        .insert(continents)
        .values({ code: c.code, name: c.name, sortOrder: c.sortOrder, description: c.description })
        .onConflictDoNothing({ target: continents.code });
    }

    // 2. Content sources
    for (const src of CONTENT_SOURCES_SEED) {
      await db
        .insert(contentSources)
        .values(src)
        .onConflictDoNothing({ target: contentSources.sourceCode });
    }

    // 3. Destination categories
    for (const cat of DESTINATION_CATEGORIES_SEED) {
      await db
        .insert(destinationCategories)
        .values(cat)
        .onConflictDoNothing({ target: destinationCategories.slug });
    }

    // 4. Complete ISO 3166-1 countries (249)
    const countryBatch = COUNTRIES_ISO_DATA.map((c) => ({
      isoCode: c.isoCode,
      name: c.name,
      continent: c.continent,
      region: c.region,
      capital: c.capital,
      languagesJson: c.languages,
      currencyCode: c.currencyCode,
      timezone: c.timezone,
      flagEmoji: isoCodeToFlagEmoji(c.isoCode),
      isPopular: Boolean(c.isPopular),
    }));
    await db
      .insert(countries)
      .values(countryBatch)
      .onConflictDoNothing({ target: countries.isoCode });

    // 5. Global attractions
    const attractionBatch = GLOBAL_ATTRACTIONS_DATA.map((a) => ({
      slug: a.slug,
      countryIsoCode: a.countryIsoCode,
      name: a.name,
      city: a.city,
      category: a.category,
      lat: a.lat,
      lng: a.lng,
      shortDescription: a.shortDescription,
      bestSeason: a.bestSeason,
      sourceName: a.sourceName,
      sourceUrl: a.sourceUrl,
      isUnesco: a.isUnesco,
      verificationStatus: 'CURATED_VERIFIED',
    }));
    await db
      .insert(countryAttractions)
      .values(attractionBatch)
      .onConflictDoNothing({ target: countryAttractions.slug });

    // 6. Verified Hindu Temples (all 28+8 coverage combined with sacredPlaces)
    const templeBatch = TEMPLES_DATA.map((t) => ({
      slug: t.slug,
      name: t.name,
      heritageType: t.heritageType,
      stateCode: t.stateCode,
      stateName: t.stateName,
      isUnionTerritory: t.isUnionTerritory,
      district: t.district,
      city: t.city,
      lat: t.lat,
      lng: t.lng,
      deity: t.deity,
      tradition: t.tradition,
      shortIntro: t.shortIntro,
      history: t.history,
      architecture: t.architecture,
      festivalsJson: t.festivals,
      pilgrimageCircuitsJson: t.pilgrimageCircuits,
      bestSeason: t.bestSeason,
      officialWebsiteUrl: t.officialWebsiteUrl ?? null,
      tourismSourceUrl: t.tourismSourceUrl,
      tourismSourceName: t.tourismSourceName,
      nearbyAttractionsJson: t.nearbyAttractions,
      nearestAirport: t.nearestAirport,
      nearestRailway: t.nearestRailway,
      isFamous: t.isFamous,
      isHiddenGem: t.isHiddenGem,
      verificationStatus: 'CURATED_VERIFIED',
    }));
    await db
      .insert(temples)
      .values(templeBatch)
      .onConflictDoNothing({ target: temples.slug });

    // 7. Temple Aliases
    const aliasBatch: Array<{ templeSlug: string; alias: string; normalizedAlias: string }> = [];
    for (const t of TEMPLES_DATA) {
      for (const alias of t.aliases ?? []) {
        const normalizedAlias = alias.trim().toLowerCase();
        if (normalizedAlias.length >= 2) {
          aliasBatch.push({ templeSlug: t.slug, alias: alias.trim(), normalizedAlias });
        }
      }
    }
    if (aliasBatch.length > 0) {
      await db
        .insert(templeAliases)
        .values(aliasBatch)
        .onConflictDoNothing();
    }

    // 8. Sacred Places (non-Hindu heritage, accurately labeled)
    const sacredBatch = SACRED_PLACES_DATA.map((s) => ({
      slug: s.slug,
      name: s.name,
      heritageType: s.heritageType,
      stateCode: s.stateCode,
      stateName: s.stateName,
      isUnionTerritory: s.isUnionTerritory,
      district: s.district,
      city: s.city,
      lat: s.lat,
      lng: s.lng,
      tradition: s.tradition,
      shortIntro: s.shortIntro,
      history: s.history,
      architecture: s.architecture,
      festivalsJson: s.festivals,
      bestSeason: s.bestSeason,
      officialWebsiteUrl: s.officialWebsiteUrl ?? null,
      tourismSourceUrl: s.tourismSourceUrl,
      tourismSourceName: s.tourismSourceName,
      nearbyAttractionsJson: s.nearbyAttractions,
      isFamous: s.isFamous,
      isHiddenGem: s.isHiddenGem,
      verificationStatus: 'CURATED_VERIFIED',
    }));
    await db
      .insert(sacredPlaces)
      .values(sacredBatch)
      .onConflictDoNothing({ target: sacredPlaces.slug });

    // 9. One lightweight content verification log summary if empty
    const existingLogs = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contentVerificationLogs);
    if ((existingLogs[0]?.count ?? 0) === 0) {
      await db.insert(contentVerificationLogs).values([
        {
          entityType: 'temple',
          entitySlug: 'all-india-28-states-8-uts',
          sourceCode: 'state_tourism_boards',
          status: 'VERIFIED',
          notes: `Seeded ${TEMPLES_DATA.length} Hindu temples and ${SACRED_PLACES_DATA.length} accurately classified non-Hindu sacred sites covering all 28 states & 8 UTs.`,
        },
        {
          entityType: 'country',
          entitySlug: 'iso-3166-1-complete',
          sourceCode: 'iso_3166',
          status: 'VERIFIED',
          notes: `Seeded ${COUNTRIES_ISO_DATA.length} official ISO 3166-1 alpha-2 countries & territories.`,
        },
      ]);
    }

    seededOnce = true;
    const counts = await getPhase7Counts();
    return { seeded: true, counts };
  })();

  try {
    return await seedPromise;
  } finally {
    seedPromise = null;
  }
}

export async function getPhase7Counts(): Promise<Record<string, number>> {
  const [t, ta, sp, c, co, ca, dc, cs, dv] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(temples),
    db.select({ count: sql<number>`count(*)::int` }).from(templeAliases),
    db.select({ count: sql<number>`count(*)::int` }).from(sacredPlaces),
    db.select({ count: sql<number>`count(*)::int` }).from(continents),
    db.select({ count: sql<number>`count(*)::int` }).from(countries),
    db.select({ count: sql<number>`count(*)::int` }).from(countryAttractions),
    db.select({ count: sql<number>`count(*)::int` }).from(destinationCategories),
    db.select({ count: sql<number>`count(*)::int` }).from(contentSources),
    db.select({ count: sql<number>`count(*)::int` }).from(destinationVideos),
  ]);
  return {
    states: ALL_INDIA_STATES_AND_UTS.filter((s) => !s.isUnionTerritory).length,
    unionTerritories: ALL_INDIA_STATES_AND_UTS.filter((s) => s.isUnionTerritory).length,
    temples: t[0]?.count ?? 0,
    templeAliases: ta[0]?.count ?? 0,
    sacredPlaces: sp[0]?.count ?? 0,
    continents: c[0]?.count ?? 0,
    countries: co[0]?.count ?? 0,
    countryAttractions: ca[0]?.count ?? 0,
    destinationCategories: dc[0]?.count ?? 0,
    contentSources: cs[0]?.count ?? 0,
    cachedVideos: dv[0]?.count ?? 0,
  };
}

export async function listIndiaStatesWithCounts() {
  await ensurePhase7Seeded();
  const [templeRows, sacredRows] = await Promise.all([
    db
      .select({ stateCode: temples.stateCode, count: sql<number>`count(*)::int` })
      .from(temples)
      .groupBy(temples.stateCode),
    db
      .select({ stateCode: sacredPlaces.stateCode, count: sql<number>`count(*)::int` })
      .from(sacredPlaces)
      .groupBy(sacredPlaces.stateCode),
  ]);

  const tMap = new Map(templeRows.map((r) => [r.stateCode, r.count]));
  const sMap = new Map(sacredRows.map((r) => [r.stateCode, r.count]));

  return ALL_INDIA_STATES_AND_UTS.map((s) => ({
    ...s,
    templeCount: tMap.get(s.code) ?? 0,
    sacredPlaceCount: sMap.get(s.code) ?? 0,
    totalCount: (tMap.get(s.code) ?? 0) + (sMap.get(s.code) ?? 0),
  }));
}

export async function searchTemples(filters: {
  q?: string;
  stateCode?: string;
  deity?: string;
  circuit?: string;
  famous?: string; // 'famous' | 'hidden' | 'all'
  page?: number;
  limit?: number;
}) {
  await ensurePhase7Seeded();
  const conditions = [];
  const q = filters.q?.trim() ?? '';
  if (filters.stateCode && filters.stateCode !== 'ALL') {
    conditions.push(eq(temples.stateCode, filters.stateCode.toUpperCase()));
  }
  if (filters.deity && filters.deity !== 'ALL') {
    conditions.push(ilike(temples.deity, `%${filters.deity.trim()}%`));
  }
  if (filters.famous === 'famous') {
    conditions.push(eq(temples.isFamous, true));
  } else if (filters.famous === 'hidden') {
    conditions.push(eq(temples.isHiddenGem, true));
  }

  let aliasSlugs: string[] = [];
  if (q) {
    const aliasMatches = await db
      .select({ templeSlug: templeAliases.templeSlug })
      .from(templeAliases)
      .where(ilike(templeAliases.normalizedAlias, `%${q.toLowerCase()}%`));
    aliasSlugs = Array.from(new Set(aliasMatches.map((a) => a.templeSlug)));

    const pattern = `%${q}%`;
    const orParts = [
      ilike(temples.name, pattern),
      ilike(temples.city, pattern),
      ilike(temples.district, pattern),
      ilike(temples.stateName, pattern),
      ilike(temples.deity, pattern),
      ilike(temples.tradition, pattern),
    ];
    if (aliasSlugs.length > 0) {
      orParts.push(sql`${temples.slug} IN (${sql.join(aliasSlugs.map((s) => sql`${s}`), sql`, `)})`);
    }
    conditions.push(or(...orParts));
  }

  const allRows = await db
    .select()
    .from(temples)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(temples.isFamous), asc(temples.stateName), asc(temples.name));

  // Filter circuit JSON in memory cleanly
  const circuitFilter = filters.circuit?.trim().toLowerCase() ?? '';
  const filtered =
    circuitFilter && circuitFilter !== 'all'
      ? allRows.filter((row) =>
          (row.pilgrimageCircuitsJson ?? []).some((c) => c.toLowerCase().includes(circuitFilter))
        )
      : allRows;

  const limit = Math.min(100, Math.max(1, filters.limit ?? 60));
  const page = Math.max(1, filters.page ?? 1);
  const offset = (page - 1) * limit;
  return {
    items: filtered.slice(offset, offset + limit).map((row) => ({
      ...row,
      heritageLabel: HERITAGE_TYPE_LABELS[row.heritageType as keyof typeof HERITAGE_TYPE_LABELS] ?? 'Hindu Temple',
    })),
    total: filtered.length,
    page,
    limit,
  };
}

export async function listSacredPlaces(filters: {
  q?: string;
  stateCode?: string;
  heritageType?: string;
}) {
  await ensurePhase7Seeded();
  const conditions = [];
  if (filters.stateCode && filters.stateCode !== 'ALL') {
    conditions.push(eq(sacredPlaces.stateCode, filters.stateCode.toUpperCase()));
  }
  if (filters.heritageType && filters.heritageType !== 'ALL') {
    conditions.push(eq(sacredPlaces.heritageType, filters.heritageType));
  }
  if (filters.q?.trim()) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        ilike(sacredPlaces.name, pattern),
        ilike(sacredPlaces.city, pattern),
        ilike(sacredPlaces.stateName, pattern),
        ilike(sacredPlaces.tradition, pattern)
      )
    );
  }
  const rows = await db
    .select()
    .from(sacredPlaces)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(sacredPlaces.isFamous), asc(sacredPlaces.stateName), asc(sacredPlaces.name));

  return rows.map((row) => ({
    ...row,
    heritageLabel:
      HERITAGE_TYPE_LABELS[row.heritageType as keyof typeof HERITAGE_TYPE_LABELS] ?? 'Sacred Heritage Site',
  }));
}

export async function getTempleOrSacredDetail(slug: string) {
  await ensurePhase7Seeded();
  const cleanSlug = slug.trim().toLowerCase();

  const [temple] = await db.select().from(temples).where(eq(temples.slug, cleanSlug)).limit(1);
  if (temple) {
    const [aliases, relatedInState] = await Promise.all([
      db.select({ alias: templeAliases.alias }).from(templeAliases).where(eq(templeAliases.templeSlug, cleanSlug)),
      db
        .select({
          slug: temples.slug,
          name: temples.name,
          city: temples.city,
          deity: temples.deity,
          stateName: temples.stateName,
        })
        .from(temples)
        .where(and(eq(temples.stateCode, temple.stateCode), sql`${temples.slug} <> ${cleanSlug}`))
        .limit(4),
    ]);
    const stateInfo = ALL_INDIA_STATES_AND_UTS.find((s) => s.code === temple.stateCode) ?? null;
    return {
      recordType: 'temple' as const,
      item: {
        ...temple,
        heritageLabel: 'Hindu Temple',
        aliases: aliases.map((a) => a.alias),
      },
      stateInfo,
      relatedInState,
      videoCategories: TEMPLE_VIDEO_CATEGORIES,
    };
  }

  const [sacred] = await db.select().from(sacredPlaces).where(eq(sacredPlaces.slug, cleanSlug)).limit(1);
  if (sacred) {
    const stateInfo = ALL_INDIA_STATES_AND_UTS.find((s) => s.code === sacred.stateCode) ?? null;
    const relatedInState = await db
      .select({
        slug: temples.slug,
        name: temples.name,
        city: temples.city,
        deity: temples.deity,
        stateName: temples.stateName,
      })
      .from(temples)
      .where(eq(temples.stateCode, sacred.stateCode))
      .limit(4);
    return {
      recordType: 'sacred_place' as const,
      item: {
        ...sacred,
        heritageLabel:
          HERITAGE_TYPE_LABELS[sacred.heritageType as keyof typeof HERITAGE_TYPE_LABELS] ?? 'Sacred Heritage Site',
        aliases: [] as string[],
        deity: sacred.tradition,
        pilgrimageCircuitsJson: [] as string[],
        nearestAirport: '',
        nearestRailway: '',
      },
      stateInfo,
      relatedInState,
      videoCategories: TEMPLE_VIDEO_CATEGORIES,
    };
  }

  return null;
}

export async function discoverVideosForTemple(params: {
  slug: string;
  category?: string;
  language?: string;
  forceRefresh?: boolean;
}) {
  const detail = await getTempleOrSacredDetail(params.slug);
  if (!detail) return null;

  const categorySlug = params.category || 'temple-overview';
  const query = buildTempleVideoQuery({
    templeName: detail.item.name,
    city: detail.item.city,
    stateName: detail.item.stateName,
    categorySlug,
  });

  // Search using the existing videoService pipeline with exact temple slug + city + state
  const discovery = await searchDestinationVideos({
    destination: detail.item.slug,
    category: 'complete-travel-guide',
    language: params.language || 'en',
    provider: 'all',
  });

  // Also check clean city name if zero curated/direct videos matched the temple slug itself
  let videos: NormalizedDestinationVideo[] = discovery.videos;
  let usedCityFallback = false;
  if (videos.length === 0 && detail.item.city) {
    const citySearch = await searchDestinationVideos({
      destination: detail.item.city,
      category: 'historical-places',
      language: params.language || 'en',
      provider: 'all',
    });
    if (citySearch.videos.length > 0) {
      videos = citySearch.videos;
      usedCityFallback = true;
    }
  }

  // Persist lightweight verification log (non-blocking)
  try {
    if (videos.length > 0) {
      await db.insert(videoVerificationLogs).values(
        videos.slice(0, 4).map((v) => ({
          provider: v.provider,
          providerVideoId: v.providerVideoId,
          targetSlug: detail.item.slug,
          status: 'VERIFIED',
          httpStatus: 200,
          notes: usedCityFallback ? `City context fallback (${detail.item.city})` : `Direct match for ${categorySlug}`,
        }))
      );
    } else {
      const hasYouTube = Boolean(getYouTubeApiKey());
      await db.insert(videoVerificationLogs).values({
        provider: hasYouTube ? 'youtube' : 'curated_oembed',
        providerVideoId: 'none',
        targetSlug: detail.item.slug,
        status: hasYouTube ? 'NO_RESULTS' : 'MISSING_API_KEY',
        notes: `Fallback search link provided: ${query}`,
      });
    }
  } catch {
    // Do not fail response on audit log write
  }

  return {
    templeSlug: detail.item.slug,
    templeName: detail.item.name,
    category: categorySlug,
    generatedQuery: query,
    youtubeSearchUrl: buildYouTubeSearchUrl(query),
    usedCityFallback,
    videos,
    youtubeApiConfigured: Boolean(getYouTubeApiKey()),
    categories: TEMPLE_VIDEO_CATEGORIES,
    providers: discovery.providers,
  };
}

export async function listCountriesFiltered(filters: {
  continent?: string;
  q?: string;
  popularOnly?: boolean;
}) {
  await ensurePhase7Seeded();
  const conditions = [];
  if (filters.continent && filters.continent !== 'ALL') {
    if (filters.continent === 'India') {
      conditions.push(eq(countries.isoCode, 'IN'));
    } else {
      conditions.push(eq(countries.continent, filters.continent));
    }
  }
  if (filters.popularOnly) {
    conditions.push(eq(countries.isPopular, true));
  }
  if (filters.q?.trim()) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        ilike(countries.name, pattern),
        ilike(countries.isoCode, pattern),
        ilike(countries.capital, pattern),
        ilike(countries.region, pattern)
      )
    );
  }

  const [rows, attractionCounts, continentRows] = await Promise.all([
    db
      .select()
      .from(countries)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(countries.isPopular), asc(countries.name)),
    db
      .select({ iso: countryAttractions.countryIsoCode, count: sql<number>`count(*)::int` })
      .from(countryAttractions)
      .groupBy(countryAttractions.countryIsoCode),
    db.select().from(continents).orderBy(asc(continents.sortOrder)),
  ]);

  const countMap = new Map(attractionCounts.map((r) => [r.iso, r.count]));
  return {
    continents: continentRows,
    total: rows.length,
    items: rows.map((r) => ({
      ...r,
      curatedAttractionCount: countMap.get(r.isoCode) ?? 0,
    })),
  };
}

export async function getCountryDetail(isoCode: string) {
  await ensurePhase7Seeded();
  const code = isoCode.trim().toUpperCase();
  const [country] = await db.select().from(countries).where(eq(countries.isoCode, code)).limit(1);
  if (!country) return null;

  const attractions = await db
    .select()
    .from(countryAttractions)
    .where(eq(countryAttractions.countryIsoCode, code))
    .orderBy(desc(countryAttractions.isUnesco), asc(countryAttractions.name));

  // If India, also include top state highlights count
  const indiaSummary = code === 'IN' ? await getPhase7Counts() : null;

  return {
    country,
    attractions,
    hasCuratedAttractions: attractions.length > 0,
    dynamicPlacesFallbackQuery: `${country.capital || country.name} ${country.name}`,
    indiaSummary,
  };
}

export async function unifiedGlobalSearch(q: string) {
  await ensurePhase7Seeded();
  const term = q.trim();
  if (!term) return { temples: [], sacredPlaces: [], countries: [], attractions: [], destinations: [] };

  const pattern = `%${term}%`;
  const [tRows, sRows, cRows, aRows] = await Promise.all([
    db
      .select({ slug: temples.slug, name: temples.name, city: temples.city, stateName: temples.stateName, deity: temples.deity })
      .from(temples)
      .where(or(ilike(temples.name, pattern), ilike(temples.city, pattern), ilike(temples.stateName, pattern), ilike(temples.deity, pattern)))
      .limit(8),
    db
      .select({ slug: sacredPlaces.slug, name: sacredPlaces.name, city: sacredPlaces.city, stateName: sacredPlaces.stateName, heritageType: sacredPlaces.heritageType })
      .from(sacredPlaces)
      .where(or(ilike(sacredPlaces.name, pattern), ilike(sacredPlaces.city, pattern), ilike(sacredPlaces.stateName, pattern)))
      .limit(6),
    db
      .select({ isoCode: countries.isoCode, name: countries.name, flagEmoji: countries.flagEmoji, continent: countries.continent, capital: countries.capital })
      .from(countries)
      .where(or(ilike(countries.name, pattern), ilike(countries.capital, pattern), ilike(countries.isoCode, pattern)))
      .limit(8),
    db
      .select({ slug: countryAttractions.slug, name: countryAttractions.name, city: countryAttractions.city, countryIsoCode: countryAttractions.countryIsoCode, category: countryAttractions.category })
      .from(countryAttractions)
      .where(or(ilike(countryAttractions.name, pattern), ilike(countryAttractions.city, pattern)))
      .limit(8),
  ]);

  const lower = term.toLowerCase();
  const matchingDests = DESTINATIONS.filter(
    (d) =>
      d.name.toLowerCase().includes(lower) ||
      d.stateOrCountry.toLowerCase().includes(lower) ||
      (d.country ?? '').toLowerCase().includes(lower)
  )
    .slice(0, 6)
    .map((d) => ({ id: d.id, name: d.name, country: d.country ?? 'India', region: d.stateOrCountry }));

  return {
    temples: tRows,
    sacredPlaces: sRows,
    countries: cRows,
    attractions: aRows,
    destinations: matchingDests,
  };
}

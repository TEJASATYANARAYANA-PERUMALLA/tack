import { INDIA_CATALOG_PART_A, type IndiaCatalogEntry, type IndiaDestinationCategory } from './indiaCatalogPartA.ts';
import { INDIA_CATALOG_PART_B } from './indiaCatalogPartB.ts';
import { INDIA_STATES_AND_UTS } from './indiaRegions.ts';

export type { IndiaCatalogEntry, IndiaDestinationCategory };

export const INDIA_CATEGORIES: IndiaDestinationCategory[] = [
  'Hill Station',
  'Beach',
  'Heritage',
  'Religious',
  'Wildlife',
  'Adventure',
  'Nature',
  'Waterfall',
  'Lake',
  'Weekend Trip',
  'Island',
  'City',
];

export const INDIA_DESTINATION_CATALOG: IndiaCatalogEntry[] = [
  ...INDIA_CATALOG_PART_A,
  ...INDIA_CATALOG_PART_B,
];

// Category fallback images mapped strictly to existing bundled local assets
export function getCatalogImage(entry: IndiaCatalogEntry): string {
  const s = entry.slug;
  if (s === 'in-rj-jaipur') return '/src/assets/images/dest_jaipur_palace_1798016401286.jpg';
  if (s === 'in-kl-munnar' || s === 'in-kl-alleppey') return '/src/assets/images/dest_kerala_backwaters_1798016402634.jpg';
  if (s === 'in-la-leh' || s === 'in-la-pangong-lake') return '/src/assets/images/dest_ladakh_mountains_1798016404202.jpg';
  if (s === 'in-ga-south-goa' || s === 'in-ga-palolem' || s === 'in-ga-agonda') return '/src/assets/images/dest_goa_beach_1798016401467.jpg';
  if (entry.categories.includes('Beach') || entry.categories.includes('Island')) {
    return '/src/assets/images/dest_goa_beach_1798016401467.jpg';
  }
  if (entry.categories.includes('Hill Station') || entry.categories.includes('Adventure')) {
    return '/src/assets/images/dest_ladakh_mountains_1798016404202.jpg';
  }
  if (entry.categories.includes('Nature') || entry.categories.includes('Lake') || entry.categories.includes('Waterfall') || entry.categories.includes('Wildlife')) {
    return '/src/assets/images/dest_kerala_backwaters_1798016402634.jpg';
  }
  if (entry.categories.includes('Heritage') || entry.categories.includes('Religious')) {
    return '/src/assets/images/dest_jaipur_palace_1798016401286.jpg';
  }
  return '/src/assets/images/hotel_luxury_resort_1798016405023.jpg';
}

export function findIndiaCatalogEntry(query: string): IndiaCatalogEntry | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;

  // Exact slug / name / alias match first
  const exact = INDIA_DESTINATION_CATALOG.find(
    (e) =>
      e.slug.toLowerCase() === q ||
      e.name.toLowerCase() === q ||
      e.aliases.some((a) => a.toLowerCase() === q)
  );
  if (exact) return exact;

  // Partial match across name, aliases, district (word-boundary safe so "bali" does not match "Mahabalipuram")
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRegex = new RegExp(`(^|[\\s,-])${escaped}($|[\\s,-])`, 'i');
  return INDIA_DESTINATION_CATALOG.find(
    (e) =>
      wordRegex.test(e.name) ||
      e.aliases.some((a) => wordRegex.test(a)) ||
      e.district.toLowerCase() === q
  );
}

export function filterIndiaCatalog(params: {
  query?: string;
  stateCode?: string;
  district?: string;
  category?: string;
  hiddenGemsOnly?: boolean;
  popularOnly?: boolean;
}): IndiaCatalogEntry[] {
  const q = params.query?.trim().toLowerCase() ?? '';
  const st = params.stateCode?.trim().toUpperCase() ?? '';
  const dist = params.district?.trim().toLowerCase() ?? '';
  const cat = params.category?.trim().toLowerCase() ?? '';

  return INDIA_DESTINATION_CATALOG.filter((e) => {
    if (st && st !== 'ALL' && e.stateCode !== st) return false;
    if (dist && dist !== 'all' && e.district.toLowerCase() !== dist) return false;
    if (cat && cat !== 'all' && !e.categories.some((c) => c.toLowerCase() === cat)) return false;
    if (params.hiddenGemsOnly && !e.isHiddenGem) return false;
    if (params.popularOnly && !e.isPopular) return false;
    if (q) {
      const hay = [e.name, e.stateName, e.district, e.summary, ...e.aliases, ...e.categories]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getDistrictsForState(stateCode: string): string[] {
  const st = stateCode.trim().toUpperCase();
  const set = new Set<string>();
  for (const entry of INDIA_DESTINATION_CATALOG) {
    if (!st || st === 'ALL' || entry.stateCode === st) {
      set.add(entry.district);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getIndiaCoverageSummary() {
  const statesCovered = new Set<string>();
  const utsCovered = new Set<string>();
  for (const e of INDIA_DESTINATION_CATALOG) {
    const r = INDIA_STATES_AND_UTS.find((x) => x.code === e.stateCode);
    if (r?.type === 'union_territory') utsCovered.add(e.stateCode);
    else if (r?.type === 'state') statesCovered.add(e.stateCode);
  }
  return {
    totalDestinations: INDIA_DESTINATION_CATALOG.length,
    statesCoveredCount: statesCovered.size,
    unionTerritoriesCoveredCount: utsCovered.size,
    totalRegions: statesCovered.size + utsCovered.size,
  };
}

export interface TempleVideoCategoryDef {
  slug: string;
  label: string;
  description: string;
  queryTemplate: string;
  sortOrder: number;
}

export const TEMPLE_VIDEO_CATEGORIES: TempleVideoCategoryDef[] = [
  {
    slug: 'temple-overview',
    label: 'Temple Overview',
    description: 'High-level visual introduction and aerial view of the temple complex.',
    queryTemplate: '{temple} temple overview tour',
    sortOrder: 1,
  },
  {
    slug: 'temple-history',
    label: 'Temple History',
    description: 'Origins, dynasties, inscriptions, and historical timeline.',
    queryTemplate: '{temple} temple history story documentary',
    sortOrder: 2,
  },
  {
    slug: 'architecture',
    label: 'Architecture',
    description: 'Gopurams, carvings, sanctum design, and craftsmanship.',
    queryTemplate: '{temple} temple architecture carvings tour',
    sortOrder: 3,
  },
  {
    slug: 'darshan-guide',
    label: 'Darshan Guide',
    description: 'Practical visitor flow, dress guidance, and queue tips from official sources.',
    queryTemplate: '{temple} darshan guide visitor tips',
    sortOrder: 4,
  },
  {
    slug: 'pilgrimage-travel-guide',
    label: 'Pilgrimage Travel Guide',
    description: 'How to reach by air, rail, and road with route planning notes.',
    queryTemplate: '{temple} complete travel guide how to reach',
    sortOrder: 5,
  },
  {
    slug: 'festivals-and-celebrations',
    label: 'Festivals and Celebrations',
    description: 'Annual festivals, rath yatras, and seasonal rituals.',
    queryTemplate: '{temple} festival celebration brahmotsavam',
    sortOrder: 6,
  },
  {
    slug: 'nearby-attractions',
    label: 'Nearby Attractions',
    description: 'Waterfalls, hills, heritage towns, and sister shrines nearby.',
    queryTemplate: 'places to visit near {temple}',
    sortOrder: 7,
  },
  {
    slug: 'complete-destination-tour',
    label: 'Complete Destination Tour',
    description: 'Full-day itinerary covering the town, sacred sites, and surroundings.',
    queryTemplate: '{temple} {city} full tour itinerary',
    sortOrder: 8,
  },
  {
    slug: 'local-food-and-culture',
    label: 'Local Food and Culture',
    description: 'Traditional prasadam, regional cuisine, arts, and local markets.',
    queryTemplate: '{city} {temple} local food culture prasadam',
    sortOrder: 9,
  },
  {
    slug: 'travel-tips',
    label: 'Travel Tips',
    description: 'Best season, packing guidance, etiquette, and family comfort tips.',
    queryTemplate: '{temple} travel tips best time to visit',
    sortOrder: 10,
  },
];

export function buildTempleVideoQuery(params: {
  templeName: string;
  city?: string;
  stateName?: string;
  categorySlug?: string;
}): string {
  const cleanName = params.templeName.trim();
  const cleanCity = params.city?.trim() ?? '';
  const cleanState = params.stateName?.trim() ?? '';
  const cat =
    TEMPLE_VIDEO_CATEGORIES.find((c) => c.slug === params.categorySlug) ??
    TEMPLE_VIDEO_CATEGORIES[4];

  const base = cat.queryTemplate
    .replace('{temple}', cleanName)
    .replace('{city}', cleanCity || cleanState)
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanState && !base.toLowerCase().includes(cleanState.toLowerCase()) && base.length < 130) {
    return `${base} ${cleanState}`.slice(0, 180);
  }
  return base.slice(0, 180);
}

export function buildYouTubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;
}

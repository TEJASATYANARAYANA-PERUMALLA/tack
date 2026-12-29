export type ExplicitProviderState =
  | 'CONNECTED_AND_TESTED'
  | 'CONFIGURED_NOT_TESTED'
  | 'MISSING_CREDENTIALS'
  | 'QUOTA_EXCEEDED'
  | 'PROVIDER_UNAVAILABLE'
  | 'NO_VERIFIED_RESULTS';

export const EXPLICIT_PROVIDER_STATE_LABELS: Record<ExplicitProviderState, string> = {
  CONNECTED_AND_TESTED: 'Connected & Tested',
  CONFIGURED_NOT_TESTED: 'Configured (Not Tested)',
  MISSING_CREDENTIALS: 'Missing Credentials',
  QUOTA_EXCEEDED: 'Quota Exceeded',
  PROVIDER_UNAVAILABLE: 'Provider Unavailable',
  NO_VERIFIED_RESULTS: 'No Verified Results',
};

export interface VideoCategoryDef {
  slug: string;
  label: string;
  description: string;
  queryTemplate: string;
  sortOrder: number;
}

export const VIDEO_CATEGORIES: VideoCategoryDef[] = [
  {
    slug: 'destination-overview',
    label: 'Destination Overview',
    description: 'High-level introduction and aerial showcase of the destination.',
    queryTemplate: '{destination} travel overview tourism',
    sortOrder: 1,
  },
  {
    slug: 'complete-travel-guide',
    label: 'Complete Travel Guide',
    description: 'End-to-end itinerary planning, seasons, transport, and costs.',
    queryTemplate: '{destination} complete travel guide itinerary',
    sortOrder: 2,
  },
  {
    slug: 'top-tourist-attractions',
    label: 'Top Tourist Attractions',
    description: 'Must-visit landmarks, viewpoints, and signature experiences.',
    queryTemplate: '{destination} top tourist attractions places to visit',
    sortOrder: 3,
  },
  {
    slug: 'nature-and-scenery',
    label: 'Nature and Scenery',
    description: 'Landscapes, waterfalls, forests, valleys, and viewpoints.',
    queryTemplate: '{destination} nature scenery waterfalls viewpoints',
    sortOrder: 4,
  },
  {
    slug: 'beaches-and-islands',
    label: 'Beaches and Islands',
    description: 'Coastlines, beaches, islands, and waterfront stays.',
    queryTemplate: '{destination} beaches islands coastal travel',
    sortOrder: 5,
  },
  {
    slug: 'mountains-and-hill-stations',
    label: 'Mountains and Hill Stations',
    description: 'Peaks, trekking routes, cloud views, and cool mountain towns.',
    queryTemplate: '{destination} mountains hill station trekking views',
    sortOrder: 6,
  },
  {
    slug: 'food-and-local-cuisine',
    label: 'Food and Local Cuisine',
    description: 'Street food, signature dishes, cafes, and regional dining.',
    queryTemplate: '{destination} street food local cuisine restaurants',
    sortOrder: 7,
  },
  {
    slug: 'culture-and-festivals',
    label: 'Culture and Festivals',
    description: 'Local traditions, music, arts, markets, and seasonal festivals.',
    queryTemplate: '{destination} culture festivals local traditions',
    sortOrder: 8,
  },
  {
    slug: 'adventure-activities',
    label: 'Adventure Activities',
    description: 'Trekking, rafting, diving, paragliding, and outdoor thrills.',
    queryTemplate: '{destination} adventure activities things to do',
    sortOrder: 9,
  },
  {
    slug: 'historical-places',
    label: 'Historical Places',
    description: 'Forts, palaces, temples, museums, and heritage walks.',
    queryTemplate: '{destination} historical places heritage monuments',
    sortOrder: 10,
  },
  {
    slug: 'family-travel',
    label: 'Family Travel',
    description: 'Kid-friendly attractions, relaxed pace, and practical stays.',
    queryTemplate: '{destination} family travel guide kids itinerary',
    sortOrder: 11,
  },
  {
    slug: 'budget-travel',
    label: 'Budget Travel',
    description: 'Low-cost transport, affordable stays, and money-saving tips.',
    queryTemplate: '{destination} budget travel guide low cost tips',
    sortOrder: 12,
  },
  {
    slug: 'luxury-travel',
    label: 'Luxury Travel',
    description: 'Fine dining, boutique villas, private tours, and upscale stays.',
    queryTemplate: '{destination} luxury travel resorts experiences',
    sortOrder: 13,
  },
  {
    slug: 'hotels-and-resorts',
    label: 'Hotels and Resorts',
    description: 'Honest property walkthroughs, neighborhoods, and stay picks.',
    queryTemplate: '{destination} best hotels resorts where to stay',
    sortOrder: 14,
  },
  {
    slug: 'local-experiences',
    label: 'Local Experiences',
    description: 'Workshops, markets, homestays, and authentic community tours.',
    queryTemplate: '{destination} local experiences markets culture',
    sortOrder: 15,
  },
  {
    slug: 'road-trips',
    label: 'Road Trips',
    description: 'Scenic drives, highway routes, pit stops, and ride vlogs.',
    queryTemplate: '{destination} road trip scenic drive route',
    sortOrder: 16,
  },
  {
    slug: 'hidden-gems',
    label: 'Hidden Gems',
    description: 'Offbeat villages, lesser-known viewpoints, and quiet spots.',
    queryTemplate: '{destination} hidden gems offbeat places',
    sortOrder: 17,
  },
  {
    slug: 'safety-and-travel-tips',
    label: 'Safety and Travel Tips',
    description: 'Common scams to avoid, transport etiquette, and packing tips.',
    queryTemplate: '{destination} safety travel tips things to know before visiting',
    sortOrder: 18,
  },
];

export const VIDEO_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'te', label: 'Telugu' },
  { code: 'ta', label: 'Tamil' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'bn', label: 'Bengali' },
  { code: 'mr', label: 'Marathi' },
  { code: 'fr', label: 'French' },
  { code: 'ja', label: 'Japanese' },
] as const;

export interface VideoSourceSeedDef {
  sourceCode: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
  name: string;
  requiresApiKey: boolean;
  embedAllowed: boolean;
  usagePolicyUrl: string;
  enabled: boolean;
}

export const VIDEO_SOURCES_SEED: VideoSourceSeedDef[] = [
  {
    sourceCode: 'youtube',
    name: 'YouTube Data API v3',
    requiresApiKey: true,
    embedAllowed: true,
    usagePolicyUrl: 'https://developers.google.com/youtube/terms/api-services-terms-of-service',
    enabled: true,
  },
  {
    sourceCode: 'internet_archive',
    name: 'Internet Archive Open Video',
    requiresApiKey: false,
    embedAllowed: true,
    usagePolicyUrl: 'https://archive.org/about/terms.php',
    enabled: true,
  },
  {
    sourceCode: 'wikimedia_commons',
    name: 'Wikimedia Commons Open Media',
    requiresApiKey: false,
    embedAllowed: true,
    usagePolicyUrl: 'https://commons.wikimedia.org/wiki/Commons:Licensing',
    enabled: true,
  },
  {
    sourceCode: 'vimeo',
    name: 'Vimeo API',
    requiresApiKey: true,
    embedAllowed: true,
    usagePolicyUrl: 'https://developer.vimeo.com/guidelines/terms',
    enabled: true,
  },
  {
    sourceCode: 'official_tourism',
    name: 'Official Tourism Board Portals',
    requiresApiKey: false,
    embedAllowed: false,
    usagePolicyUrl: 'https://www.incredibleindia.gov.in/',
    enabled: true,
  },
];

// Explicit strict allowlist of verified official tourism board YouTube channel IDs.
// Do NOT mark any channel "Official" unless its exact ID is present here.
export const VERIFIED_OFFICIAL_YOUTUBE_CHANNEL_IDS = new Set<string>([
  // Incredible India (Ministry of Tourism, Government of India)
  'UC1c0u6J0wR6kJ2u4A7j0d9A',
  // Official tourism boards can be verified & added by admins as confirmed
]);

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_VIDEO_ID_REGEX = /^[0-9]{5,15}$/;
const ARCHIVE_ID_REGEX = /^[A-Za-z0-9._-]{3,120}$/;

export function validateYouTubeVideoId(id: string | null | undefined): boolean {
  if (!id || typeof id !== 'string') return false;
  return YOUTUBE_VIDEO_ID_REGEX.test(id.trim());
}

export function validateVimeoVideoId(id: string | null | undefined): boolean {
  if (!id || typeof id !== 'string') return false;
  return VIMEO_VIDEO_ID_REGEX.test(id.trim());
}

export function validateArchiveIdentifier(id: string | null | undefined): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (trimmed.includes('..')) return false;
  return ARCHIVE_ID_REGEX.test(trimmed);
}

export function isOfficialVerifiedChannel(provider: string, channelId?: string | null): boolean {
  if (provider !== 'youtube' || !channelId) return false;
  return VERIFIED_OFFICIAL_YOUTUBE_CHANNEL_IDS.has(channelId.trim());
}

export function buildSafeEmbedUrl(
  provider: string,
  providerVideoId: string,
  directMediaUrl?: string | null
): string | null {
  const cleanId = providerVideoId.trim();
  if (provider === 'youtube') {
    if (!validateYouTubeVideoId(cleanId)) return null;
    return `https://www.youtube.com/embed/${cleanId}?rel=0&modestbranding=1&autoplay=0`;
  }
  if (provider === 'vimeo') {
    if (!validateVimeoVideoId(cleanId)) return null;
    return `https://player.vimeo.com/video/${cleanId}?autoplay=0&dnt=1`;
  }
  if (provider === 'internet_archive') {
    if (!validateArchiveIdentifier(cleanId)) return null;
    return `https://archive.org/embed/${encodeURIComponent(cleanId)}`;
  }
  if (provider === 'wikimedia_commons' && directMediaUrl) {
    return isAllowedMediaUrl(directMediaUrl, 'wikimedia_commons') ? directMediaUrl : null;
  }
  return null;
}

const ALLOWED_EXTERNAL_HOSTS = new Set<string>([
  'www.youtube.com',
  'youtube.com',
  'youtu.be',
  'i.ytimg.com',
  'vimeo.com',
  'player.vimeo.com',
  'i.vimeocdn.com',
  'commons.wikimedia.org',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'archive.org',
]);

export function isAllowedMediaUrl(rawUrl: string | null | undefined, provider?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (provider === 'wikimedia_commons') {
      return (
        host === 'commons.wikimedia.org' ||
        host === 'upload.wikimedia.org' ||
        host === 'thumb.wikimedia.org'
      );
    }
    if (provider === 'internet_archive') {
      return host === 'archive.org';
    }
    if (provider === 'youtube') {
      return host === 'www.youtube.com' || host === 'youtube.com' || host === 'youtu.be' || host === 'i.ytimg.com';
    }
    if (provider === 'vimeo') {
      return host === 'vimeo.com' || host === 'player.vimeo.com' || host === 'i.vimeocdn.com';
    }
    return ALLOWED_EXTERNAL_HOSTS.has(host);
  } catch {
    return false;
  }
}

export function isAllowedEmbedIframeUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'www.youtube.com') {
      const m = parsed.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})$/);
      return Boolean(m);
    }
    if (host === 'player.vimeo.com') {
      const m = parsed.pathname.match(/^\/video\/([0-9]{5,15})$/);
      return Boolean(m);
    }
    if (host === 'archive.org') {
      const m = parsed.pathname.match(/^\/embed\/([A-Za-z0-9._%-]{3,160})$/);
      return Boolean(m);
    }
    return false;
  } catch {
    return false;
  }
}

export function getVideoCategoryBySlug(slug?: string | null): VideoCategoryDef {
  const norm = (slug ?? '').trim().toLowerCase();
  return (
    VIDEO_CATEGORIES.find((c) => c.slug === norm) ??
    VIDEO_CATEGORIES[1] // Complete Travel Guide
  );
}

export function buildVideoSearchQuery(params: {
  destination: string;
  countryOrState?: string;
  categorySlug?: string;
  extraTopic?: string;
}): string {
  const dest = params.destination.trim();
  const region = params.countryOrState?.trim() ?? '';
  const qualified =
    region && !dest.toLowerCase().includes(region.toLowerCase())
      ? `${dest} ${region}`
      : dest;
  const cat = getVideoCategoryBySlug(params.categorySlug);
  const base = cat.queryTemplate.replace('{destination}', qualified).trim();
  const extra = params.extraTopic?.trim() ?? '';
  return extra ? `${base} ${extra}`.slice(0, 180) : base.slice(0, 180);
}

export function formatIsoDuration(iso?: string | null): string {
  if (!iso || typeof iso !== 'string') return '';
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return '';
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function scoreVideoRelevance(params: {
  destination: string;
  title: string;
  description: string;
  channelName: string;
}): number {
  const destTokens = params.destination
    .toLowerCase()
    .split(/[\s,.-]+/)
    .filter((t) => t.length >= 3);
  const haystack = `${params.title} ${params.description} ${params.channelName}`.toLowerCase();
  let score = 20;
  for (const token of destTokens) {
    if (params.title.toLowerCase().includes(token)) score += 30;
    else if (haystack.includes(token)) score += 12;
  }
  const travelSignals = ['travel', 'guide', 'tour', 'itinerary', 'visit', 'explore', 'vlog', 'tourism', 'places'];
  for (const sig of travelSignals) {
    if (params.title.toLowerCase().includes(sig)) {
      score += 8;
      break;
    }
  }
  return Math.min(100, Math.max(0, score));
}

export function buildDedupeKey(provider: string, providerVideoId: string): string {
  return `${provider.trim().toLowerCase()}:${providerVideoId.trim()}`;
}

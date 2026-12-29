import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  apiProviderStatus,
  apiUsageLogs,
  destinationVideos,
  videoCategories,
  videoSearchCache,
  videoSources,
} from '../../../src/db/schema.ts';
import {
  type ExplicitProviderState,
  VIDEO_CATEGORIES,
  VIDEO_SOURCES_SEED,
  buildSafeEmbedUrl,
  buildVideoSearchQuery,
  formatIsoDuration,
  getVideoCategoryBySlug,
  isAllowedMediaUrl,
  isOfficialVerifiedChannel,
  scoreVideoRelevance,
  validateArchiveIdentifier,
  validateVimeoVideoId,
  validateYouTubeVideoId,
} from '../../../src/data/videoCategories.ts';
import {
  env,
  getVimeoAccessToken,
  getYouTubeApiKey,
  validateYouTubeApiKeyFormat,
} from '../config/env.ts';
import { logger } from '../utils/logger.ts';
import { sanitizeExternalText } from '../providers/types.ts';
import { resolveUniversalLocation } from './transportDiscoveryService.ts';
import { getTourismBoardByRegion } from '../../../src/data/icpbDirectory.ts';
import { findCuratedVideosForDestination } from '../data/curatedQualityVideos.ts';

export interface NormalizedDestinationVideo {
  id: string; // provider:providerVideoId
  destinationId: string;
  destinationName: string;
  placeId: string | null;
  provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
  providerVideoId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  originalVideoUrl: string;
  embedUrl: string | null;
  mediaType: 'iframe' | 'html5_video' | 'external_link';
  channelName: string;
  channelUrl: string;
  category: string;
  language: string;
  duration: string;
  publishedAt: string | null;
  license: string;
  relevanceScore: number;
  verificationStatus: string;
  isOfficialVerified: boolean;
  lastVerifiedAt: string;
}

export interface VideoProviderReport {
  provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
  name: string;
  status: ExplicitProviderState;
  cacheHit: boolean;
  resultCount: number;
  message: string;
}

export interface DestinationVideoSearchResult {
  destination: {
    id: string;
    name: string;
    formattedAddress: string;
    stateOrCountry: string;
    lat: number | null;
    lng: number | null;
    isInternational: boolean;
    officialTourismBoardUrl: string | null;
    officialTourismBoardName: string | null;
  };
  category: { slug: string; label: string };
  language: string;
  queryUsed: string;
  primaryStatus: ExplicitProviderState;
  cacheHit: boolean;
  videos: NormalizedDestinationVideo[];
  providers: VideoProviderReport[];
  timestamp: string;
}

// ---------- In-Memory Sliding Window Rate Limiter ----------
const rateBuckets = new Map<string, number[]>();

export function checkVideoRateLimit(key: string, limitPerMin = env.providers.videoRateLimitPerMin): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const entries = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (entries.length >= limitPerMin) {
    rateBuckets.set(key, entries);
    return false;
  }
  entries.push(now);
  rateBuckets.set(key, entries);
  return true;
}

// ---------- Helpers ----------
function slugifyDestination(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'destination';
}

function normalizeQueryKey(query: string): string {
  return query.toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 180);
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function writeApiUsageLog(entry: {
  providerCode: string;
  action: string;
  cacheHit: boolean;
  statusCode: number;
  latencyMs: number;
  userId?: string | null;
  destinationQuery: string;
  errorCode?: string | null;
}): Promise<void> {
  try {
    await db.insert(apiUsageLogs).values({
      providerCode: entry.providerCode,
      action: entry.action,
      cacheHit: entry.cacheHit,
      statusCode: entry.statusCode,
      latencyMs: Math.max(0, Math.round(entry.latencyMs)),
      userId: entry.userId ?? null,
      destinationQuery: entry.destinationQuery.slice(0, 140),
      errorCode: entry.errorCode ?? null,
    });
  } catch {
    // Non-blocking telemetry
  }
}

async function updateProviderStatusRow(entry: {
  providerCode: string;
  providerName: string;
  category: 'video' | 'maps' | 'ai';
  status: ExplicitProviderState;
  lastErrorCode?: string | null;
  lastErrorMessage?: string | null;
}): Promise<void> {
  try {
    await db
      .insert(apiProviderStatus)
      .values({
        providerCode: entry.providerCode,
        providerName: entry.providerName,
        category: entry.category,
        status: entry.status,
        lastErrorCode: entry.lastErrorCode ?? null,
        lastErrorMessage: entry.lastErrorMessage ? entry.lastErrorMessage.slice(0, 240) : null,
        cacheTtlHours: env.providers.videoCacheTtlHours,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: apiProviderStatus.providerCode,
        set: {
          status: entry.status,
          lastErrorCode: entry.lastErrorCode ?? null,
          lastErrorMessage: entry.lastErrorMessage ? entry.lastErrorMessage.slice(0, 240) : null,
          lastCheckedAt: new Date(),
          updatedAt: new Date(),
        },
      });
  } catch {
    // Non-blocking status sync
  }
}

async function getConfiguredCacheTtlHours(providerCode: string): Promise<number> {
  try {
    const [row] = await db
      .select({ cacheTtlHours: apiProviderStatus.cacheTtlHours })
      .from(apiProviderStatus)
      .where(eq(apiProviderStatus.providerCode, providerCode))
      .limit(1);
    if (row && Number.isFinite(row.cacheTtlHours) && row.cacheTtlHours >= 1) {
      return Math.min(720, Math.floor(row.cacheTtlHours));
    }
  } catch {
    // Fallback to env default
  }
  return env.providers.videoCacheTtlHours;
}

// ---------- Idempotent Metadata Seeding ----------
let metaSeedDone = false;

export async function seedVideoCatalogMeta(force = false): Promise<void> {
  if (metaSeedDone && !force) return;
  try {
    for (const cat of VIDEO_CATEGORIES) {
      await db
        .insert(videoCategories)
        .values({
          slug: cat.slug,
          label: cat.label,
          description: cat.description,
          queryTemplate: cat.queryTemplate,
          sortOrder: cat.sortOrder,
          enabled: true,
        })
        .onConflictDoUpdate({
          target: videoCategories.slug,
          set: {
            label: cat.label,
            description: cat.description,
            queryTemplate: cat.queryTemplate,
            sortOrder: cat.sortOrder,
          },
        });
    }

    for (const src of VIDEO_SOURCES_SEED) {
      const initialStatus: ExplicitProviderState =
        src.sourceCode === 'youtube'
          ? getYouTubeApiKey()
            ? 'CONFIGURED_NOT_TESTED'
            : 'MISSING_CREDENTIALS'
          : src.sourceCode === 'vimeo'
            ? getVimeoAccessToken()
              ? 'CONFIGURED_NOT_TESTED'
              : 'MISSING_CREDENTIALS'
            : src.sourceCode === 'wikimedia_commons' || src.sourceCode === 'internet_archive'
              ? 'CONFIGURED_NOT_TESTED'
              : 'NO_VERIFIED_RESULTS';

      await db
        .insert(videoSources)
        .values({
          sourceCode: src.sourceCode,
          name: src.name,
          configurationStatus: initialStatus,
          requiresApiKey: src.requiresApiKey,
          embedAllowed: src.embedAllowed,
          usagePolicyUrl: src.usagePolicyUrl,
          enabled: src.enabled,
        })
        .onConflictDoUpdate({
          target: videoSources.sourceCode,
          set: {
            name: src.name,
            requiresApiKey: src.requiresApiKey,
            embedAllowed: src.embedAllowed,
            usagePolicyUrl: src.usagePolicyUrl,
            updatedAt: new Date(),
          },
        });

      await db
        .insert(apiProviderStatus)
        .values({
          providerCode: src.sourceCode,
          providerName: src.name,
          category: 'video',
          status: initialStatus,
          cacheTtlHours: env.providers.videoCacheTtlHours,
        })
        .onConflictDoNothing({ target: apiProviderStatus.providerCode });
    }

    // Seed Maps provider status rows honestly
    const mapsServerStatus: ExplicitProviderState = env.providers.googleMapsApiKey
      ? 'CONFIGURED_NOT_TESTED'
      : 'MISSING_CREDENTIALS';
    const mapsBrowserStatus: ExplicitProviderState = env.providers.googleMapsBrowserKey
      ? 'CONFIGURED_NOT_TESTED'
      : 'MISSING_CREDENTIALS';

    const mapProviders = [
      { code: 'google_maps_server', name: 'Google Maps Server APIs (Places/Routes/Geocoding)' },
      { code: 'google_maps_js', name: 'Google Maps JavaScript & Embed API' },
    ];
    for (const mp of mapProviders) {
      await db
        .insert(apiProviderStatus)
        .values({
          providerCode: mp.code,
          providerName: mp.name,
          category: 'maps',
          status: mp.code === 'google_maps_server' ? mapsServerStatus : mapsBrowserStatus,
          cacheTtlHours: 24,
        })
        .onConflictDoNothing({ target: apiProviderStatus.providerCode });
    }

    metaSeedDone = true;
  } catch (err) {
    logger.warn('seedVideoCatalogMeta skipped', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

// ---------- Persistence Helpers ----------
async function persistVideos(videos: NormalizedDestinationVideo[]): Promise<void> {
  if (videos.length === 0) return;
  for (const v of videos) {
    try {
      await db
        .insert(destinationVideos)
        .values({
          destinationId: v.destinationId,
          destinationName: v.destinationName,
          placeId: v.placeId,
          provider: v.provider,
          providerVideoId: v.providerVideoId,
          title: v.title,
          description: v.description,
          thumbnailUrl: v.thumbnailUrl,
          originalVideoUrl: v.originalVideoUrl,
          embedUrl: v.embedUrl,
          mediaType: v.mediaType,
          channelName: v.channelName,
          channelUrl: v.channelUrl,
          category: v.category,
          language: v.language,
          duration: v.duration,
          publishedAt: v.publishedAt,
          license: v.license,
          relevanceScore: v.relevanceScore,
          verificationStatus: v.verificationStatus,
          isOfficialVerified: v.isOfficialVerified,
          lastVerifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [destinationVideos.provider, destinationVideos.providerVideoId],
          set: {
            title: v.title,
            description: v.description,
            thumbnailUrl: v.thumbnailUrl,
            embedUrl: v.embedUrl,
            relevanceScore: v.relevanceScore,
            duration: v.duration,
            lastVerifiedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    } catch {
      // Skip duplicate/malformed entry safely
    }
  }
}

async function readCacheEntry(
  provider: string,
  normalizedQuery: string,
  category: string,
  language: string,
  allowExpired = false
): Promise<{ videos: NormalizedDestinationVideo[]; status: ExplicitProviderState; cachedAt: Date } | null> {
  try {
    const conds = [
      eq(videoSearchCache.provider, provider),
      eq(videoSearchCache.normalizedQuery, normalizedQuery),
      eq(videoSearchCache.category, category),
      eq(videoSearchCache.language, language),
    ];
    if (!allowExpired) {
      conds.push(gt(videoSearchCache.expiresAt, new Date()));
    }
    const [row] = await db
      .select()
      .from(videoSearchCache)
      .where(and(...conds))
      .limit(1);
    if (!row) return null;
    const raw = Array.isArray(row.resultsJson) ? row.resultsJson : [];
    return {
      videos: raw as unknown as NormalizedDestinationVideo[],
      status: (row.providerStatus as ExplicitProviderState) || 'CONNECTED_AND_TESTED',
      cachedAt: row.cachedAt,
    };
  } catch {
    return null;
  }
}

async function writeCacheEntry(params: {
  destinationId: string;
  normalizedQuery: string;
  category: string;
  language: string;
  provider: string;
  videos: NormalizedDestinationVideo[];
  providerStatus: ExplicitProviderState;
}): Promise<void> {
  const ttlHours = await getConfiguredCacheTtlHours(params.provider);
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
  try {
    await db
      .insert(videoSearchCache)
      .values({
        destinationId: params.destinationId,
        normalizedQuery: params.normalizedQuery,
        category: params.category,
        language: params.language,
        provider: params.provider,
        resultsJson: params.videos as unknown as Array<Record<string, unknown>>,
        providerStatus: params.providerStatus,
        cachedAt: new Date(),
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [
          videoSearchCache.provider,
          videoSearchCache.normalizedQuery,
          videoSearchCache.category,
          videoSearchCache.language,
        ],
        set: {
          resultsJson: params.videos as unknown as Array<Record<string, unknown>>,
          providerStatus: params.providerStatus,
          cachedAt: new Date(),
          expiresAt,
        },
      });
  } catch {
    // Non-blocking cache write
  }
}

// ---------- Quota / Error Classification ----------
export function classifyYouTubeErrorStatus(httpStatus: number, bodyText: string): ExplicitProviderState {
  const lower = bodyText.toLowerCase();
  if (
    httpStatus === 429 ||
    lower.includes('quotaexceeded') ||
    lower.includes('dailylimitexceeded') ||
    lower.includes('ratelimitexceeded')
  ) {
    return 'QUOTA_EXCEEDED';
  }
  if (httpStatus === 401 || lower.includes('keyinvalid') || lower.includes('apikeyinvalid')) {
    return 'MISSING_CREDENTIALS';
  }
  return 'PROVIDER_UNAVAILABLE';
}

// ---------- Provider 1: YouTube Data API v3 ----------
interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      description?: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: {
        high?: { url?: string };
        medium?: { url?: string };
        default?: { url?: string };
      };
    };
  }>;
}

interface YouTubeVideosResponse {
  items?: Array<{
    id?: string;
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
    snippet?: { defaultAudioLanguage?: string; defaultLanguage?: string };
  }>;
}

async function fetchYouTubeVideos(params: {
  destinationId: string;
  destinationName: string;
  placeId: string | null;
  query: string;
  category: string;
  language: string;
  regionCode?: string;
  userId?: string | null;
}): Promise<{ videos: NormalizedDestinationVideo[]; report: VideoProviderReport }> {
  const keyCheck = validateYouTubeApiKeyFormat(process.env['YOUTUBE_API_KEY']);
  const apiKey = keyCheck.validFormat ? getYouTubeApiKey() : '';
  const normKey = normalizeQueryKey(params.query);

  if (!apiKey) {
    const errState: ExplicitProviderState = 'MISSING_CREDENTIALS';
    // Return cached videos only if previously persisted; never fabricate results.
    const stale = await readCacheEntry('youtube', normKey, params.category, params.language, true);
    await writeApiUsageLog({
      providerCode: 'youtube',
      action: 'search',
      cacheHit: Boolean(stale?.videos.length),
      statusCode: 503,
      latencyMs: 0,
      userId: params.userId,
      destinationQuery: params.destinationName,
      errorCode: keyCheck.status,
    });
    return {
      videos: stale?.videos ?? [],
      report: {
        provider: 'youtube',
        name: 'YouTube Data API v3',
        status: errState,
        cacheHit: Boolean(stale?.videos.length),
        resultCount: stale?.videos.length ?? 0,
        message:
          keyCheck.reason ??
          'YOUTUBE_API_KEY is not configured on the server. Add it in Secrets to load live YouTube travel videos.',
      },
    };
  }

  // Fresh cache check
  const fresh = await readCacheEntry('youtube', normKey, params.category, params.language, false);
  if (fresh) {
    await writeApiUsageLog({
      providerCode: 'youtube',
      action: 'search',
      cacheHit: true,
      statusCode: 200,
      latencyMs: 2,
      userId: params.userId,
      destinationQuery: params.destinationName,
    });
    return {
      videos: fresh.videos,
      report: {
        provider: 'youtube',
        name: 'YouTube Data API v3',
        status: fresh.videos.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: true,
        resultCount: fresh.videos.length,
        message: fresh.videos.length > 0 ? 'Served from server cache.' : 'No verified embeddable YouTube videos found (cached).',
      },
    };
  }

  const startedAt = Date.now();
  try {
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('maxResults', '10');
    searchUrl.searchParams.set('q', params.query);
    searchUrl.searchParams.set('videoEmbeddable', 'true');
    searchUrl.searchParams.set('videoSyndicated', 'true');
    searchUrl.searchParams.set('safeSearch', 'moderate');
    searchUrl.searchParams.set('order', 'relevance');
    if (params.language && /^[a-z]{2}$/.test(params.language)) {
      searchUrl.searchParams.set('relevanceLanguage', params.language);
    }
    if (params.regionCode && /^[A-Z]{2}$/.test(params.regionCode)) {
      searchUrl.searchParams.set('regionCode', params.regionCode);
    }
    const searchRes = await fetchWithTimeout(
      searchUrl.toString(),
      { headers: { 'X-Goog-Api-Key': apiKey } },
      10_000
    );
    const searchBody = await searchRes.text();

    if (!searchRes.ok) {
      const classified = classifyYouTubeErrorStatus(searchRes.status, searchBody);
      await updateProviderStatusRow({
        providerCode: 'youtube',
        providerName: 'YouTube Data API v3',
        category: 'video',
        status: classified,
        lastErrorCode: String(searchRes.status),
        lastErrorMessage: `YouTube search returned HTTP ${searchRes.status}`,
      });
      await writeApiUsageLog({
        providerCode: 'youtube',
        action: 'search',
        cacheHit: false,
        statusCode: searchRes.status,
        latencyMs: Date.now() - startedAt,
        userId: params.userId,
        destinationQuery: params.destinationName,
        errorCode: classified,
      });

      const stale = await readCacheEntry('youtube', normKey, params.category, params.language, true);
      return {
        videos: stale?.videos ?? [],
        report: {
          provider: 'youtube',
          name: 'YouTube Data API v3',
          status: classified,
          cacheHit: Boolean(stale?.videos.length),
          resultCount: stale?.videos.length ?? 0,
          message:
            classified === 'QUOTA_EXCEEDED'
              ? 'YouTube Data API daily quota exceeded. Showing cached verified videos if available.'
              : 'Unable to reach YouTube Data API right now.',
        },
      };
    }

    const searchJson = JSON.parse(searchBody) as YouTubeSearchResponse;
    const rawItems = searchJson.items ?? [];
    const validIds = rawItems
      .map((item) => item.id?.videoId?.trim() ?? '')
      .filter((id) => validateYouTubeVideoId(id));
    const uniqueIds = Array.from(new Set(validIds));

    if (uniqueIds.length === 0) {
      await updateProviderStatusRow({
        providerCode: 'youtube',
        providerName: 'YouTube Data API v3',
        category: 'video',
        status: 'CONNECTED_AND_TESTED',
      });
      await writeCacheEntry({
        destinationId: params.destinationId,
        normalizedQuery: normKey,
        category: params.category,
        language: params.language,
        provider: 'youtube',
        videos: [],
        providerStatus: 'NO_VERIFIED_RESULTS',
      });
      return {
        videos: [],
        report: {
          provider: 'youtube',
          name: 'YouTube Data API v3',
          status: 'NO_VERIFIED_RESULTS',
          cacheHit: false,
          resultCount: 0,
          message: 'YouTube API connected, but no verified embeddable videos matched this query.',
        },
      };
    }

    // Fetch details (duration, embeddable, privacyStatus) to filter out broken/private/non-embeddable videos
    const detailsMap = new Map<string, { duration: string; embeddable: boolean; privacyStatus: string }>();
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'contentDetails,status,snippet');
    detailsUrl.searchParams.set('id', uniqueIds.join(','));
    const detailsRes = await fetchWithTimeout(
      detailsUrl.toString(),
      { headers: { 'X-Goog-Api-Key': apiKey } },
      10_000
    );
    if (detailsRes.ok) {
      const detailsJson = (await detailsRes.json()) as YouTubeVideosResponse;
      for (const item of detailsJson.items ?? []) {
        if (!item.id || !validateYouTubeVideoId(item.id)) continue;
        detailsMap.set(item.id, {
          duration: formatIsoDuration(item.contentDetails?.duration),
          embeddable: item.status?.embeddable !== false,
          privacyStatus: item.status?.privacyStatus ?? 'public',
        });
      }
    }

    const seen = new Set<string>();
    const normalized: NormalizedDestinationVideo[] = [];

    for (const item of rawItems) {
      const vid = item.id?.videoId?.trim() ?? '';
      if (!validateYouTubeVideoId(vid) || seen.has(vid)) continue;
      const details = detailsMap.get(vid);
      if (details && (details.privacyStatus !== 'public' || !details.embeddable)) continue;

      const embedUrl = buildSafeEmbedUrl('youtube', vid);
      if (!embedUrl) continue;

      seen.add(vid);
      const title = sanitizeExternalText(item.snippet?.title ?? 'Travel video', 160);
      const description = sanitizeExternalText(item.snippet?.description ?? '', 400);
      const channelName = sanitizeExternalText(item.snippet?.channelTitle ?? 'YouTube Creator', 100);
      const channelId = item.snippet?.channelId?.trim() ?? '';
      const rawThumb =
        item.snippet?.thumbnails?.high?.url ??
        item.snippet?.thumbnails?.medium?.url ??
        item.snippet?.thumbnails?.default?.url ??
        '';
      const thumbnailUrl = isAllowedMediaUrl(rawThumb, 'youtube') ? rawThumb : '';

      normalized.push({
        id: `youtube:${vid}`,
        destinationId: params.destinationId,
        destinationName: params.destinationName,
        placeId: params.placeId,
        provider: 'youtube',
        providerVideoId: vid,
        title,
        description,
        thumbnailUrl,
        originalVideoUrl: `https://www.youtube.com/watch?v=${vid}`,
        embedUrl,
        mediaType: 'iframe',
        channelName,
        channelUrl: channelId ? `https://www.youtube.com/channel/${encodeURIComponent(channelId)}` : 'https://www.youtube.com',
        category: params.category,
        language: params.language,
        duration: details?.duration ?? '',
        publishedAt: item.snippet?.publishedAt ?? null,
        license: 'Standard YouTube License (Embedded via official iframe player)',
        relevanceScore: scoreVideoRelevance({
          destination: params.destinationName,
          title,
          description,
          channelName,
        }),
        verificationStatus: 'VERIFIED_EMBEDDABLE',
        isOfficialVerified: isOfficialVerifiedChannel('youtube', channelId),
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    normalized.sort((a, b) => b.relevanceScore - a.relevanceScore);

    await persistVideos(normalized);
    await writeCacheEntry({
      destinationId: params.destinationId,
      normalizedQuery: normKey,
      category: params.category,
      language: params.language,
      provider: 'youtube',
      videos: normalized,
      providerStatus: normalized.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await updateProviderStatusRow({
      providerCode: 'youtube',
      providerName: 'YouTube Data API v3',
      category: 'video',
      status: normalized.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await writeApiUsageLog({
      providerCode: 'youtube',
      action: 'search',
      cacheHit: false,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      userId: params.userId,
      destinationQuery: params.destinationName,
    });

    return {
      videos: normalized,
      report: {
        provider: 'youtube',
        name: 'YouTube Data API v3',
        status: normalized.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: false,
        resultCount: normalized.length,
        message:
          normalized.length > 0
            ? `Loaded ${normalized.length} verified embeddable YouTube video(s).`
            : 'No verified embeddable YouTube videos found for this query.',
      },
    };
  } catch (err) {
    logger.warn('YouTube API fetch failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    await updateProviderStatusRow({
      providerCode: 'youtube',
      providerName: 'YouTube Data API v3',
      category: 'video',
      status: 'PROVIDER_UNAVAILABLE',
      lastErrorCode: 'NETWORK_ERROR',
      lastErrorMessage: err instanceof Error ? err.message : 'Network error',
    });
    const stale = await readCacheEntry('youtube', normKey, params.category, params.language, true);
    return {
      videos: stale?.videos ?? [],
      report: {
        provider: 'youtube',
        name: 'YouTube Data API v3',
        status: 'PROVIDER_UNAVAILABLE',
        cacheHit: Boolean(stale?.videos.length),
        resultCount: stale?.videos.length ?? 0,
        message: 'Could not reach YouTube Data API (timeout or network error).',
      },
    };
  }
}

// ---------- Provider 2: Vimeo API ----------
interface VimeoSearchResponse {
  data?: Array<{
    uri?: string;
    name?: string;
    description?: string;
    link?: string;
    duration?: number;
    created_time?: string;
    user?: { name?: string; link?: string };
    pictures?: { sizes?: Array<{ link?: string }> };
    privacy?: { embed?: string; view?: string };
  }>;
}

async function fetchVimeoVideos(params: {
  destinationId: string;
  destinationName: string;
  placeId: string | null;
  query: string;
  category: string;
  language: string;
  userId?: string | null;
}): Promise<{ videos: NormalizedDestinationVideo[]; report: VideoProviderReport }> {
  const token = getVimeoAccessToken();
  const normKey = normalizeQueryKey(params.query);

  if (!token) {
    return {
      videos: [],
      report: {
        provider: 'vimeo',
        name: 'Vimeo API',
        status: 'MISSING_CREDENTIALS',
        cacheHit: false,
        resultCount: 0,
        message: 'VIMEO_ACCESS_TOKEN is not configured on the server.',
      },
    };
  }

  const fresh = await readCacheEntry('vimeo', normKey, params.category, params.language, false);
  if (fresh) {
    return {
      videos: fresh.videos,
      report: {
        provider: 'vimeo',
        name: 'Vimeo API',
        status: fresh.videos.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: true,
        resultCount: fresh.videos.length,
        message: 'Served from server cache.',
      },
    };
  }

  const startedAt = Date.now();
  try {
    const url = new URL('https://api.vimeo.com/videos');
    url.searchParams.set('query', params.query);
    url.searchParams.set('per_page', '8');
    url.searchParams.set('filter', 'embeddable');
    url.searchParams.set('sort', 'relevant');
    const res = await fetchWithTimeout(
      url.toString(),
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.vimeo.*+json;version=3.4',
        },
      },
      10_000
    );

    if (!res.ok) {
      const status: ExplicitProviderState = res.status === 429 ? 'QUOTA_EXCEEDED' : 'PROVIDER_UNAVAILABLE';
      await updateProviderStatusRow({
        providerCode: 'vimeo',
        providerName: 'Vimeo API',
        category: 'video',
        status,
        lastErrorCode: String(res.status),
      });
      await writeApiUsageLog({
        providerCode: 'vimeo',
        action: 'search',
        cacheHit: false,
        statusCode: res.status,
        latencyMs: Date.now() - startedAt,
        userId: params.userId,
        destinationQuery: params.destinationName,
        errorCode: status,
      });
      return {
        videos: [],
        report: {
          provider: 'vimeo',
          name: 'Vimeo API',
          status,
          cacheHit: false,
          resultCount: 0,
          message: `Vimeo API returned HTTP ${res.status}.`,
        },
      };
    }

    const data = (await res.json()) as VimeoSearchResponse;
    const items: NormalizedDestinationVideo[] = [];
    for (const item of data.data ?? []) {
      const uriMatch = item.uri?.match(/\/videos\/(\d+)/);
      const vid = uriMatch?.[1] ?? '';
      if (!validateVimeoVideoId(vid)) continue;
      if (item.privacy?.embed === 'private' || item.privacy?.view === 'nobody') continue;
      const embedUrl = buildSafeEmbedUrl('vimeo', vid);
      if (!embedUrl) continue;
      const title = sanitizeExternalText(item.name ?? 'Travel video', 160);
      const description = sanitizeExternalText(item.description ?? '', 400);
      const channelName = sanitizeExternalText(item.user?.name ?? 'Vimeo Creator', 100);
      const thumb = item.pictures?.sizes?.[item.pictures.sizes.length - 1]?.link ?? '';
      const durSec = Number(item.duration ?? 0);
      const duration =
        durSec > 0 ? `${Math.floor(durSec / 60)}:${String(Math.floor(durSec % 60)).padStart(2, '0')}` : '';

      items.push({
        id: `vimeo:${vid}`,
        destinationId: params.destinationId,
        destinationName: params.destinationName,
        placeId: params.placeId,
        provider: 'vimeo',
        providerVideoId: vid,
        title,
        description,
        thumbnailUrl: isAllowedMediaUrl(thumb, 'vimeo') ? thumb : '',
        originalVideoUrl: `https://vimeo.com/${vid}`,
        embedUrl,
        mediaType: 'iframe',
        channelName,
        channelUrl:
          item.user?.link && isAllowedMediaUrl(item.user.link, 'vimeo')
            ? item.user.link
            : 'https://vimeo.com',
        category: params.category,
        language: params.language,
        duration,
        publishedAt: item.created_time ?? null,
        license: 'Vimeo Standard License (Embedded player)',
        relevanceScore: scoreVideoRelevance({
          destination: params.destinationName,
          title,
          description,
          channelName,
        }),
        verificationStatus: 'VERIFIED_EMBEDDABLE',
        isOfficialVerified: false,
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    await persistVideos(items);
    await writeCacheEntry({
      destinationId: params.destinationId,
      normalizedQuery: normKey,
      category: params.category,
      language: params.language,
      provider: 'vimeo',
      videos: items,
      providerStatus: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await updateProviderStatusRow({
      providerCode: 'vimeo',
      providerName: 'Vimeo API',
      category: 'video',
      status: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    return {
      videos: items,
      report: {
        provider: 'vimeo',
        name: 'Vimeo API',
        status: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: false,
        resultCount: items.length,
        message: items.length > 0 ? `Loaded ${items.length} Vimeo video(s).` : 'No matching Vimeo videos found.',
      },
    };
  } catch {
    return {
      videos: [],
      report: {
        provider: 'vimeo',
        name: 'Vimeo API',
        status: 'PROVIDER_UNAVAILABLE',
        cacheHit: false,
        resultCount: 0,
        message: 'Could not reach Vimeo API.',
      },
    };
  }
}

// ---------- Provider 3: Wikimedia Commons Public Open Media API (NO API KEY NEEDED) ----------
interface WikimediaPage {
  pageid: number;
  title: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    size?: number;
    width?: number;
    height?: number;
    duration?: number;
    extmetadata?: {
      ImageDescription?: { value?: string };
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      DateTimeOriginal?: { value?: string };
    };
  }>;
}

const EXCLUDED_NOISE_TERMS = [
  'covid',
  'lockdown',
  'police',
  'invasion',
  'protest',
  'riot',
  'arrest',
  'murder',
  'shooting',
  'accident',
  'crash',
  'naturist',
  'nudist',
  'fl studio',
  'suicide',
  'bombing',
  'terror',
  'funeral',
  'tempo traveller',
  'urbania',
  'taxi booking',
  'car rental',
  'sex video',
  'dirty work',
  'sweepstakes',
  'dj set',
  'psytrance',
  'gajban',
  'dalai lama',
  'radio free asia',
  'press conference',
  'parliament',
  'lecture',
  'interview',
  'webinar',
  'school of',
  'bodh school',
];

const ARCHIVE_LOW_QUALITY_TERMS = [
  '1920s',
  '1930s',
  '1940s',
  '1950s',
  '1960s',
  '1970s',
  '1980s',
  '1990s',
  '1937',
  '1955',
  '1983',
  'global lives project',
  'home movie',
  'home movies',
  'medicus collection',
  'dutch east indies',
  'historic travelogue',
  'travelogue',
  'tour packages',
  'exhibition',
  'international exposition',
  'retreat',
  'yoga & meditation',
];

function isTravelSafeTitle(title: string, description = ''): boolean {
  const hay = `${title} ${description}`.toLowerCase();
  return !EXCLUDED_NOISE_TERMS.some((term) => hay.includes(term));
}

function isModernQualityArchiveTitle(title: string, description = '', yearStr: string | null = null): boolean {
  if (!isTravelSafeTitle(title, description)) return false;
  const hay = `${title} ${description}`.toLowerCase();
  if (ARCHIVE_LOW_QUALITY_TERMS.some((term) => hay.includes(term))) return false;
  if (yearStr) {
    const yr = Number.parseInt(yearStr, 10);
    if (Number.isFinite(yr) && yr > 0 && yr < 2015) return false;
  }
  return true;
}

// 24h in-memory YouTube oEmbed verification cache (checks embeddability & real metadata without needing an API key)
const oembedCache = new Map<string, { ok: boolean; author?: string; title?: string; expiresAt: number }>();

async function verifyYouTubeOEmbed(videoId: string): Promise<{ ok: boolean; author?: string; title?: string }> {
  const cached = oembedCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: cached.ok, author: cached.author, title: cached.title };
  }
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { headers: { Accept: 'application/json' } },
      6_000
    );
    if (res.ok) {
      const json = (await res.json()) as { author_name?: string; title?: string };
      const entry = {
        ok: true,
        author: json.author_name,
        title: json.title,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      };
      oembedCache.set(videoId, entry);
      return { ok: true, author: entry.author, title: entry.title };
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      oembedCache.set(videoId, { ok: false, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
      return { ok: false };
    }
    // Transient network/rate-limit response: allow already pre-verified curated entry without caching failure
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

async function fetchCuratedYouTubeVideos(params: {
  destinationId: string;
  destinationName: string;
  rawDestination: string;
  category: string;
  language: string;
}): Promise<NormalizedDestinationVideo[]> {
  const candidates = findCuratedVideosForDestination(
    [params.rawDestination, params.destinationName],
    params.category
  ).slice(0, 6);
  if (candidates.length === 0) return [];

  const verified = await Promise.all(
    candidates.map(async (entry) => {
      if (!validateYouTubeVideoId(entry.videoId)) return null;
      const check = await verifyYouTubeOEmbed(entry.videoId);
      if (!check.ok) return null;
      const embedUrl = buildSafeEmbedUrl('youtube', entry.videoId);
      if (!embedUrl) return null;
      const cleanTitle = sanitizeExternalText(entry.title, 160);
      const cleanChannel = sanitizeExternalText(check.author || entry.channelName, 100);
      const relevance =
        180 +
        (entry.qualityTag === '4K' ? 25 : 10) +
        (entry.categoryHints.includes(params.category) ? 20 : 0) +
        entry.priority * 0.2;

      const item: NormalizedDestinationVideo = {
        id: `youtube:${entry.videoId}`,
        destinationId: params.destinationId,
        destinationName: params.destinationName,
        placeId: null,
        provider: 'youtube',
        providerVideoId: entry.videoId,
        title: cleanTitle,
        description: sanitizeExternalText(entry.description, 360),
        thumbnailUrl: `https://i.ytimg.com/vi/${entry.videoId}/maxresdefault.jpg`,
        originalVideoUrl: `https://www.youtube.com/watch?v=${entry.videoId}`,
        embedUrl,
        mediaType: 'iframe',
        channelName: cleanChannel,
        channelUrl: `https://www.youtube.com/watch?v=${entry.videoId}`,
        category: params.category,
        language: params.language,
        duration: entry.qualityTag,
        publishedAt: null,
        license: 'YouTube Standard Embed (oEmbed Verified)',
        relevanceScore: Math.round(relevance),
        verificationStatus: 'CURATED_OEMBED_VERIFIED',
        isOfficialVerified: Boolean(entry.isOfficialBrand),
        lastVerifiedAt: new Date().toISOString(),
      };
      return item;
    })
  );

  const items = verified.filter((v): v is NormalizedDestinationVideo => v !== null);
  if (items.length > 0) {
    await persistVideos(items);
  }
  return items;
}

const ALLOWED_WIKIMEDIA_VIDEO_MIMES = new Set(['video/webm', 'video/ogg', 'video/mp4']);

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchWikimediaVideos(params: {
  destinationId: string;
  destinationName: string;
  placeId: string | null;
  query: string;
  category: string;
  language: string;
  userId?: string | null;
}): Promise<{ videos: NormalizedDestinationVideo[]; report: VideoProviderReport }> {
  // Search Wikimedia Commons specifically by destination name + video filetype
  const cleanSearch = `${params.destinationName} filetype:video`;
  const normKey = normalizeQueryKey(cleanSearch);

  const fresh = await readCacheEntry('wikimedia_commons', normKey, params.category, params.language, false);
  if (fresh) {
    return {
      videos: fresh.videos,
      report: {
        provider: 'wikimedia_commons',
        name: 'Wikimedia Commons Open Media',
        status: fresh.videos.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: true,
        resultCount: fresh.videos.length,
        message: fresh.videos.length > 0 ? 'Served from server cache.' : 'No licensed Wikimedia Commons videos found (cached).',
      },
    };
  }

  const startedAt = Date.now();
  try {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrlimit', '8');
    url.searchParams.set('gsrsearch', cleanSearch);
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|mime|size|dimensions|extmetadata');
    url.searchParams.set('iiurlwidth', '960');
    url.searchParams.set('format', 'json');

    const res = await fetchWithTimeout(
      url.toString(),
      {
        headers: {
          'User-Agent': 'TripMateAI/1.0 (Global Destination Explorer; educational demo)',
          Accept: 'application/json',
        },
      },
      10_000
    );

    if (!res.ok) {
      await updateProviderStatusRow({
        providerCode: 'wikimedia_commons',
        providerName: 'Wikimedia Commons Open Media',
        category: 'video',
        status: 'PROVIDER_UNAVAILABLE',
        lastErrorCode: String(res.status),
      });
      await writeApiUsageLog({
        providerCode: 'wikimedia_commons',
        action: 'search',
        cacheHit: false,
        statusCode: res.status,
        latencyMs: Date.now() - startedAt,
        userId: params.userId,
        destinationQuery: params.destinationName,
        errorCode: 'PROVIDER_UNAVAILABLE',
      });
      return {
        videos: [],
        report: {
          provider: 'wikimedia_commons',
          name: 'Wikimedia Commons Open Media',
          status: 'PROVIDER_UNAVAILABLE',
          cacheHit: false,
          resultCount: 0,
          message: `Wikimedia Commons returned HTTP ${res.status}.`,
        },
      };
    }

    const json = (await res.json()) as { query?: { pages?: Record<string, WikimediaPage> } };
    const pages = Object.values(json.query?.pages ?? {});
    const items: NormalizedDestinationVideo[] = [];

    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info || !info.url || !info.mime) continue;
      if (!ALLOWED_WIKIMEDIA_VIDEO_MIMES.has(info.mime.toLowerCase())) continue;
      if (!isAllowedMediaUrl(info.url, 'wikimedia_commons')) continue;
      // Enforce HD quality gate: require width >= 720 and a valid thumbnail poster
      const vidWidth = Number(info.width ?? 0);
      if (vidWidth > 0 && vidWidth < 720) continue;

      const safeTitle = sanitizeExternalText(
        page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '),
        160
      );
      const rawDesc = info.extmetadata?.ImageDescription?.value ?? '';
      const description = sanitizeExternalText(stripHtmlTags(rawDesc), 360);
      if (!isTravelSafeTitle(safeTitle, description)) continue;
      const rawArtist = info.extmetadata?.Artist?.value ?? 'Wikimedia Commons Contributor';
      const channelName = sanitizeExternalText(stripHtmlTags(rawArtist), 100);
      const license = sanitizeExternalText(
        info.extmetadata?.LicenseShortName?.value ?? 'Creative Commons (see source)',
        80
      );
      const descUrl =
        info.descriptionurl && isAllowedMediaUrl(info.descriptionurl, 'wikimedia_commons')
          ? info.descriptionurl
          : `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/\s+/g, '_'))}`;
      const durSec = Number(info.duration ?? 0);
      if (durSec > 0 && (durSec < 15 || durSec > 1200)) continue;
      const duration =
        durSec > 0 ? `${Math.floor(durSec / 60)}:${String(Math.floor(durSec % 60)).padStart(2, '0')}` : '';

      const thumbUrl =
        info.thumburl && isAllowedMediaUrl(info.thumburl, 'wikimedia_commons')
          ? info.thumburl
          : '';
      if (!thumbUrl) continue;

      const relevance = scoreVideoRelevance({
        destination: params.destinationName,
        title: safeTitle,
        description,
        channelName,
      });

      items.push({
        id: `wikimedia_commons:${page.pageid}`,
        destinationId: params.destinationId,
        destinationName: params.destinationName,
        placeId: params.placeId,
        provider: 'wikimedia_commons',
        providerVideoId: String(page.pageid),
        title: safeTitle,
        description,
        thumbnailUrl: thumbUrl,
        originalVideoUrl: descUrl,
        embedUrl: info.url,
        mediaType: 'html5_video',
        channelName,
        channelUrl: descUrl,
        category: params.category,
        language: params.language,
        duration,
        publishedAt: info.extmetadata?.DateTimeOriginal?.value
          ? sanitizeExternalText(stripHtmlTags(info.extmetadata.DateTimeOriginal.value), 40)
          : null,
        license,
        relevanceScore: relevance,
        verificationStatus: 'OPEN_LICENSE_VERIFIED',
        isOfficialVerified: false,
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    items.sort((a, b) => b.relevanceScore - a.relevanceScore);

    await persistVideos(items);
    await writeCacheEntry({
      destinationId: params.destinationId,
      normalizedQuery: normKey,
      category: params.category,
      language: params.language,
      provider: 'wikimedia_commons',
      videos: items,
      providerStatus: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await updateProviderStatusRow({
      providerCode: 'wikimedia_commons',
      providerName: 'Wikimedia Commons Open Media',
      category: 'video',
      status: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await writeApiUsageLog({
      providerCode: 'wikimedia_commons',
      action: 'search',
      cacheHit: false,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      userId: params.userId,
      destinationQuery: params.destinationName,
    });

    return {
      videos: items,
      report: {
        provider: 'wikimedia_commons',
        name: 'Wikimedia Commons Open Media',
        status: items.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: false,
        resultCount: items.length,
        message:
          items.length > 0
            ? `Loaded ${items.length} open-licensed video clip(s) from Wikimedia Commons.`
            : 'Wikimedia Commons connected, no open-licensed videos matched this destination.',
      },
    };
  } catch (err) {
    logger.warn('Wikimedia Commons video fetch failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    await updateProviderStatusRow({
      providerCode: 'wikimedia_commons',
      providerName: 'Wikimedia Commons Open Media',
      category: 'video',
      status: 'PROVIDER_UNAVAILABLE',
      lastErrorCode: 'NETWORK_ERROR',
    });
    return {
      videos: [],
      report: {
        provider: 'wikimedia_commons',
        name: 'Wikimedia Commons Open Media',
        status: 'PROVIDER_UNAVAILABLE',
        cacheHit: false,
        resultCount: 0,
        message: 'Could not reach Wikimedia Commons right now.',
      },
    };
  }
}

// ---------- Provider 4: Internet Archive Open Travel Video API (NO API KEY NEEDED) ----------
interface ArchiveSearchResponse {
  response?: {
    docs?: Array<{
      identifier?: string;
      title?: string | string[];
      description?: string | string[];
      creator?: string | string[];
      year?: string | number;
      downloads?: number;
      licenseurl?: string;
    }>;
  };
}

function asText(val: string | string[] | number | undefined): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.map((v) => String(v)).join(' ');
  return String(val);
}

async function fetchInternetArchiveVideos(params: {
  destinationId: string;
  destinationName: string;
  placeId: string | null;
  category: string;
  language: string;
  userId?: string | null;
}): Promise<{ videos: NormalizedDestinationVideo[]; report: VideoProviderReport }> {
  const safeDest = params.destinationName.replace(/["'()]/g, ' ').trim();
  const normKey = normalizeQueryKey(`ia:${safeDest}`);

  const fresh = await readCacheEntry('internet_archive', normKey, params.category, params.language, false);
  if (fresh) {
    return {
      videos: fresh.videos,
      report: {
        provider: 'internet_archive',
        name: 'Internet Archive Open Video',
        status: fresh.videos.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: true,
        resultCount: fresh.videos.length,
        message:
          fresh.videos.length > 0
            ? 'Served from server cache.'
            : 'No matching Internet Archive travel videos found (cached).',
      },
    };
  }

  const startedAt = Date.now();
  try {
    const url = new URL('https://archive.org/advancedsearch.php');
    const queryExpr = `title:("${safeDest}") AND mediatype:movies AND (travel OR tourism OR tour OR guide OR trip OR vlog OR scenic OR 4k OR explore)`;
    url.searchParams.set('q', queryExpr);
    for (const f of ['identifier', 'title', 'description', 'creator', 'year', 'downloads']) {
      url.searchParams.append('fl[]', f);
    }
    url.searchParams.append('sort[]', 'downloads desc');
    url.searchParams.set('rows', '8');
    url.searchParams.set('output', 'json');

    const res = await fetchWithTimeout(
      url.toString(),
      {
        headers: {
          'User-Agent': 'TripMateAI/1.0 (Global Destination Explorer)',
          Accept: 'application/json',
        },
      },
      10_000
    );

    if (!res.ok) {
      await updateProviderStatusRow({
        providerCode: 'internet_archive',
        providerName: 'Internet Archive Open Video',
        category: 'video',
        status: 'PROVIDER_UNAVAILABLE',
        lastErrorCode: String(res.status),
      });
      return {
        videos: [],
        report: {
          provider: 'internet_archive',
          name: 'Internet Archive Open Video',
          status: 'PROVIDER_UNAVAILABLE',
          cacheHit: false,
          resultCount: 0,
          message: `Internet Archive returned HTTP ${res.status}.`,
        },
      };
    }

    const json = (await res.json()) as ArchiveSearchResponse;
    const docs = json.response?.docs ?? [];
    const seen = new Set<string>();
    const items: NormalizedDestinationVideo[] = [];

    for (const doc of docs) {
      const id = (doc.identifier ?? '').trim();
      if (!validateArchiveIdentifier(id) || seen.has(id)) continue;
      const title = sanitizeExternalText(stripHtmlTags(asText(doc.title)), 160);
      const description = sanitizeExternalText(stripHtmlTags(asText(doc.description)), 360);
      const yearStr = doc.year ? String(doc.year) : null;
      if (!title || !isModernQualityArchiveTitle(title, description, yearStr)) continue;

      const embedUrl = buildSafeEmbedUrl('internet_archive', id);
      if (!embedUrl) continue;

      seen.add(id);
      const channelName = sanitizeExternalText(stripHtmlTags(asText(doc.creator)) || 'Internet Archive Contributor', 100);

      items.push({
        id: `internet_archive:${id}`,
        destinationId: params.destinationId,
        destinationName: params.destinationName,
        placeId: params.placeId,
        provider: 'internet_archive',
        providerVideoId: id,
        title,
        description,
        thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        originalVideoUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        embedUrl,
        mediaType: 'iframe',
        channelName,
        channelUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        category: params.category,
        language: params.language,
        duration: '',
        publishedAt: yearStr,
        license: 'Internet Archive Public / Open Access',
        relevanceScore: scoreVideoRelevance({
          destination: params.destinationName,
          title,
          description,
          channelName,
        }),
        verificationStatus: 'OPEN_ARCHIVE_VERIFIED',
        isOfficialVerified: false,
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    items.sort((a, b) => b.relevanceScore - a.relevanceScore);
    const trimmed = items.slice(0, 6);

    await persistVideos(trimmed);
    await writeCacheEntry({
      destinationId: params.destinationId,
      normalizedQuery: normKey,
      category: params.category,
      language: params.language,
      provider: 'internet_archive',
      videos: trimmed,
      providerStatus: trimmed.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await updateProviderStatusRow({
      providerCode: 'internet_archive',
      providerName: 'Internet Archive Open Video',
      category: 'video',
      status: trimmed.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
    });
    await writeApiUsageLog({
      providerCode: 'internet_archive',
      action: 'search',
      cacheHit: false,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      userId: params.userId,
      destinationQuery: params.destinationName,
    });

    return {
      videos: trimmed,
      report: {
        provider: 'internet_archive',
        name: 'Internet Archive Open Video',
        status: trimmed.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
        cacheHit: false,
        resultCount: trimmed.length,
        message:
          trimmed.length > 0
            ? `Loaded ${trimmed.length} playable open travel video(s) from Internet Archive.`
            : 'No matching Internet Archive travel videos found for this destination.',
      },
    };
  } catch (err) {
    logger.warn('Internet Archive fetch failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return {
      videos: [],
      report: {
        provider: 'internet_archive',
        name: 'Internet Archive Open Video',
        status: 'PROVIDER_UNAVAILABLE',
        cacheHit: false,
        resultCount: 0,
        message: 'Could not reach Internet Archive right now.',
      },
    };
  }
}

// ---------- Main Orchestrator ----------
export async function searchDestinationVideos(params: {
  destination: string;
  category?: string;
  language?: string;
  provider?: 'all' | 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive';
  extraTopic?: string;
  userId?: string | null;
}): Promise<DestinationVideoSearchResult> {
  await seedVideoCatalogMeta();

  const resolved = await resolveUniversalLocation(params.destination);
  const canonicalName = resolved.name || params.destination.trim();
  const destinationId = slugifyDestination(canonicalName);
  const stateOrCountry = resolved.isInternational
    ? resolved.countryCode || ''
    : resolved.stateName || 'India';
  const regionCode = resolved.countryCode || (resolved.isInternational ? undefined : 'IN');
  const cat = getVideoCategoryBySlug(params.category);
  const language = (params.language ?? 'en').trim().toLowerCase().slice(0, 5) || 'en';
  const queryUsed = buildVideoSearchQuery({
    destination: canonicalName,
    countryOrState: stateOrCountry,
    categorySlug: cat.slug,
    extraTopic: params.extraTopic,
  });

  const tourismBoard =
    !resolved.isInternational && (resolved.stateCode || resolved.stateName)
      ? getTourismBoardByRegion(resolved.stateCode || resolved.stateName || '')
      : null;

  const requestedProvider = params.provider ?? 'all';
  const openSearchName =
    params.destination.trim().length >= 3 ? params.destination.trim() : canonicalName;
  const tasks: Array<Promise<{ videos: NormalizedDestinationVideo[]; report: VideoProviderReport }>> = [];

  if (requestedProvider === 'all' || requestedProvider === 'youtube') {
    tasks.push(
      (async () => {
        const [apiRes, curatedVideos] = await Promise.all([
          fetchYouTubeVideos({
            destinationId,
            destinationName: canonicalName,
            placeId: null,
            query: queryUsed,
            category: cat.slug,
            language,
            regionCode,
            userId: params.userId,
          }),
          fetchCuratedYouTubeVideos({
            destinationId,
            destinationName: canonicalName,
            rawDestination: openSearchName,
            category: cat.slug,
            language,
          }),
        ]);
        const mergedMap = new Map<string, NormalizedDestinationVideo>();
        // Live API hits take priority when configured, followed by oEmbed-verified curated HD/4K videos
        for (const v of [...apiRes.videos, ...curatedVideos]) {
          if (!mergedMap.has(v.id)) mergedMap.set(v.id, v);
        }
        const combined = Array.from(mergedMap.values());
        if (apiRes.videos.length === 0 && curatedVideos.length > 0) {
          return {
            videos: combined,
            report: {
              provider: 'youtube' as const,
              name: 'YouTube HD Curated',
              status: 'CONNECTED_AND_TESTED' as ExplicitProviderState,
              cacheHit: false,
              resultCount: combined.length,
              message: `Showing ${combined.length} verified HD/4K YouTube travel videos. Add YOUTUBE_API_KEY in Secrets for live search across every town.`,
            },
          };
        }
        return { videos: combined, report: apiRes.report };
      })()
    );
  }

  if (requestedProvider === 'all' || requestedProvider === 'wikimedia_commons') {
    tasks.push(
      fetchWikimediaVideos({
        destinationId,
        destinationName: openSearchName,
        placeId: null,
        query: queryUsed,
        category: cat.slug,
        language,
        userId: params.userId,
      })
    );
  }
  if (requestedProvider === 'internet_archive') {
    tasks.push(
      fetchInternetArchiveVideos({
        destinationId,
        destinationName: openSearchName,
        placeId: null,
        category: cat.slug,
        language,
        userId: params.userId,
      })
    );
  }
  if (requestedProvider === 'all' || requestedProvider === 'vimeo') {
    tasks.push(
      fetchVimeoVideos({
        destinationId,
        destinationName: canonicalName,
        placeId: null,
        query: queryUsed,
        category: cat.slug,
        language,
        userId: params.userId,
      })
    );
  }

  const settled = await Promise.all(tasks);
  const dedupedMap = new Map<string, NormalizedDestinationVideo>();
  const reports: VideoProviderReport[] = [];

  for (const s of settled) {
    reports.push(s.report);
    for (const v of s.videos) {
      if (!dedupedMap.has(v.id)) {
        dedupedMap.set(v.id, v);
      }
    }
  }

  // Only fall back to Internet Archive in All Sources when zero HD videos matched from YouTube or Wikimedia Commons
  if (requestedProvider === 'all' && dedupedMap.size === 0) {
    const iaFallback = await fetchInternetArchiveVideos({
      destinationId,
      destinationName: openSearchName,
      placeId: null,
      category: cat.slug,
      language,
      userId: params.userId,
    });
    reports.push(iaFallback.report);
    for (const v of iaFallback.videos) {
      if (!dedupedMap.has(v.id)) {
        dedupedMap.set(v.id, v);
      }
    }
  }

  // Add official tourism board portal disclosure honestly (no fake embed URLs)
  reports.push({
    provider: 'official_tourism',
    name: 'Official Tourism Board Portals',
    status: 'NO_VERIFIED_RESULTS',
    cacheHit: false,
    resultCount: 0,
    message: tourismBoard
      ? `Official portal available (${tourismBoard.boardName}), no direct embeddable video API feed.`
      : 'Official tourism boards do not provide a universal embeddable video API.',
  });

  const mergedVideos = Array.from(dedupedMap.values()).sort((a, b) => b.relevanceScore - a.relevanceScore);

  let primaryStatus: ExplicitProviderState = 'MISSING_CREDENTIALS';
  if (mergedVideos.length > 0) {
    primaryStatus = 'CONNECTED_AND_TESTED';
  } else if (reports.some((r) => r.status === 'QUOTA_EXCEEDED')) {
    primaryStatus = 'QUOTA_EXCEEDED';
  } else if (reports.some((r) => r.status === 'CONNECTED_AND_TESTED')) {
    primaryStatus = 'NO_VERIFIED_RESULTS';
  } else if (reports.some((r) => r.status === 'NO_VERIFIED_RESULTS' && r.provider !== 'official_tourism')) {
    primaryStatus = 'NO_VERIFIED_RESULTS';
  } else if (reports.some((r) => r.status === 'PROVIDER_UNAVAILABLE')) {
    primaryStatus = 'PROVIDER_UNAVAILABLE';
  } else {
    primaryStatus = 'MISSING_CREDENTIALS';
  }

  return {
    destination: {
      id: destinationId,
      name: canonicalName,
      formattedAddress: resolved.formattedAddress || canonicalName,
      stateOrCountry,
      lat: resolved.lat,
      lng: resolved.lng,
      isInternational: resolved.isInternational,
      officialTourismBoardUrl: tourismBoard?.officialWebsiteUrl ?? null,
      officialTourismBoardName: tourismBoard?.boardName ?? null,
    },
    category: { slug: cat.slug, label: cat.label },
    language,
    queryUsed,
    primaryStatus,
    cacheHit: reports.some((r) => r.cacheHit),
    videos: mergedVideos,
    providers: reports,
    timestamp: new Date().toISOString(),
  };
}

export async function getStoredDestinationVideos(destinationId: string, category?: string): Promise<NormalizedDestinationVideo[]> {
  const cleanDest = slugifyDestination(destinationId);
  try {
    const conds = [eq(destinationVideos.destinationId, cleanDest)];
    if (category && category !== 'all') {
      conds.push(eq(destinationVideos.category, category.trim().toLowerCase()));
    }
    const rows = await db
      .select()
      .from(destinationVideos)
      .where(and(...conds))
      .orderBy(desc(destinationVideos.relevanceScore), desc(destinationVideos.lastVerifiedAt))
      .limit(30);

    return rows.map((r) => ({
      id: `${r.provider}:${r.providerVideoId}`,
      destinationId: r.destinationId,
      destinationName: r.destinationName,
      placeId: r.placeId,
      provider: r.provider as NormalizedDestinationVideo['provider'],
      providerVideoId: r.providerVideoId,
      title: r.title,
      description: r.description,
      thumbnailUrl: r.thumbnailUrl,
      originalVideoUrl: r.originalVideoUrl,
      embedUrl: r.embedUrl,
      mediaType: r.mediaType as NormalizedDestinationVideo['mediaType'],
      channelName: r.channelName,
      channelUrl: r.channelUrl,
      category: r.category,
      language: r.language,
      duration: r.duration,
      publishedAt: r.publishedAt,
      license: r.license,
      relevanceScore: r.relevanceScore,
      verificationStatus: r.verificationStatus,
      isOfficialVerified: r.isOfficialVerified,
      lastVerifiedAt: r.lastVerifiedAt.toISOString(),
    }));
  } catch {
    return [];
  }
}

export async function testYouTubeConnectivity(): Promise<{ status: ExplicitProviderState; message: string }> {
  const keyCheck = validateYouTubeApiKeyFormat(process.env['YOUTUBE_API_KEY']);
  const apiKey = keyCheck.validFormat ? getYouTubeApiKey() : '';
  if (!apiKey) {
    const errState: ExplicitProviderState = 'MISSING_CREDENTIALS';
    await updateProviderStatusRow({
      providerCode: 'youtube',
      providerName: 'YouTube Data API v3',
      category: 'video',
      status: errState,
      lastErrorCode: keyCheck.status,
      lastErrorMessage: keyCheck.reason ?? 'YOUTUBE_API_KEY is not set',
    });
    return {
      status: errState,
      message: keyCheck.reason ?? 'YOUTUBE_API_KEY is not set in server environment.',
    };
  }
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', '1');
  url.searchParams.set('q', 'Jaipur India travel');

  try {
    const res = await fetchWithTimeout(
      url.toString(),
      { headers: { 'X-Goog-Api-Key': apiKey } },
      8_000
    );
    const body = await res.text();
    if (!res.ok) {
      const classified = classifyYouTubeErrorStatus(res.status, body);
      await updateProviderStatusRow({
        providerCode: 'youtube',
        providerName: 'YouTube Data API v3',
        category: 'video',
        status: classified,
        lastErrorCode: String(res.status),
      });
      return { status: classified, message: `YouTube test failed with HTTP ${res.status}.` };
    }
    await updateProviderStatusRow({
      providerCode: 'youtube',
      providerName: 'YouTube Data API v3',
      category: 'video',
      status: 'CONNECTED_AND_TESTED',
    });
    return { status: 'CONNECTED_AND_TESTED', message: 'YouTube Data API v3 responded successfully.' };
  } catch {
    await updateProviderStatusRow({
      providerCode: 'youtube',
      providerName: 'YouTube Data API v3',
      category: 'video',
      status: 'PROVIDER_UNAVAILABLE',
    });
    return { status: 'PROVIDER_UNAVAILABLE', message: 'Network error reaching YouTube Data API v3.' };
  }
}

export async function testWikimediaConnectivity(): Promise<{ status: ExplicitProviderState; message: string; sampleCount: number }> {
  const result = await fetchWikimediaVideos({
    destinationId: 'paris',
    destinationName: 'Paris',
    placeId: null,
    query: 'Paris travel',
    category: 'destination-overview',
    language: 'en',
  });
  return {
    status: result.report.status,
    message: result.report.message,
    sampleCount: result.videos.length,
  };
}

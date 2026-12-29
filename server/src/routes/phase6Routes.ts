import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  apiProviderStatus,
  apiUsageLogs,
  destinationRoutes,
  nearbyAttractions,
  videoCategories,
  videoSources,
} from '../../../src/db/schema.ts';
import { optionalAuth, requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';
import {
  VIDEO_CATEGORIES,
  VIDEO_LANGUAGES,
  VIDEO_SOURCES_SEED,
} from '../../../src/data/videoCategories.ts';
import {
  checkVideoRateLimit,
  getStoredDestinationVideos,
  searchDestinationVideos,
  seedVideoCatalogMeta,
  testWikimediaConnectivity,
  testYouTubeConnectivity,
} from '../services/videoService.ts';
import { getVideoCredentialsHealth } from '../config/env.ts';
import {
  buildSafeMapsEmbedUrl,
  computeRoutesServer,
  getMapsProviderExplicitStatus,
  isServerMapsConfigured,
  searchPlacesNearbyServer,
} from '../services/mapsService.ts';

export const phase6Router = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthRequest, res).catch(next);
  };

const videoSearchQuerySchema = z.object({
  destination: z.string().trim().min(1).max(160),
  category: z.string().trim().max(80).optional(),
  language: z.string().trim().max(10).optional(),
  provider: z.enum(['all', 'youtube', 'vimeo', 'wikimedia_commons', 'internet_archive']).optional(),
  topic: z.string().trim().max(80).optional(),
});

const routePostSchema = z.object({
  origin: z.object({
    address: z.string().trim().max(180).optional(),
    placeId: z.string().trim().max(160).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
  }),
  destination: z.object({
    address: z.string().trim().max(180).optional(),
    placeId: z.string().trim().max(160).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
  }),
  intermediates: z
    .array(
      z.object({
        address: z.string().trim().max(180).optional(),
        placeId: z.string().trim().max(160).optional(),
        latitude: z.number().finite().min(-90).max(90).optional(),
        longitude: z.number().finite().min(-180).max(180).optional(),
      })
    )
    .max(10)
    .optional(),
  travelMode: z.enum(['DRIVE', 'WALK', 'BICYCLE', 'TWO_WHEELER', 'TRANSIT']).default('DRIVE'),
  refreshTraffic: z.boolean().optional(),
});

// ---------- Video Explorer Endpoints ----------
phase6Router.get(
  '/videos/categories',
  asyncHandler(async (_req, res) => {
    await seedVideoCatalogMeta();
    try {
      const rows = await db
        .select()
        .from(videoCategories)
        .orderBy(videoCategories.sortOrder);
      if (rows.length > 0) {
        res.json({ categories: rows, languages: VIDEO_LANGUAGES });
        return;
      }
    } catch {
      // Fall through to shared canonical array
    }
    res.json({ categories: VIDEO_CATEGORIES, languages: VIDEO_LANGUAGES });
  })
);

phase6Router.get(
  '/videos/sources',
  asyncHandler(async (_req, res) => {
    await seedVideoCatalogMeta();
    try {
      const rows = await db.select().from(videoSources);
      if (rows.length > 0) {
        res.json({ sources: rows });
        return;
      }
    } catch {
      // Fall through to shared seed list
    }
    res.json({ sources: VIDEO_SOURCES_SEED });
  })
);

phase6Router.get(
  '/videos/search',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const rateKey = req.dbUser?.id || req.ip || 'anon';
    if (!checkVideoRateLimit(`vid:${rateKey}`)) {
      res.status(429).json({
        error: 'Video search rate limit reached. Please wait a moment and try again.',
        status: 'QUOTA_EXCEEDED',
      });
      return;
    }

    const parsed = videoSearchQuerySchema.safeParse({
      destination: req.query['destination'],
      category: req.query['category'],
      language: req.query['language'],
      provider: req.query['provider'],
      topic: req.query['topic'],
    });
    if (!parsed.success) {
      res.status(400).json({
        error: 'Provide a valid destination query.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const result = await searchDestinationVideos({
      destination: parsed.data.destination,
      category: parsed.data.category,
      language: parsed.data.language,
      provider: parsed.data.provider ?? 'all',
      extraTopic: parsed.data.topic,
      userId: req.dbUser?.id ?? null,
    });
    res.json(result);
  })
);

phase6Router.get(
  '/videos/destination/:destinationId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const destId = String(req.params['destinationId'] ?? '').trim().slice(0, 120);
    if (!destId) {
      res.status(400).json({ error: 'destinationId is required.' });
      return;
    }
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : undefined;
    const stored = await getStoredDestinationVideos(destId, category);
    if (stored.length > 0) {
      res.json({
        destinationId: destId,
        source: 'postgres_cache',
        count: stored.length,
        videos: stored,
      });
      return;
    }
    // If not cached yet, run live search pipeline honestly
    const live = await searchDestinationVideos({
      destination: destId.replace(/-/g, ' '),
      category,
      language: typeof req.query['language'] === 'string' ? req.query['language'] : 'en',
      userId: req.dbUser?.id ?? null,
    });
    res.json({
      destinationId: destId,
      source: live.primaryStatus,
      count: live.videos.length,
      videos: live.videos,
      providers: live.providers,
      destination: live.destination,
    });
  })
);

// ---------- Maps & Routes Phase 6 Endpoints ----------
phase6Router.get(
  '/maps/providers/status',
  asyncHandler(async (_req, res) => {
    await seedVideoCatalogMeta();
    const liveStatus = getMapsProviderExplicitStatus();
    let stored: Array<{ providerCode: string; status: string; lastCheckedAt: Date | null; cacheTtlHours: number }> = [];
    try {
      stored = await db
        .select({
          providerCode: apiProviderStatus.providerCode,
          status: apiProviderStatus.status,
          lastCheckedAt: apiProviderStatus.lastCheckedAt,
          cacheTtlHours: apiProviderStatus.cacheTtlHours,
        })
        .from(apiProviderStatus)
        .where(eq(apiProviderStatus.category, 'maps'));
    } catch {
      // Non-blocking
    }
    res.json({
      ...liveStatus,
      stored,
      timestamp: new Date().toISOString(),
    });
  })
);

phase6Router.get(
  '/maps/embed-url',
  asyncHandler(async (req, res) => {
    const query = typeof req.query['query'] === 'string' ? req.query['query'] : undefined;
    const placeId = typeof req.query['placeId'] === 'string' ? req.query['placeId'] : undefined;
    const mapType = req.query['mapType'] === 'satellite' ? 'satellite' : 'roadmap';
    const built = buildSafeMapsEmbedUrl({ query, placeId, mapType });
    res.status(built.ok ? 200 : built.status === 'MISSING_CREDENTIALS' ? 503 : 400).json(built);
  })
);

phase6Router.get(
  '/maps/nearby',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const lat = Number(req.query['lat']);
    const lng = Number(req.query['lng']);
    const radius = Number(req.query['radius'] ?? 8000);
    const type = typeof req.query['type'] === 'string' ? req.query['type'].trim() : 'tourist_attraction';
    const destSlug = typeof req.query['destinationSlug'] === 'string' ? req.query['destinationSlug'].trim().toLowerCase().slice(0, 80) : '';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
      return;
    }

    const allowedTypes = new Set([
      'tourist_attraction',
      'hotel',
      'restaurant',
      'airport',
      'train_station',
      'bus_station',
      'ferry_terminal',
      'park',
      'museum',
    ]);
    const safeType = allowedTypes.has(type) ? type : 'tourist_attraction';

    if (!isServerMapsConfigured()) {
      // Check cached nearby attractions only; never fabricate places.
      if (destSlug) {
        const cached = await db
          .select()
          .from(nearbyAttractions)
          .where(and(eq(nearbyAttractions.destinationSlug, destSlug), eq(nearbyAttractions.category, safeType)))
          .limit(15);
        if (cached.length > 0) {
          res.json({
            status: 'CONNECTED_AND_TESTED',
            cacheHit: true,
            places: cached,
            message: 'Loaded cached nearby attractions.',
          });
          return;
        }
      }
      res.status(503).json({
        status: 'MISSING_CREDENTIALS',
        cacheHit: false,
        places: [],
        message: 'GOOGLE_MAPS_SERVER_KEY is not configured. Add it in Secrets to load live nearby places from Google Places API (New).',
      });
      return;
    }

    const liveRes = await searchPlacesNearbyServer({
      latitude: lat,
      longitude: lng,
      radiusMeters: Number.isFinite(radius) ? radius : 8000,
      includedTypes: [safeType],
      maxResultCount: 12,
    });

    if (!liveRes.ok) {
      res.status(liveRes.status).json({
        status: liveRes.code === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED' : 'PROVIDER_UNAVAILABLE',
        places: [],
        message: liveRes.message,
      });
      return;
    }

    const rawPlaces = ((liveRes.data as { places?: Array<Record<string, unknown>> })?.places ?? []) as Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      rating?: number;
      userRatingCount?: number;
      googleMapsUri?: string;
    }>;

    const normalized = rawPlaces
      .filter((p) => p.id && typeof p.location?.latitude === 'number' && typeof p.location?.longitude === 'number')
      .map((p) => ({
        googlePlaceId: p.id!,
        name: p.displayName?.text ?? 'Point of Interest',
        category: safeType,
        lat: p.location!.latitude!,
        lng: p.location!.longitude!,
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
        address: p.formattedAddress ?? '',
        googleMapsUri: p.googleMapsUri ?? '',
      }));

    if (destSlug && normalized.length > 0) {
      for (const np of normalized) {
        try {
          await db
            .insert(nearbyAttractions)
            .values({
              destinationSlug: destSlug,
              ...np,
              source: 'google_places_new',
            })
            .onConflictDoUpdate({
              target: [nearbyAttractions.destinationSlug, nearbyAttractions.googlePlaceId],
              set: {
                name: np.name,
                rating: np.rating,
                userRatingCount: np.userRatingCount,
                address: np.address,
                cachedAt: new Date(),
              },
            });
        } catch {
          // Non-blocking cache write
        }
      }
    }

    res.json({
      status: normalized.length > 0 ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
      cacheHit: false,
      places: normalized,
    });
  })
);

phase6Router.post(
  '/maps/routes',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = routePostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid route parameters.', details: parsed.error.flatten() });
      return;
    }

    const originLabel = parsed.data.origin.address || parsed.data.origin.placeId || `${parsed.data.origin.latitude},${parsed.data.origin.longitude}`;
    const destLabel = parsed.data.destination.address || parsed.data.destination.placeId || `${parsed.data.destination.latitude},${parsed.data.destination.longitude}`;
    const routeKey = `${parsed.data.travelMode}:${originLabel.toLowerCase()}:${destLabel.toLowerCase()}:${(parsed.data.intermediates ?? []).length}`.slice(0, 220);

    const isTrafficAware =
      parsed.data.travelMode === 'DRIVE' || parsed.data.travelMode === 'TWO_WHEELER';

    if (!parsed.data.refreshTraffic) {
      try {
        const [cached] = await db
          .select()
          .from(destinationRoutes)
          .where(and(eq(destinationRoutes.routeKey, routeKey), gt(destinationRoutes.expiresAt, new Date())))
          .limit(1);
        if (cached) {
          res.json({
            status: 'CONNECTED_AND_TESTED',
            cacheHit: true,
            route: cached.payloadJson,
          });
          return;
        }
      } catch {
        // Fall through
      }
    }

    if (!isServerMapsConfigured()) {
      res.status(503).json({
        status: 'MISSING_CREDENTIALS',
        cacheHit: false,
        message: 'GOOGLE_MAPS_SERVER_KEY is not configured. Routes API requires a server key in Secrets.',
      });
      return;
    }

    const result = await computeRoutesServer({
      origin: parsed.data.origin,
      destination: parsed.data.destination,
      intermediates: parsed.data.intermediates,
      travelMode: parsed.data.travelMode,
    });

    if (!result.ok) {
      res.status(result.status).json({
        status: result.code === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED' : 'PROVIDER_UNAVAILABLE',
        message: result.message,
      });
      return;
    }

    const firstRoute = ((result.data as { routes?: Array<Record<string, unknown>> })?.routes ?? [])[0];
    const distMeters = typeof firstRoute?.['distanceMeters'] === 'number' ? firstRoute['distanceMeters'] : null;
    const durStr = typeof firstRoute?.['duration'] === 'string' ? firstRoute['duration'] : '';
    const durSec = durStr.endsWith('s') ? Math.round(Number(durStr.slice(0, -1))) : null;
    const polyObj = firstRoute?.['polyline'] as { encodedPolyline?: string } | undefined;

    const ttlMs = isTrafficAware ? 2 * 60 * 1000 : 6 * 3600 * 1000;
    try {
      await db
        .insert(destinationRoutes)
        .values({
          routeKey,
          originLabel: originLabel.slice(0, 180),
          destinationLabel: destLabel.slice(0, 180),
          travelMode: parsed.data.travelMode,
          distanceMeters: distMeters,
          durationSeconds: Number.isFinite(durSec) ? durSec : null,
          encodedPolyline: polyObj?.encodedPolyline ?? null,
          warningsJson: Array.isArray(firstRoute?.['warnings']) ? (firstRoute['warnings'] as string[]) : [],
          payloadJson: (result.data ?? {}) as Record<string, unknown>,
          provider: 'google_routes_api',
          expiresAt: new Date(Date.now() + ttlMs),
        })
        .onConflictDoUpdate({
          target: destinationRoutes.routeKey,
          set: {
            payloadJson: (result.data ?? {}) as Record<string, unknown>,
            cachedAt: new Date(),
            expiresAt: new Date(Date.now() + ttlMs),
          },
        });
    } catch {
      // Non-blocking cache write
    }

    res.json({
      status: firstRoute ? 'CONNECTED_AND_TESTED' : 'NO_VERIFIED_RESULTS',
      cacheHit: false,
      route: result.data,
    });
  })
);

// ---------- Admin Video & Maps Provider Settings ----------
phase6Router.get(
  '/admin/media-providers',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    await seedVideoCatalogMeta();
    const providers = await db.select().from(apiProviderStatus).orderBy(apiProviderStatus.category, apiProviderStatus.providerCode);
    const recentLogs = await db
      .select({
        id: apiUsageLogs.id,
        providerCode: apiUsageLogs.providerCode,
        action: apiUsageLogs.action,
        cacheHit: apiUsageLogs.cacheHit,
        statusCode: apiUsageLogs.statusCode,
        latencyMs: apiUsageLogs.latencyMs,
        destinationQuery: apiUsageLogs.destinationQuery,
        errorCode: apiUsageLogs.errorCode,
        createdAt: apiUsageLogs.createdAt,
      })
      .from(apiUsageLogs)
      .orderBy(desc(apiUsageLogs.createdAt))
      .limit(40);

    const summaryRows = await db
      .select({
        providerCode: apiUsageLogs.providerCode,
        totalCalls: sql<number>`count(*)::int`,
        cacheHits: sql<number>`sum(case when ${apiUsageLogs.cacheHit} then 1 else 0 end)::int`,
        errors: sql<number>`sum(case when ${apiUsageLogs.errorCode} is not null then 1 else 0 end)::int`,
      })
      .from(apiUsageLogs)
      .groupBy(apiUsageLogs.providerCode);

    res.json({
      providers,
      usageSummary: summaryRows,
      recentLogs,
      mapsLiveCheck: getMapsProviderExplicitStatus(),
    });
  })
);

phase6Router.patch(
  '/admin/media-providers/:providerCode/settings',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (req, res) => {
    const providerCode = String(req.params['providerCode'] ?? '').trim();
    const parsed = z.object({ cacheTtlHours: z.number().int().min(1).max(720) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'cacheTtlHours must be an integer between 1 and 720.' });
      return;
    }
    const [updated] = await db
      .update(apiProviderStatus)
      .set({ cacheTtlHours: parsed.data.cacheTtlHours, updatedAt: new Date() })
      .where(eq(apiProviderStatus.providerCode, providerCode))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    res.json({ provider: updated });
  })
);

phase6Router.post(
  '/admin/media-providers/youtube/test',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    const result = await testYouTubeConnectivity();
    res.json(result);
  })
);

phase6Router.get(
  '/admin/media-providers/status',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    res.json({
      credentials: getVideoCredentialsHealth(),
      setupNote:
        'Configure YOUTUBE_API_KEY (and optional VIMEO_ACCESS_TOKEN) in server-side Secrets only. Never expose API keys to the browser bundle.',
    });
  })
);

phase6Router.post(
  '/admin/media-providers/wikimedia/test',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    const result = await testWikimediaConnectivity();
    res.json(result);
  })
);

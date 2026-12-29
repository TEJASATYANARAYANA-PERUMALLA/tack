import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  mapRecentSearches,
  savedMapPlaces,
  trips,
  userMapPreferences,
} from '../../../src/db/schema.ts';
import { resolveTripStopsToGlobePlaces } from '../../../src/utils/globeCatalog.ts';
import {
  buildItineraryRouteGeoJson,
  isValidCoord,
  type GlobePlaceCategory,
} from '../../../src/utils/globeExplorer.ts';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { uuidParamSchema } from '../schemas/validation.ts';
import {
  buildHonestStraightLineFallback,
  createGeocodingProvider,
  createPlacesProvider,
  createRoutingProvider,
  getPublicMapConfig,
  recordMapUsageEvent,
} from '../services/mapProviders.ts';
import {
  ensureRagKnowledgeSeeded,
  isAllowedPlaceCategory,
  runMapAssistant,
} from '../services/mapRagService.ts';

export const globe3dRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const mapSearchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many map search requests. Please wait a moment.' },
});

const mapRouteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many routing requests. Please wait a moment.' },
});

const mapAssistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Assistant rate limit reached. Please try again shortly.' },
});

const DEFAULT_PREFERENCES = {
  viewMode: 'globe' as const,
  dimensionMode: '3d' as const,
  styleId: 'liberty' as const,
  terrainEnabled: false,
  buildingsEnabled: true,
  roadsEnabled: true,
  landmarksEnabled: true,
  markersEnabled: true,
  labelDensity: 'standard' as const,
  followSelected: true,
  layers: {
    itinerary: true,
    savedPlaces: true,
    hotels: false,
    restaurants: false,
    temples: true,
    attractions: true,
    airports: false,
    railways: false,
    routes: true,
    intermediateStops: true,
  },
  accessibility: {
    reducedMotion: false,
    highContrast: false,
    largerControls: false,
    keyboardShortcuts: true,
  },
};

const preferencesUpdateSchema = z.object({
  viewMode: z.enum(['globe', 'city']).optional(),
  dimensionMode: z.enum(['3d', '2d']).optional(),
  styleId: z.enum(['liberty', 'dark', 'positron', 'bright']).optional(),
  terrainEnabled: z.boolean().optional(),
  buildingsEnabled: z.boolean().optional(),
  roadsEnabled: z.boolean().optional(),
  landmarksEnabled: z.boolean().optional(),
  markersEnabled: z.boolean().optional(),
  labelDensity: z.enum(['standard', 'reduced']).optional(),
  followSelected: z.boolean().optional(),
  layers: z
    .object({
      itinerary: z.boolean(),
      savedPlaces: z.boolean(),
      hotels: z.boolean(),
      restaurants: z.boolean(),
      temples: z.boolean(),
      attractions: z.boolean(),
      airports: z.boolean(),
      railways: z.boolean(),
      routes: z.boolean(),
      intermediateStops: z.boolean(),
    })
    .partial()
    .optional(),
  accessibility: z
    .object({
      reducedMotion: z.boolean(),
      highContrast: z.boolean(),
      largerControls: z.boolean(),
      keyboardShortcuts: z.boolean(),
    })
    .partial()
    .optional(),
});

const saveMapPlaceSchema = z.object({
  placeKey: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(180),
  subtitle: z.string().trim().max(240).optional(),
  city: z.string().trim().max(120).optional(),
  region: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  category: z.string().trim().max(40).default('destination'),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  notes: z.string().trim().max(500).optional(),
  sourceName: z.string().trim().max(140).optional(),
  sourceUrl: z.string().trim().max(320).optional(),
  detailRoute: z.string().trim().max(200).optional(),
});

const recentSearchSchema = z.object({
  queryText: z.string().trim().min(2).max(140),
  selectedPlaceKey: z.string().trim().max(160).optional(),
  selectedName: z.string().trim().max(160).optional(),
  country: z.string().trim().max(100).optional(),
});

const routeQuerySchema = z.object({
  originLat: z.coerce.number().finite().min(-90).max(90),
  originLng: z.coerce.number().finite().min(-180).max(180),
  destLat: z.coerce.number().finite().min(-90).max(90),
  destLng: z.coerce.number().finite().min(-180).max(180),
  originName: z.string().trim().max(120).optional(),
  destName: z.string().trim().max(120).optional(),
  mode: z.enum(['driving', 'walking', 'cycling']).default('driving'),
});

const assistantSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  activeCenter: z
    .object({
      lat: z.number().finite().min(-90).max(90),
      lng: z.number().finite().min(-180).max(180),
      name: z.string().trim().max(120).optional(),
    })
    .nullable()
    .optional(),
});

function sanitizeHttpUrl(raw?: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function sanitizeInternalRoute(raw?: string): string {
  if (!raw) return '';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '';
}

// ---------------------------------------------------------------------------
// 1. Public Configuration & Capabilities (zero secrets exposed)
// ---------------------------------------------------------------------------
globe3dRouter.get('/maps/config', (_req, res) => {
  res.json(getPublicMapConfig());
});

// ---------------------------------------------------------------------------
// 2. Unified Destination Search & Geocoding (Local Catalog + Open-Meteo Free)
// ---------------------------------------------------------------------------
globe3dRouter.get(
  '/maps/destination-search',
  mapSearchLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 120) : '';
    const limit = Math.min(20, Math.max(1, Number(req.query['limit'] ?? 10) || 10));
    const categoryRaw = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const category = isAllowedPlaceCategory(categoryRaw) ? categoryRaw : undefined;

    const placesProvider = createPlacesProvider();
    const localHits = placesProvider.search(q, limit, category);

    let remoteHits: Awaited<ReturnType<ReturnType<typeof createGeocodingProvider>['search']>> = {
      results: [],
      cacheHit: false,
    };

    if (q.length >= 2) {
      const geocoder = createGeocodingProvider();
      remoteHits = await geocoder.search(q, Math.min(8, limit));
    }

    const seen = new Set<string>();
    const combined: Array<Record<string, unknown>> = [];
    for (const p of localHits) {
      const key = `${p.name.toLowerCase()}|${p.lat.toFixed(2)}|${p.lng.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push({ ...p, providerCode: 'tripmate_local_catalog' });
    }
    for (const r of remoteHits.results) {
      const key = `${r.name.toLowerCase()}|${r.lat.toFixed(2)}|${r.lng.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push({ ...r });
    }

    recordMapUsageEvent({
      userId: req.dbUser?.id ?? null,
      providerCode: remoteHits.results.length > 0 ? 'open_meteo_geocode' : 'tripmate_local_catalog',
      action: 'destination_search',
      cacheHit: remoteHits.cacheHit,
      statusCode: 200,
      latencyMs: Date.now() - started,
      errorCode: remoteHits.error ? 'GEOCODE_FALLBACK' : null,
    });

    res.json({
      query: q,
      count: Math.min(limit, combined.length),
      results: combined.slice(0, limit),
      providersUsed:
        q.length >= 2
          ? ['tripmate_local_catalog', 'open_meteo_geocode']
          : ['tripmate_local_catalog'],
      cacheHit: remoteHits.cacheHit,
      warning: remoteHits.error ? 'Live Open-Meteo geocoding unavailable; showing verified local matches.' : null,
    });
  })
);

globe3dRouter.get(
  '/maps/geocode',
  mapSearchLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 140) : '';
    if (q.length < 2) {
      res.status(400).json({ error: 'Provide at least 2 characters in q.' });
      return;
    }
    const geocoder = createGeocodingProvider();
    const out = await geocoder.search(q, 6);
    recordMapUsageEvent({
      userId: req.dbUser?.id ?? null,
      providerCode: geocoder.code,
      action: 'geocode',
      cacheHit: out.cacheHit,
      statusCode: out.error ? 502 : 200,
      latencyMs: Date.now() - started,
      errorCode: out.error ? 'UPSTREAM_ERROR' : null,
    });
    if (out.error && out.results.length === 0) {
      res.status(502).json({ error: out.error, results: [] });
      return;
    }
    res.json({
      provider: geocoder.code,
      cacheHit: out.cacheHit,
      results: out.results,
    });
  })
);

// ---------------------------------------------------------------------------
// 3. Verified Places & POIs (Local Catalog)
// ---------------------------------------------------------------------------
globe3dRouter.get('/maps/places', (req, res) => {
  const categoryRaw = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
  const category = isAllowedPlaceCategory(categoryRaw) ? categoryRaw : undefined;
  const city = typeof req.query['city'] === 'string' ? req.query['city'].trim().slice(0, 100) : undefined;
  const limit = Math.min(80, Math.max(1, Number(req.query['limit'] ?? 30) || 30));

  const lat = req.query['lat'] !== undefined ? Number(req.query['lat']) : NaN;
  const lng = req.query['lng'] !== undefined ? Number(req.query['lng']) : NaN;
  const radiusKm = Math.min(250, Math.max(1, Number(req.query['radiusKm'] ?? 25) || 25));

  const placesProvider = createPlacesProvider();
  if (isValidCoord(lat, lng)) {
    const categoriesParam = typeof req.query['categories'] === 'string' ? req.query['categories'] : '';
    const categories: GlobePlaceCategory[] = categoriesParam
      .split(',')
      .map((s) => s.trim())
      .filter(isAllowedPlaceCategory);
    const nearby = placesProvider.nearby({
      lat,
      lng,
      radiusKm,
      limit,
      categories: category ? [category] : categories,
    });
    res.json({
      provider: placesProvider.code,
      mode: 'nearby',
      radiusKm,
      places: nearby.map((n) => ({ ...n.place, distanceKm: Math.round(n.distanceKm * 100) / 100 })),
    });
    return;
  }

  const places = placesProvider.list({ category, city, limit });
  res.json({
    provider: placesProvider.code,
    mode: 'list',
    places,
  });
});

// ---------------------------------------------------------------------------
// 4. Free Road Routing & Alternatives (Replaceable OSRM Provider)
// ---------------------------------------------------------------------------
async function handleRouteRequest(req: AuthRequest, res: Response, alternatives: boolean): Promise<void> {
  const started = Date.now();
  const parsed = routeQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid originLat, originLng, destLat, and destLng are required.' });
    return;
  }

  const routingProvider = createRoutingProvider();
  const result = await routingProvider.computeRoutes({
    waypoints: [
      { lat: parsed.data.originLat, lng: parsed.data.originLng, label: parsed.data.originName },
      { lat: parsed.data.destLat, lng: parsed.data.destLng, label: parsed.data.destName },
    ],
    mode: parsed.data.mode,
    alternatives,
  });

  recordMapUsageEvent({
    userId: req.dbUser?.id ?? null,
    providerCode: routingProvider.code,
    action: alternatives ? 'route_alternatives' : 'route',
    cacheHit: result.cacheHit,
    statusCode: result.ok ? 200 : 502,
    latencyMs: Date.now() - started,
    errorCode: result.errorCode ?? null,
  });

  if (!result.ok) {
    const straightFallback = buildHonestStraightLineFallback(
      [
        { lat: parsed.data.originLat, lng: parsed.data.originLng, label: parsed.data.originName },
        { lat: parsed.data.destLat, lng: parsed.data.destLng, label: parsed.data.destName },
      ],
      result.message ?? 'Road routing unavailable'
    );
    res.status(200).json({
      status: 'FALLBACK_STRAIGHT_LINE',
      provider: routingProvider.code,
      isPublicDemo: routingProvider.isPublicDemo,
      policyNote: routingProvider.policyNote,
      isRoadRouted: false,
      warning: result.message,
      routes: [straightFallback],
    });
    return;
  }

  res.json({
    status: 'OK',
    provider: routingProvider.code,
    providerName: routingProvider.name,
    isPublicDemo: routingProvider.isPublicDemo,
    policyNote: routingProvider.policyNote,
    cacheHit: result.cacheHit,
    isRoadRouted: true,
    routes: result.routes,
  });
}

globe3dRouter.get(
  '/maps/route',
  mapRouteLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    await handleRouteRequest(req, res, false);
  })
);

globe3dRouter.get(
  '/maps/route-alternatives',
  mapRouteLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    await handleRouteRequest(req, res, true);
  })
);

// ---------------------------------------------------------------------------
// 5. Building Coverage Metadata (honest about client-side vector extrusions)
// ---------------------------------------------------------------------------
globe3dRouter.get('/maps/buildings', (req, res) => {
  const lat = Number(req.query['lat']);
  const lng = Number(req.query['lng']);
  const hasCoords = isValidCoord(lat, lng);
  res.json({
    source: 'OpenFreeMap / OpenMapTiles / OpenStreetMap',
    delivery: 'client-side-vector-tiles',
    photorealisticCoverage: false,
    coordinates: hasCoords ? { lat, lng } : null,
    note:
      'Building footprints and height/levels tags are streamed directly inside OpenFreeMap vector tiles and rendered via MapLibre fill-extrusion layers. Footprints missing OSM height tags use an explicitly labeled fallback extrusion.',
  });
});

// ---------------------------------------------------------------------------
// 6. User Map Preferences (strict auth & user isolation)
// ---------------------------------------------------------------------------
function formatPreferencesRow(row: typeof userMapPreferences.$inferSelect) {
  return {
    viewMode: row.viewMode === 'city' ? 'city' : 'globe',
    dimensionMode: row.dimensionMode === '2d' ? '2d' : '3d',
    styleId: ['liberty', 'dark', 'positron', 'bright'].includes(row.styleId)
      ? row.styleId
      : 'liberty',
    terrainEnabled: row.terrainEnabled,
    buildingsEnabled: row.buildingsEnabled,
    roadsEnabled: row.roadsEnabled,
    landmarksEnabled: row.landmarksEnabled,
    markersEnabled: row.markersEnabled,
    labelDensity: row.labelDensity === 'reduced' ? 'reduced' : 'standard',
    followSelected: row.followSelected,
    layers: { ...DEFAULT_PREFERENCES.layers, ...(row.layersJson ?? {}) },
    accessibility: { ...DEFAULT_PREFERENCES.accessibility, ...(row.accessibilityJson ?? {}) },
    updatedAt: row.updatedAt.toISOString(),
  };
}

globe3dRouter.get(
  '/maps/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [row] = await db
      .select()
      .from(userMapPreferences)
      .where(eq(userMapPreferences.userId, req.dbUser!.id))
      .limit(1);

    res.json({
      preferences: row ? formatPreferencesRow(row) : DEFAULT_PREFERENCES,
      isDefault: !row,
    });
  })
);

globe3dRouter.put(
  '/maps/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = preferencesUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid map preferences payload.', details: parsed.error.flatten() });
      return;
    }

    const userId = req.dbUser!.id;
    const [existing] = await db
      .select()
      .from(userMapPreferences)
      .where(eq(userMapPreferences.userId, userId))
      .limit(1);

    const base = existing ? formatPreferencesRow(existing) : DEFAULT_PREFERENCES;
    const merged = {
      viewMode: parsed.data.viewMode ?? base.viewMode,
      dimensionMode: parsed.data.dimensionMode ?? base.dimensionMode,
      styleId: parsed.data.styleId ?? base.styleId,
      terrainEnabled: parsed.data.terrainEnabled ?? base.terrainEnabled,
      buildingsEnabled: parsed.data.buildingsEnabled ?? base.buildingsEnabled,
      roadsEnabled: parsed.data.roadsEnabled ?? base.roadsEnabled,
      landmarksEnabled: parsed.data.landmarksEnabled ?? base.landmarksEnabled,
      markersEnabled: parsed.data.markersEnabled ?? base.markersEnabled,
      labelDensity: parsed.data.labelDensity ?? base.labelDensity,
      followSelected: parsed.data.followSelected ?? base.followSelected,
      layersJson: { ...base.layers, ...(parsed.data.layers ?? {}) },
      accessibilityJson: { ...base.accessibility, ...(parsed.data.accessibility ?? {}) },
      updatedAt: new Date(),
    };

    const [saved] = await db
      .insert(userMapPreferences)
      .values({ userId, ...merged })
      .onConflictDoUpdate({
        target: userMapPreferences.userId,
        set: merged,
      })
      .returning();

    res.json({ preferences: formatPreferencesRow(saved) });
  })
);

// ---------------------------------------------------------------------------
// 7. User Saved Map Places (strict auth & IDOR protection)
// ---------------------------------------------------------------------------
globe3dRouter.get(
  '/maps/saved-places',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(savedMapPlaces)
      .where(eq(savedMapPlaces.userId, req.dbUser!.id))
      .orderBy(desc(savedMapPlaces.createdAt))
      .limit(200);
    res.json({ places: rows });
  })
);

globe3dRouter.post(
  '/maps/saved-places',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = saveMapPlaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid saved place payload.', details: parsed.error.flatten() });
      return;
    }

    const userId = req.dbUser!.id;
    const data = parsed.data;
    const [saved] = await db
      .insert(savedMapPlaces)
      .values({
        userId,
        placeKey: data.placeKey,
        name: data.name,
        subtitle: data.subtitle ?? '',
        city: data.city ?? '',
        region: data.region ?? '',
        country: data.country ?? '',
        category: isAllowedPlaceCategory(data.category) ? data.category : 'destination',
        lat: data.lat,
        lng: data.lng,
        notes: data.notes ?? '',
        sourceName: data.sourceName ?? 'TripMate Catalog',
        sourceUrl: sanitizeHttpUrl(data.sourceUrl),
        detailRoute: sanitizeInternalRoute(data.detailRoute),
      })
      .onConflictDoUpdate({
        target: [savedMapPlaces.userId, savedMapPlaces.placeKey],
        set: {
          name: data.name,
          subtitle: data.subtitle ?? '',
          notes: data.notes ?? '',
        },
      })
      .returning();

    res.status(201).json({ place: saved });
  })
);

globe3dRouter.delete(
  '/maps/saved-places/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidParamSchema.safeParse(req.params);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid saved place id.' });
      return;
    }
    const [deleted] = await db
      .delete(savedMapPlaces)
      .where(
        and(eq(savedMapPlaces.id, parsedId.data.id), eq(savedMapPlaces.userId, req.dbUser!.id))
      )
      .returning({ id: savedMapPlaces.id });
    if (!deleted) {
      res.status(404).json({ error: 'Saved place not found.' });
      return;
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

// ---------------------------------------------------------------------------
// 8. User Recent Searches (non-GPS destination history only)
// ---------------------------------------------------------------------------
globe3dRouter.get(
  '/maps/recent-searches',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({
        id: mapRecentSearches.id,
        queryText: mapRecentSearches.queryText,
        selectedPlaceKey: mapRecentSearches.selectedPlaceKey,
        selectedName: mapRecentSearches.selectedName,
        country: mapRecentSearches.country,
        createdAt: mapRecentSearches.createdAt,
      })
      .from(mapRecentSearches)
      .where(eq(mapRecentSearches.userId, req.dbUser!.id))
      .orderBy(desc(mapRecentSearches.createdAt))
      .limit(15);
    res.json({ searches: rows });
  })
);

globe3dRouter.post(
  '/maps/recent-searches',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = recentSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search history entry.' });
      return;
    }
    const [inserted] = await db
      .insert(mapRecentSearches)
      .values({
        userId: req.dbUser!.id,
        queryText: parsed.data.queryText,
        selectedPlaceKey: parsed.data.selectedPlaceKey ?? null,
        selectedName: parsed.data.selectedName ?? null,
        country: parsed.data.country ?? null,
      })
      .returning();
    res.status(201).json({ search: inserted });
  })
);

// ---------------------------------------------------------------------------
// 9. Authorized Trip Visualization & Multi-Stop Routing (strict userId check)
// ---------------------------------------------------------------------------
async function loadOwnedTrip(tripId: string, userId: string) {
  const [row] = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
    .limit(1);
  if (!row) return null;
  return {
    row,
    resolved: resolveTripStopsToGlobePlaces({
      id: row.id,
      title: row.title,
      origin: row.origin,
      destinationName: row.destinationName,
      itinerary: (row.itineraryJson ?? []) as [],
    }),
  };
}

globe3dRouter.get(
  '/maps/trips/:tripId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidParamSchema.safeParse({ id: req.params['tripId'] });
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid trip id.' });
      return;
    }
    const found = await loadOwnedTrip(parsedId.data.id, req.dbUser!.id);
    if (!found) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({
      tripId: found.row.id,
      title: found.row.title,
      origin: found.row.origin,
      destinationName: found.row.destinationName,
      days: found.row.days,
      stops: found.resolved.stops,
      unmatchedStops: found.resolved.unmatchedCount,
      straightLinePreview: buildItineraryRouteGeoJson(found.resolved.stops),
    });
  })
);

globe3dRouter.get(
  '/maps/trips/:tripId/route',
  requireAuth,
  mapRouteLimiter,
  asyncHandler(async (req, res) => {
    const parsedId = uuidParamSchema.safeParse({ id: req.params['tripId'] });
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid trip id.' });
      return;
    }
    const modeRaw = String(req.query['mode'] ?? 'driving');
    const mode = modeRaw === 'walking' || modeRaw === 'cycling' ? modeRaw : 'driving';

    const found = await loadOwnedTrip(parsedId.data.id, req.dbUser!.id);
    if (!found) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    if (found.resolved.stops.length < 2) {
      res.json({
        tripId: found.row.id,
        isRoadRouted: false,
        status: 'INSUFFICIENT_STOPS',
        routes: [],
        message: 'At least two stops with verified coordinates are needed to compute a route.',
      });
      return;
    }

    const waypoints = found.resolved.stops.slice(0, 10).map((s) => ({
      lat: s.lat,
      lng: s.lng,
      label: s.name,
    }));
    const routingProvider = createRoutingProvider();
    const result = await routingProvider.computeRoutes({
      waypoints,
      mode,
      alternatives: false,
    });

    if (!result.ok) {
      res.json({
        tripId: found.row.id,
        isRoadRouted: false,
        status: 'FALLBACK_STRAIGHT_LINE',
        warning: result.message,
        routes: [buildHonestStraightLineFallback(waypoints, result.message ?? 'Road routing unavailable')],
      });
      return;
    }

    res.json({
      tripId: found.row.id,
      isRoadRouted: true,
      status: 'OK',
      provider: routingProvider.code,
      isPublicDemo: routingProvider.isPublicDemo,
      cacheHit: result.cacheHit,
      routes: result.routes,
    });
  })
);

// ---------------------------------------------------------------------------
// 10. Grounded RAG + Gemini Map Assistant
// ---------------------------------------------------------------------------
globe3dRouter.post(
  '/maps/rag/reindex',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const out = await ensureRagKnowledgeSeeded(true);
    res.json({ ok: true, ...out });
  })
);

globe3dRouter.post(
  '/maps/assistant',
  mapAssistantLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const parsed = assistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid question (1–1200 characters).' });
      return;
    }
    const response = await runMapAssistant({
      message: parsed.data.message,
      userId: req.dbUser?.id ?? null,
      activeCenter: parsed.data.activeCenter ?? null,
      ip: req.ip,
    });

    recordMapUsageEvent({
      userId: req.dbUser?.id ?? null,
      providerCode: response.model,
      action: 'assistant',
      cacheHit: false,
      statusCode: 200,
      latencyMs: Date.now() - started,
      errorCode: response.degraded ? 'DEGRADED_FALLBACK' : null,
    });

    res.json(response);
  })
);

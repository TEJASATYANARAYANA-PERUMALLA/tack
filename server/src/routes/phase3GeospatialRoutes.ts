import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAdmin, requireAuth, optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  buildHonestStraightLineFallback,
  createGeocodingProvider,
  createRoutingProvider,
  recordMapUsageEvent,
} from '../services/mapProviders.ts';
import {
  deleteUserOfflinePackMetadata,
  getAdminGeospatialOverview,
  getIndiaRegionsSummary,
  getWeatherOverlayForCoords,
  listUserOfflinePacks,
  prepareJourneyWaypoints,
  upsertUserOfflinePackMetadata,
} from '../services/phase3GeospatialService.ts';

export const phase3GeospatialRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const geoReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many geospatial requests. Please wait a moment.' },
});

const geoRouteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many multi-stop routing requests. Please try again shortly.' },
});

const multiStopSchema = z.object({
  stops: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(140),
        lat: z.number().finite().min(-90).max(90),
        lng: z.number().finite().min(-180).max(180),
        category: z.enum(['indoor', 'outdoor', 'landmark', 'dining', 'lodging', 'transit']).optional(),
      })
    )
    .min(2)
    .max(10),
  mode: z.enum(['driving', 'walking', 'cycling']).default('driving'),
  optimizeOrder: z.boolean().default(false),
  roundTrip: z.boolean().default(false),
});

const offlinePackSchema = z.object({
  packKey: z.string().trim().min(1).max(140),
  title: z.string().trim().min(1).max(160),
  packType: z.enum(['destination', 'route', 'itinerary', 'region']).default('destination'),
  regionCode: z.string().trim().max(16).optional(),
  centerLat: z.number().finite().min(-90).max(90),
  centerLng: z.number().finite().min(-180).max(180),
  zoomLevel: z.number().int().min(1).max(20).default(11),
  itemCount: z.number().int().min(1).max(500).default(1),
  sizeBytes: z.number().int().min(0).max(250 * 1024 * 1024).default(0),
  includesBaseTiles: z.boolean().default(false),
  sourceAttribution: z.string().trim().max(180).optional(),
});

const uuidSchema = z.string().uuid();

// ---------------------------------------------------------------------------
// 1. India 28 States + 8 Union Territories Explorer Summary
// ---------------------------------------------------------------------------
phase3GeospatialRouter.get(
  '/maps/india-regions',
  geoReadLimiter,
  asyncHandler(async (_req, res) => {
    const summary = await getIndiaRegionsSummary();
    res.json(summary);
  })
);

// ---------------------------------------------------------------------------
// 2. Multi-Stop Journey Planner & Real OSRM Routing (with honest fallback)
// ---------------------------------------------------------------------------
phase3GeospatialRouter.post(
  '/maps/multi-stop-route',
  geoRouteLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const parsed = multiStopSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide 2–10 stops with valid WGS84 coordinates.' });
      return;
    }

    const { orderedStops, distanceSavedKm, optimizationNotes } = prepareJourneyWaypoints({
      stops: parsed.data.stops,
      optimizeOrder: parsed.data.optimizeOrder,
      roundTrip: parsed.data.roundTrip,
    });

    const waypoints = orderedStops.map((s) => ({ lat: s.lat, lng: s.lng, label: s.name }));
    const routingProvider = createRoutingProvider();
    const result = await routingProvider.computeRoutes({
      waypoints,
      mode: parsed.data.mode,
      alternatives: false,
    });

    recordMapUsageEvent({
      userId: req.dbUser?.id ?? null,
      providerCode: result.ok ? routingProvider.code : 'straight_line_fallback',
      action: 'route',
      cacheHit: result.cacheHit,
      statusCode: 200,
      latencyMs: Date.now() - started,
      errorCode: result.ok ? null : 'ROUTING_FALLBACK',
    });

    if (!result.ok) {
      const fallback = buildHonestStraightLineFallback(
        waypoints,
        result.message ?? 'Road routing service unavailable'
      );
      res.json({
        ok: true,
        mode: parsed.data.mode,
        orderedStops,
        distanceSavedKm,
        optimizationNotes,
        isRoadRouted: false,
        providerCode: fallback.providerCode,
        providerName: fallback.providerName,
        cacheHit: false,
        routes: [fallback],
        warning: result.message ?? 'Using straight-line reference distance (not road navigation).',
        liveTrafficAvailable: false,
      });
      return;
    }

    res.json({
      ok: true,
      mode: parsed.data.mode,
      orderedStops,
      distanceSavedKm,
      optimizationNotes,
      isRoadRouted: true,
      providerCode: routingProvider.code,
      providerName: routingProvider.name,
      isPublicDemo: routingProvider.isPublicDemo,
      cacheHit: result.cacheHit,
      routes: result.routes,
      liveTrafficAvailable: false,
      disclaimer:
        'Estimated travel times from OpenStreetMap / OSRM routing — live traffic is not included.',
    });
  })
);

// ---------------------------------------------------------------------------
// 3. Weather Overlay for Active Globe Center (free Open-Meteo API)
// ---------------------------------------------------------------------------
phase3GeospatialRouter.get(
  '/maps/weather-overlay',
  geoReadLimiter,
  asyncHandler(async (req, res) => {
    const lat = Number(req.query['lat']);
    const lng = Number(req.query['lng']);
    const name = typeof req.query['name'] === 'string' ? req.query['name'].trim().slice(0, 120) : undefined;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lng (-180..180) are required.' });
      return;
    }
    const overlay = await getWeatherOverlayForCoords({ lat, lng, name });
    res.json(overlay);
  })
);

// ---------------------------------------------------------------------------
// 4. Offline Travel Pack Metadata Sync (strictly user-owned)
// ---------------------------------------------------------------------------
phase3GeospatialRouter.get(
  '/maps/offline-packs',
  requireAuth,
  asyncHandler(async (req, res) => {
    const packs = await listUserOfflinePacks(req.dbUser!.id);
    res.json({ packs });
  })
);

phase3GeospatialRouter.post(
  '/maps/offline-packs',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = offlinePackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid offline pack metadata payload.' });
      return;
    }
    const pack = await upsertUserOfflinePackMetadata({
      userId: req.dbUser!.id,
      ...parsed.data,
    });
    res.status(201).json({ pack });
  })
);

phase3GeospatialRouter.delete(
  '/maps/offline-packs/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params['id']);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Invalid offline pack id.' });
      return;
    }
    const removed = await deleteUserOfflinePackMetadata(req.dbUser!.id, idParsed.data);
    if (!removed) {
      res.status(404).json({ error: 'Offline pack not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// 5. Admin Geospatial Monitoring & Live Provider Health Testers
// ---------------------------------------------------------------------------
phase3GeospatialRouter.get(
  '/admin/maps/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const overview = await getAdminGeospatialOverview();
    res.json(overview);
  })
);

phase3GeospatialRouter.post(
  '/admin/maps/test-geocode',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const q = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 100) : 'Hyderabad';
    const started = Date.now();
    const geocoder = createGeocodingProvider();
    const out = await geocoder.search(q || 'Hyderabad', 3);
    res.json({
      ok: true,
      provider: geocoder.code,
      query: q || 'Hyderabad',
      cacheHit: out.cacheHit,
      resultCount: out.results.length,
      latencyMs: Date.now() - started,
      sample: out.results[0] ?? null,
    });
  })
);

phase3GeospatialRouter.post(
  '/admin/maps/test-route',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const mode = req.body?.mode === 'walking' || req.body?.mode === 'cycling' ? req.body.mode : 'driving';
    const started = Date.now();
    const routing = createRoutingProvider();
    const out = await routing.computeRoutes({
      waypoints: [
        { lat: 17.3616, lng: 78.4747, label: 'Charminar' },
        { lat: 17.4239, lng: 78.4738, label: 'Hussain Sagar' },
      ],
      mode,
      alternatives: false,
    });
    res.json({
      ok: out.ok,
      provider: routing.code,
      isPublicDemo: routing.isPublicDemo,
      cacheHit: out.cacheHit,
      latencyMs: Date.now() - started,
      distanceMeters: out.ok ? out.routes[0]?.distanceMeters ?? 0 : null,
      durationSeconds: out.ok ? out.routes[0]?.durationSeconds ?? 0 : null,
      warning: out.ok ? null : out.message ?? 'Routing test fell back or timed out.',
    });
  })
);

import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { eq, and, desc, inArray, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { withRlsUserContext } from '../../../src/db/rlsContext.ts';
import { deletePrivateDocumentObject } from '../services/documentStorageService.ts';
import {
  users,
  travelerProfiles,
  destinations,
  trips,
  tripMembers,
  itineraryDays,
  itineraryItems,
  savedPlaces,
  transportSearches,
  transportQuotes,
  hotelSearches,
  hotelQuotes,
  activitySearches,
  activityQuotes,
  bookings,
  bookingItems,
  bookingStatusHistory,
  payments,
  paymentEvents,
  refunds,
  expenses,
  expenseSplits,
  travelDocuments,
  notifications,
  agentSessions,
  agentToolCalls,
  aiMessages,
  voiceSessions,
  providerLogs,
  providerHealthLogs,
  apiRequestLogs,
  supportTickets,
  auditLogs,
  cancellationRecords,
  ragKnowledgeChunks,
  mcpServers,
  mcpTools,
  mcpUsageLogs,
  yatraTrips,
  yatraItineraryItems,
  yatraTripCompanions,
  yatraTripExpenses,
} from '../../../src/db/schema.ts';
import {
  buildBookingModeShare,
  buildLastSixMonthsSeries,
  buildTopPlannedDestinations,
} from '../services/adminMetricsHelper.ts';
import { phase5Router } from './phase5Routes.ts';
import { phase6Router } from './phase6Routes.ts';
import { phase7Router } from './phase7Routes.ts';
import { securityRouter } from './securityRoutes.ts';
import { superAppRouter } from './superAppRoutes.ts';
import { weatherRouter } from './weatherRoutes.ts';
import { globe3dRouter } from './globe3dRoutes.ts';
import { mcpRouter } from './mcpRoutes.ts';
import { ragRouter } from './ragRoutes.ts';
import { phase2AiRouter } from './phase2AiRoutes.ts';
import { phase3GeospatialRouter } from './phase3GeospatialRoutes.ts';
import { phase4CompanionRouter } from './phase4CompanionRoutes.ts';
import { socialEcosystemRouter } from './socialEcosystemRoutes.ts';
import { paymentBookingRouter } from './paymentBookingRoutes.ts';
import { walletSharingRouter } from './walletSharingRoutes.ts';
import { smartPlannerRouter } from './smartPlannerRoutes.ts';
import {
  createOrReuseRazorpayOrder,
  verifyAndCaptureRazorpayPayment,
  processRazorpayWebhook,
  reconcileBookingPayment,
  initiateRefund,
} from '../services/paymentService.ts';
import {
  DESTINATIONS,
  HOTELS,
  FLIGHTS,
  TRAINS,
  BUSES,
  CAR_RENTALS,
  FERRIES,
  ACTIVITIES,
  OFFERS,
} from '../../../src/data/demoData.ts';
import {
  requireAuth,
  optionalAuth,
  requireAdmin,
  requirePermission,
  getPermissionsForRole,
  normalizeRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import { agentRateLimiter, bookingPaymentLimiter, mapsRateLimiter } from '../middleware/security.ts';
import { recordSecurityEvent } from '../services/securityEventService.ts';
import {
  tripPlanRequestSchema,
  saveTripSchema,
  profileUpdateSchema,
  createBookingSchema,
  transitionBookingSchema,
  createRazorpayOrderSchema,
  verifyRazorpayPaymentSchema,
  createGroupTripSchema,
  addGroupMemberSchema,
  addGroupExpenseSchema,
  createSupportTicketSchema,
  updateTicketStatusSchema,
  savedPlaceSchema,
  createDocumentSchema,
  agentChatSchema,
  uuidParamSchema,
} from '../schemas/validation.ts';
import {
  isServerMapsConfigured,
  autocompletePlacesServer,
  searchPlacesTextServer,
  searchPlacesNearbyServer,
  getPlaceDetailsServer,
  computeRoutesServer,
  geocodeAddressServer,
} from '../services/mapsService.ts';
import { getExchangeRates, convertWithLiveOrReferenceFx } from '../services/currencyService.ts';
import { findTravelInfoByQuery } from '../../../src/data/travelInfo.ts';
import {
  getProviderRegistry,
  runAllProviderHealthChecks,
  duffelFlightsAdapter,
  razorpayAdapter,
  mergeNormalizedOffers,
  queryFlightProviderAdapter,
  queryTrainProviderAdapter,
  queryBusProviderAdapter,
  queryHotelProviderAdapter,
  queryActivitiesProviderAdapter,
  queryCarRentalProviderAdapter,
  createRazorpayRemoteOrder,
  getProviderKeyIdForCheckout,
} from '../providers/index.ts';
import { isQuoteExpired } from '../providers/types.ts';
import { buildBudgetFittedTripPlan } from '../services/plannerService.ts';
import { runTravelAgentChat } from '../agents/travelAgent.ts';
import {
  INDIA_STATES_AND_UTS,
  findRegionByCodeOrName,
} from '../../../src/data/indiaRegions.ts';
import {
  INDIA_CATEGORIES,
  INDIA_DESTINATION_CATALOG,
  filterIndiaCatalog,
  getCatalogImage,
  getDistrictsForState,
  getIndiaCoverageSummary,
} from '../../../src/data/indiaCatalog.ts';
import {
  resolveUniversalLocation,
  findNearestHubsFromCoords,
  discoverMultimodalJourneys,
} from '../services/transportDiscoveryService.ts';
import { ensureIndiaCatalogSeeded } from '../repositories/seed.ts';
import { ALLOWED_AGENT_TOOLS, executeAgentTool } from '../agents/tools.ts';
import {
  SUPPORTED_VOICE_LANGUAGES,
  VOICE_LANGUAGE_CODES,
  isVoiceLiveConfigured,
  createVoiceSessionRecord,
  mintVoiceTicket,
  checkUserVoiceSessionRateLimit,
  checkUserVoiceToolRateLimit,
  getActiveVoiceSessionCount,
  getVoiceHealthStatus,
  hasActiveVoiceSession,
} from '../services/voiceService.ts';
import { VOICE_USER_MESSAGES } from '../services/voiceReliability.ts';
import {
  canTransitionBooking,
  computeEqualSplitsInr,
  generateBookingReference,
  mapBookingStatusForUI,
  mapPaymentStatusForUI,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/bookingState.ts';
import { env, hasRazorpayCredentials } from '../config/env.ts';
import { ensureDestinationsSeeded } from '../repositories/seed.ts';
import { logger } from '../utils/logger.ts';

export const apiRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthRequest, res).catch(next);
  };

async function writeAuditLog(entry: {
  actorUserId?: string;
  actorEmail?: string;
  action: string;
  module: string;
  entityType?: string;
  entityId?: string;
  details: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: entry.actorUserId ?? null,
      actorEmail: entry.actorEmail ?? 'system',
      action: entry.action,
      module: entry.module,
      entityType: entry.entityType ?? '',
      entityId: entry.entityId ?? '',
      details: entry.details,
    });
  } catch (err) {
    logger.warn('Failed to write audit log', {
      action: entry.action,
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

function serializeTripRow(row: typeof trips.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    destinationId: row.destinationId,
    destinationName: row.destinationName,
    origin: row.origin,
    departureDate: row.departureDate,
    returnDate: row.returnDate,
    days: row.days,
    nights: row.nights,
    adults: row.adults,
    children: row.children,
    totalBudgetINR: Number(row.totalBudgetInr),
    travelStyle: row.travelStyle,
    travelPace: row.travelPace,
    foodPref: row.foodPref,
    accommodationPref: row.accommodationPref,
    interests: row.interests,
    heroImage: row.heroImage,
    selectedTransport: row.selectedTransport,
    alternativeTransports: row.alternativeTransports,
    selectedHotel: row.selectedHotel,
    alternativeHotels: row.alternativeHotels,
    itinerary: row.itineraryJson,
    status: row.status,
    savedAt: row.updatedAt.toISOString().slice(0, 10),
    priceSource: row.priceSource,
    isDemo: row.isDemo,
  };
}

function serializeBookingRow(row: typeof bookings.$inferSelect) {
  return {
    id: row.id,
    reference: row.reference,
    type: row.type,
    title: row.title,
    subtitle: row.subtitle,
    travelDate: row.travelDate,
    travelers: row.travelers,
    totalAmountINR: Number(row.totalAmountInr),
    status: mapBookingStatusForUI(row.status),
    lifecycleStatus: row.status,
    provider: row.provider,
    customerName: row.customerName,
    createdAt: row.createdAt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    details: row.details,
    isDemo: row.isDemo,
    priceSource: row.priceSource,
  };
}

// ---------- Health & Provider Status ----------
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'tripmate-ai-backend',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/providers/status', (_req, res) => {
  res.json({
    providers: getProviderRegistry(),
    aiConfigured: Boolean(env.geminiApiKey),
    voiceConfigured: isVoiceLiveConfigured(),
    paymentsConfigured: hasRazorpayCredentials(),
    freeMapsActive: true,
    exchangeRateMode: env.providers.exchangeRateApiKey ? 'live_api_key' : 'open_feed_with_reference_fallback',
  });
});

// Unified normalized multi-provider search (preserves sourceProvider & providerRefId; never merges IDs)
apiRouter.get(
  '/providers/normalized-search',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const origin = typeof req.query['origin'] === 'string' ? req.query['origin'].trim() : '';
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim().toLowerCase() : 'all';

    const tasks: Array<Promise<{ provider: string; status: string; isLive: boolean; message: string; searchTimestamp: string; quoteExpiresAt: string | null; items: ReturnType<typeof mergeNormalizedOffers> }>> = [];

    if (category === 'all' || category === 'flight') {
      tasks.push(
        queryFlightProviderAdapter({ origin: origin || 'BLR', destination: destination || 'JAI' }).then((r) => ({
          provider: r.provider,
          status: r.status,
          isLive: r.source === 'live',
          message: r.message,
          searchTimestamp: r.searchTimestamp,
          quoteExpiresAt: r.quoteExpiresAt,
          items: r.data ?? [],
        }))
      );
    }
    if (category === 'all' || category === 'hotel') {
      tasks.push(
        queryHotelProviderAdapter({ city: destination || origin || undefined }).then((r) => ({
          provider: r.provider,
          status: r.status,
          isLive: r.source === 'live',
          message: r.message,
          searchTimestamp: r.searchTimestamp,
          quoteExpiresAt: r.quoteExpiresAt,
          items: r.data ?? [],
        }))
      );
    }
    if (category === 'all' || category === 'activity') {
      tasks.push(
        queryActivitiesProviderAdapter({ destination: destination || origin || undefined }).then((r) => ({
          provider: r.provider,
          status: r.status,
          isLive: r.source === 'live',
          message: r.message,
          searchTimestamp: r.searchTimestamp,
          quoteExpiresAt: r.quoteExpiresAt,
          items: r.data ?? [],
        }))
      );
    }

    const providerResponses = await Promise.all(tasks);
    const mergedLiveOffers = mergeNormalizedOffers(providerResponses.map((p) => p.items));

    res.json({
      searchTimestamp: new Date().toISOString(),
      liveOfferCount: mergedLiveOffers.length,
      offers: mergedLiveOffers,
      providers: providerResponses.map(({ items: _items, ...meta }) => meta),
    });
  })
);

// ---------- Catalog Routes (Honest Source Labels) ----------
apiRouter.get(
  '/catalog/destinations',
  asyncHandler(async (_req, res) => {
    await ensureDestinationsSeeded();
    const rows = await db.select().from(destinations);
    if (rows.length === 0) {
      res.json({
        data: DESTINATIONS,
        source: 'demo-local',
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const mapped = rows.map((r) => ({
      id: r.slug,
      name: r.name,
      stateOrCountry: r.stateOrCountry,
      region: r.region,
      tagline: r.tagline,
      description: r.description,
      image: r.imageUrl,
      avgDailyBudgetINR: Number(r.avgDailyBudgetInr),
      bestTimeToVisit: r.bestTimeToVisit,
      idealDurationDays: r.idealDurationDays,
      rating: Number(r.rating),
      reviewCount: r.reviewCount,
      highlights: r.highlights,
      attractions: r.attractions,
      restaurants: r.restaurants,
      mapCenter: r.mapCenter,
    }));
    const existingIds = new Set(mapped.map((m) => m.id));
    const globalAdditions = DESTINATIONS.filter((d) => !existingIds.has(d.id));
    res.json({
      data: [...mapped, ...globalAdditions],
      source: 'postgres-seeded+global-catalog',
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/destinations/:id',
  asyncHandler(async (req, res) => {
    const found = DESTINATIONS.find((d) => d.id === req.params['id']) ?? null;
    if (!found) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    res.json({ data: found, source: 'demo-local', timestamp: new Date().toISOString() });
  })
);

apiRouter.get(
  '/catalog/hotels',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const city = typeof req.query['city'] === 'string' ? req.query['city'].trim() : '';
    const adapter = await queryHotelProviderAdapter();
    const results = city
      ? HOTELS.filter((h) => h.city.toLowerCase().includes(city.toLowerCase()))
      : HOTELS;

    if (city) {
      try {
        const [search] = await db
          .insert(hotelSearches)
          .values({
            userId: req.dbUser?.id ?? null,
            city,
            providerStatus: adapter.status,
          })
          .returning({ id: hotelSearches.id });
        if (results.length > 0) {
          await db.insert(hotelQuotes).values(
            results.slice(0, 10).map((h) => ({
              searchId: search.id,
              externalId: h.id,
              name: h.name,
              city: h.city,
              locality: h.locality,
              pricePerNightInr: h.pricePerNightINR.toFixed(2),
              taxesPerNightInr: h.taxesPerNightINR.toFixed(2),
              source: adapter.source,
            }))
          );
        }
      } catch (err) {
        logger.warn('Hotel search log skipped', { err: err instanceof Error ? err.message : 'unknown' });
      }
    }

    res.json({
      data: results,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/hotels/:id',
  asyncHandler(async (req, res) => {
    const found = HOTELS.find((h) => h.id === req.params['id']) ?? null;
    if (!found) {
      res.status(404).json({ error: 'Hotel not found.' });
      return;
    }
    res.json({ data: found, source: 'demo-local', timestamp: new Date().toISOString() });
  })
);

apiRouter.get(
  '/catalog/flights',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const origin = typeof req.query['origin'] === 'string' ? req.query['origin'].trim() : '';
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    const adapter = await queryFlightProviderAdapter({ origin: origin || 'ANY', destination: destination || 'ANY' });
    const results = FLIGHTS.filter((f) => {
      const oOk = origin ? f.origin.toLowerCase().includes(origin.toLowerCase()) || f.originCode.toLowerCase() === origin.toLowerCase() : true;
      const dOk = destination ? f.destination.toLowerCase().includes(destination.toLowerCase()) || f.destinationCode.toLowerCase() === destination.toLowerCase() : true;
      return oOk && dOk;
    });

    if (origin || destination) {
      try {
        const [search] = await db
          .insert(transportSearches)
          .values({
            userId: req.dbUser?.id ?? null,
            mode: 'flight',
            origin: origin || 'ANY',
            destination: destination || 'ANY',
            providerStatus: adapter.status,
          })
          .returning({ id: transportSearches.id });
        if (results.length > 0) {
          await db.insert(transportQuotes).values(
            results.slice(0, 10).map((f) => ({
              searchId: search.id,
              mode: 'flight',
              provider: f.airline,
              title: `${f.flightNumber} · ${f.origin} → ${f.destination}`,
              origin: f.origin,
              destination: f.destination,
              departureTime: f.departureTime,
              arrivalTime: f.arrivalTime,
              durationLabel: f.durationLabel,
              farePerPersonInr: f.priceINR.toFixed(2),
              stopsLabel: f.stops === 0 ? 'Non-stop' : `${f.stops} stop`,
              classLabel: f.cabinClass,
              availabilityLabel: 'Estimated (demo catalog)',
              source: adapter.source,
            }))
          );
        }
      } catch (err) {
        logger.warn('Flight search log skipped', { err: err instanceof Error ? err.message : 'unknown' });
      }
    }

    res.json({
      data: results,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/trains',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const origin = typeof req.query['origin'] === 'string' ? req.query['origin'].trim() : '';
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    const adapter = await queryTrainProviderAdapter({ origin: origin || 'ANY', destination: destination || 'ANY' });
    res.json({
      data: TRAINS,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/buses',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const adapter = await queryBusProviderAdapter();
    res.json({
      data: BUSES,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/car-rentals',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const adapter = await queryCarRentalProviderAdapter();
    res.json({
      data: CAR_RENTALS,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/ferries',
  asyncHandler(async (_req, res) => {
    res.json({
      data: FERRIES,
      source: 'demo-local',
      providerStatus: 'NOT_CONFIGURED',
      providerMessage: 'Live ferry schedule API is not configured. Showing labeled sample routes.',
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get(
  '/catalog/activities',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const adapter = await queryActivitiesProviderAdapter();
    const results = ACTIVITIES.filter((a) => {
      const dOk = destination ? a.destinationName.toLowerCase().includes(destination.toLowerCase()) : true;
      const cOk = category && category !== 'All' ? a.category === category : true;
      return dOk && cOk;
    });
    if (destination || category) {
      try {
        const [search] = await db
          .insert(activitySearches)
          .values({
            userId: req.dbUser?.id ?? null,
            destination,
            category: category || 'All',
            providerStatus: adapter.status,
            resultsCount: results.length,
          })
          .returning({ id: activitySearches.id });
        if (results.length > 0) {
          await db.insert(activityQuotes).values(
            results.slice(0, 10).map((a) => ({
              searchId: search.id,
              externalId: a.id,
              title: a.title,
              destinationName: a.destinationName,
              category: a.category,
              durationHours: a.durationHours.toFixed(2),
              pricePerPersonInr: a.priceINR.toFixed(2),
              source: adapter.source,
            }))
          );
        }
      } catch {
        // Non-blocking search telemetry
      }
    }
    res.json({
      data: results,
      source: adapter.source,
      providerStatus: adapter.status,
      providerMessage: adapter.message,
      timestamp: new Date().toISOString(),
    });
  })
);

apiRouter.get('/catalog/offers', (_req, res) => {
  res.json({ data: OFFERS, source: 'demo-local', timestamp: new Date().toISOString() });
});

// ---------- Auth / Profile ----------
apiRouter.get(
  '/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.dbUser!;
    const [profile] = await db
      .select()
      .from(travelerProfiles)
      .where(eq(travelerProfiles.userId, user.id))
      .limit(1);

    res.json({
      user: {
        id: user.id,
        uid: user.uid,
        name: user.name,
        email: user.email,
        phone: user.phone,
        city: user.city,
        memberSince: user.memberSince,
        role: user.role,
        canonicalRole: normalizeRole(user.role),
        permissions: getPermissionsForRole(user.role),
        accountStatus: user.accountStatus,
        emailVerified: user.emailVerified,
        mfaEnabled: user.mfaEnabled,
        avatarInitials: user.avatarInitials,
        preferences: {
          currency: 'INR',
          preferredTransport: profile?.preferredTransport ?? ['flight', 'train'],
          seatPreference: profile?.seatPreference ?? 'Window',
          mealPreference: profile?.mealPreference ?? 'Vegetarian',
          travelStyle: profile?.travelStyle ?? 'Standard',
          priceAlerts: profile?.priceAlerts ?? true,
          tripReminders: profile?.tripReminders ?? true,
          newsletter: profile?.newsletter ?? false,
        },
      },
    });
  })
);

apiRouter.patch(
  '/auth/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.dbUser!;
    const patch = profileUpdateSchema.parse(req.body);

    const initials = patch.name
      ? patch.name
          .trim()
          .split(/\s+/)
          .map((p) => p[0] ?? '')
          .join('')
          .toUpperCase()
          .slice(0, 2) || user.avatarInitials
      : user.avatarInitials;

    const [updatedUser] = await db
      .update(users)
      .set({
        ...(patch.name !== undefined ? { name: patch.name, avatarInitials: initials } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.city !== undefined ? { city: patch.city } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    if (patch.preferences) {
      await db
        .insert(travelerProfiles)
        .values({
          userId: user.id,
          preferredTransport: patch.preferences.preferredTransport ?? ['flight', 'train'],
          seatPreference: patch.preferences.seatPreference ?? 'Window',
          mealPreference: patch.preferences.mealPreference ?? 'Vegetarian',
          travelStyle: patch.preferences.travelStyle ?? 'Standard',
          priceAlerts: patch.preferences.priceAlerts ?? true,
          tripReminders: patch.preferences.tripReminders ?? true,
          newsletter: patch.preferences.newsletter ?? false,
        })
        .onConflictDoUpdate({
          target: travelerProfiles.userId,
          set: {
            ...(patch.preferences.preferredTransport ? { preferredTransport: patch.preferences.preferredTransport } : {}),
            ...(patch.preferences.seatPreference ? { seatPreference: patch.preferences.seatPreference } : {}),
            ...(patch.preferences.mealPreference ? { mealPreference: patch.preferences.mealPreference } : {}),
            ...(patch.preferences.travelStyle ? { travelStyle: patch.preferences.travelStyle } : {}),
            ...(patch.preferences.priceAlerts !== undefined ? { priceAlerts: patch.preferences.priceAlerts } : {}),
            ...(patch.preferences.tripReminders !== undefined ? { tripReminders: patch.preferences.tripReminders } : {}),
            ...(patch.preferences.newsletter !== undefined ? { newsletter: patch.preferences.newsletter } : {}),
            updatedAt: new Date(),
          },
        });
    }

    const [profile] = await db
      .select()
      .from(travelerProfiles)
      .where(eq(travelerProfiles.userId, user.id))
      .limit(1);

    res.json({
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
        city: updatedUser.city,
        memberSince: updatedUser.memberSince,
        role: updatedUser.role,
        canonicalRole: normalizeRole(updatedUser.role),
        permissions: getPermissionsForRole(updatedUser.role),
        accountStatus: updatedUser.accountStatus,
        emailVerified: updatedUser.emailVerified,
        mfaEnabled: updatedUser.mfaEnabled,
        avatarInitials: updatedUser.avatarInitials,
        preferences: {
          currency: 'INR',
          preferredTransport: profile?.preferredTransport ?? ['flight', 'train'],
          seatPreference: profile?.seatPreference ?? 'Window',
          mealPreference: profile?.mealPreference ?? 'Vegetarian',
          travelStyle: profile?.travelStyle ?? 'Standard',
          priceAlerts: profile?.priceAlerts ?? true,
          tripReminders: profile?.tripReminders ?? true,
          newsletter: profile?.newsletter ?? false,
        },
      },
    });
  })
);

// ---------- AI Budget Trip Planner ----------
apiRouter.post(
  '/planner/generate',
  optionalAuth,
  agentRateLimiter,
  asyncHandler(async (req, res) => {
    const parsed = tripPlanRequestSchema.parse(req.body);
    const plan = buildBudgetFittedTripPlan(parsed);
    res.json({
      data: plan.trip,
      priceSource: plan.priceSource,
      providerNotice: plan.providerNotice,
      source: 'backend-estimator',
      timestamp: new Date().toISOString(),
    });
  })
);

// ---------- Gemini AI Travel Agent ----------
apiRouter.post(
  '/agent/chat',
  requireAuth,
  agentRateLimiter,
  asyncHandler(async (req, res) => {
    const body = agentChatSchema.parse(req.body);
    const result = await runTravelAgentChat({
      userId: req.dbUser!.id,
      sessionId: body.sessionId,
      message: body.message,
      language: body.language,
      context: body.context,
    });
    res.json(result);
  })
);

apiRouter.get(
  '/agent/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(agentSessions)
      .where(eq(agentSessions.userId, req.dbUser!.id))
      .orderBy(desc(agentSessions.updatedAt))
      .limit(30);
    res.json({ sessions: rows });
  })
);

apiRouter.get(
  '/agent/sessions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [session] = await db
      .select()
      .from(agentSessions)
      .where(and(eq(agentSessions.id, id), eq(agentSessions.userId, req.dbUser!.id)))
      .limit(1);
    if (!session) {
      res.status(404).json({ error: 'Agent session not found.' });
      return;
    }
    const calls = await db
      .select()
      .from(agentToolCalls)
      .where(eq(agentToolCalls.sessionId, session.id))
      .orderBy(desc(agentToolCalls.createdAt));
    res.json({ session, toolCalls: calls });
  })
);

// ---------- Trips CRUD ----------
apiRouter.get(
  '/trips',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select()
        .from(trips)
        .where(and(eq(trips.userId, req.dbUser!.id), eq(trips.isGroupTrip, false)))
        .orderBy(desc(trips.updatedAt))
    );
    res.json({ trips: rows.map(serializeTripRow) });
  })
);

apiRouter.post(
  '/trips',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = saveTripSchema.parse(req.body);
    const userId = req.dbUser!.id;

    if (body.clientRefId) {
      const [existing] = await db
        .select()
        .from(trips)
        .where(and(eq(trips.userId, userId), eq(trips.clientRefId, body.clientRefId)))
        .limit(1);
      if (existing) {
        res.status(200).json({ trip: serializeTripRow(existing), deduplicated: true });
        return;
      }
    }

    const saved = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(trips)
        .values({
          userId,
          clientRefId: body.clientRefId ?? null,
          title: body.title,
          destinationId: body.destinationId,
          destinationName: body.destinationName,
          origin: body.origin,
          departureDate: body.departureDate,
          returnDate: body.returnDate,
          days: body.days,
          nights: body.nights,
          adults: body.adults,
          children: body.children,
          totalBudgetInr: body.totalBudgetINR.toFixed(2),
          travelStyle: body.travelStyle,
          travelPace: body.travelPace,
          foodPref: body.foodPref,
          accommodationPref: body.accommodationPref,
          interests: body.interests,
          heroImage: body.heroImage,
          selectedTransport: body.selectedTransport ?? null,
          alternativeTransports: body.alternativeTransports,
          selectedHotel: body.selectedHotel ?? null,
          alternativeHotels: body.alternativeHotels,
          itineraryJson: body.itinerary,
          isGroupTrip: false,
          status: body.status,
          priceSource: 'estimated',
          isDemo: body.isDemo,
        })
        .returning();

      for (const rawDay of body.itinerary) {
        const dayNumber = Number(rawDay['dayNumber'] ?? 1);
        const [dayRow] = await tx
          .insert(itineraryDays)
          .values({
            tripId: inserted.id,
            dayNumber,
            title: String(rawDay['title'] ?? `Day ${dayNumber}`),
            dateLabel: String(rawDay['dateLabel'] ?? `Day ${dayNumber}`),
            summary: String(rawDay['summary'] ?? ''),
            localTransportTip: String(rawDay['localTransportTip'] ?? ''),
            localTransportCostInr: Number(rawDay['localTransportCostINR'] ?? 0).toFixed(2),
            diningSuggestions: Array.isArray(rawDay['diningSuggestions'])
              ? (rawDay['diningSuggestions'] as Array<Record<string, unknown>>)
              : [],
          })
          .returning({ id: itineraryDays.id });

        const activities = Array.isArray(rawDay['activities'])
          ? (rawDay['activities'] as Array<Record<string, unknown>>)
          : [];
        if (activities.length > 0) {
          await tx.insert(itineraryItems).values(
            activities.map((a, idx) => ({
              dayId: dayRow.id,
              tripId: inserted.id,
              timeOfDay: String(a['timeOfDay'] ?? 'Morning'),
              time: String(a['time'] ?? '09:00 AM'),
              title: String(a['title'] ?? 'Activity'),
              location: String(a['location'] ?? body.destinationName),
              category: String(a['category'] ?? 'Cultural'),
              durationHours: Number(a['durationHours'] ?? 2).toFixed(2),
              estimatedCostInr: Number(a['estimatedCostINR'] ?? 0).toFixed(2),
              notes: String(a['notes'] ?? ''),
              mapX: Math.round(Number(a['mapX'] ?? 50)),
              mapY: Math.round(Number(a['mapY'] ?? 50)),
              sortOrder: idx,
            }))
          );
        }
      }
      return inserted;
    });

    await writeAuditLog({
      actorUserId: userId,
      actorEmail: req.dbUser!.email,
      action: 'Trip Saved',
      module: 'Trips',
      entityType: 'trip',
      entityId: saved.id,
      details: `Saved trip "${saved.title}" (${saved.destinationName}).`,
    });

    res.status(201).json({ trip: serializeTripRow(saved) });
  })
);

apiRouter.get(
  '/search-history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const [transports, hotels, acts] = await Promise.all([
      db
        .select()
        .from(transportSearches)
        .where(eq(transportSearches.userId, userId))
        .orderBy(desc(transportSearches.createdAt))
        .limit(20),
      db
        .select()
        .from(hotelSearches)
        .where(eq(hotelSearches.userId, userId))
        .orderBy(desc(hotelSearches.createdAt))
        .limit(20),
      db
        .select()
        .from(activitySearches)
        .where(eq(activitySearches.userId, userId))
        .orderBy(desc(activitySearches.createdAt))
        .limit(20),
    ]);
    res.json({ transport: transports, hotels, activities: acts });
  })
);

apiRouter.get(
  '/trips/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [found] = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, req.dbUser!.id)))
      .limit(1);
    if (!found) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ trip: serializeTripRow(found) });
  })
);

apiRouter.put(
  '/trips/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = saveTripSchema.parse(req.body);
    const userId = req.dbUser!.id;

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(trips)
        .set({
          title: body.title,
          totalBudgetInr: body.totalBudgetINR.toFixed(2),
          selectedTransport: body.selectedTransport ?? null,
          alternativeTransports: body.alternativeTransports,
          selectedHotel: body.selectedHotel ?? null,
          alternativeHotels: body.alternativeHotels,
          itineraryJson: body.itinerary,
          status: body.status,
          updatedAt: new Date(),
        })
        .where(and(eq(trips.id, id), eq(trips.userId, userId)))
        .returning();

      if (!row) return null;

      await tx.delete(itineraryDays).where(eq(itineraryDays.tripId, id));

      for (const rawDay of body.itinerary) {
        const dayNumber = Number(rawDay['dayNumber'] ?? 1);
        const [dayRow] = await tx
          .insert(itineraryDays)
          .values({
            tripId: row.id,
            dayNumber,
            title: String(rawDay['title'] ?? `Day ${dayNumber}`),
            dateLabel: String(rawDay['dateLabel'] ?? `Day ${dayNumber}`),
            summary: String(rawDay['summary'] ?? ''),
            localTransportTip: String(rawDay['localTransportTip'] ?? ''),
            localTransportCostInr: Number(rawDay['localTransportCostINR'] ?? 0).toFixed(2),
            diningSuggestions: Array.isArray(rawDay['diningSuggestions'])
              ? (rawDay['diningSuggestions'] as Array<Record<string, unknown>>)
              : [],
          })
          .returning({ id: itineraryDays.id });

        const activities = Array.isArray(rawDay['activities'])
          ? (rawDay['activities'] as Array<Record<string, unknown>>)
          : [];
        if (activities.length > 0) {
          await tx.insert(itineraryItems).values(
            activities.map((a, idx) => ({
              dayId: dayRow.id,
              tripId: row.id,
              timeOfDay: String(a['timeOfDay'] ?? 'Morning'),
              time: String(a['time'] ?? '09:00 AM'),
              title: String(a['title'] ?? 'Activity'),
              location: String(a['location'] ?? body.destinationName),
              category: String(a['category'] ?? 'Cultural'),
              durationHours: Number(a['durationHours'] ?? 2).toFixed(2),
              estimatedCostInr: Number(a['estimatedCostINR'] ?? 0).toFixed(2),
              notes: String(a['notes'] ?? ''),
              mapX: Math.round(Number(a['mapX'] ?? 50)),
              mapY: Math.round(Number(a['mapY'] ?? 50)),
              sortOrder: idx,
            }))
          );
        }
      }
      return row;
    });

    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ trip: serializeTripRow(updated) });
  })
);

apiRouter.delete(
  '/trips/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [deleted] = await db
      .delete(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, req.dbUser!.id)))
      .returning({ id: trips.id });
    if (!deleted) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

// ---------- Saved Places / Favorites ----------
apiRouter.get(
  '/saved-places',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(savedPlaces).where(eq(savedPlaces.userId, req.dbUser!.id))
    );
    res.json({
      items: rows,
      ids: rows.map((r) => r.itemId),
    });
  })
);

apiRouter.post(
  '/saved-places/toggle',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = savedPlaceSchema.parse(req.body);
    const userId = req.dbUser!.id;
    const result = await withRlsUserContext(userId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(savedPlaces)
        .where(and(eq(savedPlaces.userId, userId), eq(savedPlaces.itemId, body.itemId)))
        .limit(1);

      if (existing) {
        await tx.delete(savedPlaces).where(and(eq(savedPlaces.id, existing.id), eq(savedPlaces.userId, userId)));
        return { saved: false, itemId: body.itemId };
      }
      await tx.insert(savedPlaces).values({
        userId,
        itemId: body.itemId,
        itemType: body.itemType,
        label: body.label,
      });
      return { saved: true, itemId: body.itemId };
    });
    res.json(result);
  })
);

// ---------- Group Trips & Expense Splitting ----------
apiRouter.get(
  '/groups',
  requireAuth,
  asyncHandler(async (req, res) => {
    const groupRows = await db
      .select()
      .from(trips)
      .where(and(eq(trips.userId, req.dbUser!.id), eq(trips.isGroupTrip, true)))
      .orderBy(desc(trips.createdAt));

    if (groupRows.length === 0) {
      res.json({ groups: [] });
      return;
    }

    const groupIds = groupRows.map((g) => g.id);
    const allMembers = await db
      .select()
      .from(tripMembers)
      .where(inArray(tripMembers.tripId, groupIds));
    const allExpenses = await db
      .select()
      .from(expenses)
      .where(inArray(expenses.tripId, groupIds));
    const expenseIds = allExpenses.map((e) => e.id);
    const allSplits = expenseIds.length
      ? await db.select().from(expenseSplits).where(inArray(expenseSplits.expenseId, expenseIds))
      : [];

    const result = groupRows.map((g) => ({
      id: g.id,
      title: g.title,
      destination: g.destinationName,
      dates: g.datesLabel || `${g.departureDate} – ${g.returnDate}`,
      budgetINR: Number(g.totalBudgetInr),
      members: allMembers
        .filter((m) => m.tripId === g.id)
        .map((m) => ({
          id: m.id,
          name: m.name,
          email: m.email,
          role: m.role === 'Organizer' ? 'Organizer' : 'Member',
          avatarInitials: m.avatarInitials,
          contributedINR: Number(m.contributedInr),
        })),
      expenses: allExpenses
        .filter((e) => e.tripId === g.id)
        .map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category,
          amountINR: Number(e.amountInr),
          paidByMemberId: e.paidByMemberId,
          splitAmongMemberIds: allSplits
            .filter((s) => s.expenseId === e.id)
            .map((s) => s.memberId),
          date: e.expenseDate,
          notes: e.notes || undefined,
        })),
      itineraryHighlights: g.itineraryHighlights,
    }));

    res.json({ groups: result });
  })
);

apiRouter.post(
  '/groups',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = createGroupTripSchema.parse(req.body);
    const user = req.dbUser!;

    const created = await db.transaction(async (tx) => {
      const [group] = await tx
        .insert(trips)
        .values({
          userId: user.id,
          title: body.title,
          destinationId: body.destination.toLowerCase().replace(/\s+/g, '-'),
          destinationName: body.destination,
          origin: user.city || 'India',
          departureDate: body.dates,
          returnDate: body.dates,
          datesLabel: body.dates,
          days: 3,
          nights: 2,
          adults: 2,
          children: 0,
          totalBudgetInr: body.budgetINR.toFixed(2),
          isGroupTrip: true,
          itineraryHighlights: [
            'Day 1: Group arrival & dinner',
            'Day 2: Main destination exploration',
            'Day 3: Return transfer',
          ],
          status: 'Planned',
          isDemo: false,
        })
        .returning();

      const [organizer] = await tx
        .insert(tripMembers)
        .values({
          tripId: group.id,
          userId: user.id,
          name: user.name,
          email: user.email,
          role: 'Organizer',
          avatarInitials: user.avatarInitials,
          contributedInr: '0.00',
        })
        .returning();

      return { group, organizer };
    });

    res.status(201).json({
      group: {
        id: created.group.id,
        title: created.group.title,
        destination: created.group.destinationName,
        dates: created.group.datesLabel,
        budgetINR: Number(created.group.totalBudgetInr),
        members: [
          {
            id: created.organizer.id,
            name: created.organizer.name,
            email: created.organizer.email,
            role: 'Organizer',
            avatarInitials: created.organizer.avatarInitials,
            contributedINR: 0,
          },
        ],
        expenses: [],
        itineraryHighlights: created.group.itineraryHighlights,
      },
    });
  })
);

apiRouter.post(
  '/groups/:id/members',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = addGroupMemberSchema.parse(req.body);
    const [group] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, req.dbUser!.id), eq(trips.isGroupTrip, true)))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: 'Group trip not found.' });
      return;
    }

    const initials =
      body.avatarInitials ||
      body.name
        .split(/\s+/)
        .map((p) => p[0] ?? '')
        .join('')
        .toUpperCase()
        .slice(0, 2) ||
      'MB';

    const [existingMember] = await db
      .select({ id: tripMembers.id })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, id), eq(tripMembers.email, body.email.toLowerCase())))
      .limit(1);
    if (existingMember) {
      res.status(409).json({ error: 'A member with this email is already in the group.' });
      return;
    }

    const [member] = await db
      .insert(tripMembers)
      .values({
        tripId: id,
        name: body.name,
        email: body.email.toLowerCase(),
        role: body.role,
        avatarInitials: initials,
        contributedInr: body.contributedINR.toFixed(2),
      })
      .returning();

    res.status(201).json({
      member: {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        avatarInitials: member.avatarInitials,
        contributedINR: Number(member.contributedInr),
      },
    });
  })
);

apiRouter.post(
  '/groups/:id/expenses',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = addGroupExpenseSchema.parse(req.body);
    const [group] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, req.dbUser!.id), eq(trips.isGroupTrip, true)))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: 'Group trip not found.' });
      return;
    }

    const members = await db.select().from(tripMembers).where(eq(tripMembers.tripId, id));
    const memberIdSet = new Set(members.map((m) => m.id));
    if (!memberIdSet.has(body.paidByMemberId)) {
      res.status(400).json({ error: 'Payer must belong to this group trip.' });
      return;
    }
    const validSplitIds = body.splitAmongMemberIds.filter((mid) => memberIdSet.has(mid));
    if (validSplitIds.length === 0) {
      res.status(400).json({ error: 'At least one valid group member must share this expense.' });
      return;
    }

    const shares = computeEqualSplitsInr(body.amountINR, validSplitIds.length);
    const createdExpense = await db.transaction(async (tx) => {
      const [exp] = await tx
        .insert(expenses)
        .values({
          tripId: id,
          title: body.title,
          category: body.category,
          amountInr: body.amountINR.toFixed(2),
          paidByMemberId: body.paidByMemberId,
          expenseDate: body.date,
          notes: body.notes ?? '',
        })
        .returning();

      await tx.insert(expenseSplits).values(
        validSplitIds.map((memberId, idx) => ({
          expenseId: exp.id,
          memberId,
          shareAmountInr: shares[idx].toFixed(2),
        }))
      );
      return exp;
    });

    res.status(201).json({
      expense: {
        id: createdExpense.id,
        title: createdExpense.title,
        category: createdExpense.category,
        amountINR: Number(createdExpense.amountInr),
        paidByMemberId: createdExpense.paidByMemberId,
        splitAmongMemberIds: validSplitIds,
        date: createdExpense.expenseDate,
        notes: createdExpense.notes || undefined,
      },
    });
  })
);

apiRouter.delete(
  '/groups/:id/expenses/:expenseId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = uuidParamSchema.parse({ id: req.params['id'] }).id;
    const expenseId = uuidParamSchema.parse({ id: req.params['expenseId'] }).id;

    const [group] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(and(eq(trips.id, id), eq(trips.userId, req.dbUser!.id), eq(trips.isGroupTrip, true)))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: 'Group trip not found.' });
      return;
    }

    await db.delete(expenses).where(and(eq(expenses.id, expenseId), eq(expenses.tripId, id)));
    res.json({ deleted: true });
  })
);

// ---------- Travel Documents Metadata ----------
apiRouter.get(
  '/documents',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select()
        .from(travelDocuments)
        .where(eq(travelDocuments.userId, req.dbUser!.id))
        .orderBy(desc(travelDocuments.createdAt))
    );
    res.json({
      documents: rows.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        tripName: d.tripName,
        issueDate: d.issueDate,
        fileSize: d.fileSize,
        reference: d.reference,
        storageAttached: Boolean(d.storageKey),
      })),
    });
  })
);

apiRouter.post(
  '/documents',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = createDocumentSchema.parse(req.body);
    const outcome = await withRlsUserContext(req.dbUser!.id, async (tx) => {
      if (body.tripId) {
        const [ownedTrip] = await tx
          .select({ id: trips.id })
          .from(trips)
          .where(and(eq(trips.id, body.tripId), eq(trips.userId, req.dbUser!.id)))
          .limit(1);
        if (!ownedTrip) {
          return { notFound: true as const };
        }
      }
      const [doc] = await tx
        .insert(travelDocuments)
        .values({
          userId: req.dbUser!.id,
          tripId: body.tripId ?? null,
          title: body.title,
          category: body.category,
          tripName: body.tripName,
          issueDate: new Date().toISOString().slice(0, 10),
          fileSize: body.fileSize,
          reference: body.reference,
        })
        .returning();
      return { notFound: false as const, doc };
    });
    if (outcome.notFound) {
      res.status(404).json({ error: 'Referenced trip not found or access denied.' });
      return;
    }
    res.status(201).json({ document: outcome.doc });
  })
);

apiRouter.delete(
  '/documents/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [deleted] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .delete(travelDocuments)
        .where(and(eq(travelDocuments.id, id), eq(travelDocuments.userId, req.dbUser!.id)))
        .returning({ id: travelDocuments.id, storageKey: travelDocuments.storageKey })
    );
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (deleted.storageKey) {
      void deletePrivateDocumentObject({ userId: req.dbUser!.id, storageKey: deleted.storageKey });
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

// ---------- Notifications ----------
apiRouter.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(50)
    );
    res.json({
      notifications: rows.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        timestamp: n.createdAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        read: n.read,
      })),
    });
  })
);

apiRouter.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  })
);

apiRouter.post(
  '/notifications/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  })
);

// Unified Checkout, My Bookings (/bookings/me), PDF Tickets & Admin Commerce Router
// Mounted before /bookings/:id so static paths like /bookings/me resolve cleanly.
apiRouter.use('/', paymentBookingRouter);
apiRouter.use('/', walletSharingRouter);

// ---------- Bookings Lifecycle ----------
apiRouter.get(
  '/bookings',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.userId, req.dbUser!.id))
      .orderBy(desc(bookings.createdAt));
    res.json({ bookings: rows.map(serializeBookingRow) });
  })
);

apiRouter.get(
  '/bookings/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [found] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id)))
      .limit(1);
    if (!found) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    res.json({ booking: serializeBookingRow(found) });
  })
);

apiRouter.post(
  '/bookings',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const body = createBookingSchema.parse(req.body);
    const user = req.dbUser!;
    const headerIdempotency = req.header('Idempotency-Key')?.trim();
    const idempotencyKey = body.idempotencyKey || headerIdempotency || null;

    if (idempotencyKey) {
      const [existing] = await db
        .select()
        .from(bookings)
        .where(and(eq(bookings.idempotencyKey, idempotencyKey), eq(bookings.userId, user.id)))
        .limit(1);
      if (existing) {
        res.status(200).json({ booking: serializeBookingRow(existing), idempotentReplay: true });
        return;
      }
    }

    if (body.tripId) {
      const [ownedTrip] = await db
        .select({ id: trips.id })
        .from(trips)
        .where(and(eq(trips.id, body.tripId), eq(trips.userId, user.id)))
        .limit(1);
      if (!ownedTrip) {
        res.status(404).json({ error: 'Referenced trip not found or access denied.' });
        return;
      }
    }

    const reference = generateBookingReference(body.type);
    // Live supplier confirmation is never fabricated when external APIs aren't configured.
    const initialStatus = 'AWAITING_USER_CONFIRMATION';

    const created = await db.transaction(async (tx) => {
      const [bk] = await tx
        .insert(bookings)
        .values({
          reference,
          idempotencyKey,
          userId: user.id,
          tripId: body.tripId ?? null,
          type: body.type,
          title: body.title,
          subtitle: body.subtitle,
          travelDate: body.travelDate,
          travelers: body.travelers,
          totalAmountInr: body.totalAmountINR.toFixed(2),
          currency: 'INR',
          status: initialStatus,
          provider: body.provider,
          customerName: body.customerName || user.name,
          details: body.details,
          priceSource: 'estimated',
          isDemo: true,
        })
        .returning();

      await tx.insert(bookingItems).values({
        bookingId: bk.id,
        itemType: body.type,
        title: body.title,
        quantity: body.travelers,
        unitPriceInr: (body.totalAmountINR / Math.max(1, body.travelers)).toFixed(2),
        taxesInr: '0.00',
        totalInr: body.totalAmountINR.toFixed(2),
        currency: 'INR',
      });

      await tx.insert(bookingStatusHistory).values({
        bookingId: bk.id,
        fromStatus: 'DRAFT',
        toStatus: initialStatus,
        actorUserId: user.id,
        source: 'user',
        reason: 'Booking draft initialized (awaiting price revalidation and explicit confirmation).',
      });

      await tx.insert(notifications).values({
        userId: user.id,
        title: `${body.type} Reservation Draft Created`,
        message: `Reference ${bk.reference}: ${body.title}. Awaiting confirmation (live supplier API not configured).`,
        type: 'booking',
      });

      return bk;
    });

    await writeAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'Booking Created',
      module: 'Bookings',
      entityType: 'booking',
      entityId: created.id,
      details: `Created booking ${created.reference} (${created.status}) for ${created.title}.`,
    });

    res.status(201).json({
      booking: serializeBookingRow(created),
      providerNotice:
        'Live booking supplier APIs are not configured. Booking is saved as AWAITING_USER_CONFIRMATION and is not confirmed with a live supplier.',
    });
  })
);

apiRouter.post(
  '/bookings/:id/transition',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = transitionBookingSchema.parse(req.body);
    const user = req.dbUser!;

    const [existing] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (!canTransitionBooking(existing.status, body.nextStatus)) {
      res.status(409).json({
        error: `Invalid booking transition from ${existing.status} to ${body.nextStatus}.`,
      });
      return;
    }

    // Never allow confirming a booking without BOTH verified payment AND live supplier reference
    if (body.nextStatus === 'CONFIRMED') {
      const [capturedPayment] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.bookingId, id),
            eq(payments.status, 'CAPTURED'),
            eq(payments.signatureVerified, true)
          )
        )
        .limit(1);

      if (!capturedPayment || !existing.providerRef) {
        void recordSecurityEvent({
          eventType: 'AUTHZ_DENIED',
          severity: 'WARN',
          actorUserId: user.id,
          ip: req.ip,
          routePath: '/api/bookings/:id/transition',
          outcome: 'blocked',
          metadata: { reason: 'confirm_without_verified_payment_or_supplier_ref', bookingId: id },
        });
        res.status(403).json({
          error:
            'Bookings can only be confirmed after BOTH a verified captured payment and a live supplier reference are recorded.',
        });
        return;
      }
    }

    const [updated] = await db.transaction(async (tx) => {
      const rows = await tx
        .update(bookings)
        .set({ status: body.nextStatus, updatedAt: new Date() })
        .where(eq(bookings.id, id))
        .returning();

      await tx.insert(bookingStatusHistory).values({
        bookingId: id,
        fromStatus: existing.status,
        toStatus: body.nextStatus,
        actorUserId: user.id,
        source: user.role === 'admin' ? 'admin' : 'user',
        reason: body.reason ?? '',
      });

      return rows;
    });

    await writeAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'Booking Transitioned',
      module: 'Bookings',
      entityType: 'booking',
      entityId: updated.id,
      details: `${existing.status} → ${body.nextStatus}${body.reason ? `: ${body.reason}` : ''}`,
    });

    res.json({ booking: serializeBookingRow(updated) });
  })
);

// Immutable booking status transition history (owner-scoped)
apiRouter.get(
  '/bookings/:id/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [existing] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const history = await db
      .select()
      .from(bookingStatusHistory)
      .where(eq(bookingStatusHistory.bookingId, id))
      .orderBy(desc(bookingStatusHistory.createdAt));
    res.json({ history });
  })
);

// Revalidate supplier quote freshness and final price before user confirmation
apiRouter.post(
  '/bookings/:id/revalidate',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const user = req.dbUser!;
    const [existing] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    // Attempt real live revalidation when a live Duffel offer reference is linked
    if (existing.provider === 'duffel' && existing.providerRef && duffelFlightsAdapter.isConfigured()) {
      const check = await duffelFlightsAdapter.revalidateOffer(existing.providerRef);
      if (check.status !== 'OK' || !check.data) {
        await db.transaction(async (tx) => {
          await tx
            .update(bookings)
            .set({ status: 'FAILED', revalidatedAt: new Date(), updatedAt: new Date() })
            .where(eq(bookings.id, id));
          await tx.insert(bookingStatusHistory).values({
            bookingId: id,
            fromStatus: existing.status,
            toStatus: 'FAILED',
            actorUserId: user.id,
            source: 'provider',
            reason: check.message,
          });
        });
        res.status(409).json({
          revalidated: false,
          errorCode: check.errorCode ?? 'EXPIRED_QUOTE',
          error: check.message,
        });
        return;
      }

      const freshAmount = check.data.price.amount;
      const [updated] = await db.transaction(async (tx) => {
        const rows = await tx
          .update(bookings)
          .set({
            status: 'AWAITING_USER_CONFIRMATION',
            revalidatedAt: new Date(),
            revalidatedAmountInr: freshAmount.toFixed(2),
            quoteExpiresAt: check.quoteExpiresAt ? new Date(check.quoteExpiresAt) : null,
            priceSource: 'live',
            isDemo: false,
            updatedAt: new Date(),
          })
          .where(eq(bookings.id, id))
          .returning();
        await tx.insert(bookingStatusHistory).values({
          bookingId: id,
          fromStatus: existing.status,
          toStatus: 'AWAITING_USER_CONFIRMATION',
          actorUserId: user.id,
          source: 'provider',
          reason: `Revalidated live Duffel offer at ${check.data!.price.currency} ${freshAmount}.`,
        });
        return rows;
      });

      res.json({
        revalidated: true,
        isLive: true,
        amount: freshAmount,
        currency: check.data.price.currency,
        quoteExpiresAt: check.quoteExpiresAt,
        priceChanged: Math.abs(freshAmount - Number(existing.totalAmountInr)) > 0.01,
        booking: serializeBookingRow(updated),
      });
      return;
    }

    // Honest non-live response: never invent live repricing or confirmation
    res.json({
      revalidated: false,
      isLive: false,
      status: 'NOT_CONFIGURED',
      amount: Number(existing.totalAmountInr),
      currency: existing.currency,
      quoteExpiresAt: existing.quoteExpiresAt?.toISOString() ?? null,
      message:
        'Live supplier repricing is not configured for this provider. Shown amount remains an unverified estimate.',
      booking: serializeBookingRow(existing),
    });
  })
);

// Explicit user confirmation step before payment or external partner redirect
apiRouter.post(
  '/bookings/:id/confirm',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = z.object({ userConfirmed: z.boolean() }).parse(req.body ?? {});
    if (!body.userConfirmed) {
      res.status(400).json({ error: 'Explicit user confirmation is required before proceeding to checkout.' });
      return;
    }

    const user = req.dbUser!;
    const [existing] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (isQuoteExpired(existing.quoteExpiresAt)) {
      res.status(409).json({
        errorCode: 'EXPIRED_QUOTE',
        error: 'This quote has expired. Please revalidate or search again before confirming.',
      });
      return;
    }

    if (existing.providerCheckoutUrl) {
      await db
        .update(bookings)
        .set({ userConfirmedAt: new Date(), updatedAt: new Date() })
        .where(eq(bookings.id, id));
      res.json({
        bookingModel: 'redirect',
        checkoutUrl: existing.providerCheckoutUrl,
        note: 'Complete checkout directly on the authorized supplier website.',
      });
      return;
    }

    const [updated] = await db.transaction(async (tx) => {
      const nextStatus = canTransitionBooking(existing.status, 'PAYMENT_PENDING')
        ? 'PAYMENT_PENDING'
        : existing.status;
      const rows = await tx
        .update(bookings)
        .set({
          userConfirmedAt: new Date(),
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, id))
        .returning();
      if (nextStatus !== existing.status) {
        await tx.insert(bookingStatusHistory).values({
          bookingId: id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          actorUserId: user.id,
          source: 'user',
          reason: 'User explicitly confirmed amount and conditions.',
        });
      }
      return rows;
    });

    res.json({
      confirmedForCheckout: true,
      bookingModel: hasRazorpayCredentials() ? 'direct' : 'unavailable',
      booking: serializeBookingRow(updated),
      note: hasRazorpayCredentials()
        ? 'Proceed to Razorpay order creation to complete payment.'
        : 'Razorpay credentials are not configured on the server; no charge was made.',
    });
  })
);

apiRouter.post(
  '/bookings/:id/cancel',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const user = req.dbUser!;
    const [existing] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const target = existing.status === 'CONFIRMED' ? 'CANCEL_REQUESTED' : 'CANCELLED';
    if (!canTransitionBooking(existing.status, target)) {
      res.status(409).json({ error: `Cannot cancel booking in status ${existing.status}.` });
      return;
    }

    const [updated] = await db
      .update(bookings)
      .set({ status: target, updatedAt: new Date() })
      .where(eq(bookings.id, id))
      .returning();

    await writeAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'Booking Cancelled',
      module: 'Bookings',
      entityType: 'booking',
      entityId: updated.id,
      details: `Booking ${updated.reference} moved to ${target}.`,
    });

    await db.insert(cancellationRecords).values({
      bookingId: updated.id,
      userId: user.id,
      provider: existing.provider,
      previousStatus: existing.status,
      newStatus: target,
      reason: 'User requested cancellation',
      supplierConfirmed: false,
    });

    res.json({ booking: serializeBookingRow(updated) });
  })
);

// ---------- Razorpay Payments & Verified Webhook (Delegated to paymentService) ----------
apiRouter.post(
  '/payments/razorpay/order',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const body = createRazorpayOrderSchema.parse(req.body);
    const result = await createOrReuseRazorpayOrder({
      bookingId: body.bookingId,
      userId: req.dbUser!.id,
      userRole: req.dbUser!.role,
      idempotencyKey: body.idempotencyKey ?? req.header('Idempotency-Key') ?? undefined,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ status: result.code, code: result.code, error: result.error });
      return;
    }
    res.status(result.reused ? 200 : 201).json({
      orderId: result.orderId,
      paymentReference: result.paymentReference,
      amountPaise: result.amountPaise,
      amountInr: result.amountInr,
      currency: result.currency,
      keyId: result.keyId,
      reused: result.reused,
    });
  })
);

apiRouter.post(
  '/payments/razorpay/verify',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const body = verifyRazorpayPaymentSchema.parse(req.body);
    const result = await verifyAndCaptureRazorpayPayment({
      orderId: body.razorpayOrderId,
      paymentId: body.razorpayPaymentId,
      signature: body.razorpaySignature,
      userId: req.dbUser!.id,
      userRole: req.dbUser!.role,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ status: result.code, code: result.code, error: result.error });
      return;
    }
    res.json({
      verified: true,
      idempotent: result.idempotent,
      paymentStatus: result.paymentStatus,
      bookingStatus: result.bookingStatus,
      bookingId: result.bookingId,
      invoiceNumber: result.invoiceNumber,
      note: result.orchestrationMessage,
    });
  })
);

// Server-side payment reconciliation against Razorpay
apiRouter.get(
  '/payments/:bookingId/reconcile',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const bookingId = uuidParamSchema.parse({ id: req.params['bookingId'] }).id;
    const [bk] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!bk || (bk.userId !== req.dbUser!.id && req.dbUser!.role !== 'ADMIN' && req.dbUser!.role !== 'SUPER_ADMIN')) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const result = await reconcileBookingPayment(bookingId);
    res.json({ reconciled: result.ok, localStatus: result.status, message: result.message });
  })
);

apiRouter.post(
  '/webhooks/razorpay',
  asyncHandler(async (req, res) => {
    const signature = req.header('X-Razorpay-Signature') ?? '';
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody) {
      res.status(400).json({ error: 'Missing raw request body for webhook signature verification.' });
      return;
    }
    const result = await processRazorpayWebhook({
      rawBody,
      signature,
      eventIdHeader: req.header('X-Razorpay-Event-Id') ?? undefined,
    });
    if (!result.ok) {
      void recordSecurityEvent({
        eventType: 'WEBHOOK_SIGNATURE_FAILED',
        severity: 'CRITICAL',
        ip: req.ip,
        routePath: '/api/webhooks/razorpay',
        outcome: 'blocked',
        metadata: { provider: 'razorpay' },
      });
      res.status(result.httpStatus).json({ error: result.error });
      return;
    }
    res.json({ received: true, duplicate: Boolean(result.duplicate), status: result.status });
  })
);

// ---------- Support Tickets ----------
apiRouter.post(
  '/support/tickets',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = createSupportTicketSchema.parse(req.body);
    const code = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketCode: code,
        userId: req.dbUser!.id,
        customerName: body.customerName || req.dbUser!.name,
        subject: body.subject,
        message: body.message,
        category: body.category,
        priority: body.priority,
        status: 'Open',
      })
      .returning();

    res.status(201).json({ ticket });
  })
);

apiRouter.get(
  '/support/tickets',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, req.dbUser!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  })
);

// ---------- Admin Routes (Strict RBAC) ----------
apiRouter.get(
  '/admin/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [
      allBookings,
      userCountRows,
      ticketRows,
      allPayments,
      smartTripRows,
      smartItemCountRows,
      smartCompanionCountRows,
      smartExpenseCountRows,
      ragStatsRows,
      mcpServerRows,
      mcpToolCountRows,
      mcpCallCountRows,
    ] = await Promise.all([
      db.select({ id: bookings.id, type: bookings.type, createdAt: bookings.createdAt }).from(bookings),
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db.select({ status: supportTickets.status }).from(supportTickets),
      db
        .select({
          amountInr: payments.amountInr,
          status: payments.status,
          createdAt: payments.createdAt,
        })
        .from(payments),
      db
        .select({
          id: yatraTrips.id,
          destination: yatraTrips.destination,
          replanned: yatraTrips.replanned,
          createdAt: yatraTrips.createdAt,
        })
        .from(yatraTrips),
      db.select({ count: sql<number>`count(*)::int` }).from(yatraItineraryItems),
      db.select({ count: sql<number>`count(*)::int` }).from(yatraTripCompanions),
      db.select({ count: sql<number>`count(*)::int` }).from(yatraTripExpenses),
      db
        .select({
          totalChunks: sql<number>`count(*)::int`,
          citiesCovered: sql<number>`count(distinct nullif(${ragKnowledgeChunks.city}, ''))::int`,
          embeddedChunks: sql<number>`count(*) filter (where ${ragKnowledgeChunks.embeddingJson} is not null)::int`,
        })
        .from(ragKnowledgeChunks),
      db
        .select({
          enabled: mcpServers.enabled,
          lastStatus: mcpServers.lastStatus,
        })
        .from(mcpServers),
      db.select({ count: sql<number>`count(*)::int` }).from(mcpTools),
      db.select({ count: sql<number>`count(*)::int` }).from(mcpUsageLogs),
    ]);

    const grossVolumeInr = allPayments
      .filter((p) => p.status === 'CAPTURED')
      .reduce((sum, p) => sum + Number(p.amountInr), 0);

    const monthlySeries = buildLastSixMonthsSeries({
      payments: allPayments.map((p) => ({
        amountInr: Number(p.amountInr),
        status: p.status,
        createdAt: p.createdAt,
      })),
      bookings: allBookings,
      smartTrips: smartTripRows,
    });

    const modeShare = buildBookingModeShare(allBookings);
    const topPlannedDestinations = buildTopPlannedDestinations(smartTripRows, 6);

    res.json({
      source: 'postgresql_live',
      generatedAt: new Date().toISOString(),
      stats: {
        totalUsers: userCountRows[0]?.count ?? 0,
        totalBookings: allBookings.length,
        openTickets: ticketRows.filter((t) => t.status !== 'Resolved').length,
        capturedRevenueINR: grossVolumeInr,
      },
      smartPlanner: {
        totalTrips: smartTripRows.length,
        replannedTrips: smartTripRows.filter((t) => t.replanned).length,
        totalItems: smartItemCountRows[0]?.count ?? 0,
        totalCompanions: smartCompanionCountRows[0]?.count ?? 0,
        totalExpenses: smartExpenseCountRows[0]?.count ?? 0,
      },
      knowledgeBase: {
        totalRagChunks: ragStatsRows[0]?.totalChunks ?? 0,
        citiesCovered: ragStatsRows[0]?.citiesCovered ?? 0,
        embeddedChunks: ragStatsRows[0]?.embeddedChunks ?? 0,
      },
      mcp: {
        totalServers: mcpServerRows.length,
        connectedServers: mcpServerRows.filter((s) => s.enabled && s.lastStatus === 'connected').length,
        totalTools: mcpToolCountRows[0]?.count ?? 0,
        totalCalls: mcpCallCountRows[0]?.count ?? 0,
      },
      monthlySeries,
      modeShare,
      topPlannedDestinations,
      providers: getProviderRegistry(),
    });
  })
);

apiRouter.get(
  '/admin/bookings',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(200);
    res.json({ bookings: rows.map(serializeBookingRow) });
  })
);

apiRouter.get(
  '/admin/users',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        city: users.city,
        role: users.role,
        memberSince: users.memberSince,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(200);
    res.json({ users: rows });
  })
);

apiRouter.get(
  '/admin/providers',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [recentLogs, healthLogs] = await Promise.all([
      db.select().from(providerLogs).orderBy(desc(providerLogs.createdAt)).limit(50),
      db.select().from(providerHealthLogs).orderBy(desc(providerHealthLogs.checkedAt)).limit(50),
    ]);
    res.json({ providers: getProviderRegistry(), recentLogs, healthLogs });
  })
);

apiRouter.post(
  '/admin/providers/health',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const reports = await runAllProviderHealthChecks();
    res.json({ checkedAt: new Date().toISOString(), reports });
  })
);

apiRouter.get(
  '/admin/request-logs',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select()
      .from(apiRequestLogs)
      .orderBy(desc(apiRequestLogs.createdAt))
      .limit(100);
    res.json({ logs: rows });
  })
);

apiRouter.get(
  '/admin/payments',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(payments).orderBy(desc(payments.createdAt)).limit(200);
    res.json({
      payments: rows.map((p) => ({
        id: p.id,
        bookingRef: p.bookingRef,
        customerName: p.customerName,
        method: p.method,
        amountINR: Number(p.amountInr),
        status: mapPaymentStatusForUI(p.status),
        date: p.createdAt.toISOString().slice(0, 10),
      })),
    });
  })
);

apiRouter.post(
  '/admin/payments/:id/refund',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = z
      .object({
        requestedRefundInr: z.number().positive().optional(),
        cancellationFeeInr: z.number().min(0).optional().default(0),
        reason: z.string().trim().min(2).max(400).optional().default('Admin initiated refund'),
        providerCancellationRef: z.string().trim().max(120).optional(),
        adminOverrideForFailedBooking: z.boolean().optional().default(false),
      })
      .parse(req.body ?? {});

    const result = await initiateRefund({
      paymentId: id,
      actorUserId: req.dbUser!.id,
      actorRole: req.dbUser!.role,
      ...body,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ code: result.code, error: result.error });
      return;
    }

    await writeAuditLog({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'Refund Initiated',
      module: 'Refunds',
      entityType: 'payment',
      entityId: id,
      details: `${result.refundType} refund ${result.refundReference} (${result.providerRefundId}) initiated for ₹${result.amountInr.toFixed(2)}.`,
    });

    res.json(result);
  })
);

apiRouter.get(
  '/admin/tickets',
  requireAuth,
  requirePermission('support:tickets'),
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select()
      .from(supportTickets)
      .orderBy(desc(supportTickets.createdAt))
      .limit(200);
    res.json({
      tickets: rows.map((t) => ({
        id: t.id,
        ticketCode: t.ticketCode,
        subject: t.subject,
        customerName: t.customerName,
        category: t.category,
        priority: t.priority,
        status: t.status,
        updatedAt: t.updatedAt.toISOString().slice(0, 10),
      })),
    });
  })
);

apiRouter.patch(
  '/admin/tickets/:id',
  requireAuth,
  requirePermission('support:tickets'),
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = updateTicketStatusSchema.parse(req.body);
    const [updated] = await db
      .update(supportTickets)
      .set({ status: body.status, updatedAt: new Date() })
      .where(eq(supportTickets.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    await writeAuditLog({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'Ticket Updated',
      module: 'System',
      entityType: 'ticket',
      entityId: updated.id,
      details: `Ticket ${updated.ticketCode} marked ${body.status}.`,
    });

    res.json({ ticket: updated });
  })
);

apiRouter.get(
  '/admin/audit-logs',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200);
    res.json({
      logs: rows.map((l) => ({
        id: l.id,
        timestamp: l.createdAt.toISOString(),
        actor: l.actorEmail,
        action: l.action,
        module: l.module,
        details: l.details,
      })),
    });
  })
);

// ---------- Google Maps Platform Secure Server Proxy ----------
const mapsAutocompleteSchema = z.object({
  input: z.string().trim().min(1).max(200),
  sessionToken: z.string().max(120).optional(),
  includedPrimaryTypes: z.array(z.string().max(64)).max(5).optional(),
  regionCode: z.string().length(2).optional(),
  languageCode: z.string().min(2).max(10).optional(),
});

const mapsTextSearchSchema = z.object({
  textQuery: z.string().trim().min(1).max(250),
  includedType: z.string().max(64).optional(),
  maxResultCount: z.number().int().min(1).max(20).optional(),
  languageCode: z.string().min(2).max(10).optional(),
  regionCode: z.string().length(2).optional(),
});

const mapsNearbySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusMeters: z.number().min(100).max(50000).optional(),
  includedTypes: z.array(z.string().max(64)).max(10).optional(),
  maxResultCount: z.number().int().min(1).max(20).optional(),
});

const mapsWaypointSchema = z
  .object({
    address: z.string().trim().min(1).max(250).optional(),
    placeId: z.string().trim().min(1).max(250).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (wp) => Boolean(wp.placeId || wp.address || (wp.latitude !== undefined && wp.longitude !== undefined)),
    { message: 'Waypoint must include placeId, address, or latitude/longitude.' }
  );

const mapsComputeRouteSchema = z.object({
  origin: mapsWaypointSchema,
  destination: mapsWaypointSchema,
  intermediates: z.array(mapsWaypointSchema).max(20).optional(),
  travelMode: z.enum(['DRIVE', 'WALK', 'BICYCLE', 'TRANSIT']),
  computeAlternativeRoutes: z.boolean().optional(),
});

apiRouter.get('/maps/status', (_req, res) => {
  res.json({
    serverProxyConfigured: isServerMapsConfigured(),
    supportedApis: ['Maps JavaScript API', 'Places API (New)', 'Routes API'],
    travelModes: ['DRIVE', 'WALK', 'BICYCLE', 'TRANSIT'],
    notice:
      'Google Maps provides geographic information and route calculations only. It does not confirm live flight, train, bus, hotel, or booking availability.',
  });
});

apiRouter.post(
  '/maps/places/autocomplete',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const body = mapsAutocompleteSchema.parse(req.body);
    const result = await autocompletePlacesServer(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

apiRouter.post(
  '/maps/places/search',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const body = mapsTextSearchSchema.parse(req.body);
    const result = await searchPlacesTextServer(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

apiRouter.post(
  '/maps/places/nearby',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const body = mapsNearbySchema.parse(req.body);
    const result = await searchPlacesNearbyServer(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

apiRouter.get(
  '/maps/places/:placeId',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const placeId = String(req.params['placeId'] ?? '').trim();
    if (!placeId || placeId.length > 250 || !/^[A-Za-z0-9_-]+$/.test(placeId)) {
      res.status(400).json({ error: 'Invalid placeId format.', code: 'INVALID_ARGUMENT' });
      return;
    }
    const sessionToken =
      typeof req.query['sessionToken'] === 'string' ? req.query['sessionToken'].slice(0, 120) : undefined;
    const result = await getPlaceDetailsServer(placeId, sessionToken);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

apiRouter.post(
  '/maps/routes/compute',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const body = mapsComputeRouteSchema.parse(req.body);
    const result = await computeRoutesServer(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

apiRouter.post(
  '/maps/geocode',
  mapsRateLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        address: z.string().trim().min(2).max(250),
        languageCode: z.string().min(2).max(10).optional(),
        regionCode: z.string().length(2).optional(),
      })
      .parse(req.body);
    const result = await geocodeAddressServer(body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }
    res.json(result.data);
  })
);

// ---------- Multi-Currency FX & International Travel Info ----------
apiRouter.get(
  '/fx/rates',
  asyncHandler(async (_req, res) => {
    const snapshot = await getExchangeRates();
    res.json(snapshot);
  })
);

apiRouter.get(
  '/fx/convert',
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        amount: z.coerce.number().finite().min(0).max(100_000_000),
        from: z.string().trim().min(3).max(3),
        to: z.string().trim().min(3).max(3),
      })
      .safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters. Provide amount, from, and to ISO codes.' });
      return;
    }
    try {
      const converted = await convertWithLiveOrReferenceFx(parsed.data);
      res.json(converted);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Currency conversion failed.' });
    }
  })
);

apiRouter.get(
  '/destinations/:id/travel-info',
  asyncHandler(async (req, res) => {
    const query = String(req.params['id'] ?? '').trim();
    const dest = DESTINATIONS.find((d) => d.id === query.toLowerCase());
    const info = findTravelInfoByQuery(dest?.countryCode || dest?.country || query);
    if (!info) {
      res.json({
        found: false,
        message:
          'Curated travel guidance is not yet available for this destination. Check official government/embassy portals for visa, passport, and customs requirements.',
        verifiedLive: false,
      });
      return;
    }
    res.json({
      found: true,
      destination: dest?.name ?? query,
      info,
      disclaimer:
        'Reference information only — TripMate AI does not verify live entry rules or guarantee visa approval. Confirm directly with the official source linked.',
    });
  })
);

// ---------- TripMate Voice AI (Gemini Live API bridge) ----------
const voiceSessionCreateSchema = z.object({
  language: z.string().trim().max(16).default('auto'),
});

const voiceToolExecuteSchema = z.object({
  toolName: z.string().trim().min(1).max(64),
  args: z.record(z.string(), z.unknown()).optional(),
});

apiRouter.get('/voice/config', (_req, res) => {
  res.json({
    configured: isVoiceLiveConfigured(),
    model: env.geminiLiveModel,
    textFallbackModel: env.geminiTextModel,
    maxSessionSeconds: env.voiceSessionMaxSeconds,
    activeSessions: getActiveVoiceSessionCount(),
    maxConcurrentSessions: env.voiceMaxConcurrentSessions,
    languages: SUPPORTED_VOICE_LANGUAGES,
    allowedTools: Array.from(ALLOWED_AGENT_TOOLS),
    audioPrivacyNotice:
      'Raw microphone audio is streamed live for real-time conversation and is not stored. Only session metadata and optional text transcripts are saved to your account.',
    bookingSafetyNotice:
      'Voice AI can search options, estimate budgets, and check your saved trips or booking status. It never completes payments, bookings, cancellations, or refunds without your explicit checkout confirmation.',
  });
});

apiRouter.get(
  '/voice/health',
  asyncHandler(async (_req, res) => {
    const requestId =
      (typeof res.getHeader('X-Correlation-Id') === 'string'
        ? (res.getHeader('X-Correlation-Id') as string)
        : undefined) ?? crypto.randomUUID();
    res.setHeader('Cache-Control', 'no-store');
    const report = await getVoiceHealthStatus();
    const httpStatus = report.status === 'healthy' ? 200 : 503;
    res.status(httpStatus).json({ ...report, requestId });
  })
);

apiRouter.post(
  '/voice/session',
  requireAuth,
  asyncHandler(async (req, res) => {
    const requestId =
      (typeof res.getHeader('X-Correlation-Id') === 'string'
        ? (res.getHeader('X-Correlation-Id') as string)
        : undefined) ?? crypto.randomUUID();

    if (!isVoiceLiveConfigured()) {
      res.status(503).json({
        error: VOICE_USER_MESSAGES.notConfigured,
        code: 'NOT_CONFIGURED',
        retryable: false,
        isDailyQuota: false,
        retryAfterSeconds: null,
        requestId,
      });
      return;
    }

    const user = req.dbUser!;
    const limit = checkUserVoiceSessionRateLimit(user.id);
    if (!limit.allowed) {
      logger.warn('Voice session creation rate limited', {
        requestId,
        reason: limit.reason,
        retryAfterSeconds: limit.retryAfterSeconds,
      });
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        error: VOICE_USER_MESSAGES.tempRateLimit,
        code: 'RATE_LIMIT_TEMP',
        retryable: true,
        isDailyQuota: false,
        retryAfterSeconds: limit.retryAfterSeconds,
        requestId,
      });
      return;
    }

    if (
      getActiveVoiceSessionCount() >= env.voiceMaxConcurrentSessions &&
      !hasActiveVoiceSession(user.id)
    ) {
      res.setHeader('Retry-After', '10');
      res.status(429).json({
        error: VOICE_USER_MESSAGES.tempRateLimit,
        code: 'CONCURRENCY_LIMIT',
        retryable: true,
        isDailyQuota: false,
        retryAfterSeconds: 10,
        requestId,
      });
      return;
    }

    const body = voiceSessionCreateSchema.parse(req.body ?? {});
    const safeLang = VOICE_LANGUAGE_CODES.has(body.language) ? body.language : 'auto';

    const sessionRecord = await createVoiceSessionRecord({
      userId: user.id,
      language: safeLang,
    });

    const { ticket, expiresInSeconds } = mintVoiceTicket({
      userId: user.id,
      userEmail: user.email,
      voiceSessionId: sessionRecord.voiceSessionId,
      agentSessionId: sessionRecord.agentSessionId,
      language: sessionRecord.language,
    });

    res.status(201).json({
      voiceSessionId: sessionRecord.voiceSessionId,
      agentSessionId: sessionRecord.agentSessionId,
      language: sessionRecord.language,
      model: env.geminiLiveModel,
      wsPath: '/api/voice/live',
      ticket,
      expiresInSeconds,
    });
  })
);

apiRouter.post(
  '/voice/tools/execute',
  requireAuth,
  asyncHandler(async (req, res) => {
    const requestId =
      (typeof res.getHeader('X-Correlation-Id') === 'string'
        ? (res.getHeader('X-Correlation-Id') as string)
        : undefined) ?? crypto.randomUUID();
    const limit = checkUserVoiceToolRateLimit(req.dbUser!.id);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        error: VOICE_USER_MESSAGES.tempRateLimit,
        code: 'RATE_LIMIT_TEMP',
        retryable: true,
        isDailyQuota: false,
        retryAfterSeconds: limit.retryAfterSeconds,
        requestId,
      });
      return;
    }

    const body = voiceToolExecuteSchema.parse(req.body ?? {});
    if (!ALLOWED_AGENT_TOOLS.has(body.toolName)) {
      res.status(403).json({
        error: `Tool "${body.toolName}" is not permitted for TripMate Voice AI.`,
        code: 'TOOL_NOT_ALLOWED',
        requestId,
      });
      return;
    }
    const result = await executeAgentTool(body.toolName, body.args ?? {}, req.dbUser!.id);
    res.json(result);
  })
);

apiRouter.get(
  '/voice/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({
        id: voiceSessions.id,
        language: voiceSessions.language,
        model: voiceSessions.model,
        status: voiceSessions.status,
        durationSeconds: voiceSessions.durationSeconds,
        transcript: voiceSessions.transcript,
        startedAt: voiceSessions.startedAt,
        endedAt: voiceSessions.endedAt,
      })
      .from(voiceSessions)
      .where(eq(voiceSessions.userId, req.dbUser!.id))
      .orderBy(desc(voiceSessions.startedAt))
      .limit(25);
    res.json({ sessions: rows });
  })
);

apiRouter.delete(
  '/voice/sessions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [deleted] = await db
      .delete(voiceSessions)
      .where(and(eq(voiceSessions.id, id), eq(voiceSessions.userId, req.dbUser!.id)))
      .returning({ id: voiceSessions.id });
    if (!deleted) {
      res.status(404).json({ error: 'Voice session not found.' });
      return;
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

apiRouter.delete(
  '/voice/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.delete(voiceSessions).where(eq(voiceSessions.userId, req.dbUser!.id));
    await db.delete(aiMessages).where(and(eq(aiMessages.userId, req.dbUser!.id), eq(aiMessages.modality, 'voice')));
    res.json({ cleared: true });
  })
);

// ---------- Phase 4: India-Wide Catalog, Universal Location & Multi-Modal Transport Discovery ----------

const clientHintSchema = z
  .object({
    name: z.string().trim().max(200).optional(),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    placeId: z.string().trim().max(256).optional(),
    formattedAddress: z.string().trim().max(400).optional(),
    stateName: z.string().trim().max(120).optional(),
    district: z.string().trim().max(120).optional(),
    countryCode: z.string().trim().max(8).optional(),
  })
  .optional();

const resolveLocationSchema = z.object({
  query: z.string().trim().min(1).max(180),
  regionHint: z.string().trim().max(8).optional(),
  hint: clientHintSchema,
});

const discoverTransportSchema = z.object({
  origin: z.string().trim().min(1).max(180),
  destination: z.string().trim().min(1).max(180),
  originHint: clientHintSchema,
  destinationHint: clientHintSchema,
});

apiRouter.get(
  '/india/regions',
  asyncHandler(async (_req, res) => {
    void ensureIndiaCatalogSeeded();
    const coverage = getIndiaCoverageSummary();
    const countsByState = new Map<string, number>();
    for (const entry of INDIA_DESTINATION_CATALOG) {
      countsByState.set(entry.stateCode, (countsByState.get(entry.stateCode) ?? 0) + 1);
    }
    res.json({
      coverage,
      categories: INDIA_CATEGORIES,
      states: INDIA_STATES_AND_UTS.filter((r) => r.type === 'state').map((r) => ({
        ...r,
        destinationCount: countsByState.get(r.code) ?? 0,
      })),
      unionTerritories: INDIA_STATES_AND_UTS.filter((r) => r.type === 'union_territory').map((r) => ({
        ...r,
        destinationCount: countsByState.get(r.code) ?? 0,
      })),
    });
  })
);

apiRouter.get(
  '/india/catalog',
  asyncHandler(async (req, res) => {
    void ensureIndiaCatalogSeeded();
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const stateCode = typeof req.query['state'] === 'string' ? req.query['state'].trim() : '';
    const district = typeof req.query['district'] === 'string' ? req.query['district'].trim() : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const hiddenGemsOnly = req.query['hiddenGems'] === 'true' || req.query['hiddenGems'] === '1';
    const popularOnly = req.query['popular'] === 'true' || req.query['popular'] === '1';
    const rawLimit = Number(req.query['limit'] ?? 120);
    const limit = Number.isFinite(rawLimit) ? Math.min(400, Math.max(1, Math.floor(rawLimit))) : 120;

    const filtered = filterIndiaCatalog({
      query: q || undefined,
      stateCode: stateCode || undefined,
      district: district || undefined,
      category: category || undefined,
      hiddenGemsOnly,
      popularOnly,
    });

    const sliced = filtered.slice(0, limit).map((e) => ({
      ...e,
      image: getCatalogImage(e),
    }));

    res.json({
      coverage: getIndiaCoverageSummary(),
      totalMatches: filtered.length,
      returned: sliced.length,
      districts: getDistrictsForState(stateCode || 'ALL'),
      categories: INDIA_CATEGORIES,
      destinations: sliced,
    });
  })
);

apiRouter.get(
  '/india/catalog/:slug',
  asyncHandler(async (req, res) => {
    void ensureIndiaCatalogSeeded();
    const slug = String(req.params['slug'] ?? '').trim().toLowerCase();
    const entry = INDIA_DESTINATION_CATALOG.find((e) => e.slug.toLowerCase() === slug);
    if (!entry) {
      res.status(404).json({ error: 'India catalog destination not found.' });
      return;
    }
    const isHill = entry.categories.includes('Hill Station') || entry.categories.includes('Adventure');
    const region = findRegionByCodeOrName(entry.stateCode);
    res.json({
      destination: {
        ...entry,
        image: getCatalogImage(entry),
        officialTourismUrl: region?.officialTourismUrl ?? '',
      },
      nearbyHubs: {
        airports: findNearestHubsFromCoords(entry.lat, entry.lng, { hubType: 'airport', limit: 3, isHillOrRemote: isHill }),
        railwayStations: findNearestHubsFromCoords(entry.lat, entry.lng, { hubType: 'railway_station', limit: 3, isHillOrRemote: isHill }),
        busTerminals: findNearestHubsFromCoords(entry.lat, entry.lng, { hubType: 'bus_terminal', limit: 3, isHillOrRemote: isHill }),
        ferryTerminals: findNearestHubsFromCoords(entry.lat, entry.lng, { hubType: 'ferry_terminal', limit: 2, maxRadiusKm: 180, isHillOrRemote: isHill }),
      },
    });
  })
);

apiRouter.post(
  '/locations/resolve',
  asyncHandler(async (req, res) => {
    const parsed = resolveLocationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid location query.', details: parsed.error.flatten() });
      return;
    }
    const location = await resolveUniversalLocation(parsed.data.query, parsed.data.hint, {
      regionHint: parsed.data.regionHint,
    });
    const isHill = Boolean(location.categories?.some((c) => c === 'Hill Station' || c === 'Adventure'));
    const nearbyHubs =
      location.lat !== null && location.lng !== null && !location.isInternational
        ? {
            airports: findNearestHubsFromCoords(location.lat, location.lng, { hubType: 'airport', limit: 3, isHillOrRemote: isHill }),
            railwayStations: findNearestHubsFromCoords(location.lat, location.lng, { hubType: 'railway_station', limit: 3, isHillOrRemote: isHill }),
            busTerminals: findNearestHubsFromCoords(location.lat, location.lng, { hubType: 'bus_terminal', limit: 3, isHillOrRemote: isHill }),
            ferryTerminals: findNearestHubsFromCoords(location.lat, location.lng, { hubType: 'ferry_terminal', limit: 2, maxRadiusKm: 180, isHillOrRemote: isHill }),
          }
        : null;
    res.json({ location, nearbyHubs });
  })
);

apiRouter.get(
  '/transport/hubs/nearby',
  asyncHandler(async (req, res) => {
    const q = typeof req.query['query'] === 'string' ? req.query['query'].trim() : '';
    const latParam = req.query['lat'] !== undefined ? Number(req.query['lat']) : NaN;
    const lngParam = req.query['lng'] !== undefined ? Number(req.query['lng']) : NaN;
    const typeParam = typeof req.query['type'] === 'string' ? req.query['type'].trim() : '';
    const allowedTypes = new Set(['airport', 'railway_station', 'bus_terminal', 'ferry_terminal']);
    const hubType = allowedTypes.has(typeParam)
      ? (typeParam as 'airport' | 'railway_station' | 'bus_terminal' | 'ferry_terminal')
      : undefined;
    const rawLimit = Number(req.query['limit'] ?? 3);
    const limit = Number.isFinite(rawLimit) ? Math.min(10, Math.max(1, Math.floor(rawLimit))) : 3;

    let lat = Number.isFinite(latParam) ? latParam : null;
    let lng = Number.isFinite(lngParam) ? lngParam : null;
    let locationName = q;

    if ((lat === null || lng === null) && q) {
      const resolved = await resolveUniversalLocation(q);
      lat = resolved.lat;
      lng = resolved.lng;
      locationName = resolved.formattedAddress;
    }

    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Provide valid lat/lng coordinates or a resolvable location query.' });
      return;
    }

    if (hubType) {
      res.json({
        location: locationName,
        lat,
        lng,
        hubs: findNearestHubsFromCoords(lat, lng, { hubType, limit }),
      });
      return;
    }

    res.json({
      location: locationName,
      lat,
      lng,
      airports: findNearestHubsFromCoords(lat, lng, { hubType: 'airport', limit }),
      railwayStations: findNearestHubsFromCoords(lat, lng, { hubType: 'railway_station', limit }),
      busTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'bus_terminal', limit }),
      ferryTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'ferry_terminal', limit: 2, maxRadiusKm: 180 }),
    });
  })
);

apiRouter.post(
  '/transport/discover',
  asyncHandler(async (req, res) => {
    const parsed = discoverTransportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid origin and destination are required.', details: parsed.error.flatten() });
      return;
    }
    const report = await discoverMultimodalJourneys(parsed.data);
    res.json(report);
  })
);

apiRouter.get(
  '/transport/discover',
  asyncHandler(async (req, res) => {
    const origin = typeof req.query['origin'] === 'string' ? req.query['origin'].trim() : '';
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    if (!origin || !destination) {
      res.status(400).json({ error: 'Both origin and destination query parameters are required.' });
      return;
    }
    const report = await discoverMultimodalJourneys({ origin, destination });
    res.json(report);
  })
);

apiRouter.post(
  '/india/seed',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await ensureIndiaCatalogSeeded(true);
    res.json(result);
  })
);

// Phase 5: Incredible India, ICPB Directory, IRCTC TIES v2.1 Policy, Ferries & Multi-Provider Comparison
apiRouter.use('/', phase5Router);

// Phase 6: Global Destination Video Explorer & Global Interactive Maps
apiRouter.use('/', phase6Router);

// Phase 7: India-Wide Temple & Sacred Heritage Explorer + Global Countries (ISO 3166-1)
apiRouter.use('/', phase7Router);

// Phase 8: Security Dashboard, RBAC Role Management, Privacy Export/Deletion, Sessions & Signed Document URLs
apiRouter.use('/', securityRouter);

// Phase 9: Safety Center, Consent Location Sharing, Notification Prefs, Travel Passport/Journal, Invoices & AI Vision
apiRouter.use('/', superAppRouter);

// Weather & Geocoding (Google Maps Platform Weather API primary, transparent Open-Meteo fallback)
apiRouter.use('/', weatherRouter);

// Free End-to-End 3D Map Platform & Grounded RAG Assistant (strictly zero-cost providers)
apiRouter.use('/', globe3dRouter);

// Phase 11: Model Context Protocol (MCP) Ecosystem & Admin Control Center
apiRouter.use('/', mcpRouter);

// Phase 1 RAG Knowledge Base Management, Metadata Search & Safe Readiness Health
apiRouter.use('/', ragRouter);

// Phase 2 AI Intelligence Layer: Conversations, Budget, Optimizer, Price Alerts & Admin Monitoring
apiRouter.use('/', phase2AiRouter);

// Phase 3 Complete Maps, 3D Global Exploration, India 28+8, Multi-Stop Routing & Offline Packs
apiRouter.use('/', phase3GeospatialRouter);

// Phase 4 Smart Travel Companion: Translator, Phrasebook, AI Camera, Reminders, Checklists & Admin
apiRouter.use('/', phase4CompanionRouter);

// Phase 5 Social Travel Ecosystem: Community Feed, Profiles, Groups, SSE Chat, Splits, Reviews, Rewards & Moderation
apiRouter.use('/', socialEcosystemRouter);

// YatraSaathi AI — Smart AI Trip Planner (RAG + MCP + Agent Orchestration + Dynamic Replanning + Group Split)
apiRouter.use('/', smartPlannerRouter);




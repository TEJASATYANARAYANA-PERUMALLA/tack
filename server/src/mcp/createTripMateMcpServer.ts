import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  savedMapPlaces,
  trips,
  yatraItineraryItems,
  yatraTripChanges,
  yatraTrips,
} from '../../../src/db/schema.ts';
import { getTourismBoardByRegion } from '../../../src/data/icpbDirectory.ts';
import { getLocalGlobeCatalog } from '../../../src/utils/globeCatalog.ts';
import { getYouTubeApiKey } from '../config/env.ts';
import {
  queryActivitiesProviderAdapter,
  queryFlightProviderAdapter,
  queryHotelProviderAdapter,
  queryTrainProviderAdapter,
} from '../providers/index.ts';
import {
  convertWithLiveOrReferenceFx,
  getExchangeRates,
} from '../services/currencyService.ts';
import {
  buildHonestStraightLineFallback,
  createGeocodingProvider,
  createPlacesProvider,
  createRoutingProvider,
  getPublicMapConfig,
} from '../services/mapProviders.ts';
import {
  createMapRagRetriever,
  isAllowedPlaceCategory,
} from '../services/mapRagService.ts';
import {
  getCountryDetail,
  searchTemples,
} from '../services/templeAndCountryService.ts';
import { searchDestinationVideos } from '../services/videoService.ts';
import {
  getWeatherByPlaceName,
  searchWeatherLocations,
} from '../services/weatherService.ts';
import { getMcpCallerContext, sanitizeMcpToolOutput } from './mcpSecurity.ts';
import {
  applyTargetedReplan,
  calculateSmartTripBudget,
  type SmartItineraryItem,
} from '../services/smartPlannerEngine.ts';

export type TripMateMcpScope =
  | 'all'
  | 'weather'
  | 'places_maps'
  | 'youtube'
  | 'knowledge'
  | 'trips'
  | 'currency'
  | 'transport';

function jsonContent(data: unknown) {
  const safe = sanitizeMcpToolOutput(data);
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(safe, null, 2),
      },
    ],
  };
}

function errorContent(code: string, message: string) {
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ error: code, message }),
      },
    ],
  };
}

/**
 * Builds a real official Model Context Protocol (MCP) server exposing TripMate AI's
 * zero-cost & authorized provider integrations as standard MCP tools, resources, and prompts.
 */
export function createTripMateMcpServer(scope: TripMateMcpScope = 'all'): McpServer {
  const server = new McpServer({
    name: scope === 'all' ? 'tripmate-mcp-core' : `tripmate-mcp-${scope}`,
    version: '1.0.0',
  });

  const includes = (target: Exclude<TripMateMcpScope, 'all'>) =>
    scope === 'all' || scope === target;

  // -------------------------------------------------------------------------
  // A. WEATHER MCP (reuses free Open-Meteo integration)
  // -------------------------------------------------------------------------
  if (includes('weather')) {
    server.registerTool(
      'weather_current_forecast',
      {
        title: 'Get Destination Weather & Forecast',
        description:
          'Fetch real current weather, hourly highlights, 7-day forecast, and outdoor travel advice using the free Open-Meteo API.',
        inputSchema: {
          destination: z.string().trim().min(2).max(120),
        },
      },
      async ({ destination }) => {
        try {
          const forecast = await getWeatherByPlaceName(destination, false, 'open-meteo');
          const c = forecast.current;
          const warnings: string[] = [];
          const cat = c.condition?.category ?? '';
          if (
            c.precipitationMm >= 0.5 ||
            (c.precipitationProbabilityPct !== null && c.precipitationProbabilityPct >= 60) ||
            ['drizzle', 'rain', 'freezing_rain', 'showers', 'thunderstorm'].includes(cat)
          ) {
            warnings.push(
              `Rain/drizzle expected (${c.condition?.label ?? 'wet weather'}, ${c.precipitationProbabilityPct ?? '—'}% chance) — carry an umbrella and plan indoor backups.`
            );
          }
          if (c.visibilityKm !== null && c.visibilityKm < 4) {
            warnings.push(`Reduced visibility (${c.visibilityKm} km) — allow extra travel time for scenic viewpoints.`);
          }
          if (c.windSpeedKmh >= 35) warnings.push('Strong winds — verify coastal/outdoor tour schedules.');
          if (c.uvIndex !== null && c.uvIndex >= 8) warnings.push('Very high UV index — use sunscreen and limit midday exposure.');
          if (c.temperatureC >= 38) warnings.push('Extreme heat — schedule outdoor sightseeing early morning or evening.');

          return jsonContent({
            source: forecast.attribution || 'Open-Meteo (Free, no API key)',
            location: forecast.location,
            fetchedAt: forecast.fetchedAt,
            current: forecast.current,
            daily7Day: forecast.daily.slice(0, 7),
            outdoorAdvice: warnings.length > 0 ? warnings : ['Weather conditions look generally suitable for outdoor sightseeing.'],
          });
        } catch (err) {
          return errorContent(
            'WEATHER_UNAVAILABLE',
            err instanceof Error ? err.message : 'Unable to fetch weather forecast.'
          );
        }
      }
    );

    server.registerTool(
      'weather_city_lookup',
      {
        title: 'Search Weather Locations',
        description: 'Look up verified city coordinates and timezone using Open-Meteo free geocoding.',
        inputSchema: {
          query: z.string().trim().min(2).max(100),
          limit: z.number().int().min(1).max(8).optional(),
        },
      },
      async ({ query, limit }) => {
        try {
          const res = await searchWeatherLocations(query, limit ?? 5, 'open-meteo');
          return jsonContent({
            source: 'Open-Meteo Geocoding (Free)',
            query,
            results: res.results,
          });
        } catch (err) {
          return errorContent(
            'GEOCODE_UNAVAILABLE',
            err instanceof Error ? err.message : 'Location lookup failed.'
          );
        }
      }
    );

    server.registerPrompt(
      'weather_packing_prompt',
      {
        title: 'Weather-Aware Packing Checklist',
        description: 'Generate a concise packing and activity timing plan from live destination weather.',
        argsSchema: {
          destination: z.string().min(2),
          days: z.string().optional(),
        },
      },
      ({ destination, days }) => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call weather_current_forecast for "${destination}" and produce a ${days ?? '3'}-day packing checklist plus best morning/afternoon outdoor activity windows. Always cite the weather source and retrieval time.`,
            },
          },
        ],
      })
    );
  }

  // -------------------------------------------------------------------------
  // B. PLACES & MAPS MCP (OpenFreeMap / OpenStreetMap / OSRM zero-cost stack)
  // -------------------------------------------------------------------------
  if (includes('places_maps')) {
    server.registerTool(
      'places_search',
      {
        title: 'Search Places & Landmarks',
        description:
          'Search verified TripMate catalog destinations, temples, landmarks, and global cities via free Open-Meteo geocoding.',
        inputSchema: {
          query: z.string().trim().min(2).max(120),
          category: z.string().trim().max(40).optional(),
          limit: z.number().int().min(1).max(12).optional(),
        },
      },
      async ({ query, category, limit }) => {
        const cap = limit ?? 6;
        const cat = category && isAllowedPlaceCategory(category) ? category : undefined;
        const local = createPlacesProvider().search(query, cap, cat);
        const geo = await createGeocodingProvider().search(query, Math.min(5, cap));
        return jsonContent({
          providers: ['tripmate_local_catalog', 'open_meteo_geocode'],
          attribution: '© OpenStreetMap contributors · Open-Meteo Geocoding',
          localResults: local,
          globalGeocoding: geo.results,
          cacheHit: geo.cacheHit,
        });
      }
    );

    server.registerTool(
      'places_nearby',
      {
        title: 'Find Nearby Attractions',
        description: 'Find verified attractions, temples, airports, and landmarks near WGS84 coordinates.',
        inputSchema: {
          lat: z.number().finite().min(-90).max(90),
          lng: z.number().finite().min(-180).max(180),
          radiusKm: z.number().finite().min(1).max(150).optional(),
          limit: z.number().int().min(1).max(15).optional(),
        },
      },
      async ({ lat, lng, radiusKm, limit }) => {
        const nearby = createPlacesProvider().nearby({
          lat,
          lng,
          radiusKm: radiusKm ?? 25,
          limit: limit ?? 8,
        });
        return jsonContent({
          source: 'TripMate Verified Catalog (OpenStreetMap WGS84)',
          center: { lat, lng },
          radiusKm: radiusKm ?? 25,
          count: nearby.length,
          places: nearby.map((n) => ({
            ...n.place,
            distanceKm: Number(n.distanceKm.toFixed(2)),
          })),
        });
      }
    );

    server.registerTool(
      'maps_compute_route',
      {
        title: 'Compute Road Route',
        description:
          'Compute driving, walking, or cycling route via replaceable zero-cost OSRM routing (OpenStreetMap), with honest straight-line fallback.',
        inputSchema: {
          originLat: z.number().finite().min(-90).max(90),
          originLng: z.number().finite().min(-180).max(180),
          originName: z.string().trim().max(120).optional(),
          destLat: z.number().finite().min(-90).max(90),
          destLng: z.number().finite().min(-180).max(180),
          destName: z.string().trim().max(120).optional(),
          mode: z.enum(['driving', 'walking', 'cycling']).optional(),
        },
      },
      async ({ originLat, originLng, originName, destLat, destLng, destName, mode }) => {
        const waypoints = [
          { lat: originLat, lng: originLng, label: originName ?? 'Origin' },
          { lat: destLat, lng: destLng, label: destName ?? 'Destination' },
        ];
        const router = createRoutingProvider();
        const result = await router.computeRoutes({
          waypoints,
          mode: mode ?? 'driving',
          alternatives: false,
        });
        if (!result.ok || result.routes.length === 0) {
          const fallback = buildHonestStraightLineFallback(
            waypoints,
            result.message ?? 'Routing service unavailable'
          );
          return jsonContent({
            isRoadRouted: false,
            fallbackReason: result.message,
            route: fallback,
          });
        }
        const primary = result.routes[0];
        return jsonContent({
          provider: router.name,
          isPublicDemo: router.isPublicDemo,
          cacheHit: result.cacheHit,
          isRoadRouted: true,
          distanceMeters: primary.distanceMeters,
          durationSeconds: primary.durationSeconds,
          travelMode: primary.travelMode,
          stepsPreview: primary.steps.slice(0, 10),
          disclaimer: primary.disclaimer,
        });
      }
    );

    server.registerResource(
      'destinations-catalog',
      'tripmate://catalog/destinations',
      {
        title: 'TripMate Verified Destinations Catalog',
        description: 'Sample summary of verified cities, monuments, and coordinates used by TripMate 3D Explorer.',
        mimeType: 'application/json',
      },
      async (uri) => {
        const items = getLocalGlobeCatalog().slice(0, 40).map((p) => ({
          id: p.id,
          name: p.name,
          city: p.city,
          country: p.country,
          category: p.category,
          lat: p.lat,
          lng: p.lng,
          sourceName: p.sourceName,
        }));
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ count: getLocalGlobeCatalog().length, sample: items }, null, 2),
            },
          ],
        };
      }
    );
  }

  // -------------------------------------------------------------------------
  // C. YOUTUBE MCP (server-side YOUTUBE_API_KEY only; never exposed)
  // -------------------------------------------------------------------------
  if (includes('youtube')) {
    server.registerTool(
      'youtube_search_travel_guides',
      {
        title: 'Search YouTube Travel Guides',
        description:
          'Search verified embeddable YouTube travel guide videos via TripMate backend (reads YOUTUBE_API_KEY strictly from server Secrets).',
        inputSchema: {
          destination: z.string().trim().min(2).max(100),
          category: z.string().trim().max(60).optional(),
          language: z.string().trim().max(8).optional(),
        },
      },
      async ({ destination, category, language }) => {
        const hasKey = Boolean(getYouTubeApiKey());
        const res = await searchDestinationVideos({
          destination,
          category: category ?? 'complete-travel-guide',
          language: language ?? 'en',
          provider: 'youtube',
        });
        return jsonContent({
          youtubeApiConfigured: hasKey,
          status: res.primaryStatus,
          queryUsed: res.queryUsed,
          videos: res.videos.slice(0, 6).map((v) => ({
            title: v.title,
            description: v.description.slice(0, 220),
            channelName: v.channelName,
            thumbnailUrl: v.thumbnailUrl,
            originalVideoUrl: v.originalVideoUrl,
            duration: v.duration,
            provider: v.provider,
            isOfficialVerified: v.isOfficialVerified,
          })),
          providers: res.providers,
        });
      }
    );
  }

  // -------------------------------------------------------------------------
  // D. TRAVEL KNOWLEDGE MCP (cooperates with PostgreSQL RAG + catalog DBs)
  // -------------------------------------------------------------------------
  if (includes('knowledge')) {
    server.registerTool(
      'knowledge_rag_search',
      {
        title: 'Search Travel Knowledge Base (RAG)',
        description:
          'Query TripMate’s grounded PostgreSQL RAG knowledge store for destinations, temples, monuments, and travel context. Never a substitute for live weather or pricing.',
        inputSchema: {
          query: z.string().trim().min(2).max(200),
          limit: z.number().int().min(1).max(10).optional(),
        },
      },
      async ({ query, limit }) => {
        const hits = await createMapRagRetriever().retrieve(query, limit ?? 6);
        return jsonContent({
          engine: 'postgresql-rag-lexical-hybrid',
          count: hits.length,
          chunks: hits.map((h) => ({
            title: h.title,
            entityType: h.entityType,
            city: h.city,
            country: h.country,
            content: h.content,
            sourceName: h.sourceName,
            sourceUrl: h.sourceUrl,
            lat: h.lat,
            lng: h.lng,
          })),
        });
      }
    );

    server.registerTool(
      'knowledge_country_info',
      {
        title: 'Get Country Travel Reference',
        description: 'Look up verified ISO 3166-1 country details, attractions, and travel tips from TripMate PostgreSQL database.',
        inputSchema: {
          isoCode: z.string().trim().min(2).max(3),
        },
      },
      async ({ isoCode }) => {
        const detail = await getCountryDetail(isoCode.toUpperCase());
        if (!detail) {
          return errorContent('NOT_FOUND', `No country record found for ISO code "${isoCode}".`);
        }
        return jsonContent({ source: 'TripMate PostgreSQL ISO 3166-1 Catalog', detail });
      }
    );

    server.registerTool(
      'knowledge_temples_search',
      {
        title: 'Search Temples & Pilgrimage Sites',
        description: 'Search India temples, sacred heritage destinations, and state-wise pilgrimage listings.',
        inputSchema: {
          query: z.string().trim().max(100).optional(),
          state: z.string().trim().max(80).optional(),
          limit: z.number().int().min(1).max(15).optional(),
        },
      },
      async ({ query, state, limit }) => {
        const rows = await searchTemples({ q: query, stateCode: state });
        return jsonContent({
          source: 'TripMate India Temples & Sacred Heritage DB',
          count: Math.min(rows.items.length, limit ?? 8),
          temples: rows.items.slice(0, limit ?? 8),
        });
      }
    );

    server.registerTool(
      'knowledge_tourism_boards',
      {
        title: 'Official State Tourism Board Lookup',
        description: 'Find official Indian state/UT tourism board portal links from the ICPB directory.',
        inputSchema: {
          region: z.string().trim().min(2).max(80),
        },
      },
      async ({ region }) => {
        const board = getTourismBoardByRegion(region);
        return jsonContent({
          source: 'ICPB Official Tourism Board Directory',
          found: Boolean(board),
          board,
        });
      }
    );

    server.registerResource(
      'irctc-ties-policy',
      'tripmate://policy/irctc-ties',
      {
        title: 'IRCTC TIES v2.1 Policy Summary',
        description: 'Reference note clarifying enquiry-only scope of IRCTC TIES integration.',
        mimeType: 'application/json',
      },
      async (uri) => ({
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                edition: '2025',
                version: '2.1',
                effectiveDate: '2025-09-20',
                scope: 'Enquiry-only information policy. Does NOT authorize ticket booking or payment.',
              },
              null,
              2
            ),
          },
        ],
      })
    );

    server.registerPrompt(
      'plan_trip_prompt',
      {
        title: 'Multi-Day Travel Planner Prompt',
        description: 'Structured template combining RAG destination facts, weather, attractions, and YouTube guides.',
        argsSchema: {
          destination: z.string().min(2),
          days: z.string().optional(),
          budgetInr: z.string().optional(),
        },
      },
      ({ destination, days, budgetInr }) => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Plan a practical ${days ?? '3'}-day trip to ${destination}${budgetInr ? ` with budget ₹${budgetInr}` : ''}. Use knowledge_rag_search, weather_current_forecast, places_search, and youtube_search_travel_guides when available. Never invent live prices or bookings.`,
            },
          },
        ],
      })
    );
  }

  // -------------------------------------------------------------------------
  // E. PERSONAL TRIP MCP (strict server-verified caller ownership; NEVER trusts LLM userId)
  // -------------------------------------------------------------------------
  if (includes('trips')) {
    server.registerTool(
      'trips_list_mine',
      {
        title: 'List Authenticated User Trips',
        description: 'List saved trips belonging strictly to the currently authenticated TripMate user.',
        inputSchema: {},
      },
      async () => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to view your saved trips.');
        }
        const rows = await db
          .select({
            id: trips.id,
            title: trips.title,
            destinationName: trips.destinationName,
            origin: trips.origin,
            departureDate: trips.departureDate,
            returnDate: trips.returnDate,
            days: trips.days,
            totalBudgetInr: trips.totalBudgetInr,
            status: trips.status,
          })
          .from(trips)
          .where(and(eq(trips.userId, caller.userId), eq(trips.isGroupTrip, false)))
          .orderBy(desc(trips.updatedAt))
          .limit(20);
        return jsonContent({ count: rows.length, trips: rows });
      }
    );

    server.registerTool(
      'trips_get_itinerary',
      {
        title: 'Get Saved Trip Itinerary',
        description: 'Fetch itinerary details for one trip owned by the authenticated user.',
        inputSchema: {
          tripId: z.string().uuid(),
        },
      },
      async ({ tripId }) => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to view trip itineraries.');
        }
        const [row] = await db
          .select()
          .from(trips)
          .where(and(eq(trips.id, tripId), eq(trips.userId, caller.userId)))
          .limit(1);
        if (!row) {
          return errorContent('NOT_FOUND', 'Trip not found or access denied.');
        }
        return jsonContent({
          id: row.id,
          title: row.title,
          destinationName: row.destinationName,
          origin: row.origin,
          days: row.days,
          totalBudgetInr: Number(row.totalBudgetInr),
          itinerary: row.itineraryJson,
          status: row.status,
        });
      }
    );

    server.registerTool(
      'places_list_saved',
      {
        title: 'List Saved Map Places',
        description: 'Return bookmarked places belonging strictly to the signed-in user.',
        inputSchema: {},
      },
      async () => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to view saved places.');
        }
        const rows = await db
          .select()
          .from(savedMapPlaces)
          .where(eq(savedMapPlaces.userId, caller.userId))
          .orderBy(desc(savedMapPlaces.createdAt))
          .limit(50);
        return jsonContent({ count: rows.length, savedPlaces: rows });
      }
    );

    server.registerTool(
      'places_save_bookmark',
      {
        title: 'Save Place Bookmark (Requires Confirmation)',
        description:
          'Save a verified place to the authenticated user’s saved places. MUST pass confirmed=true after explicit user confirmation.',
        inputSchema: {
          name: z.string().trim().min(2).max(120),
          city: z.string().trim().max(100).optional(),
          country: z.string().trim().max(100).optional(),
          lat: z.number().finite().min(-90).max(90),
          lng: z.number().finite().min(-180).max(180),
          category: z.string().trim().max(40).optional(),
          notes: z.string().trim().max(400).optional(),
          confirmed: z.boolean(),
        },
      },
      async ({ name, city, country, lat, lng, category, notes, confirmed }) => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to save places to your account.');
        }
        if (!confirmed) {
          return jsonContent({
            status: 'CONFIRMATION_REQUIRED',
            message: `Please confirm that you want to save "${name}" (${lat.toFixed(4)}, ${lng.toFixed(4)}) to your account.`,
          });
        }
        const placeKey = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${lat.toFixed(2)}-${lng.toFixed(2)}`;
        const [saved] = await db
          .insert(savedMapPlaces)
          .values({
            userId: caller.userId,
            placeKey,
            name,
            subtitle: [city, country].filter(Boolean).join(', '),
            city: city ?? '',
            country: country ?? '',
            category: category ?? 'attraction',
            lat,
            lng,
            notes: notes ?? '',
            sourceName: 'TripMate MCP Verified Action',
          })
          .onConflictDoUpdate({
            target: [savedMapPlaces.userId, savedMapPlaces.placeKey],
            set: { name, notes: notes ?? '' },
          })
          .returning();
        return jsonContent({ status: 'SAVED', savedPlace: saved });
      }
    );

    server.registerTool(
      'yatra_calculate_budget',
      {
        title: 'Calculate Smart Trip Budget (Deterministic)',
        description:
          'Programmatically compute exact INR trip budget totals across transportation, accommodation, food, entry tickets, and other items with zero AI arithmetic or double-counting.',
        inputSchema: {
          travelers: z.number().int().min(1).max(20),
          budgetInr: z.number().finite().positive().max(10_000_000),
          items: z
            .array(
              z.object({
                title: z.string().max(160),
                costInr: z.number().finite().min(0).max(5_000_000),
                costScope: z.enum(['per_person', 'group']),
                budgetBucket: z.enum([
                  'transportation',
                  'accommodation',
                  'food',
                  'entry_tickets_activities',
                  'other',
                ]),
                status: z.enum(['planned', 'replaced', 'skipped']).optional(),
              })
            )
            .min(1)
            .max(120),
        },
      },
      async ({ travelers, budgetInr, items }) => {
        const normalized: SmartItineraryItem[] = items.map((it, idx) => ({
          id: `calc-${idx}`,
          dayNumber: 1,
          slot: 'Morning',
          sortOrder: idx,
          title: it.title,
          category: 'culture',
          description: '',
          indoor: true,
          durationMinutes: 60,
          costInr: it.costInr,
          costScope: it.costScope,
          budgetBucket: it.budgetBucket,
          isEstimated: true,
          lat: null,
          lng: null,
          distanceFromPrevKm: null,
          travelMinutesFromPrev: null,
          distanceSource: 'none',
          sourceName: 'YatraSaathi Budget Engine',
          status: it.status ?? 'planned',
        }));
        const breakdown = calculateSmartTripBudget(normalized, travelers, budgetInr);
        return jsonContent(breakdown);
      }
    );

    server.registerTool(
      'yatra_replan_trip',
      {
        title: 'Targeted Smart Trip Replan (Preview)',
        description:
          'Generate a targeted itinerary replan preview (weather, preference, budget, or time change) for an owned YatraSaathi trip. Modifies only affected days and preserves unaffected stops.',
        inputSchema: {
          tripId: z.string().uuid(),
          changeType: z.enum(['weather_replan', 'preference_change', 'budget_change', 'time_change']),
          targetDay: z.number().int().min(1).max(10).optional(),
          newBudgetInr: z.number().finite().positive().max(10_000_000).optional(),
          reason: z.string().trim().max(240).optional(),
        },
      },
      async ({ tripId, changeType, targetDay, newBudgetInr, reason }) => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to replan a saved trip.');
        }
        const [trip] = await db
          .select()
          .from(yatraTrips)
          .where(and(eq(yatraTrips.id, tripId), eq(yatraTrips.userId, caller.userId)))
          .limit(1);
        if (!trip) {
          return errorContent('NOT_FOUND', 'Smart trip not found or access denied.');
        }
        const dbItems = await db
          .select()
          .from(yatraItineraryItems)
          .where(eq(yatraItineraryItems.tripId, trip.id));
        const items: SmartItineraryItem[] = dbItems.map((row) => ({
          id: row.id,
          dayNumber: row.dayNumber,
          slot: row.slot as SmartItineraryItem['slot'],
          sortOrder: row.sortOrder,
          title: row.title,
          category: row.category as SmartItineraryItem['category'],
          description: row.description,
          indoor: row.indoor,
          durationMinutes: row.durationMinutes,
          costInr: Number(row.costInr),
          costScope: row.costScope as SmartItineraryItem['costScope'],
          budgetBucket: row.budgetBucket as SmartItineraryItem['budgetBucket'],
          isEstimated: row.isEstimated,
          lat: row.lat != null ? Number(row.lat) : null,
          lng: row.lng != null ? Number(row.lng) : null,
          distanceFromPrevKm: row.distanceFromPrevKm != null ? Number(row.distanceFromPrevKm) : null,
          travelMinutesFromPrev: row.travelMinutesFromPrev ?? null,
          distanceSource: row.distanceSource as SmartItineraryItem['distanceSource'],
          sourceName: row.sourceName,
          status: row.status as SmartItineraryItem['status'],
          replanReason: row.replanReason,
        }));
        const preview = applyTargetedReplan({
          destination: trip.destination,
          items,
          travelers: trip.travelers,
          budgetInr: Number(trip.budgetInr),
          changeType,
          targetDay,
          newBudgetInr,
          reason,
        });
        return jsonContent({
          status: 'PREVIEW_ONLY',
          tripId: trip.id,
          destination: trip.destination,
          affectedDays: preview.affectedDays,
          changeType: preview.changeType,
          summary: preview.summary,
          budget: preview.budget,
          requiresConfirmation: true,
        });
      }
    );

    server.registerTool(
      'yatra_save_trip_change',
      {
        title: 'Apply & Save Smart Trip Change (Requires Confirmation)',
        description:
          'Commit a targeted itinerary change to PostgreSQL and log an audit history record. MUST pass confirmed=true after explicit user confirmation.',
        inputSchema: {
          tripId: z.string().uuid(),
          changeType: z.enum(['weather_replan', 'preference_change', 'budget_change', 'time_change']),
          targetDay: z.number().int().min(1).max(10).optional(),
          newBudgetInr: z.number().finite().positive().max(10_000_000).optional(),
          reason: z.string().trim().min(3).max(240),
          confirmed: z.boolean(),
        },
      },
      async ({ tripId, changeType, targetDay, newBudgetInr, reason, confirmed }) => {
        const caller = getMcpCallerContext();
        if (!caller.userId) {
          return errorContent('AUTH_REQUIRED', 'Sign in to save trip changes.');
        }
        if (!confirmed) {
          return jsonContent({
            status: 'CONFIRMATION_REQUIRED',
            message: 'Please confirm before saving these itinerary changes to your trip.',
          });
        }
        const [trip] = await db
          .select()
          .from(yatraTrips)
          .where(and(eq(yatraTrips.id, tripId), eq(yatraTrips.userId, caller.userId)))
          .limit(1);
        if (!trip) {
          return errorContent('NOT_FOUND', 'Smart trip not found or access denied.');
        }
        const dbItems = await db
          .select()
          .from(yatraItineraryItems)
          .where(eq(yatraItineraryItems.tripId, trip.id));
        const items: SmartItineraryItem[] = dbItems.map((row) => ({
          id: row.id,
          dayNumber: row.dayNumber,
          slot: row.slot as SmartItineraryItem['slot'],
          sortOrder: row.sortOrder,
          title: row.title,
          category: row.category as SmartItineraryItem['category'],
          description: row.description,
          indoor: row.indoor,
          durationMinutes: row.durationMinutes,
          costInr: Number(row.costInr),
          costScope: row.costScope as SmartItineraryItem['costScope'],
          budgetBucket: row.budgetBucket as SmartItineraryItem['budgetBucket'],
          isEstimated: row.isEstimated,
          lat: row.lat != null ? Number(row.lat) : null,
          lng: row.lng != null ? Number(row.lng) : null,
          distanceFromPrevKm: row.distanceFromPrevKm != null ? Number(row.distanceFromPrevKm) : null,
          travelMinutesFromPrev: row.travelMinutesFromPrev ?? null,
          distanceSource: row.distanceSource as SmartItineraryItem['distanceSource'],
          sourceName: row.sourceName,
          status: row.status as SmartItineraryItem['status'],
          replanReason: row.replanReason,
        }));
        const result = applyTargetedReplan({
          destination: trip.destination,
          items,
          travelers: trip.travelers,
          budgetInr: Number(trip.budgetInr),
          changeType,
          targetDay,
          newBudgetInr,
          reason,
        });

        for (const item of result.updatedItems) {
          await db
            .update(yatraItineraryItems)
            .set({
              title: item.title,
              category: item.category,
              description: item.description,
              indoor: item.indoor,
              durationMinutes: item.durationMinutes,
              costInr: item.costInr.toFixed(2),
              lat: item.lat != null ? item.lat.toFixed(6) : null,
              lng: item.lng != null ? item.lng.toFixed(6) : null,
              distanceFromPrevKm:
                item.distanceFromPrevKm != null ? item.distanceFromPrevKm.toFixed(2) : null,
              travelMinutesFromPrev: item.travelMinutesFromPrev ?? null,
              distanceSource: item.distanceSource,
              sourceName: item.sourceName,
              status: item.status,
              replanReason: item.replanReason ?? null,
            })
            .where(and(eq(yatraItineraryItems.id, item.id), eq(yatraItineraryItems.tripId, trip.id)));
        }

        await db
          .update(yatraTrips)
          .set({
            budgetInr: result.budget.budgetInr.toFixed(2),
            totalCostInr: result.budget.total_cost_inr.toFixed(2),
            remainingBudgetInr: result.budget.remaining_budget_inr.toFixed(2),
            withinBudget: result.budget.within_budget,
            replanned: true,
            budgetBreakdownJson: result.budget as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          })
          .where(eq(yatraTrips.id, trip.id));

        const [changeRow] = await db
          .insert(yatraTripChanges)
          .values({
            tripId: trip.id,
            userId: caller.userId,
            changeType: result.changeType,
            affectedDaysJson: result.affectedDays,
            reason: result.reason,
            summary: result.summary,
            beforeSnapshotJson: result.beforeSnapshot as unknown as Array<Record<string, unknown>>,
            afterSnapshotJson: result.afterSnapshot as unknown as Array<Record<string, unknown>>,
            mcpToolsJson: [{ toolName: 'yatra_save_trip_change', serverKey: 'tripmate-trips' }],
          })
          .returning();

        return jsonContent({
          status: 'APPLIED',
          changeId: changeRow.id,
          affectedDays: result.affectedDays,
          summary: result.summary,
          budget: result.budget,
        });
      }
    );
  }

  // -------------------------------------------------------------------------
  // F. CURRENCY MCP (reuses existing FX service with source + retrieval time)
  // -------------------------------------------------------------------------
  if (includes('currency')) {
    server.registerTool(
      'currency_convert',
      {
        title: 'Convert Travel Currency',
        description:
          'Convert amounts between supported travel currencies with live or labeled reference exchange rates and retrieval timestamp.',
        inputSchema: {
          amount: z.number().finite().positive().max(100_000_000),
          from: z.string().trim().length(3),
          to: z.string().trim().length(3),
        },
      },
      async ({ amount, from, to }) => {
        try {
          const result = await convertWithLiveOrReferenceFx({ amount, from, to });
          return jsonContent(result);
        } catch (err) {
          return errorContent(
            'CONVERSION_FAILED',
            err instanceof Error ? err.message : 'Currency conversion failed.'
          );
        }
      }
    );

    server.registerTool(
      'currency_rates',
      {
        title: 'Get Exchange Rate Snapshot',
        description: 'Retrieve current FX snapshot, source label, and timestamp.',
        inputSchema: {},
      },
      async () => {
        const snapshot = await getExchangeRates();
        return jsonContent(snapshot);
      }
    );
  }

  // -------------------------------------------------------------------------
  // G. TRANSPORT & BOOKING MCP (honest read-only adapters; NEVER fabricates inventory)
  // -------------------------------------------------------------------------
  if (includes('transport')) {
    server.registerTool(
      'transport_search_availability',
      {
        title: 'Check Authorized Transport / Stay Availability',
        description:
          'Query configured real travel provider adapters (flight, train, hotel, activity). Never invents prices, inventory, or bookings.',
        inputSchema: {
          mode: z.enum(['flight', 'train', 'hotel', 'activity']),
          origin: z.string().trim().max(80).optional(),
          destination: z.string().trim().max(80).optional(),
        },
      },
      async ({ mode, origin, destination }) => {
        if (mode === 'flight') {
          const r = await queryFlightProviderAdapter({
            origin: origin ?? 'BLR',
            destination: destination ?? 'HYD',
          });
          return jsonContent({
            mode,
            provider: r.provider,
            status: r.status,
            source: r.source,
            message: r.message,
            results: r.data ?? [],
            bookingAllowed: false,
            notice: 'Read-only search. Explicit user confirmation and configured payment credentials are required for bookings.',
          });
        }
        if (mode === 'train') {
          const r = await queryTrainProviderAdapter({
            origin: origin ?? 'HYB',
            destination: destination ?? 'MAS',
          });
          return jsonContent({
            mode,
            provider: r.provider,
            status: r.status,
            source: r.source,
            message: r.message,
            results: r.data ?? [],
            bookingAllowed: false,
          });
        }
        if (mode === 'hotel') {
          const r = await queryHotelProviderAdapter({ city: destination ?? origin });
          return jsonContent({
            mode,
            provider: r.provider,
            status: r.status,
            source: r.source,
            message: r.message,
            results: r.data ?? [],
            bookingAllowed: false,
          });
        }
        const r = await queryActivitiesProviderAdapter({ destination: destination ?? origin });
        return jsonContent({
          mode,
          provider: r.provider,
          status: r.status,
          source: r.source,
          message: r.message,
          results: r.data ?? [],
          bookingAllowed: false,
        });
      }
    );

    server.registerResource(
      'providers-config-summary',
      'tripmate://config/providers',
      {
        title: 'Zero-Secret Provider Configuration Summary',
        description: 'Shows which free and optional paid TripMate providers are configured (never leaks secrets).',
        mimeType: 'application/json',
      },
      async (uri) => ({
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                maps3d: getPublicMapConfig().tiles.providerName,
                terrain: getPublicMapConfig().terrain.providerName,
                routing: getPublicMapConfig().routing.providerName,
                youtubeApiConfigured: Boolean(getYouTubeApiKey()),
                weatherFreeProvider: 'Open-Meteo (no API key required)',
              },
              null,
              2
            ),
          },
        ],
      })
    );
  }

  return server;
}

import { z } from 'zod';
import { eq, and, desc } from 'drizzle-orm';
import {
  DESTINATIONS,
  HOTELS,
  FLIGHTS,
  TRAINS,
  BUSES,
  CAR_RENTALS,
  ACTIVITIES,
} from '../../../src/data/demoData.ts';
import { db } from '../../../src/db/index.ts';
import { bookings, trips } from '../../../src/db/schema.ts';
import { buildBudgetFittedTripPlan } from '../services/plannerService.ts';
import { computeRoutesServer, isServerMapsConfigured } from '../services/mapsService.ts';
import {
  queryFlightProviderAdapter,
  queryTrainProviderAdapter,
  queryBusProviderAdapter,
  queryHotelProviderAdapter,
  queryActivitiesProviderAdapter,
  queryCarRentalProviderAdapter,
} from '../providers/index.ts';
import { sanitizeExternalText } from '../providers/types.ts';
import { calculateTripBudget } from '../../../src/utils/calculations.ts';
import { convertWithLiveOrReferenceFx } from '../services/currencyService.ts';
import { findTravelInfoByQuery } from '../../../src/data/travelInfo.ts';
import { filterIndiaCatalog, getIndiaCoverageSummary } from '../../../src/data/indiaCatalog.ts';
import {
  resolveUniversalLocation,
  findNearestHubsFromCoords,
  discoverMultimodalJourneys,
} from '../services/transportDiscoveryService.ts';
import { ICPB_STATE_TOURISM_BOARDS, getTourismBoardByRegion } from '../../../src/data/icpbDirectory.ts';
import { INCREDIBLE_INDIA_ATTRACTIONS } from '../../../src/data/incredibleIndiaRef.ts';
import { VERIFIED_FERRY_ROUTES } from '../../../src/data/ferryCatalog.ts';
import { IRCTC_EXTERNAL_BOOKING_URL, IRCTC_TIES_POLICY_METADATA } from '../providers/irctcTiesAdapter.ts';
import { searchDestinationVideos } from '../services/videoService.ts';
import { getMapsProviderExplicitStatus } from '../services/mapsService.ts';
import { env } from '../config/env.ts';

export const ALLOWED_AGENT_TOOLS = new Set([
  'search_flights',
  'search_trains',
  'search_buses',
  'search_car_rentals',
  'search_hotels',
  'search_activities',
  'search_destinations',
  'search_india_catalog',
  'resolve_location',
  'find_nearby_hubs',
  'discover_multimodal_transport',
  'get_tourism_boards',
  'search_official_attractions',
  'get_rail_ties_policy',
  'search_ferry_routes',
  'calculate_route',
  'calculate_trip_budget',
  'generate_itinerary',
  'validate_itinerary',
  'optimize_trip_budget',
  'get_saved_trips',
  'save_trip',
  'update_trip',
  'get_booking_status',
  'convert_currency',
  'get_travel_info',
  'search_destination_videos',
  'get_media_provider_status',
]);

export const agentToolDeclarations = [
  {
    type: 'function' as const,
    name: 'search_flights',
    description: 'Search flights between two cities. Always returns whether results are live or estimated demo fares.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
        maxPriceINR: { type: 'number' },
      },
      required: ['origin', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_trains',
    description: 'Search Indian rail connections (authorized partner only, no scraping).',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
      },
      required: ['origin', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_buses',
    description: 'Search intercity AC sleeper and seater buses.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
      },
      required: ['origin', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_car_rentals',
    description: 'Search car rentals by city or category.',
    parameters: {
      type: 'object',
      properties: {
        city: { type: 'string' },
        category: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_hotels',
    description: 'Search hotels and stays by city and maximum nightly budget in INR.',
    parameters: {
      type: 'object',
      properties: {
        city: { type: 'string' },
        maxPricePerNightINR: { type: 'number' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_activities',
    description: 'Search local activities and experiences by destination or category.',
    parameters: {
      type: 'object',
      properties: {
        destination: { type: 'string' },
        category: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_destinations',
    description: 'Search both featured global/Indian guides and the complete 28-state, 8-UT India destination catalog (including aliases and regional scripts).',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        maxDailyBudgetINR: { type: 'number' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_india_catalog',
    description: 'Filter curated Indian destinations across all 28 states and 8 union territories by query, state code, district, category, popular flag, or hidden gems.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        stateCode: { type: 'string' },
        district: { type: 'string' },
        category: { type: 'string' },
        hiddenGemsOnly: { type: 'boolean' },
        popularOnly: { type: 'boolean' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'resolve_location',
    description: 'Resolve ANY Indian city, district, town, village, regional-script name (Telugu/Hindi/Tamil/Kannada/Malayalam/Bengali), or global city into coordinates and state/district metadata, flagging ambiguous matches.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'find_nearby_hubs',
    description: 'Find the nearest verified Indian airports (IATA), railway stations (IR codes), bus terminals, and ferry ports for any Indian destination or coordinate pair.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        lat: { type: 'number' },
        lng: { type: 'number' },
        hubType: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'discover_multimodal_transport',
    description: 'Discover realistic multi-modal journey sequences (Train + Road Transfer, Flight + Taxi/Ferry, Bus + Local Transfer, Road Drive) between ANY origin and destination using verified hub coordinates and honest provider status codes.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
      },
      required: ['origin', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_tourism_boards',
    description: 'Look up official Indian State and UT tourism board websites from the ICPB directory (reference portal only, not a booking API).',
    parameters: {
      type: 'object',
      properties: {
        region: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_official_attractions',
    description: 'Search Incredible India-referenced national parks, heritage sites, religious landmarks, and nature/adventure attractions.',
    parameters: {
      type: 'object',
      properties: {
        stateCode: { type: 'string' },
        attractionType: { type: 'string' },
        query: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'get_rail_ties_policy',
    description: 'Return IRCTC TIES Policy (Edition 2025, Version 2.1) compliance status showing enquiry vs separate booking permission (TRAIN_BOOKING_NOT_CONFIGURED).',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'search_ferry_routes',
    description: 'Search verified reference coastal & island ferry corridors (Andaman, Lakshadweep, Goa, Kerala, Maharashtra, Assam) separately from unavailable live booking inventory.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        stateCode: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'calculate_route',
    description: 'Estimate multimodal travel options between an origin and destination.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
      },
      required: ['origin', 'destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'calculate_trip_budget',
    description: 'Calculate exact INR trip budget breakdown given transport, stay, travelers, and days.',
    parameters: {
      type: 'object',
      properties: {
        totalBudgetINR: { type: 'number' },
        transportFarePerPersonINR: { type: 'number' },
        hotelPricePerNightINR: { type: 'number' },
        nights: { type: 'number' },
        adults: { type: 'number' },
        children: { type: 'number' },
      },
      required: ['totalBudgetINR', 'transportFarePerPersonINR', 'hotelPricePerNightINR', 'nights', 'adults'],
    },
  },
  {
    type: 'function' as const,
    name: 'generate_itinerary',
    description: 'Generate a structured day-by-day budget-fitted itinerary using estimated prices.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string' },
        destination: { type: 'string' },
        totalBudgetINR: { type: 'number' },
        days: { type: 'number' },
        adults: { type: 'number' },
        travelStyle: { type: 'string' },
      },
      required: ['origin', 'destination', 'totalBudgetINR', 'days'],
    },
  },
  {
    type: 'function' as const,
    name: 'validate_itinerary',
    description: 'Validate a trip budget and plan for return transport, stay nights, transfers, meal breaks, emergency reserve, and shortfall alternatives.',
    parameters: {
      type: 'object',
      properties: {
        totalBudgetINR: { type: 'number' },
        transportFarePerPersonINR: { type: 'number' },
        hotelPricePerNightINR: { type: 'number' },
        nights: { type: 'number' },
        days: { type: 'number' },
        adults: { type: 'number' },
        hasReturnTransport: { type: 'boolean' },
        includesLocalTransfers: { type: 'boolean' },
      },
      required: ['totalBudgetINR', 'transportFarePerPersonINR', 'hotelPricePerNightINR', 'nights', 'days', 'adults'],
    },
  },
  {
    type: 'function' as const,
    name: 'optimize_trip_budget',
    description: 'Suggest concrete transport or accommodation swaps to bring a trip inside target INR budget.',
    parameters: {
      type: 'object',
      properties: {
        destination: { type: 'string' },
        totalBudgetINR: { type: 'number' },
        nights: { type: 'number' },
        adults: { type: 'number' },
      },
      required: ['destination', 'totalBudgetINR', 'nights', 'adults'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_saved_trips',
    description: 'List saved trips owned by the authenticated user.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'save_trip',
    description: 'Save a generated trip plan for the authenticated user.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        origin: { type: 'string' },
        destination: { type: 'string' },
        totalBudgetINR: { type: 'number' },
        days: { type: 'number' },
      },
      required: ['title', 'origin', 'destination', 'totalBudgetINR', 'days'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_trip',
    description: 'Update the title, status, or target budget of an existing saved trip owned by the user.',
    parameters: {
      type: 'object',
      properties: {
        tripId: { type: 'string' },
        title: { type: 'string' },
        totalBudgetINR: { type: 'number' },
        status: { type: 'string' },
      },
      required: ['tripId'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_booking_status',
    description: 'Look up booking status by booking reference for the authenticated user.',
    parameters: {
      type: 'object',
      properties: {
        reference: { type: 'string' },
      },
      required: ['reference'],
    },
  },
  {
    type: 'function' as const,
    name: 'convert_currency',
    description: 'Convert an amount between supported ISO currencies (INR, USD, EUR, GBP, AED, JPY, SGD, THB, AUD, CAD, CHF) with FX source disclosure.',
    parameters: {
      type: 'object',
      properties: {
        amount: { type: 'number' },
        fromCurrency: { type: 'string' },
        toCurrency: { type: 'string' },
      },
      required: ['amount', 'fromCurrency', 'toCurrency'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_travel_info',
    description: 'Retrieve reference international travel info (visa/entry guidance pointing to official portals, passport validity, local currency, timezone, languages, emergency contacts, transit, weather, customs).',
    parameters: {
      type: 'object',
      properties: {
        destinationOrCountry: { type: 'string' },
      },
      required: ['destinationOrCountry'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_destination_videos',
    description: 'Search verified destination travel videos across YouTube Data API v3, Vimeo, and Wikimedia Commons open media for ANY Indian or international destination. Always distinguishes verified results from MISSING_CREDENTIALS.',
    parameters: {
      type: 'object',
      properties: {
        destination: { type: 'string' },
        category: { type: 'string' },
        language: { type: 'string' },
      },
      required: ['destination'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_media_provider_status',
    description: 'Return explicit configuration status (MISSING_CREDENTIALS, CONFIGURED_NOT_TESTED, CONNECTED_AND_TESTED, etc.) for YouTube, Vimeo, Wikimedia Commons, and Google Maps Platform APIs.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

const searchPairSchema = z.object({
  origin: z.string().trim().min(1).max(120),
  destination: z.string().trim().min(1).max(120),
  maxPriceINR: z.number().finite().positive().optional(),
});

const hotelSearchSchema = z.object({
  city: z.string().trim().max(120).optional(),
  maxPricePerNightINR: z.number().finite().positive().optional(),
});

const budgetCalcSchema = z.object({
  totalBudgetINR: z.number().finite().positive(),
  transportFarePerPersonINR: z.number().finite().nonnegative(),
  hotelPricePerNightINR: z.number().finite().nonnegative(),
  nights: z.number().int().min(1).max(30),
  adults: z.number().int().min(1).max(20),
  children: z.number().int().min(0).max(15).default(0),
});

export async function executeAgentTool(
  toolName: string,
  rawArgs: unknown,
  userId: string
): Promise<{ status: 'ok' | 'not_configured' | 'error'; output: Record<string, unknown> }> {
  if (!ALLOWED_AGENT_TOOLS.has(toolName)) {
    return { status: 'error', output: { error: `Tool "${toolName}" is not permitted.` } };
  }

  try {
    switch (toolName) {
      case 'search_flights': {
        const args = searchPairSchema.parse(rawArgs);
        const adapter = await queryFlightProviderAdapter(args);
        if (adapter.status === 'OK' && adapter.data) {
          return {
            status: 'ok',
            output: {
              source: 'live',
              isLive: true,
              sourceProvider: adapter.provider,
              providerStatus: adapter.status,
              searchTimestamp: adapter.searchTimestamp,
              quoteExpiresAt: adapter.quoteExpiresAt,
              note: adapter.message,
              results: adapter.data.slice(0, 8).map((o) => ({
                providerRefId: o.providerRefId,
                title: sanitizeExternalText(o.title, 120),
                subtitle: sanitizeExternalText(o.subtitle ?? '', 80),
                price: o.price,
                quoteExpiresAt: o.quoteExpiresAt,
              })),
            },
          };
        }
        const matches = FLIGHTS.filter((f) => {
          const destMatch =
            f.destination.toLowerCase().includes(args.destination.toLowerCase()) ||
            f.origin.toLowerCase().includes(args.origin.toLowerCase());
          const priceMatch = args.maxPriceINR ? f.priceINR <= args.maxPriceINR : true;
          return destMatch && priceMatch;
        }).slice(0, 5);
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            isLive: false,
            sourceProvider: 'demo_catalog',
            providerStatus: adapter.status,
            searchTimestamp: adapter.searchTimestamp,
            quoteExpiresAt: null,
            note: adapter.message,
            results: (matches.length ? matches : FLIGHTS.slice(0, 3)).map((f) => ({
              flightNumber: f.flightNumber,
              airline: f.airline,
              route: `${f.origin} → ${f.destination}`,
              departureTime: f.departureTime,
              priceINR: f.priceINR,
              stops: f.stops,
            })),
          },
        };
      }
      case 'search_trains': {
        const args = searchPairSchema.parse(rawArgs);
        const adapter = await queryTrainProviderAdapter(args);
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            providerStatus: adapter.status,
            note: adapter.message,
            results: TRAINS.slice(0, 4).map((t) => ({
              trainNumber: t.trainNumber,
              trainName: t.trainName,
              route: `${t.originStation} → ${t.destinationStation}`,
              duration: t.durationLabel,
              sample3AFareINR: t.classes.find((c) => c.code === '3A')?.fareINR ?? t.classes[0]?.fareINR,
            })),
          },
        };
      }
      case 'search_buses': {
        const args = searchPairSchema.parse(rawArgs);
        const adapter = await queryBusProviderAdapter();
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            providerStatus: adapter.status,
            note: adapter.message,
            query: args,
            results: BUSES.slice(0, 4).map((b) => ({
              operator: b.operator,
              route: `${b.origin} → ${b.destination}`,
              type: b.busType,
              baseFareINR: b.baseFareINR,
            })),
          },
        };
      }
      case 'search_car_rentals': {
        const parsed = z.object({ city: z.string().optional(), category: z.string().optional() }).parse(rawArgs ?? {});
        const adapter = await queryCarRentalProviderAdapter();
        const list = CAR_RENTALS.filter((c) =>
          parsed.category ? c.category.toLowerCase().includes(parsed.category.toLowerCase()) : true
        ).slice(0, 4);
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            providerStatus: adapter.status,
            note: adapter.message,
            results: list.map((c) => ({
              model: `${c.brand} ${c.model}`,
              category: c.category,
              serviceType: c.serviceType,
              pricePerDayINR: c.pricePerDayINR,
            })),
          },
        };
      }
      case 'search_hotels': {
        const args = hotelSearchSchema.parse(rawArgs ?? {});
        const adapter = await queryHotelProviderAdapter();
        const matches = HOTELS.filter((h) => {
          const cityOk = args.city ? h.city.toLowerCase().includes(args.city.toLowerCase()) : true;
          const priceOk = args.maxPricePerNightINR ? h.pricePerNightINR <= args.maxPricePerNightINR : true;
          return cityOk && priceOk;
        }).slice(0, 5);
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            providerStatus: adapter.status,
            note: adapter.message,
            results: matches.map((h) => ({
              id: h.id,
              name: h.name,
              city: h.city,
              pricePerNightINR: h.pricePerNightINR,
              taxesPerNightINR: h.taxesPerNightINR,
              rating: h.rating,
            })),
          },
        };
      }
      case 'search_activities': {
        const args = z.object({ destination: z.string().optional(), category: z.string().optional() }).parse(rawArgs ?? {});
        const adapter = await queryActivitiesProviderAdapter();
        const matches = ACTIVITIES.filter((a) => {
          const dOk = args.destination ? a.destinationName.toLowerCase().includes(args.destination.toLowerCase()) : true;
          const cOk = args.category ? a.category.toLowerCase().includes(args.category.toLowerCase()) : true;
          return dOk && cOk;
        }).slice(0, 6);
        return {
          status: adapter.status === 'NOT_CONFIGURED' ? 'not_configured' : 'ok',
          output: {
            source: 'estimated_demo',
            providerStatus: adapter.status,
            note: adapter.message,
            results: matches.map((a) => ({
              title: a.title,
              destination: a.destinationName,
              category: a.category,
              priceINR: a.priceINR,
              durationHours: a.durationHours,
            })),
          },
        };
      }
      case 'search_destinations': {
        const args = z.object({ query: z.string().optional(), maxDailyBudgetINR: z.number().optional() }).parse(rawArgs ?? {});
        const qLower = args.query?.toLowerCase() ?? '';
        const matches = DESTINATIONS.filter((d) => {
          const qOk = qLower
            ? d.name.toLowerCase().includes(qLower) ||
              d.region.toLowerCase().includes(qLower) ||
              d.stateOrCountry.toLowerCase().includes(qLower) ||
              d.tagline.toLowerCase().includes(qLower)
            : true;
          const bOk = args.maxDailyBudgetINR ? d.avgDailyBudgetINR <= args.maxDailyBudgetINR : true;
          return qOk && bOk;
        });
        const indiaMatches = filterIndiaCatalog({ query: args.query })
          .filter((e) => (args.maxDailyBudgetINR ? e.avgDailyBudgetINR <= args.maxDailyBudgetINR : true))
          .slice(0, 12);
        return {
          status: 'ok',
          output: {
            source: 'curated_global_and_india_catalog',
            coverage: getIndiaCoverageSummary(),
            featuredResults: matches.map((d) => ({
              id: d.id,
              name: d.name,
              stateOrCountry: d.stateOrCountry,
              region: d.region,
              avgDailyBudgetINR: d.avgDailyBudgetINR,
              bestTimeToVisit: d.bestTimeToVisit,
              idealDurationDays: d.idealDurationDays,
            })),
            indiaCatalogResults: indiaMatches.map((e) => ({
              slug: e.slug,
              name: e.name,
              district: e.district,
              stateName: e.stateName,
              stateCode: e.stateCode,
              categories: e.categories,
              avgDailyBudgetINR: e.avgDailyBudgetINR,
              bestTime: e.bestTime,
              isHiddenGem: e.isHiddenGem,
            })),
          },
        };
      }
      case 'search_india_catalog': {
        const args = z
          .object({
            query: z.string().optional(),
            stateCode: z.string().optional(),
            district: z.string().optional(),
            category: z.string().optional(),
            hiddenGemsOnly: z.boolean().optional(),
            popularOnly: z.boolean().optional(),
          })
          .parse(rawArgs ?? {});
        const results = filterIndiaCatalog(args).slice(0, 20);
        return {
          status: 'ok',
          output: {
            source: 'india_wide_curated_catalog',
            coverage: getIndiaCoverageSummary(),
            totalMatches: results.length,
            results: results.map((e) => ({
              slug: e.slug,
              name: e.name,
              district: e.district,
              stateName: e.stateName,
              stateCode: e.stateCode,
              categories: e.categories,
              bestTime: e.bestTime,
              avgDailyBudgetINR: e.avgDailyBudgetINR,
              isHiddenGem: e.isHiddenGem,
              isPopular: e.isPopular,
            })),
          },
        };
      }
      case 'resolve_location': {
        const args = z.object({ query: z.string().trim().min(1).max(160) }).parse(rawArgs);
        const resolved = await resolveUniversalLocation(args.query);
        return {
          status: 'ok',
          output: {
            location: resolved,
          },
        };
      }
      case 'find_nearby_hubs': {
        const args = z
          .object({
            query: z.string().optional(),
            lat: z.number().finite().min(-90).max(90).optional(),
            lng: z.number().finite().min(-180).max(180).optional(),
            hubType: z.enum(['airport', 'railway_station', 'bus_terminal', 'ferry_terminal']).optional(),
          })
          .parse(rawArgs ?? {});
        let lat = args.lat ?? null;
        let lng = args.lng ?? null;
        let resolvedLabel = args.query ?? '';
        if ((lat === null || lng === null) && args.query) {
          const loc = await resolveUniversalLocation(args.query);
          lat = loc.lat;
          lng = loc.lng;
          resolvedLabel = loc.formattedAddress;
        }
        if (lat === null || lng === null) {
          return {
            status: 'ok',
            output: {
              found: false,
              message: 'Could not determine coordinates for that place yet. Ask the user to select the exact town/district from autocomplete.',
            },
          };
        }
        const hubs = args.hubType
          ? findNearestHubsFromCoords(lat, lng, { hubType: args.hubType, limit: 4 })
          : {
              airports: findNearestHubsFromCoords(lat, lng, { hubType: 'airport', limit: 3 }),
              railwayStations: findNearestHubsFromCoords(lat, lng, { hubType: 'railway_station', limit: 3 }),
              busTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'bus_terminal', limit: 3 }),
              ferryTerminals: findNearestHubsFromCoords(lat, lng, { hubType: 'ferry_terminal', limit: 2, maxRadiusKm: 180 }),
            };
        return {
          status: 'ok',
          output: {
            found: true,
            location: resolvedLabel,
            lat,
            lng,
            hubs,
            notice: 'Codes are verified reference data. Road transfer distance/time are straight-line heuristic estimates unless computed by Google Routes API.',
          },
        };
      }
      case 'discover_multimodal_transport': {
        const args = searchPairSchema.parse(rawArgs);
        const report = await discoverMultimodalJourneys({
          origin: args.origin,
          destination: args.destination,
        });
        return {
          status: 'ok',
          output: {
            origin: report.origin,
            destination: report.destination,
            straightLineDistanceKm: report.straightLineDistanceKm,
            originHubs: report.originHubs,
            destinationHubs: report.destinationHubs,
            providerStatuses: report.providerStatuses,
            journeys: report.journeys,
            disclaimer: report.disclaimer,
          },
        };
      }
      case 'calculate_route': {
        const args = searchPairSchema.parse(rawArgs);
        if (isServerMapsConfigured()) {
          const routeRes = await computeRoutesServer({
            origin: { address: args.origin },
            destination: { address: args.destination },
            travelMode: 'DRIVE',
          });
          if (routeRes.ok) {
            return {
              status: 'ok',
              output: {
                source: 'google_maps_routes_api',
                isLive: true,
                origin: args.origin,
                destination: args.destination,
                routes: routeRes.data,
                notice: 'Google Maps provides geographic routes only, not live ticket inventory.',
              },
            };
          }
        }
        return {
          status: 'ok',
          output: {
            source: 'estimated',
            isLive: false,
            origin: args.origin,
            destination: args.destination,
            options: [
              { mode: 'flight', estDuration: '2h 00m – 3h 00m', note: 'Fastest option; live schedule not configured.' },
              { mode: 'train', estDuration: '10h – 14h overnight', note: 'Best value for mid-budget plans.' },
              { mode: 'bus', estDuration: '10h – 12h overnight', note: 'Flexible AC sleeper alternative.' },
            ],
          },
        };
      }
      case 'calculate_trip_budget': {
        const args = budgetCalcSchema.parse(rawArgs);
        const breakdown = calculateTripBudget({
          totalBudgetINR: args.totalBudgetINR,
          transportFarePerPersonINR: args.transportFarePerPersonINR,
          hotelPricePerNightINR: args.hotelPricePerNightINR,
          hotelTaxesPerNightINR: Math.round(args.hotelPricePerNightINR * 0.12),
          nights: args.nights,
          adults: args.adults,
          children: args.children,
          itinerary: [],
          roundTrip: true,
        });
        return { status: 'ok', output: { source: 'calculated_estimate', breakdown } };
      }
      case 'validate_itinerary': {
        const args = z
          .object({
            totalBudgetINR: z.number().finite().positive(),
            transportFarePerPersonINR: z.number().finite().nonnegative(),
            hotelPricePerNightINR: z.number().finite().nonnegative(),
            nights: z.number().int().min(1).max(30),
            days: z.number().int().min(1).max(31),
            adults: z.number().int().min(1).max(20),
            hasReturnTransport: z.boolean().default(true),
            includesLocalTransfers: z.boolean().default(true),
          })
          .parse(rawArgs ?? {});

        const returnTransportCost = args.transportFarePerPersonINR * args.adults * (args.hasReturnTransport ? 2 : 1);
        const rooms = Math.max(1, Math.ceil(args.adults / 2));
        const stayCost = Math.round(args.hotelPricePerNightINR * 1.12 * args.nights * rooms);
        const mealsEst = 900 * args.adults * args.days;
        const localTransfersEst = args.includesLocalTransfers ? 700 * args.days : 0;
        const activityReserve = 600 * args.adults * args.days;
        const emergencyReserve = Math.round(args.totalBudgetINR * 0.1);
        const totalProjected = returnTransportCost + stayCost + mealsEst + localTransfersEst + activityReserve + emergencyReserve;
        const shortfallINR = Math.max(0, totalProjected - args.totalBudgetINR);

        const warnings: string[] = [];
        if (!args.hasReturnTransport) warnings.push('Return transport is not included in the budget.');
        if (!args.includesLocalTransfers) warnings.push('Airport/station transfers and local transit are not budgeted.');
        if (args.days !== args.nights + 1) warnings.push(`Check-in/out alignment: ${args.days} day(s) vs ${args.nights} night(s). Verify early check-in or late checkout.`);
        if (shortfallINR > 0) {
          warnings.push(`Budget shortfall of ₹${shortfallINR.toLocaleString('en-IN')} including a 10% emergency reserve.`);
        }

        return {
          status: 'ok',
          output: {
            source: 'calculated_validation',
            valid: shortfallINR === 0 && warnings.length === 0,
            shortfallINR,
            breakdownINR: {
              transportRoundTrip: returnTransportCost,
              stayWithEstTaxes: stayCost,
              mealsAndBreaksEst: mealsEst,
              localTransfersEst,
              activitiesEst: activityReserve,
              emergencyReserve10Pct: emergencyReserve,
              totalProjected,
              targetBudget: args.totalBudgetINR,
            },
            warnings,
            suggestions:
              shortfallINR > 0
                ? [
                    'Switch from flight to overnight 3A train or AC sleeper bus to reduce transport cost.',
                    'Choose a lower nightly-rate boutique/homestay option or shorten stay by 1 night.',
                  ]
                : ['Plan covers return transport, stay, meals, local transfers, and a 10% emergency reserve.'],
          },
        };
      }
      case 'get_saved_trips': {
        const rows = await db
          .select({
            id: trips.id,
            title: trips.title,
            destinationName: trips.destinationName,
            origin: trips.origin,
            departureDate: trips.departureDate,
            days: trips.days,
            totalBudgetInr: trips.totalBudgetInr,
            status: trips.status,
            priceSource: trips.priceSource,
          })
          .from(trips)
          .where(eq(trips.userId, userId))
          .orderBy(desc(trips.updatedAt))
          .limit(20);
        return {
          status: 'ok',
          output: {
            count: rows.length,
            trips: rows.map((r) => ({
              ...r,
              totalBudgetINR: Number(r.totalBudgetInr),
            })),
          },
        };
      }
      case 'generate_itinerary':
      case 'optimize_trip_budget': {
        const args = z
          .object({
            origin: z.string().default('Bengaluru'),
            destination: z.string().default('Jaipur'),
            totalBudgetINR: z.number().finite().min(5000).default(45000),
            days: z.number().int().min(2).max(14).optional(),
            nights: z.number().int().min(1).max(13).optional(),
            adults: z.number().int().min(1).max(20).default(2),
            travelStyle: z.enum(['Budget', 'Standard', 'Premium', 'Luxury']).default('Standard'),
          })
          .parse(rawArgs ?? {});
        const nights = args.nights ?? Math.max(1, (args.days ?? 4) - 1);
        const days = args.days ?? nights + 1;
        const plan = buildBudgetFittedTripPlan({
          origin: args.origin,
          destination: args.destination,
          surpriseMe: false,
          totalBudgetINR: args.totalBudgetINR,
          days,
          nights,
          departureDate: '2027-01-14',
          returnDate: '2027-01-17',
          adults: args.adults,
          children: 0,
          preferredTransport: ['flight', 'train', 'bus'],
          accommodationPref: 'Boutique Hotel',
          foodPref: 'Any',
          interests: ['Heritage', 'Local Food'],
          travelStyle: args.travelStyle,
          travelPace: 'Balanced',
        });
        return {
          status: 'ok',
          output: {
            source: 'estimated',
            priceNotice: plan.providerNotice,
            tripSummary: {
              title: plan.trip.title,
              destination: plan.trip.destinationName,
              selectedTransport: plan.trip.selectedTransport.title,
              transportFarePerPersonINR: plan.trip.selectedTransport.farePerPersonINR,
              selectedHotel: plan.trip.selectedHotel.name,
              hotelRatePerNightINR: plan.trip.selectedHotel.pricePerNightINR,
              days: plan.trip.days,
              nights: plan.trip.nights,
              targetBudgetINR: plan.trip.totalBudgetINR,
            },
          },
        };
      }
      case 'save_trip': {
        const args = z
          .object({
            title: z.string().trim().min(2).max(160),
            origin: z.string().trim().min(1).max(120),
            destination: z.string().trim().min(1).max(120),
            totalBudgetINR: z.number().finite().min(5000),
            days: z.number().int().min(2).max(21),
          })
          .parse(rawArgs);
        const plan = buildBudgetFittedTripPlan({
          origin: args.origin,
          destination: args.destination,
          surpriseMe: false,
          totalBudgetINR: args.totalBudgetINR,
          days: args.days,
          nights: Math.max(1, args.days - 1),
          departureDate: '2027-01-14',
          returnDate: '2027-01-17',
          adults: 2,
          children: 0,
          preferredTransport: ['flight', 'train'],
          accommodationPref: 'Boutique Hotel',
          foodPref: 'Any',
          interests: [],
          travelStyle: 'Standard',
          travelPace: 'Balanced',
        });
        const [saved] = await db
          .insert(trips)
          .values({
            userId,
            title: args.title,
            destinationId: plan.trip.destinationId,
            destinationName: plan.trip.destinationName,
            origin: args.origin,
            departureDate: plan.trip.departureDate,
            returnDate: plan.trip.returnDate,
            days: plan.trip.days,
            nights: plan.trip.nights,
            adults: 2,
            children: 0,
            totalBudgetInr: args.totalBudgetINR.toFixed(2),
            heroImage: plan.trip.heroImage,
            selectedTransport: plan.trip.selectedTransport as unknown as Record<string, unknown>,
            alternativeTransports: plan.trip.alternativeTransports as unknown as Array<Record<string, unknown>>,
            selectedHotel: plan.trip.selectedHotel as unknown as Record<string, unknown>,
            alternativeHotels: plan.trip.alternativeHotels as unknown as Array<Record<string, unknown>>,
            itineraryJson: plan.trip.itinerary as unknown as Array<Record<string, unknown>>,
            status: 'Planned',
            priceSource: 'estimated',
            isDemo: true,
          })
          .returning({ id: trips.id, title: trips.title });
        return { status: 'ok', output: { savedTripId: saved.id, title: saved.title } };
      }
      case 'update_trip': {
        const args = z
          .object({
            tripId: z.string().uuid(),
            title: z.string().trim().min(2).max(160).optional(),
            totalBudgetINR: z.number().finite().min(5000).optional(),
            status: z.enum(['Draft', 'Planned', 'Upcoming', 'Completed']).optional(),
          })
          .parse(rawArgs);
        const [updated] = await db
          .update(trips)
          .set({
            ...(args.title ? { title: args.title } : {}),
            ...(args.totalBudgetINR !== undefined ? { totalBudgetInr: args.totalBudgetINR.toFixed(2) } : {}),
            ...(args.status ? { status: args.status } : {}),
            updatedAt: new Date(),
          })
          .where(and(eq(trips.id, args.tripId), eq(trips.userId, userId)))
          .returning({ id: trips.id, title: trips.title, status: trips.status });
        if (!updated) {
          return { status: 'error', output: { error: 'Trip not found or not owned by current user.' } };
        }
        return { status: 'ok', output: { updated } };
      }
      case 'get_booking_status': {
        const args = z.object({ reference: z.string().trim().min(3).max(40) }).parse(rawArgs);
        const [found] = await db
          .select({
            reference: bookings.reference,
            title: bookings.title,
            status: bookings.status,
            travelDate: bookings.travelDate,
            totalAmountInr: bookings.totalAmountInr,
            isDemo: bookings.isDemo,
          })
          .from(bookings)
          .where(and(eq(bookings.reference, args.reference), eq(bookings.userId, userId)))
          .limit(1);
        if (!found) {
          return { status: 'ok', output: { found: false, message: 'No booking found with that reference for your account.' } };
        }
        return { status: 'ok', output: { found: true, booking: found } };
      }
      case 'convert_currency': {
        const args = z
          .object({
            amount: z.number().finite().min(0).max(100_000_000),
            fromCurrency: z.string().trim().min(3).max(3),
            toCurrency: z.string().trim().min(3).max(3),
          })
          .parse(rawArgs);
        const converted = await convertWithLiveOrReferenceFx({
          amount: args.amount,
          from: args.fromCurrency,
          to: args.toCurrency,
        });
        return { status: 'ok', output: converted };
      }
      case 'get_travel_info': {
        const args = z
          .object({ destinationOrCountry: z.string().trim().min(2).max(120) })
          .parse(rawArgs);
        const info = findTravelInfoByQuery(args.destinationOrCountry);
        if (!info) {
          return {
            status: 'ok',
            output: {
              found: false,
              verifiedLive: false,
              message:
                'Detailed reference guidance is not available for that country yet. Please advise the traveler to verify official embassy/government entry rules directly.',
            },
          };
        }
        return {
          status: 'ok',
          output: {
            found: true,
            info,
            disclaimer:
              'Reference information only — TripMate AI does not verify live entry rules or guarantee visa approval. Direct travelers to the official government portal.',
          },
        };
      }
      case 'get_tourism_boards': {
        const args = z.object({ region: z.string().trim().max(120).optional() }).parse(rawArgs ?? {});
        if (args.region) {
          const board = getTourismBoardByRegion(args.region);
          return {
            status: 'ok',
            output: board
              ? { found: true, dataSourceStatus: 'VERIFIED_REFERENCE_DATA', board }
              : { found: false, message: 'No matching state/UT tourism board found.' },
          };
        }
        return {
          status: 'ok',
          output: {
            dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
            total: ICPB_STATE_TOURISM_BOARDS.length,
            boards: ICPB_STATE_TOURISM_BOARDS.slice(0, 36),
          },
        };
      }
      case 'search_official_attractions': {
        const args = z
          .object({
            stateCode: z.string().trim().max(8).optional(),
            attractionType: z.string().trim().max(40).optional(),
            query: z.string().trim().max(120).optional(),
          })
          .parse(rawArgs ?? {});
        const sc = args.stateCode?.toUpperCase() ?? '';
        const t = args.attractionType?.toLowerCase() ?? '';
        const q = args.query?.toLowerCase() ?? '';
        const items = INCREDIBLE_INDIA_ATTRACTIONS.filter((a) => {
          if (sc && a.stateCode !== sc) return false;
          if (t && a.attractionType !== t) return false;
          if (q && !a.name.toLowerCase().includes(q) && !a.stateName.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) return false;
          return true;
        });
        return {
          status: 'ok',
          output: {
            dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
            total: items.length,
            attractions: items.slice(0, 20),
          },
        };
      }
      case 'get_rail_ties_policy': {
        return {
          status: 'ok',
          output: {
            policy: IRCTC_TIES_POLICY_METADATA,
            enquiryStatus: 'PROVIDER_NOT_CONFIGURED',
            bookingStatus: 'TRAIN_BOOKING_NOT_CONFIGURED',
            externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
            note: 'TIES permits train information enquiry only. Ticket booking requires separate IRCTC/authorized partner approval.',
          },
        };
      }
      case 'search_ferry_routes': {
        const args = z
          .object({
            query: z.string().trim().max(120).optional(),
            stateCode: z.string().trim().max(8).optional(),
          })
          .parse(rawArgs ?? {});
        const sc = args.stateCode?.toUpperCase() ?? '';
        const q = args.query?.toLowerCase() ?? '';
        const routes = VERIFIED_FERRY_ROUTES.filter((r) => {
          if (sc && r.stateCode !== sc) return false;
          if (q && !r.departurePortName.toLowerCase().includes(q) && !r.arrivalPortName.toLowerCase().includes(q) && !r.regionName.toLowerCase().includes(q)) return false;
          return true;
        });
        return {
          status: 'ok',
          output: {
            referenceDataStatus: 'VERIFIED_REFERENCE_DATA',
            liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
            total: routes.length,
            routes,
          },
        };
      }
      case 'search_destination_videos': {
        const args = z
          .object({
            destination: z.string().trim().min(1).max(160),
            category: z.string().trim().max(80).optional(),
            language: z.string().trim().max(10).optional(),
          })
          .parse(rawArgs);
        const result = await searchDestinationVideos({
          destination: args.destination,
          category: args.category,
          language: args.language,
          userId,
        });
        return {
          status: result.primaryStatus === 'MISSING_CREDENTIALS' ? 'not_configured' : 'ok',
          output: {
            primaryStatus: result.primaryStatus,
            destination: result.destination,
            category: result.category,
            providers: result.providers,
            count: result.videos.length,
            videos: result.videos.slice(0, 6).map((v) => ({
              title: v.title,
              provider: v.provider,
              channelName: v.channelName,
              originalVideoUrl: v.originalVideoUrl,
              duration: v.duration,
              isOfficialVerified: v.isOfficialVerified,
            })),
          },
        };
      }
      case 'get_media_provider_status': {
        return {
          status: 'ok',
          output: {
            youtube: env.providers.youtubeApiKey ? 'CONFIGURED_NOT_TESTED' : 'MISSING_CREDENTIALS',
            vimeo: env.providers.vimeoAccessToken ? 'CONFIGURED_NOT_TESTED' : 'MISSING_CREDENTIALS',
            wikimedia_commons: 'CONFIGURED_NOT_TESTED',
            maps: getMapsProviderExplicitStatus(),
          },
        };
      }
      default:
        return { status: 'error', output: { error: 'Unknown tool.' } };
    }
  } catch (error) {
    return {
      status: 'error',
      output: {
        error: error instanceof Error ? error.message : 'Tool execution failed.',
      },
    };
  }
}

import express from 'express';
import { z } from 'zod';
import {
  ICPB_DIRECTORY_URL,
  ICPB_STATE_TOURISM_BOARDS,
  INCREDIBLE_INDIA_PORTAL_URL,
  OFFICIAL_REFERENCE_SOURCES,
  getTourismBoardByRegion,
} from '../../../src/data/icpbDirectory.ts';
import { INCREDIBLE_INDIA_ATTRACTIONS } from '../../../src/data/incredibleIndiaRef.ts';
import { VERIFIED_FERRY_ROUTES, VERIFIED_FERRY_TERMINALS } from '../../../src/data/ferryCatalog.ts';
import { syncOfficialTourismAndTransportRefs } from '../services/tourismIngestionService.ts';
import {
  amadeusFlightsAdapter,
  duffelFlightsAdapter,
  irctcTiesEnquiryAdapter,
  railBookingAdapter,
  busPartnerAdapter,
  redBusPartnerAdapter,
  abhiBusPartnerAdapter,
  ferryPartnerAdapter,
  taxiPartnerAdapter,
  carRentalPartnerAdapter,
  getProviderRegistry,
} from '../providers/index.ts';
import {
  IRCTC_EXTERNAL_BOOKING_URL,
  IRCTC_TIES_POLICY_METADATA,
} from '../providers/irctcTiesAdapter.ts';
import { discoverMultimodalJourneys } from '../services/transportDiscoveryService.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { db } from '../../../src/db/index.ts';
import { dataIngestionRuns } from '../../../src/db/schema.ts';
import { desc } from 'drizzle-orm';

export const phase5Router = express.Router();

// ---------- Official Tourism Sources (Incredible India + ICPB Directory) ----------

phase5Router.get('/tourism/sources', async (_req, res) => {
  void syncOfficialTourismAndTransportRefs();
  let recentRuns: Array<Record<string, unknown>> = [];
  try {
    recentRuns = await db
      .select()
      .from(dataIngestionRuns)
      .orderBy(desc(dataIngestionRuns.executedAt))
      .limit(10);
  } catch {
    // Non-blocking fallback
  }
  res.json({
    sources: OFFICIAL_REFERENCE_SOURCES,
    summary: {
      incredibleIndiaUrl: INCREDIBLE_INDIA_PORTAL_URL,
      icpbDirectoryUrl: ICPB_DIRECTORY_URL,
      stateBoardsCount: ICPB_STATE_TOURISM_BOARDS.filter((b) => b.regionType === 'state').length,
      utBoardsCount: ICPB_STATE_TOURISM_BOARDS.filter((b) => b.regionType === 'union_territory').length,
      curatedAttractionsCount: INCREDIBLE_INDIA_ATTRACTIONS.length,
    },
    recentIngestionRuns: recentRuns,
    disclaimer:
      'Tourism portals provide authoritative reference discovery links only and are NOT live booking inventory APIs. Automated scraping and CAPTCHA bypass are strictly disabled.',
  });
});

phase5Router.get('/tourism/boards', (_req, res) => {
  void syncOfficialTourismAndTransportRefs();
  res.json({
    directorySourceUrl: ICPB_DIRECTORY_URL,
    totalBoards: ICPB_STATE_TOURISM_BOARDS.length,
    statesCount: ICPB_STATE_TOURISM_BOARDS.filter((b) => b.regionType === 'state').length,
    utsCount: ICPB_STATE_TOURISM_BOARDS.filter((b) => b.regionType === 'union_territory').length,
    dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
    boards: ICPB_STATE_TOURISM_BOARDS,
  });
});

phase5Router.get('/tourism/boards/:region', (req, res) => {
  const region = String(req.params['region'] ?? '').trim();
  const board = getTourismBoardByRegion(region);
  if (!board) {
    res.status(404).json({ error: 'State or UT tourism board not found.' });
    return;
  }
  const attractions = INCREDIBLE_INDIA_ATTRACTIONS.filter((a) => a.stateCode === board.regionCode);
  res.json({
    board,
    attractions,
    dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
  });
});

phase5Router.get('/tourism/attractions', (req, res) => {
  void syncOfficialTourismAndTransportRefs();
  const stateCode = typeof req.query['state'] === 'string' ? req.query['state'].trim().toUpperCase() : '';
  const type = typeof req.query['type'] === 'string' ? req.query['type'].trim().toLowerCase() : '';
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';

  const filtered = INCREDIBLE_INDIA_ATTRACTIONS.filter((a) => {
    if (stateCode && stateCode !== 'ALL' && a.stateCode !== stateCode) return false;
    if (type && type !== 'all' && a.attractionType !== type) return false;
    if (
      q &&
      !a.name.toLowerCase().includes(q) &&
      !a.stateName.toLowerCase().includes(q) &&
      !a.district.toLowerCase().includes(q) &&
      !a.description.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  res.json({
    sourceUrl: INCREDIBLE_INDIA_PORTAL_URL,
    dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
    total: filtered.length,
    attractions: filtered,
  });
});

phase5Router.post('/tourism/sync', requireAuth, requirePermission('content:manage'), async (_req, res) => {
  const summary = await syncOfficialTourismAndTransportRefs(true);
  res.json(summary);
});

// ---------- IRCTC TIES Policy v2.1 (Enquiry-Only) & Separate Rail Booking ----------

phase5Router.get('/rail/policy', (_req, res) => {
  void syncOfficialTourismAndTransportRefs();
  res.json({
    policy: IRCTC_TIES_POLICY_METADATA,
    enquiry: {
      provider: irctcTiesEnquiryAdapter.name,
      configured: irctcTiesEnquiryAdapter.isConfigured(),
      approvalPending: irctcTiesEnquiryAdapter.hasKeyWithoutApproval(),
      bookingPermitted: false,
      status: irctcTiesEnquiryAdapter.hasKeyWithoutApproval()
        ? 'PROVIDER_ACCESS_PENDING'
        : irctcTiesEnquiryAdapter.isConfigured()
          ? 'PROVIDER_ACCESS_PENDING'
          : 'PROVIDER_NOT_CONFIGURED',
    },
    booking: {
      provider: railBookingAdapter.name,
      approved: railBookingAdapter.isBookingApproved(),
      configured: railBookingAdapter.isConfigured(),
      status: railBookingAdapter.isBookingApproved() ? 'PROVIDER_ACCESS_PENDING' : 'TRAIN_BOOKING_NOT_CONFIGURED',
      externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
      message:
        'TRAIN_BOOKING_NOT_CONFIGURED: Ticket booking is strictly prohibited under TIES and requires separate IRCTC or authorized partner approval.',
    },
  });
});

const railTrainsSchema = z.object({
  fromCode: z.string().trim().min(1).max(10),
  toCode: z.string().trim().min(1).max(10),
  date: z.string().trim().max(20).optional(),
});

phase5Router.post('/rail/enquiry/trains', async (req, res) => {
  const parsed = railTrainsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid fromCode and toCode station codes.' });
    return;
  }
  const result = await irctcTiesEnquiryAdapter.trainsBetweenStations(parsed.data);
  res.json({
    ...result,
    policy: IRCTC_TIES_POLICY_METADATA.version,
    bookingPermitted: false,
    externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
  });
});

phase5Router.post('/rail/enquiry/schedule', async (req, res) => {
  const parsed = z.object({ trainNumber: z.string().trim().regex(/^\d{4,6}$/) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid 4-6 digit train number.' });
    return;
  }
  const result = await irctcTiesEnquiryAdapter.getTrainSchedule(parsed.data);
  res.json({ ...result, bookingPermitted: false });
});

phase5Router.post('/rail/enquiry/availability', async (req, res) => {
  const parsed = z
    .object({
      trainNumber: z.string().trim().regex(/^\d{4,6}$/),
      fromCode: z.string().trim().min(1).max(10),
      toCode: z.string().trim().min(1).max(10),
      date: z.string().trim().min(8).max(20),
      journeyClass: z.string().trim().min(1).max(10),
      quota: z.string().trim().max(10).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid train availability enquiry parameters.' });
    return;
  }
  const result = await irctcTiesEnquiryAdapter.checkAvailabilityAndFare(parsed.data);
  res.json({ ...result, bookingPermitted: false, externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL });
});

phase5Router.post('/rail/enquiry/stations', async (req, res) => {
  const parsed = z
    .object({
      stationCode: z.string().trim().min(1).max(10),
      kind: z.enum(['cluster', 'boarding']).default('cluster'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid stationCode and kind (cluster | boarding).' });
    return;
  }
  const result = await irctcTiesEnquiryAdapter.getClusterOrBoardingStations(parsed.data);
  res.json({ ...result, bookingPermitted: false });
});

phase5Router.post('/rail/enquiry/pnr', async (req, res) => {
  const parsed = z.object({ pnrNumber: z.string().trim().min(6).max(20) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid 10-digit PNR number.' });
    return;
  }
  const result = await irctcTiesEnquiryAdapter.pnrEnquiry(parsed.data);
  res.json({ ...result, bookingPermitted: false });
});

// Explicitly separated railway ticket booking endpoint — NEVER routes through TIES
phase5Router.post('/rail/booking/attempt', async (req, res) => {
  const parsed = z
    .object({
      viaTies: z.boolean().optional(),
      trainNumber: z.string().trim().min(4).max(6).default('00000'),
      fromCode: z.string().trim().min(1).max(10).default('NDLS'),
      toCode: z.string().trim().min(1).max(10).default('SC'),
      date: z.string().trim().min(8).max(20).default('2027-01-14'),
      journeyClass: z.string().trim().min(1).max(10).default('3A'),
      idempotencyKey: z.string().trim().max(120).optional(),
    })
    .safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid rail booking request payload.' });
    return;
  }

  if (parsed.data.viaTies) {
    res.status(403).json(irctcTiesEnquiryAdapter.rejectBookingAttempt());
    return;
  }

  const result = await railBookingAdapter.createBooking();
  res.status(503).json(result);
});

// ---------- Dedicated Ferry Terminals, Reference Routes & Search ----------

phase5Router.get('/ferries/terminals', (_req, res) => {
  void syncOfficialTourismAndTransportRefs();
  res.json({
    dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
    total: VERIFIED_FERRY_TERMINALS.length,
    terminals: VERIFIED_FERRY_TERMINALS,
  });
});

phase5Router.get('/ferries/routes', (req, res) => {
  void syncOfficialTourismAndTransportRefs();
  const stateCode = typeof req.query['state'] === 'string' ? req.query['state'].trim().toUpperCase() : '';
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
  const routes = VERIFIED_FERRY_ROUTES.filter((r) => {
    if (stateCode && stateCode !== 'ALL' && r.stateCode !== stateCode) return false;
    if (
      q &&
      !r.departurePortName.toLowerCase().includes(q) &&
      !r.arrivalPortName.toLowerCase().includes(q) &&
      !r.regionName.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
  res.json({
    dataSourceStatus: 'VERIFIED_REFERENCE_DATA',
    liveBookingStatus: ferryPartnerAdapter.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
    total: routes.length,
    routes,
    disclaimer:
      'Verified coastal & island ferry corridors are shown strictly as reference information. Live sailing schedules, seat counts, and fares require authorized operator API integration.',
  });
});

phase5Router.post('/ferries/search', async (req, res) => {
  const parsed = z
    .object({
      departurePort: z.string().trim().max(120).optional(),
      arrivalPort: z.string().trim().max(120).optional(),
      date: z.string().trim().max(20).optional(),
    })
    .safeParse(req.body ?? {});
  const params = parsed.success ? parsed.data : {};
  const liveAttempt = await ferryPartnerAdapter.searchFerries(params);
  const dep = (params.departurePort ?? '').trim().toLowerCase();
  const arr = (params.arrivalPort ?? '').trim().toLowerCase();
  const referenceRoutes = VERIFIED_FERRY_ROUTES.filter((r) => {
    const okDep = !dep || r.departurePortName.toLowerCase().includes(dep) || r.regionName.toLowerCase().includes(dep);
    const okArr = !arr || r.arrivalPortName.toLowerCase().includes(arr) || r.regionName.toLowerCase().includes(arr);
    return okDep && okArr;
  });
  res.json({
    providerCheck: liveAttempt,
    referenceRoutes,
    referenceDataStatus: 'VERIFIED_REFERENCE_DATA',
  });
});

// ---------- Unified Universal Transport Comparison & Provider Status ----------

phase5Router.get('/transport/providers/status', (_req, res) => {
  res.json({
    providers: getProviderRegistry(),
    railPolicy: IRCTC_TIES_POLICY_METADATA,
    externalAuthorizedPortals: {
      rail: IRCTC_EXTERNAL_BOOKING_URL,
      incredibleIndia: INCREDIBLE_INDIA_PORTAL_URL,
      icpbDirectory: ICPB_DIRECTORY_URL,
    },
  });
});

phase5Router.post('/transport/compare', async (req, res) => {
  const parsed = z
    .object({
      origin: z.string().trim().min(1).max(180),
      destination: z.string().trim().min(1).max(180),
      departureDate: z.string().trim().max(20).optional(),
      returnDate: z.string().trim().max(20).optional(),
      passengers: z.number().int().min(1).max(9).optional(),
      originHint: z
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
        .optional(),
      destinationHint: z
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
        .optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid origin and destination.' });
    return;
  }

  const discovery = await discoverMultimodalJourneys({
    origin: parsed.data.origin,
    destination: parsed.data.destination,
    originHint: parsed.data.originHint,
    destinationHint: parsed.data.destinationHint,
  });

  const [duffelCheck, amadeusCheck, tiesCheck, busCheck, redBusCheck, abhiBusCheck, ferryCheck, taxiCheck, carCheck] =
    await Promise.all([
      duffelFlightsAdapter.healthCheck(),
      amadeusFlightsAdapter.healthCheck(),
      irctcTiesEnquiryAdapter.healthCheck(),
      busPartnerAdapter.healthCheck(),
      redBusPartnerAdapter.healthCheck(),
      abhiBusPartnerAdapter.healthCheck(),
      ferryPartnerAdapter.healthCheck(),
      taxiPartnerAdapter.healthCheck(),
      carRentalPartnerAdapter.healthCheck(),
    ]);

  const matchingFerryRoutes = VERIFIED_FERRY_ROUTES.filter((r) => {
    const oLower = discovery.origin.name.toLowerCase();
    const dLower = discovery.destination.name.toLowerCase();
    const oState = discovery.origin.stateCode;
    const dState = discovery.destination.stateCode;
    return (
      r.departurePortName.toLowerCase().includes(oLower) ||
      r.arrivalPortName.toLowerCase().includes(dLower) ||
      r.regionName.toLowerCase().includes(dLower) ||
      (oState === 'KL' && dState === 'LD' && r.routeSlug === 'ld-kochi-kavaratti') ||
      (dState === 'AN' && r.stateCode === 'AN') ||
      (dState === 'LD' && r.stateCode === 'LD')
    );
  });

  const originBoard = discovery.origin.stateCode ? getTourismBoardByRegion(discovery.origin.stateCode) : undefined;
  const destBoard = discovery.destination.stateCode ? getTourismBoardByRegion(discovery.destination.stateCode) : undefined;

  res.json({
    discovery,
    modes: {
      flights: {
        tab: 'Flights',
        providers: [duffelCheck, amadeusCheck],
        status: duffelCheck.dataSourceStatus ?? (duffelCheck.configured ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED'),
        bookingWorkflow: [
          'Search',
          'Compare',
          'Select',
          'Revalidate',
          'Final Price & Conditions',
          'Explicit User Confirmation',
          'Authorized Booking / Redirect',
          'Verify Confirmation',
          'Save Booking',
        ],
      },
      trains: {
        tab: 'Trains',
        enquiryProvider: tiesCheck,
        bookingApproved: railBookingAdapter.isBookingApproved(),
        bookingStatus: railBookingAdapter.isBookingApproved() ? 'PROVIDER_ACCESS_PENDING' : 'TRAIN_BOOKING_NOT_CONFIGURED',
        policy: IRCTC_TIES_POLICY_METADATA,
        externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
      },
      buses: {
        tab: 'Buses',
        providers: [redBusCheck, abhiBusCheck, busCheck],
        status: 'PROVIDER_NOT_CONFIGURED',
      },
      ferries: {
        tab: 'Ferries',
        provider: ferryCheck,
        status: matchingFerryRoutes.length > 0 ? 'VERIFIED_REFERENCE_DATA' : 'NO_VERIFIED_SERVICE_FOUND',
        liveBookingStatus: ferryCheck.dataSourceStatus ?? 'PROVIDER_NOT_CONFIGURED',
        referenceRoutes: matchingFerryRoutes,
      },
      carsAndTaxis: {
        tab: 'Cars and Taxis',
        providers: [taxiCheck, carCheck],
        status: 'PROVIDER_NOT_CONFIGURED',
        transferNote: 'Estimated hub-to-destination road transfers are labeled ESTIMATED_TRANSFER.',
      },
    },
    tourismContext: {
      originBoard: originBoard ?? null,
      destinationBoard: destBoard ?? null,
    },
    comparedAt: new Date().toISOString(),
  });
});

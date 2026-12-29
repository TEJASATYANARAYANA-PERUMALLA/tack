import { env, hasRazorpayCredentials } from '../config/env.ts';
import { db } from '../../../src/db/index.ts';
import {
  providerLogs,
  providerHealthLogs,
  providerCredentialsMetadata,
} from '../../../src/db/schema.ts';
import { logger } from '../utils/logger.ts';
import { duffelFlightsAdapter } from './duffelAdapter.ts';
import { amadeusFlightsAdapter } from './amadeusAdapter.ts';
import { irctcTiesEnquiryAdapter, railBookingAdapter } from './irctcTiesAdapter.ts';
import { ferryPartnerAdapter } from './ferryAdapter.ts';
import { bookingComAdapter } from './bookingComAdapter.ts';
import { viatorAdapter } from './viatorAdapter.ts';
import {
  railPartnerAdapter,
  busPartnerAdapter,
  redBusPartnerAdapter,
  abhiBusPartnerAdapter,
  taxiPartnerAdapter,
  carRentalPartnerAdapter,
  mobilityPartnerAdapter,
} from './railBusCarAdapters.ts';
import { razorpayAdapter } from './razorpayAdapter.ts';
import type {
  DataSourceStatus,
  NormalizedOffer,
  ProviderAdapterResult,
  ProviderAvailabilityStatus,
  ProviderCategory,
  ProviderHealthReport,
  TravelProviderAdapter,
} from './types.ts';

export type {
  DataSourceStatus,
  NormalizedOffer,
  ProviderAdapterResult,
  ProviderAvailabilityStatus,
  ProviderCategory,
  ProviderHealthReport,
  TravelProviderAdapter,
};
export {
  duffelFlightsAdapter,
  amadeusFlightsAdapter,
  irctcTiesEnquiryAdapter,
  railBookingAdapter,
  ferryPartnerAdapter,
  bookingComAdapter,
  viatorAdapter,
  railPartnerAdapter,
  busPartnerAdapter,
  redBusPartnerAdapter,
  abhiBusPartnerAdapter,
  taxiPartnerAdapter,
  carRentalPartnerAdapter,
  mobilityPartnerAdapter,
  razorpayAdapter,
};

export interface ProviderDescriptor {
  id: string;
  code: string;
  name: string;
  category: ProviderCategory;
  environment: 'sandbox' | 'production';
  configured: boolean;
  requiresApproval: boolean;
  supportsDirectBooking: boolean;
  supportsCancellation: boolean;
  status: 'Operational' | 'Degraded' | 'Planned Integration';
  mode: 'Configured' | 'Requires Partner Approval' | 'Not Connected (Optional)';
  envVarNames: readonly string[];
  setupHint: string;
}

const APPROVAL_REQUIRED_PROVIDERS = new Set([
  'irctc_ties_enquiry',
  'rail_authorized_booking',
  'rail_partner',
  'bus_partner',
  'redbus_partner',
  'abhibus_partner',
  'ferry_partner',
  'taxi_partner',
  'car_rental_partner',
  'mobility_partner',
]);

const PROVIDER_SETUP_HINTS: Record<string, string> = {
  duffel: 'Create an account at app.duffel.com and set DUFFEL_API_KEY in Settings -> Secrets.',
  amadeus: 'Register at developers.amadeus.com for AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET.',
  irctc_ties_enquiry: 'Requires formal IRCTC TIES v2.1 partner approval (enquiry-only, no booking).',
  rail_authorized_booking: 'Requires an approved railway ticket-booking partner contract.',
  rail_partner: 'Requires an approved railway partner API agreement.',
  bus_partner: 'Requires an authorized bus aggregator partner contract.',
  redbus_partner: 'Requires an authorized redBus partner API contract.',
  abhibus_partner: 'Requires an authorized AbhiBus partner API contract.',
  ferry_partner: 'Requires an authorized coastal/ferry operator API.',
  taxi_partner: 'Requires an authorized mobility/taxi partner API.',
  car_rental_partner: 'Requires an authorized car rental partner API.',
  booking_com: 'Register at Booking.com Demand API Partner Portal for BOOKING_API_TOKEN.',
  mobility_partner: 'Requires an authorized local mobility partner API.',
  viator: 'Apply at partner.viator.com for VIATOR_API_KEY.',
  razorpay: 'Obtain test/live keys from Razorpay Dashboard -> Settings -> API Keys (optional unless payments are enabled).',
  google_maps: 'Optional — free MapLibre GL JS + OpenFreeMap + OpenStreetMap works without keys.',
};

const ALL_ADAPTERS: ReadonlyArray<TravelProviderAdapter> = [
  duffelFlightsAdapter,
  amadeusFlightsAdapter,
  irctcTiesEnquiryAdapter,
  railBookingAdapter,
  railPartnerAdapter,
  busPartnerAdapter,
  redBusPartnerAdapter,
  abhiBusPartnerAdapter,
  ferryPartnerAdapter,
  taxiPartnerAdapter,
  carRentalPartnerAdapter,
  bookingComAdapter,
  mobilityPartnerAdapter,
  viatorAdapter,
  razorpayAdapter,
];

export function getAdapterByCode(code: string): TravelProviderAdapter | undefined {
  return ALL_ADAPTERS.find((a) => a.code === code);
}

/**
 * Single centralized Provider Registry (never returns any secret values).
 */
export function getProviderRegistry(): ProviderDescriptor[] {
  const mapsConfigured = Boolean(env.providers.googleMapsApiKey);

  const descriptors: ProviderDescriptor[] = ALL_ADAPTERS.map((adapter) => {
    const configured = adapter.isConfigured();
    const requiresApproval = APPROVAL_REQUIRED_PROVIDERS.has(adapter.code);
    return {
      id: `pv-${adapter.code}`,
      code: adapter.code,
      name: adapter.name,
      category: adapter.category,
      environment: adapter.environment,
      configured,
      requiresApproval,
      supportsDirectBooking: adapter.supportsDirectBooking,
      supportsCancellation: adapter.supportsCancellation,
      status: configured ? 'Operational' : 'Planned Integration',
      mode: configured
        ? 'Configured'
        : requiresApproval
        ? 'Requires Partner Approval'
        : 'Not Connected (Optional)',
      envVarNames: adapter.envVarNames,
      setupHint:
        PROVIDER_SETUP_HINTS[adapter.code] ??
        'Optional external integration. Leave unset if not needed.',
    };
  });

  // Google Maps Platform (optional — free MapLibre GL JS + OpenFreeMap works without keys)
  descriptors.push({
    id: 'pv-maps',
    code: 'google_maps',
    name: 'Google Maps Platform (Optional)',
    category: 'Maps',
    environment: 'production',
    configured: mapsConfigured,
    requiresApproval: false,
    supportsDirectBooking: false,
    supportsCancellation: false,
    status: mapsConfigured ? 'Operational' : 'Planned Integration',
    mode: mapsConfigured ? 'Configured' : 'Not Connected (Optional)',
    envVarNames: ['GOOGLE_MAPS_SERVER_KEY', 'VITE_GOOGLE_MAPS_API_KEY'],
    setupHint: PROVIDER_SETUP_HINTS.google_maps,
  });

  return descriptors;
}

/**
 * Merges normalized offers from multiple providers without ever conflating provider IDs.
 */
export function mergeNormalizedOffers(batches: Array<NormalizedOffer[] | null | undefined>): NormalizedOffer[] {
  const seen = new Set<string>();
  const merged: NormalizedOffer[] = [];
  for (const batch of batches) {
    if (!batch) continue;
    for (const offer of batch) {
      const compositeKey = `${offer.sourceProvider}::${offer.providerRefId}`;
      if (seen.has(compositeKey)) continue;
      seen.add(compositeKey);
      merged.push(offer);
    }
  }
  return merged.sort((a, b) => a.price.amount - b.price.amount);
}

export async function runAllProviderHealthChecks(): Promise<ProviderHealthReport[]> {
  const reports = await Promise.all(ALL_ADAPTERS.map((a) => a.healthCheck()));

  reports.push({
    providerCode: 'google_maps',
    name: 'Google Maps Platform (Server Proxy)',
    category: 'Maps',
    environment: 'production',
    configured: Boolean(env.providers.googleMapsApiKey),
    status: env.providers.googleMapsApiKey ? 'OK' : 'NOT_CONFIGURED',
    latencyMs: 0,
    errorCode: env.providers.googleMapsApiKey ? undefined : 'NOT_CONFIGURED',
    message: env.providers.googleMapsApiKey
      ? 'Server Maps key configured.'
      : 'GOOGLE_MAPS_SERVER_KEY not set on server; browser JS SDK operates separately.',
    checkedAt: new Date().toISOString(),
  });

  // Persist sanitized health & credential metadata (NO secret values)
  try {
    await db.insert(providerHealthLogs).values(
      reports.map((r) => ({
        providerCode: r.providerCode,
        environment: r.environment,
        status: r.status,
        latencyMs: r.latencyMs,
        errorCode: r.errorCode ?? null,
        message: r.message,
      }))
    );

    const descriptors = getProviderRegistry();
    for (const desc of descriptors) {
      await db
        .insert(providerCredentialsMetadata)
        .values({
          providerCode: desc.code,
          category: desc.category,
          envVarNames: [...desc.envVarNames],
          environment: desc.environment,
          isConfigured: desc.configured,
          lastCheckedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: providerCredentialsMetadata.providerCode,
          set: {
            category: desc.category,
            envVarNames: [...desc.envVarNames],
            environment: desc.environment,
            isConfigured: desc.configured,
            lastCheckedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    }
  } catch (err) {
    logger.warn('Failed to persist provider health metadata', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }

  return reports;
}

export async function logProviderCall(entry: {
  providerName: string;
  category: string;
  action: string;
  status: 'OK' | 'NOT_CONFIGURED' | 'PROVIDER_UNAVAILABLE' | 'ERROR';
  latencyMs?: number;
  errorCode?: string;
}): Promise<void> {
  try {
    await db.insert(providerLogs).values({
      providerName: entry.providerName,
      category: entry.category,
      action: entry.action,
      status: entry.status,
      latencyMs: entry.latencyMs ?? 0,
      errorCode: entry.errorCode ?? null,
    });
  } catch (err) {
    logger.warn('Failed to write provider log', {
      provider: entry.providerName,
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

// ---------- Backward-Compatible Facade Functions (Delegated to Modular Adapters) ----------

export async function queryFlightProviderAdapter(params: {
  origin: string;
  destination: string;
  departureDate?: string;
  returnDate?: string;
  passengers?: number;
}): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  const started = Date.now();
  const result = await duffelFlightsAdapter.searchOffers(params);
  await logProviderCall({
    providerName: result.provider,
    category: 'Flights GDS',
    action: 'search_flights',
    status: result.status === 'OK' ? 'OK' : result.status === 'NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'PROVIDER_UNAVAILABLE',
    latencyMs: Date.now() - started,
    errorCode: result.errorCode,
  });
  return result;
}

export async function queryTrainProviderAdapter(params: {
  origin: string;
  destination: string;
}): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  const result = await railPartnerAdapter.searchTrains(params);
  await logProviderCall({
    providerName: result.provider,
    category: 'Railways IRCTC',
    action: 'search_trains',
    status: result.status === 'NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'PROVIDER_UNAVAILABLE',
    errorCode: result.errorCode,
  });
  return result;
}

export async function queryBusProviderAdapter(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  return busPartnerAdapter.searchBuses();
}

export async function queryHotelProviderAdapter(params: {
  city?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
} = {}): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  const started = Date.now();
  const result = await bookingComAdapter.searchAccommodations(params);
  await logProviderCall({
    providerName: result.provider,
    category: 'Hotel Inventory',
    action: 'search_hotels',
    status: result.status === 'OK' ? 'OK' : result.status === 'NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'PROVIDER_UNAVAILABLE',
    latencyMs: Date.now() - started,
    errorCode: result.errorCode,
  });
  return result;
}

export async function queryActivitiesProviderAdapter(params: {
  query?: string;
  destination?: string;
} = {}): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  const started = Date.now();
  const result = await viatorAdapter.searchProducts(params);
  await logProviderCall({
    providerName: result.provider,
    category: 'Activities',
    action: 'search_activities',
    status: result.status === 'OK' ? 'OK' : result.status === 'NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'PROVIDER_UNAVAILABLE',
    latencyMs: Date.now() - started,
    errorCode: result.errorCode,
  });
  return result;
}

export async function queryCarRentalProviderAdapter(
  kind: 'car' | 'transfer' | 'taxi' = 'car'
): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
  return mobilityPartnerAdapter.searchMobility(kind);
}

export async function createRazorpayRemoteOrder(params: {
  amountPaise: number;
  currency: 'INR';
  receipt: string;
}): Promise<{ orderId: string; mode: 'live' | 'sandbox' } | { status: 'NOT_CONFIGURED'; message: string }> {
  return razorpayAdapter.createOrder(params);
}

export function getProviderKeyIdForCheckout(): string | null {
  return razorpayAdapter.getCheckoutPublicKeyId();
}

export { hasRazorpayCredentials };

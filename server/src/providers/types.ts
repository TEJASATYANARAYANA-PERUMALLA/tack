import type { ProviderEnvMode } from '../config/env.ts';

export type ProviderAvailabilityStatus =
  | 'CONFIGURED'
  | 'NOT_CONFIGURED'
  | 'PROVIDER_UNAVAILABLE'
  | 'OK'
  | 'ERROR';

export type DataSourceStatus =
  | 'LIVE_PROVIDER_DATA'
  | 'VERIFIED_REFERENCE_DATA'
  | 'ESTIMATED_TRANSFER'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_ACCESS_PENDING'
  | 'NO_VERIFIED_SERVICE_FOUND'
  | 'PROVIDER_TEMPORARILY_UNAVAILABLE'
  | 'PRICE_REVALIDATION_REQUIRED';

export type ProviderCategory =
  | 'Flights GDS'
  | 'Railways IRCTC'
  | 'Railways IRCTC TIES Enquiry'
  | 'Railways Authorized Booking'
  | 'Bus Aggregator'
  | 'Ferry & Coastal'
  | 'Hotel Inventory'
  | 'Car Rentals'
  | 'Taxi & Transfers'
  | 'Activities'
  | 'Maps'
  | 'Payments';

export type ProviderErrorCode =
  | 'NOT_CONFIGURED'
  | 'TRAIN_BOOKING_NOT_CONFIGURED'
  | 'TIES_ENQUIRY_ONLY'
  | 'PROVIDER_ACCESS_PENDING'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'INVALID_REQUEST'
  | 'EXPIRED_QUOTE'
  | 'UNAVAILABLE'
  | 'PARTNER_ACCESS_REQUIRED'
  | 'UPSTREAM_ERROR';

export interface NormalizedMoney {
  amount: number;
  currency: string; // ISO 4217
  taxesIncluded: boolean;
  taxAmount?: number;
}

export interface NormalizedOffer<TMeta = Record<string, unknown>> {
  sourceProvider: string;
  providerRefId: string; // Always preserve original provider ID; never merge across providers
  category: 'flight' | 'train' | 'bus' | 'car' | 'transfer' | 'ferry' | 'hotel' | 'activity';
  title: string;
  subtitle?: string;
  price: NormalizedMoney;
  availabilityStatus: 'available' | 'limited' | 'sold_out' | 'unverified';
  dataSourceStatus?: DataSourceStatus;
  isLive: boolean;
  searchTimestamp: string;
  quoteExpiresAt: string | null;
  bookingModel: 'direct' | 'redirect' | 'unavailable';
  checkoutUrl?: string;
  metadata: TMeta;
}

export interface ProviderAdapterResult<T> {
  status: ProviderAvailabilityStatus;
  dataSourceStatus?: DataSourceStatus;
  source: 'live' | 'demo' | 'unavailable';
  provider: string;
  environment: ProviderEnvMode;
  message: string;
  searchTimestamp: string;
  quoteExpiresAt: string | null;
  errorCode?: ProviderErrorCode;
  data: T | null;
}

export interface ProviderHealthReport {
  providerCode: string;
  name: string;
  category: ProviderCategory;
  environment: ProviderEnvMode;
  configured: boolean;
  status: 'OK' | 'NOT_CONFIGURED' | 'DEGRADED' | 'UNAVAILABLE';
  dataSourceStatus?: DataSourceStatus;
  latencyMs: number;
  errorCode?: ProviderErrorCode;
  message: string;
  checkedAt: string;
}

export interface TravelProviderAdapter {
  readonly code: string;
  readonly name: string;
  readonly category: ProviderCategory;
  readonly envVarNames: readonly string[];
  readonly environment: ProviderEnvMode;
  readonly supportsDirectBooking: boolean;
  readonly supportsCancellation: boolean;
  isConfigured(): boolean;
  healthCheck(): Promise<ProviderHealthReport>;
}

export interface FlightProviderAdapter extends TravelProviderAdapter {
  searchOffers(params: {
    origin: string;
    destination: string;
    departureDate?: string;
    returnDate?: string;
    passengers?: number;
    cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first';
    multiCityLegs?: Array<{ origin: string; destination: string; departureDate: string }>;
  }): Promise<ProviderAdapterResult<NormalizedOffer[]>>;
  revalidateOffer(offerId: string): Promise<ProviderAdapterResult<NormalizedOffer>>;
}

export interface TrainEnquiryProviderAdapter extends TravelProviderAdapter {
  readonly bookingPermitted: false;
  trainsBetweenStations(params: { fromCode: string; toCode: string; date?: string }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
  getTrainSchedule(params: { trainNumber: string }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
  checkAvailabilityAndFare(params: {
    trainNumber: string;
    fromCode: string;
    toCode: string;
    date: string;
    journeyClass: string;
    quota?: string;
  }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
  getClusterOrBoardingStations(params: { stationCode: string; kind: 'cluster' | 'boarding' }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
  pnrEnquiry(params: { pnrNumber: string }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
}

export interface TrainBookingProviderAdapter extends TravelProviderAdapter {
  isBookingApproved(): boolean;
  createBooking(params: { idempotencyKey: string; trainNumber: string; fromCode: string; toCode: string; date: string; journeyClass: string }): Promise<ProviderAdapterResult<Record<string, unknown>>>;
}

export interface BusProviderAdapter extends TravelProviderAdapter {
  searchBuses(params?: { origin?: string; destination?: string; date?: string }): Promise<ProviderAdapterResult<NormalizedOffer[]>>;
}

export interface FerryProviderAdapter extends TravelProviderAdapter {
  searchFerries(params?: { departurePort?: string; arrivalPort?: string; date?: string }): Promise<ProviderAdapterResult<NormalizedOffer[]>>;
}

export interface TaxiProviderAdapter extends TravelProviderAdapter {
  searchTaxis(params?: { origin?: string; destination?: string; date?: string }): Promise<ProviderAdapterResult<NormalizedOffer[]>>;
}

export interface CarRentalProviderAdapter extends TravelProviderAdapter {
  searchCars(params?: { city?: string; pickupDate?: string; dropDate?: string }): Promise<ProviderAdapterResult<NormalizedOffer[]>>;
}

export function isQuoteExpired(expiresAt: string | Date | null | undefined, skewMs = 15_000): boolean {
  if (!expiresAt) return false;
  const ts = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  if (Number.isNaN(ts)) return true;
  return ts - skewMs <= Date.now();
}

export function sanitizeExternalText(raw: unknown, maxLength = 300): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function validateSafeRedirectUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function mapHttpStatusToProviderError(status: number): ProviderErrorCode {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 408 || status === 504) return 'TIMEOUT';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 400 || status === 422) return 'INVALID_REQUEST';
  if (status === 404 || status === 410) return 'EXPIRED_QUOTE';
  if (status >= 500) return 'UNAVAILABLE';
  return 'UPSTREAM_ERROR';
}

export interface SafeFetchOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  maxRetries?: number; // Only use retries > 0 for safe idempotent operations (GET or Idempotency-Key)
}

export async function safeProviderFetch<T>(
  url: string,
  opts: SafeFetchOptions = {}
): Promise<
  | { ok: true; status: number; data: T; latencyMs: number }
  | { ok: false; status: number; errorCode: ProviderErrorCode; message: string; latencyMs: number }
> {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const maxRetries = opts.method === 'GET' ? Math.min(opts.maxRetries ?? 1, 2) : Math.min(opts.maxRetries ?? 0, 1);
  const started = Date.now();

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: opts.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers ?? {}),
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - started;

      if (!response.ok) {
        const errorCode = mapHttpStatusToProviderError(response.status);
        if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          continue;
        }
        return {
          ok: false,
          status: response.status,
          errorCode,
          message: `Provider returned HTTP ${response.status} (${errorCode}).`,
          latencyMs,
        };
      }

      const data = (await response.json()) as T;
      return { ok: true, status: response.status, data, latencyMs };
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      return {
        ok: false,
        status: isAbort ? 504 : 502,
        errorCode: isAbort ? 'TIMEOUT' : 'UNAVAILABLE',
        message: isAbort ? 'Provider request timed out.' : 'Unable to reach provider endpoint.',
        latencyMs: Date.now() - started,
      };
    }
  }

  return {
    ok: false,
    status: 502,
    errorCode: 'UNAVAILABLE',
    message: 'Provider request failed after retries.',
    latencyMs: Date.now() - started,
  };
}

import { env } from '../config/env.ts';
import {
  safeProviderFetch,
  sanitizeExternalText,
  validateSafeRedirectUrl,
  type NormalizedOffer,
  type ProviderAdapterResult,
  type ProviderHealthReport,
  type TravelProviderAdapter,
} from './types.ts';

const BOOKING_SANDBOX_URL = 'https://demandapi-sandbox.booking.com/3.1';
const BOOKING_PROD_URL = 'https://demandapi.booking.com/3.1';

export class BookingComAdapter implements TravelProviderAdapter {
  readonly code = 'booking_com';
  readonly name = 'Booking.com Demand API';
  readonly category = 'Hotel Inventory' as const;
  readonly envVarNames = ['BOOKING_API_TOKEN', 'BOOKING_AFFILIATE_ID', 'BOOKING_ENVIRONMENT'] as const;
  readonly supportsDirectBooking = false; // Uses redirect checkout unless direct partner access is approved
  readonly supportsCancellation = false;

  get environment() {
    return env.providers.bookingEnv;
  }

  private get baseUrl(): string {
    return this.environment === 'production' ? BOOKING_PROD_URL : BOOKING_SANDBOX_URL;
  }

  isConfigured(): boolean {
    return Boolean(env.providers.bookingApiToken.trim() && env.providers.bookingAffiliateId.trim());
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${env.providers.bookingApiToken}`,
      'X-Affiliate-Id': env.providers.bookingAffiliateId,
    };
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    const checkedAt = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        providerCode: this.code,
        name: this.name,
        category: this.category,
        environment: this.environment,
        configured: false,
        status: 'NOT_CONFIGURED',
        latencyMs: 0,
        errorCode: 'NOT_CONFIGURED',
        message: 'BOOKING_API_TOKEN and BOOKING_AFFILIATE_ID are not configured. Showing labeled demo stays.',
        checkedAt,
      };
    }

    const res = await safeProviderFetch<unknown>(
      `${this.baseUrl}/common/locations/countries`,
      { method: 'POST', headers: this.headers(), body: { languages: ['en-gb'] }, timeoutMs: 5000 }
    );
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: true,
      status: res.ok ? 'OK' : res.errorCode === 'FORBIDDEN' ? 'DEGRADED' : 'UNAVAILABLE',
      latencyMs: res.latencyMs,
      errorCode: res.ok ? undefined : res.errorCode,
      message: res.ok ? 'Booking.com Demand API reachable.' : res.message,
      checkedAt,
    };
  }

  async searchAccommodations(params: {
    city?: string;
    checkIn?: string;
    checkOut?: string;
    guests?: number;
    rooms?: number;
    currency?: string;
    bookerCountry?: string;
  }): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    const searchTimestamp = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        source: 'demo',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: 'NOT_CONFIGURED',
        message: 'Booking.com Demand API credentials are not configured. Showing clearly labeled demo stays.',
        data: null,
      };
    }

    const checkIn = params.checkIn || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    const checkOut = params.checkOut || new Date(Date.now() + 9 * 86400_000).toISOString().slice(0, 10);
    const res = await safeProviderFetch<{
      data?: Array<{
        id?: number;
        name?: string;
        price?: { total?: number; currency?: string };
        url?: string;
      }>;
    }>(`${this.baseUrl}/accommodations/search`, {
      method: 'POST',
      headers: this.headers(),
      timeoutMs: 10000,
      body: {
        booker: { country: (params.bookerCountry || 'in').trim().toLowerCase().slice(0, 2), platform: 'desktop' },
        checkin: checkIn,
        checkout: checkOut,
        guests: {
          number_of_adults: Math.max(1, params.guests ?? 2),
          number_of_rooms: Math.max(1, params.rooms ?? 1),
        },
        currency: params.currency ?? 'INR',
      },
    });

    if (!res.ok) {
      return {
        status: 'PROVIDER_UNAVAILABLE',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.errorCode,
        message: res.message,
        data: null,
      };
    }

    const offers: NormalizedOffer[] = (res.data?.data ?? []).slice(0, 20).map((item) => ({
      sourceProvider: this.code,
      providerRefId: String(item.id ?? ''),
      category: 'hotel',
      title: sanitizeExternalText(item.name ?? 'Accommodation', 120),
      price: {
        amount: Number(item.price?.total ?? 0),
        currency: item.price?.currency ?? params.currency ?? 'INR',
        taxesIncluded: false,
      },
      availabilityStatus: 'available',
      isLive: true,
      searchTimestamp,
      quoteExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      bookingModel: 'redirect',
      checkoutUrl: validateSafeRedirectUrl(item.url),
      metadata: { environment: this.environment, checkIn, checkOut },
    }));

    return {
      status: 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: offers[0]?.quoteExpiresAt ?? null,
      message: `Retrieved ${offers.length} accommodation option(s) from Booking.com (${this.environment}).`,
      data: offers,
    };
  }

  async getPropertyDetails(propertyId: string): Promise<ProviderAdapterResult<Record<string, unknown>>> {
    const searchTimestamp = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: 'NOT_CONFIGURED',
        message: 'Booking.com Demand API is not configured.',
        data: null,
      };
    }
    const res = await safeProviderFetch<{ data?: Record<string, unknown> }>(
      `${this.baseUrl}/accommodations/details`,
      {
        method: 'POST',
        headers: this.headers(),
        body: { accommodations: [Number(propertyId)], languages: ['en-gb'] },
        timeoutMs: 8000,
      }
    );
    if (!res.ok || !res.data?.data) {
      return {
        status: 'PROVIDER_UNAVAILABLE',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.ok ? 'UNAVAILABLE' : res.errorCode,
        message: res.ok ? 'Property details unavailable.' : res.message,
        data: null,
      };
    }
    return {
      status: 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: null,
      message: 'Property details retrieved from Booking.com.',
      data: res.data.data,
    };
  }
}

export const bookingComAdapter = new BookingComAdapter();

import { z } from 'zod';
import { env } from '../config/env.ts';
import {
  isQuoteExpired,
  safeProviderFetch,
  sanitizeExternalText,
  type NormalizedOffer,
  type ProviderAdapterResult,
  type ProviderHealthReport,
  type TravelProviderAdapter,
} from './types.ts';

const DUFFEL_BASE_URL = 'https://api.duffel.com';
const DUFFEL_VERSION = 'v2';

export const duffelPassengerSchema = z.object({
  given_name: z.string().trim().min(1).max(60),
  family_name: z.string().trim().min(1).max(60),
  born_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  email: z.string().email(),
  phone_number: z.string().regex(/^\+\d{7,15}$/, 'Use E.164 format e.g. +919876543210'),
  title: z.enum(['mr', 'ms', 'mrs', 'miss', 'dr']).default('mr'),
  gender: z.enum(['m', 'f']).optional(),
});

export interface FlightSearchRequest {
  origin: string;
  destination: string;
  departureDate?: string;
  returnDate?: string;
  passengers?: number;
  cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first';
}

interface DuffelOfferRaw {
  id: string;
  total_amount: string;
  total_currency: string;
  tax_amount?: string;
  expires_at?: string;
  owner?: { name?: string; iata_code?: string };
  slices?: Array<{
    duration?: string;
    origin?: { iata_code?: string; city_name?: string };
    destination?: { iata_code?: string; city_name?: string };
    segments?: Array<{
      id?: string;
      departing_at?: string;
      arriving_at?: string;
      operating_carrier?: { name?: string; iata_code?: string };
      marketing_carrier_flight_number?: string;
      origin?: { iata_code?: string };
      destination?: { iata_code?: string };
    }>;
  }>;
}

export class DuffelFlightsAdapter implements TravelProviderAdapter {
  readonly code = 'duffel';
  readonly name = 'Duffel Flights API';
  readonly category = 'Flights GDS' as const;
  readonly envVarNames = ['DUFFEL_API_KEY', 'DUFFEL_ENVIRONMENT'] as const;
  readonly supportsDirectBooking = true;
  readonly supportsCancellation = true;

  get environment() {
    return env.providers.duffelEnv;
  }

  isConfigured(): boolean {
    return Boolean(env.providers.duffelApiKey.trim());
  }

  private headers(idempotencyKey?: string): Record<string, string> {
    return {
      Authorization: `Bearer ${env.providers.duffelApiKey}`,
      'Duffel-Version': DUFFEL_VERSION,
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    };
  }

  validatePassengers(passengers: unknown) {
    return z.array(duffelPassengerSchema).min(1).max(9).safeParse(passengers);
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
        message: 'DUFFEL_API_KEY is not configured. Flight search uses labeled estimated catalog data.',
        checkedAt,
      };
    }

    const res = await safeProviderFetch<{ data?: unknown[] }>(
      `${DUFFEL_BASE_URL}/air/airlines?limit=1`,
      { method: 'GET', headers: this.headers(), timeoutMs: 5000, maxRetries: 1 }
    );
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: true,
      status: res.ok ? 'OK' : res.errorCode === 'RATE_LIMITED' ? 'DEGRADED' : 'UNAVAILABLE',
      latencyMs: res.latencyMs,
      errorCode: res.ok ? undefined : res.errorCode,
      message: res.ok ? 'Duffel API reachable.' : res.message,
      checkedAt,
    };
  }

  async searchOffers(params: FlightSearchRequest): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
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
        message: `Live flight inventory (Duffel) is not configured for ${params.origin} → ${params.destination}. Showing clearly labeled sample catalog fares.`,
        data: null,
      };
    }

    const originIata = params.origin.trim().toUpperCase();
    const destIata = params.destination.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(originIata) || !/^[A-Z]{3}$/.test(destIata)) {
      return {
        status: 'ERROR',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: 'INVALID_REQUEST',
        message: 'Duffel live search requires 3-letter IATA airport codes (e.g. BLR, JAI).',
        data: null,
      };
    }

    const depDate = params.departureDate || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    const slices: Array<{ origin: string; destination: string; departure_date: string }> = [
      { origin: originIata, destination: destIata, departure_date: depDate },
    ];
    if (params.returnDate) {
      slices.push({ origin: destIata, destination: originIata, departure_date: params.returnDate });
    }
    const passengerCount = Math.max(1, Math.min(9, params.passengers ?? 1));

    const res = await safeProviderFetch<{ data?: { offers?: DuffelOfferRaw[] } }>(
      `${DUFFEL_BASE_URL}/air/offer_requests?return_offers=true`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: 12000,
        body: {
          data: {
            slices,
            passengers: Array.from({ length: passengerCount }, () => ({ type: 'adult' })),
            cabin_class: params.cabinClass ?? 'economy',
          },
        },
      }
    );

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

    const rawOffers = res.data?.data?.offers ?? [];
    const normalized: NormalizedOffer[] = rawOffers.slice(0, 20).map((offer) => {
      const slice0 = offer.slices?.[0];
      const carrier = sanitizeExternalText(offer.owner?.name ?? 'Airline', 80);
      const stops = Math.max(0, (slice0?.segments?.length ?? 1) - 1);
      return {
        sourceProvider: this.code,
        providerRefId: offer.id,
        category: 'flight',
        title: `${carrier} · ${slice0?.origin?.iata_code ?? originIata} → ${slice0?.destination?.iata_code ?? destIata}`,
        subtitle: stops === 0 ? 'Non-stop' : `${stops} stop(s)`,
        price: {
          amount: Number(offer.total_amount),
          currency: offer.total_currency || 'INR',
          taxesIncluded: true,
          taxAmount: offer.tax_amount ? Number(offer.tax_amount) : undefined,
        },
        availabilityStatus: isQuoteExpired(offer.expires_at) ? 'sold_out' : 'available',
        isLive: true,
        searchTimestamp,
        quoteExpiresAt: offer.expires_at ?? null,
        bookingModel: 'direct',
        metadata: {
          environment: this.environment,
          carrierCode: offer.owner?.iata_code ?? '',
          slices: offer.slices ?? [],
        },
      };
    });

    const earliestExpiry =
      normalized.map((n) => n.quoteExpiresAt).filter(Boolean).sort()[0] ?? null;

    return {
      status: 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: earliestExpiry,
      message: `Retrieved ${normalized.length} live offer(s) from Duffel (${this.environment}).`,
      data: normalized,
    };
  }

  async revalidateOffer(offerId: string): Promise<ProviderAdapterResult<NormalizedOffer>> {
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
        message: 'DUFFEL_API_KEY is not configured; cannot revalidate live flight offer.',
        data: null,
      };
    }

    const res = await safeProviderFetch<{ data?: DuffelOfferRaw }>(
      `${DUFFEL_BASE_URL}/air/offers/${encodeURIComponent(offerId)}`,
      { method: 'GET', headers: this.headers(), timeoutMs: 8000, maxRetries: 1 }
    );
    if (!res.ok || !res.data?.data) {
      return {
        status: 'ERROR',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.ok ? 'EXPIRED_QUOTE' : res.errorCode,
        message: res.ok ? 'Offer could not be found.' : res.message,
        data: null,
      };
    }
    const offer = res.data.data;
    const expired = isQuoteExpired(offer.expires_at);
    return {
      status: expired ? 'ERROR' : 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: offer.expires_at ?? null,
      errorCode: expired ? 'EXPIRED_QUOTE' : undefined,
      message: expired
        ? 'This flight offer has expired. Please run a fresh search.'
        : 'Offer revalidated live with Duffel.',
      data: {
        sourceProvider: this.code,
        providerRefId: offer.id,
        category: 'flight',
        title: sanitizeExternalText(offer.owner?.name ?? 'Flight Offer', 100),
        price: {
          amount: Number(offer.total_amount),
          currency: offer.total_currency || 'INR',
          taxesIncluded: true,
          taxAmount: offer.tax_amount ? Number(offer.tax_amount) : undefined,
        },
        availabilityStatus: expired ? 'sold_out' : 'available',
        isLive: true,
        searchTimestamp,
        quoteExpiresAt: offer.expires_at ?? null,
        bookingModel: 'direct',
        metadata: { environment: this.environment },
      },
    };
  }

  async createOrder(params: {
    offerId: string;
    expectedAmount: number;
    currency: string;
    passengers: unknown;
    idempotencyKey: string;
  }): Promise<ProviderAdapterResult<{ orderId: string; bookingReference: string }>> {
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
        message: 'DUFFEL_API_KEY is not configured; live flight order creation is disabled.',
        data: null,
      };
    }
    const validPassengers = this.validatePassengers(params.passengers);
    if (!validPassengers.success) {
      return {
        status: 'ERROR',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: 'INVALID_REQUEST',
        message: 'Passenger details failed validation.',
        data: null,
      };
    }

    const res = await safeProviderFetch<{ data?: { id?: string; booking_reference?: string } }>(
      `${DUFFEL_BASE_URL}/air/orders`,
      {
        method: 'POST',
        headers: this.headers(params.idempotencyKey),
        timeoutMs: 15000,
        maxRetries: 0, // Never blindly retry order creation without confirmed idempotency response
        body: {
          data: {
            type: 'instant',
            selected_offers: [params.offerId],
            payments: [
              {
                type: 'balance',
                amount: params.expectedAmount.toFixed(2),
                currency: params.currency,
              },
            ],
            passengers: validPassengers.data,
          },
        },
      }
    );

    if (!res.ok || !res.data?.data?.id) {
      return {
        status: 'PROVIDER_UNAVAILABLE',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.ok ? 'UPSTREAM_ERROR' : res.errorCode,
        message: res.ok ? 'Duffel did not return a confirmed order ID.' : res.message,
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
      message: 'Flight order confirmed by Duffel.',
      data: {
        orderId: res.data.data.id,
        bookingReference: res.data.data.booking_reference ?? res.data.data.id,
      },
    };
  }

  async getOrder(orderId: string): Promise<ProviderAdapterResult<Record<string, unknown>>> {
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
        message: 'DUFFEL_API_KEY is not configured.',
        data: null,
      };
    }
    const res = await safeProviderFetch<{ data?: Record<string, unknown> }>(
      `${DUFFEL_BASE_URL}/air/orders/${encodeURIComponent(orderId)}`,
      { method: 'GET', headers: this.headers(), timeoutMs: 8000, maxRetries: 1 }
    );
    if (!res.ok || !res.data?.data) {
      return {
        status: 'ERROR',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.ok ? 'UPSTREAM_ERROR' : res.errorCode,
        message: res.ok ? 'Order not found.' : res.message,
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
      message: 'Order retrieved from Duffel.',
      data: res.data.data,
    };
  }

  async requestCancellation(orderId: string): Promise<ProviderAdapterResult<{ cancellationId: string }>> {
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
        message: 'DUFFEL_API_KEY is not configured.',
        data: null,
      };
    }
    const res = await safeProviderFetch<{ data?: { id?: string } }>(
      `${DUFFEL_BASE_URL}/air/order_cancellations`,
      {
        method: 'POST',
        headers: this.headers(),
        timeoutMs: 10000,
        body: { data: { order_id: orderId } },
      }
    );
    if (!res.ok || !res.data?.data?.id) {
      return {
        status: 'PROVIDER_UNAVAILABLE',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.ok ? 'UPSTREAM_ERROR' : res.errorCode,
        message: res.ok ? 'Cancellation request rejected.' : res.message,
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
      message: 'Cancellation quote created with Duffel.',
      data: { cancellationId: res.data.data.id },
    };
  }
}

export const duffelFlightsAdapter = new DuffelFlightsAdapter();

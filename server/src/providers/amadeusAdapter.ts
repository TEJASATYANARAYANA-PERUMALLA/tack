import { env } from '../config/env.ts';
import type {
  FlightProviderAdapter,
  NormalizedOffer,
  ProviderAdapterResult,
  ProviderHealthReport,
} from './types.ts';

/**
 * Amadeus Flight Offers adapter (companion to Duffel).
 * Note: Presence of test API credentials does NOT automatically grant production ticketing permission.
 */
export class AmadeusFlightsAdapter implements FlightProviderAdapter {
  readonly code = 'amadeus';
  readonly name = 'Amadeus Flights API';
  readonly category = 'Flights GDS' as const;
  readonly envVarNames = ['AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.amadeusClientId.trim() && env.providers.amadeusClientSecret.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    const configured = this.isConfigured();
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured,
      status: configured ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: configured ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: configured ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: configured
        ? 'Amadeus credentials detected; live ticketing requires approved production GDS agreement.'
        : 'AMADEUS_CLIENT_ID / AMADEUS_CLIENT_SECRET not configured. No live Amadeus offers retrieved.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchOffers(params: {
    origin: string;
    destination: string;
    departureDate?: string;
    returnDate?: string;
    passengers?: number;
    cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first';
    multiCityLegs?: Array<{ origin: string; destination: string; departureDate: string }>;
  }): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    const configured = this.isConfigured();
    return {
      status: configured ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: configured ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: configured ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: configured
        ? `Amadeus access pending production approval for ${params.origin} → ${params.destination}.`
        : `PROVIDER_NOT_CONFIGURED: Set AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET to compare Amadeus fares for ${params.origin} → ${params.destination}.`,
      data: null,
    };
  }

  async revalidateOffer(offerId: string): Promise<ProviderAdapterResult<NormalizedOffer>> {
    return {
      status: 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PRICE_REVALIDATION_REQUIRED' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: 'NOT_CONFIGURED',
      message: `Live Amadeus price revalidation is not connected for offer ${offerId}.`,
      data: null,
    };
  }
}

export const amadeusFlightsAdapter = new AmadeusFlightsAdapter();

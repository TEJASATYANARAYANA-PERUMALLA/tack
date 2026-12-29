import { env } from '../config/env.ts';
import type {
  NormalizedOffer,
  ProviderAdapterResult,
  ProviderHealthReport,
  TravelProviderAdapter,
} from './types.ts';

/**
 * Authorized Indian Rail partner adapter interface.
 * Never scrapes IRCTC or unauthorized booking websites.
 * Only activates when an authorized partner credential and endpoint contract are supplied.
 */
export class AuthorizedRailPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'rail_partner';
  readonly name = 'Authorized Indian Rail Partner';
  readonly category = 'Railways IRCTC' as const;
  readonly envVarNames = ['RAIL_PARTNER_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.railPartnerApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'RAIL_PARTNER_API_KEY is present; bind an approved IRCTC B2B / authorized rail aggregator endpoint contract to enable live search.'
        : 'Authorized Indian rail partner credentials are not configured. No scraping is performed.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchTrains(params: {
    origin: string;
    destination: string;
  }): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      source: this.isConfigured() ? 'unavailable' : 'demo',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: `Authorized rail API is not active for ${params.origin} → ${params.destination}. No scraping is performed; showing labeled sample catalog data.`,
      data: null,
    };
  }
}

/**
 * Authorized intercity bus inventory partner adapter interface.
 * Never scrapes bus ticket sites.
 */
export class AuthorizedBusPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'bus_partner';
  readonly name = 'Intercity Bus Partner API';
  readonly category = 'Bus Aggregator' as const;
  readonly envVarNames = ['BUS_PARTNER_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.busPartnerApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'BUS_PARTNER_API_KEY is present; bind an approved bus inventory aggregator contract to enable live search.'
        : 'Live intercity bus inventory API is not configured. No scraping is performed.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchBuses(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      source: this.isConfigured() ? 'unavailable' : 'demo',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: 'Live bus inventory API is not configured. Showing labeled demonstration routes.',
      data: null,
    };
  }
}

/**
 * Car rentals, airport transfers, taxi & local transportation adapter interface.
 */
export class MobilityCarTransferAdapter implements TravelProviderAdapter {
  readonly code = 'mobility_partner';
  readonly name = 'Cars, Transfers & Local Mobility Partner';
  readonly category = 'Car Rentals' as const;
  readonly envVarNames = ['CAR_RENTAL_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.carRentalApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'CAR_RENTAL_API_KEY is present; bind an approved car rental / transfer supplier endpoint to activate live inventory.'
        : 'Live car rental, airport transfer, and taxi API is not configured.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchMobility(kind: 'car' | 'transfer' | 'taxi' = 'car'): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      source: this.isConfigured() ? 'unavailable' : 'demo',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: `Live ${kind} inventory API is not configured. Showing labeled demonstration options.`,
      data: null,
    };
  }
}

export class RedBusPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'redbus_partner';
  readonly name = 'redBus Authorized Partner API';
  readonly category = 'Bus Aggregator' as const;
  readonly envVarNames = ['REDBUS_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.redbusApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'REDBUS_API_KEY detected; commercial partner contract required to enable live seats and booking.'
        : 'REDBUS_API_KEY not configured. Zero scraping performed.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchBuses(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: 'Live redBus partner inventory is not active. No scraping or fabricated seat counts are shown.',
      data: null,
    };
  }
}

export class AbhiBusPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'abhibus_partner';
  readonly name = 'AbhiBus Authorized Partner API';
  readonly category = 'Bus Aggregator' as const;
  readonly envVarNames = ['ABHIBUS_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.abhibusApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'ABHIBUS_API_KEY detected; commercial partner contract required to enable live seats and booking.'
        : 'ABHIBUS_API_KEY not configured. Zero scraping performed.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchBuses(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: 'Live AbhiBus partner inventory is not active. No scraping or fabricated seat counts are shown.',
      data: null,
    };
  }
}

export class TaxiPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'taxi_partner';
  readonly name = 'Authorized Taxi & Airport Transfer Partner';
  readonly category = 'Taxi & Transfers' as const;
  readonly envVarNames = ['TAXI_PARTNER_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.taxiPartnerApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'TAXI_PARTNER_API_KEY detected; bind approved dispatch endpoint for live fares.'
        : 'Live taxi/transfer API not configured. Distance estimates are labeled ESTIMATED_TRANSFER.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchTaxis(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: 'Live taxi & transfer pricing API is not configured.',
      data: null,
    };
  }
}

export class CarRentalPartnerAdapter implements TravelProviderAdapter {
  readonly code = 'car_rental_partner';
  readonly name = 'Authorized Car Rental Partner';
  readonly category = 'Car Rentals' as const;
  readonly envVarNames = ['CAR_RENTAL_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.carRentalApiKey.trim());
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: this.isConfigured() ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: this.isConfigured()
        ? 'CAR_RENTAL_API_KEY detected; bind approved rental supplier contract.'
        : 'CAR_RENTAL_API_KEY not configured.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchCars(): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    return {
      status: this.isConfigured() ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: this.isConfigured() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: this.isConfigured() ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message: 'Live car rental inventory API is not configured.',
      data: null,
    };
  }
}

export const railPartnerAdapter = new AuthorizedRailPartnerAdapter();
export const busPartnerAdapter = new AuthorizedBusPartnerAdapter();
export const redBusPartnerAdapter = new RedBusPartnerAdapter();
export const abhiBusPartnerAdapter = new AbhiBusPartnerAdapter();
export const taxiPartnerAdapter = new TaxiPartnerAdapter();
export const carRentalPartnerAdapter = new CarRentalPartnerAdapter();
export const mobilityPartnerAdapter = new MobilityCarTransferAdapter();

import { env } from '../config/env.ts';
import { VERIFIED_FERRY_ROUTES, VERIFIED_FERRY_TERMINALS } from '../../../src/data/ferryCatalog.ts';
import type {
  FerryProviderAdapter,
  NormalizedOffer,
  ProviderAdapterResult,
  ProviderHealthReport,
} from './types.ts';

/**
 * Authorized Ferry & Coastal Operators Adapter.
 * Strictly separates verified reference route geometry from unavailable live booking inventory.
 * Never invents ferry departure times, seat availability, or ticket prices.
 */
export class AuthorizedFerryProviderAdapter implements FerryProviderAdapter {
  readonly code = 'ferry_partner';
  readonly name = 'Authorized Coastal & Island Ferry Operators';
  readonly category = 'Ferry & Coastal' as const;
  readonly envVarNames = ['FERRY_PARTNER_API_KEY'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.ferryPartnerApiKey.trim());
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
        ? 'FERRY_PARTNER_API_KEY detected; bind approved port/operator ticketing contract to activate live sailings.'
        : 'Live ferry operator booking API is not connected. Verified coastal/island reference routes are served separately.',
      checkedAt: new Date().toISOString(),
    };
  }

  async searchFerries(params?: {
    departurePort?: string;
    arrivalPort?: string;
    date?: string;
  }): Promise<ProviderAdapterResult<NormalizedOffer[]>> {
    const dep = (params?.departurePort ?? '').trim().toLowerCase();
    const arr = (params?.arrivalPort ?? '').trim().toLowerCase();
    const matches = VERIFIED_FERRY_ROUTES.filter((r) => {
      const okDep = !dep || r.departurePortName.toLowerCase().includes(dep) || r.regionName.toLowerCase().includes(dep);
      const okArr = !arr || r.arrivalPortName.toLowerCase().includes(arr) || r.regionName.toLowerCase().includes(arr);
      return okDep && okArr;
    });

    const configured = this.isConfigured();
    return {
      status: configured ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: matches.length === 0 ? 'NO_VERIFIED_SERVICE_FOUND' : configured ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: configured ? 'PARTNER_ACCESS_REQUIRED' : 'NOT_CONFIGURED',
      message:
        matches.length === 0
          ? 'NO_VERIFIED_SERVICE_FOUND: No verified ferry corridor matches those ports in our reference directory.'
          : `${matches.length} verified reference ferry route(s) found. Live schedules, seats, and fares are NOT configured (FERRY_PARTNER_API_KEY required).`,
      data: null,
    };
  }

  getReferenceDirectory() {
    return {
      terminals: VERIFIED_FERRY_TERMINALS,
      routes: VERIFIED_FERRY_ROUTES,
      dataSourceStatus: 'VERIFIED_REFERENCE_DATA' as const,
      liveBookingStatus: this.isConfigured() ? ('PROVIDER_ACCESS_PENDING' as const) : ('PROVIDER_NOT_CONFIGURED' as const),
    };
  }
}

export const ferryPartnerAdapter = new AuthorizedFerryProviderAdapter();

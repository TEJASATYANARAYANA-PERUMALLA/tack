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

const VIATOR_SANDBOX_URL = 'https://api.sandbox.viator.com/partner';
const VIATOR_PROD_URL = 'https://api.viator.com/partner';

export class ViatorAdapter implements TravelProviderAdapter {
  readonly code = 'viator';
  readonly name = 'Viator Partner API';
  readonly category = 'Activities' as const;
  readonly envVarNames = ['VIATOR_API_KEY', 'VIATOR_ENVIRONMENT'] as const;
  readonly supportsDirectBooking = false; // Enabled only when partner booking tier is granted
  readonly supportsCancellation = true;

  get environment() {
    return env.providers.viatorEnv;
  }

  private get baseUrl(): string {
    return this.environment === 'production' ? VIATOR_PROD_URL : VIATOR_SANDBOX_URL;
  }

  isConfigured(): boolean {
    return Boolean(env.providers.viatorApiKey.trim());
  }

  private headers(): Record<string, string> {
    return {
      'exp-api-key': env.providers.viatorApiKey,
      Accept: 'application/json;version=2.0',
      'Accept-Language': 'en-IN',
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
        message: 'VIATOR_API_KEY is not configured. Showing clearly labeled demo experiences.',
        checkedAt,
      };
    }

    const res = await safeProviderFetch<unknown>(
      `${this.baseUrl}/destinations`,
      { method: 'GET', headers: this.headers(), timeoutMs: 5000, maxRetries: 1 }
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
      message: res.ok ? 'Viator Partner API reachable.' : res.message,
      checkedAt,
    };
  }

  async searchProducts(params: {
    query?: string;
    destination?: string;
    currency?: string;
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
        message: 'Viator API key is not configured. Showing clearly labeled demonstration experiences.',
        data: null,
      };
    }

    const searchTerm = [params.query, params.destination].filter(Boolean).join(' ').trim() || 'sightseeing';
    const res = await safeProviderFetch<{
      products?: {
        results?: Array<{
          productCode?: string;
          title?: string;
          productUrl?: string;
          pricing?: { summary?: { fromPrice?: number }; currency?: string };
        }>;
      };
    }>(`${this.baseUrl}/search/freetext`, {
      method: 'POST',
      headers: this.headers(),
      timeoutMs: 10000,
      body: {
        searchTerm,
        currency: params.currency ?? 'INR',
        searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count: 15 } }],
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

    const items = res.data?.products?.results ?? [];
    const offers: NormalizedOffer[] = items.map((item) => ({
      sourceProvider: this.code,
      providerRefId: String(item.productCode ?? ''),
      category: 'activity',
      title: sanitizeExternalText(item.title ?? 'Activity', 140),
      price: {
        amount: Number(item.pricing?.summary?.fromPrice ?? 0),
        currency: item.pricing?.currency ?? params.currency ?? 'INR',
        taxesIncluded: true,
      },
      availabilityStatus: 'available',
      isLive: true,
      searchTimestamp,
      quoteExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      bookingModel: 'redirect',
      checkoutUrl: validateSafeRedirectUrl(item.productUrl),
      metadata: { environment: this.environment },
    }));

    return {
      status: 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: offers[0]?.quoteExpiresAt ?? null,
      message: `Retrieved ${offers.length} experience(s) from Viator (${this.environment}).`,
      data: offers,
    };
  }

  async getProductDetails(productCode: string): Promise<ProviderAdapterResult<Record<string, unknown>>> {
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
        message: 'VIATOR_API_KEY is not configured.',
        data: null,
      };
    }
    const res = await safeProviderFetch<Record<string, unknown>>(
      `${this.baseUrl}/products/${encodeURIComponent(productCode)}`,
      { method: 'GET', headers: this.headers(), timeoutMs: 8000, maxRetries: 1 }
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
    return {
      status: 'OK',
      source: 'live',
      provider: this.name,
      environment: this.environment,
      searchTimestamp,
      quoteExpiresAt: null,
      message: 'Activity product details retrieved from Viator.',
      data: res.data,
    };
  }

  async cancelBooking(bookingRef: string): Promise<ProviderAdapterResult<Record<string, unknown>>> {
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
        message: 'VIATOR_API_KEY is not configured.',
        data: null,
      };
    }
    const res = await safeProviderFetch<Record<string, unknown>>(
      `${this.baseUrl}/bookings/${encodeURIComponent(bookingRef)}/cancel`,
      { method: 'POST', headers: this.headers(), body: {}, timeoutMs: 10000 }
    );
    if (!res.ok) {
      return {
        status: res.errorCode === 'FORBIDDEN' ? 'ERROR' : 'PROVIDER_UNAVAILABLE',
        source: 'unavailable',
        provider: this.name,
        environment: this.environment,
        searchTimestamp,
        quoteExpiresAt: null,
        errorCode: res.errorCode === 'FORBIDDEN' ? 'PARTNER_ACCESS_REQUIRED' : res.errorCode,
        message: res.message,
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
      message: 'Booking cancellation submitted to Viator.',
      data: res.data,
    };
  }
}

export const viatorAdapter = new ViatorAdapter();

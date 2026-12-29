import {
  ESTIMATED_REFERENCE_RATES_FROM_INR,
  SUPPORTED_CURRENCIES,
  convertCurrencyAmount,
  isSupportedCurrency,
  normalizeCurrency,
  type ExchangeRateSnapshot,
  type SupportedCurrency,
} from '../../../src/utils/currency.ts';
import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedSnapshot: { data: ExchangeRateSnapshot; expiresAt: number } | null = null;

/**
 * Fetches live INR-based exchange rates from ExchangeRate-API if configured
 * (via EXCHANGE_RATE_API_KEY) or the keyless public open.er-api.com endpoint.
 * Falls back honestly to clearly labeled `estimated_reference` rates on error/offline.
 */
export async function getExchangeRates(): Promise<ExchangeRateSnapshot> {
  const now = Date.now();
  if (cachedSnapshot && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot.data;
  }

  const apiKey = env.providers.exchangeRateApiKey;
  const url = apiKey
    ? `https://v6.exchangerate-api.com/v6/${encodeURIComponent(apiKey)}/latest/INR`
    : 'https://open.er-api.com/v6/latest/INR';
  const providerName = apiKey ? 'ExchangeRate-API (v6)' : 'ExchangeRate-API Open Feed';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        conversion_rates?: Record<string, number>;
        rates?: Record<string, number>;
        time_last_update_utc?: string;
      };
      const rawRates = json.conversion_rates ?? json.rates;
      if (rawRates && typeof rawRates === 'object') {
        const mapped = { ...ESTIMATED_REFERENCE_RATES_FROM_INR };
        let validCount = 0;
        for (const code of SUPPORTED_CURRENCIES) {
          const val = rawRates[code];
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            mapped[code] = val;
            validCount++;
          }
        }
        mapped.INR = 1;
        if (validCount >= 8) {
          const snapshot: ExchangeRateSnapshot = {
            base: 'INR',
            rates: mapped,
            source: 'live',
            provider: providerName,
            fetchedAt: new Date().toISOString(),
            disclaimer:
              'Indicative mid-market exchange rates. Final bank, card, or supplier checkout charges may differ.',
          };
          cachedSnapshot = { data: snapshot, expiresAt: now + CACHE_TTL_MS };
          return snapshot;
        }
      }
    }
  } catch (err) {
    logger.warn('Live FX feed unreachable, using labeled estimated reference rates', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }

  const fallback: ExchangeRateSnapshot = {
    base: 'INR',
    rates: { ...ESTIMATED_REFERENCE_RATES_FROM_INR },
    source: 'estimated_reference',
    provider: 'TripMate Offline Reference Table (Not Live)',
    fetchedAt: new Date().toISOString(),
    disclaimer:
      'Live FX feed could not be reached. These are approximate reference rates only — never final supplier charges.',
  };
  cachedSnapshot = { data: fallback, expiresAt: now + 5 * 60 * 1000 };
  return fallback;
}

export async function convertWithLiveOrReferenceFx(params: {
  amount: number;
  from: string;
  to: string;
}): Promise<{
  originalAmount: number;
  originalCurrency: SupportedCurrency;
  convertedAmount: number;
  targetCurrency: SupportedCurrency;
  rate: number;
  source: 'live' | 'estimated_reference';
  provider: string;
  fetchedAt: string;
  disclaimer: string;
}> {
  const from = normalizeCurrency(params.from);
  const to = normalizeCurrency(params.to);
  if (!isSupportedCurrency(params.from) || !isSupportedCurrency(params.to)) {
    throw new Error(
      `Unsupported currency. Supported ISO codes: ${SUPPORTED_CURRENCIES.join(', ')}`
    );
  }
  const snapshot = await getExchangeRates();
  const convertedAmount = convertCurrencyAmount({
    amount: params.amount,
    from,
    to,
    ratesFromInr: snapshot.rates,
  });
  const rate = snapshot.rates[to] / snapshot.rates[from];
  return {
    originalAmount: params.amount,
    originalCurrency: from,
    convertedAmount,
    targetCurrency: to,
    rate: Number(rate.toFixed(6)),
    source: snapshot.source,
    provider: snapshot.provider,
    fetchedAt: snapshot.fetchedAt,
    disclaimer: snapshot.disclaimer,
  };
}

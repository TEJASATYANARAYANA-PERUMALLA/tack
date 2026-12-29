export const SUPPORTED_CURRENCIES = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'JPY',
  'SGD',
  'THB',
  'AUD',
  'CAD',
  'CHF',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface CurrencyMeta {
  code: SupportedCurrency;
  symbol: string;
  name: string;
  locale: string;
  decimals: number;
}

export const CURRENCY_META: Record<SupportedCurrency, CurrencyMeta> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN', decimals: 0 },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', decimals: 2 },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP', decimals: 0 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG', decimals: 2 },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'th-TH', decimals: 0 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU', decimals: 2 },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA', decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', locale: 'de-CH', decimals: 2 },
};

export interface ExchangeRateSnapshot {
  base: 'INR';
  /** Units of target currency per 1 INR */
  rates: Record<SupportedCurrency, number>;
  source: 'live' | 'estimated_reference';
  provider: string;
  fetchedAt: string;
  disclaimer: string;
}

/**
 * Clearly labeled approximate reference rates used ONLY as an offline fallback
 * when no live FX provider response is available. Never presented as live rates.
 */
export const ESTIMATED_REFERENCE_RATES_FROM_INR: Record<SupportedCurrency, number> = {
  INR: 1,
  USD: 0.0119,
  EUR: 0.011,
  GBP: 0.0094,
  AED: 0.0437,
  JPY: 1.82,
  SGD: 0.016,
  THB: 0.41,
  AUD: 0.0182,
  CAD: 0.0164,
  CHF: 0.0105,
};

export function isSupportedCurrency(code?: string | null): code is SupportedCurrency {
  if (!code) return false;
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code.trim().toUpperCase());
}

export function normalizeCurrency(code?: string | null): SupportedCurrency {
  const upper = code?.trim().toUpperCase();
  return isSupportedCurrency(upper) ? upper : 'INR';
}

export function formatCurrency(amount: number, currency: SupportedCurrency = 'INR', compactWhole = false): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  const digits = compactWhole ? 0 : meta.decimals;
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.code,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}

/**
 * Converts an amount from one supported currency to another using an explicit INR-based rate table.
 * Throws if either currency rate is missing so currencies are never silently mixed.
 */
export function convertCurrencyAmount(params: {
  amount: number;
  from: SupportedCurrency;
  to: SupportedCurrency;
  ratesFromInr: Record<SupportedCurrency, number>;
}): number {
  const { amount, from, to, ratesFromInr } = params;
  if (!Number.isFinite(amount)) {
    throw new Error('Cannot convert non-finite monetary amount.');
  }
  if (from === to) return amount;
  const fromRate = ratesFromInr[from];
  const toRate = ratesFromInr[to];
  if (!fromRate || fromRate <= 0 || !toRate || toRate <= 0) {
    throw new Error(`Exchange rate unavailable for ${from} -> ${to}.`);
  }
  const amountInInr = amount / fromRate;
  const converted = amountInInr * toRate;
  const decimals = CURRENCY_META[to]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round(converted * factor) / factor;
}

/**
 * Sums monetary items ONLY after verifying all items match the target currency
 * (or converting each item explicitly with the supplied rate snapshot).
 */
export function sumConvertedAmounts(params: {
  items: Array<{ amount: number; currency: SupportedCurrency }>;
  targetCurrency: SupportedCurrency;
  ratesFromInr?: Record<SupportedCurrency, number>;
}): number {
  const { items, targetCurrency, ratesFromInr } = params;
  let total = 0;
  for (const item of items) {
    if (item.currency === targetCurrency) {
      total += item.amount;
    } else {
      if (!ratesFromInr) {
        throw new Error(
          `Cannot mix currencies (${item.currency} and ${targetCurrency}) without an exchange-rate table.`
        );
      }
      total += convertCurrencyAmount({
        amount: item.amount,
        from: item.currency,
        to: targetCurrency,
        ratesFromInr,
      });
    }
  }
  const decimals = CURRENCY_META[targetCurrency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round(total * factor) / factor;
}

export function buildDualCurrencyLabel(params: {
  amountInSupplierCurrency: number;
  supplierCurrency: SupportedCurrency;
  displayCurrency: SupportedCurrency;
  snapshot: ExchangeRateSnapshot;
}): {
  primary: string;
  originalNote?: string;
  isConverted: boolean;
  isLive: boolean;
} {
  const { amountInSupplierCurrency, supplierCurrency, displayCurrency, snapshot } = params;
  if (supplierCurrency === displayCurrency) {
    return {
      primary: formatCurrency(amountInSupplierCurrency, displayCurrency, true),
      isConverted: false,
      isLive: snapshot.source === 'live',
    };
  }
  const converted = convertCurrencyAmount({
    amount: amountInSupplierCurrency,
    from: supplierCurrency,
    to: displayCurrency,
    ratesFromInr: snapshot.rates,
  });
  return {
    primary: `${snapshot.source === 'live' ? '' : '~'}${formatCurrency(converted, displayCurrency, true)}`,
    originalNote: `${formatCurrency(amountInSupplierCurrency, supplierCurrency)} ${supplierCurrency} (${snapshot.source === 'live' ? 'live FX' : 'est. FX'})`,
    isConverted: true,
    isLive: snapshot.source === 'live',
  };
}

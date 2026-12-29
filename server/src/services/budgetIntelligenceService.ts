import { convertWithLiveOrReferenceFx } from './currencyService.ts';
import { isSupportedCurrency, normalizeCurrency } from '../../../src/utils/currency.ts';

export type BudgetTravelStyle =
  | 'budget'
  | 'backpacking'
  | 'mid-range'
  | 'luxury'
  | 'adventure'
  | 'family'
  | 'romantic'
  | 'pilgrimage'
  | 'cultural'
  | 'nature'
  | 'wildlife'
  | 'business'
  | 'solo';

interface DailyRatesInr {
  accommodationPerRoom: number;
  foodPerPerson: number;
  localTransportPerPerson: number;
  activitiesPerPerson: number;
  shoppingPerPerson: number;
  intercityBasePerPerson: number;
}

const STYLE_RATES_INR: Record<BudgetTravelStyle, DailyRatesInr> = {
  backpacking: {
    accommodationPerRoom: 1100,
    foodPerPerson: 550,
    localTransportPerPerson: 300,
    activitiesPerPerson: 400,
    shoppingPerPerson: 200,
    intercityBasePerPerson: 1800,
  },
  budget: {
    accommodationPerRoom: 2000,
    foodPerPerson: 800,
    localTransportPerPerson: 450,
    activitiesPerPerson: 600,
    shoppingPerPerson: 350,
    intercityBasePerPerson: 3200,
  },
  pilgrimage: {
    accommodationPerRoom: 2200,
    foodPerPerson: 650,
    localTransportPerPerson: 500,
    activitiesPerPerson: 300,
    shoppingPerPerson: 400,
    intercityBasePerPerson: 2800,
  },
  solo: {
    accommodationPerRoom: 2600,
    foodPerPerson: 900,
    localTransportPerPerson: 550,
    activitiesPerPerson: 750,
    shoppingPerPerson: 400,
    intercityBasePerPerson: 3600,
  },
  cultural: {
    accommodationPerRoom: 3600,
    foodPerPerson: 1100,
    localTransportPerPerson: 650,
    activitiesPerPerson: 950,
    shoppingPerPerson: 600,
    intercityBasePerPerson: 4500,
  },
  nature: {
    accommodationPerRoom: 3800,
    foodPerPerson: 1000,
    localTransportPerPerson: 750,
    activitiesPerPerson: 900,
    shoppingPerPerson: 350,
    intercityBasePerPerson: 4600,
  },
  adventure: {
    accommodationPerRoom: 3400,
    foodPerPerson: 1100,
    localTransportPerPerson: 800,
    activitiesPerPerson: 1800,
    shoppingPerPerson: 350,
    intercityBasePerPerson: 4800,
  },
  wildlife: {
    accommodationPerRoom: 5200,
    foodPerPerson: 1300,
    localTransportPerPerson: 1000,
    activitiesPerPerson: 2200,
    shoppingPerPerson: 400,
    intercityBasePerPerson: 5200,
  },
  'mid-range': {
    accommodationPerRoom: 4500,
    foodPerPerson: 1300,
    localTransportPerPerson: 700,
    activitiesPerPerson: 1100,
    shoppingPerPerson: 700,
    intercityBasePerPerson: 5500,
  },
  family: {
    accommodationPerRoom: 5500,
    foodPerPerson: 1200,
    localTransportPerPerson: 850,
    activitiesPerPerson: 1200,
    shoppingPerPerson: 800,
    intercityBasePerPerson: 5200,
  },
  romantic: {
    accommodationPerRoom: 8500,
    foodPerPerson: 2200,
    localTransportPerPerson: 1100,
    activitiesPerPerson: 1800,
    shoppingPerPerson: 1200,
    intercityBasePerPerson: 7500,
  },
  business: {
    accommodationPerRoom: 9000,
    foodPerPerson: 2000,
    localTransportPerPerson: 1400,
    activitiesPerPerson: 500,
    shoppingPerPerson: 500,
    intercityBasePerPerson: 9500,
  },
  luxury: {
    accommodationPerRoom: 18000,
    foodPerPerson: 3800,
    localTransportPerPerson: 2400,
    activitiesPerPerson: 3500,
    shoppingPerPerson: 2800,
    intercityBasePerPerson: 14000,
  },
};

const INTERNATIONAL_HINTS = [
  'japan', 'tokyo', 'kyoto', 'osaka', 'singapore', 'paris', 'london', 'dubai',
  'thailand', 'bangkok', 'bali', 'europe', 'swiss', 'switzerland', 'italy',
  'usa', 'new york', 'maldives', 'vietnam', 'australia', 'canada', 'korea',
];

export function isLikelyInternationalDestination(destination: string): boolean {
  const lower = destination.toLowerCase();
  return INTERNATIONAL_HINTS.some((hint) => lower.includes(hint));
}

export interface BudgetEstimateOutput {
  destination: string;
  days: number;
  nights: number;
  adults: number;
  children: number;
  style: BudgetTravelStyle;
  isInternational: boolean;
  currency: string;
  fxSource: string;
  fxRateFromInr: number;
  calculatedAt: string;
  isEstimated: true;
  disclaimer: string;
  breakdown: {
    accommodation: number;
    intercityTransport: number;
    food: number;
    localTransport: number;
    activities: number;
    shopping: number;
    estimatedTaxes: number;
    emergencyReserve: number;
  };
  totalEstimated: number;
  perDayEstimated: number;
  perPersonEstimated: number;
  targetBudget: number | null;
  withinTargetBudget: boolean | null;
  warnings: string[];
  lowerCostAlternatives: string[];
}

export async function calculateSmartBudget(params: {
  destination: string;
  days: number;
  adults: number;
  children?: number;
  style: BudgetTravelStyle;
  currency?: string;
  targetBudget?: number | null;
}): Promise<BudgetEstimateOutput> {
  const days = Math.min(30, Math.max(1, Math.floor(params.days)));
  const nights = Math.max(0, days - 1);
  const adults = Math.min(12, Math.max(1, Math.floor(params.adults)));
  const children = Math.min(10, Math.max(0, Math.floor(params.children ?? 0)));
  const effectiveTravelers = adults + children * 0.65;
  const rooms = Math.max(1, Math.ceil(adults / 2));
  const intl = isLikelyInternationalDestination(params.destination);
  const intlMult = intl ? 1.85 : 1.0;

  const base = STYLE_RATES_INR[params.style] ?? STYLE_RATES_INR['mid-range'];
  const accommodationInr = Math.round(nights * rooms * base.accommodationPerRoom * intlMult);
  const intercityInr = Math.round(
    effectiveTravelers * base.intercityBasePerPerson * (intl ? 3.2 : 1.0)
  );
  const foodInr = Math.round(days * effectiveTravelers * base.foodPerPerson * intlMult);
  const localTransportInr = Math.round(days * effectiveTravelers * base.localTransportPerPerson * intlMult);
  const activitiesInr = Math.round(days * effectiveTravelers * base.activitiesPerPerson * (intl ? 1.6 : 1.0));
  const shoppingInr = Math.round(days * effectiveTravelers * base.shoppingPerPerson);

  const subtotalInr =
    accommodationInr + intercityInr + foodInr + localTransportInr + activitiesInr + shoppingInr;
  const taxesInr = Math.round(subtotalInr * 0.12); // Estimated GST / local tourism taxes
  const emergencyInr = Math.round(subtotalInr * 0.08);
  const totalInr = subtotalInr + taxesInr + emergencyInr;

  const targetCurrency = isSupportedCurrency(params.currency ?? 'INR')
    ? normalizeCurrency(params.currency ?? 'INR')
    : 'INR';

  let fxRate = 1;
  let fxSource = 'Base INR (no conversion required)';
  if (targetCurrency !== 'INR') {
    const fx = await convertWithLiveOrReferenceFx({ amount: 1000, from: 'INR', to: targetCurrency });
    fxRate = fx.rate;
    fxSource = `${fx.source} (${fx.provider})`;
  }

  const convert = (valInr: number) => Math.round(valInr * fxRate);
  const breakdown = {
    accommodation: convert(accommodationInr),
    intercityTransport: convert(intercityInr),
    food: convert(foodInr),
    localTransport: convert(localTransportInr),
    activities: convert(activitiesInr),
    shopping: convert(shoppingInr),
    estimatedTaxes: convert(taxesInr),
    emergencyReserve: convert(emergencyInr),
  };

  const totalEstimated = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const headcount = adults + children;
  const perDayEstimated = Math.round(totalEstimated / days);
  const perPersonEstimated = Math.round(totalEstimated / Math.max(1, headcount));

  const targetBudget =
    typeof params.targetBudget === 'number' && Number.isFinite(params.targetBudget) && params.targetBudget > 0
      ? Math.round(params.targetBudget)
      : null;
  const withinTargetBudget = targetBudget !== null ? totalEstimated <= targetBudget : null;

  const warnings: string[] = [];
  const lowerCostAlternatives: string[] = [];

  if (withinTargetBudget === false && targetBudget !== null) {
    const gap = totalEstimated - targetBudget;
    warnings.push(
      `Estimated total exceeds your target budget by ${gap.toLocaleString()} ${targetCurrency}.`
    );
    lowerCostAlternatives.push('Switch accommodation tier from current style to budget guesthouses or homestays.');
    lowerCostAlternatives.push('Trim 1–2 days or replace paid tours with free heritage walks and public viewpoints.');
    if (intl) {
      lowerCostAlternatives.push('Book intercity transit earlier or consider a lower-cost regional destination.');
    } else {
      lowerCostAlternatives.push('Prefer express trains or overnight sleeper buses over peak-hour flights.');
    }
  }
  if (intl) {
    warnings.push('International estimates do not include visa fees, travel insurance, or fluctuating peak airfares.');
  }
  if (children > 0) {
    warnings.push('Family estimate applies a 0.65× reference weight per child; confirm exact airline/hotel age policies.');
  }

  return {
    destination: params.destination,
    days,
    nights,
    adults,
    children,
    style: params.style,
    isInternational: intl,
    currency: targetCurrency,
    fxSource,
    fxRateFromInr: Number(fxRate.toFixed(6)),
    calculatedAt: new Date().toISOString(),
    isEstimated: true,
    disclaimer:
      'These figures are transparent AI reference estimates — NOT confirmed airline, hotel, or ticket quotes.',
    breakdown,
    totalEstimated,
    perDayEstimated,
    perPersonEstimated,
    targetBudget,
    withinTargetBudget,
    warnings,
    lowerCostAlternatives,
  };
}

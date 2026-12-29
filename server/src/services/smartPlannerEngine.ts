import crypto from 'node:crypto';
import { EXTRA_INDIAN_DESTINATIONS } from './indianCitiesKnowledge.ts';

export type BudgetBucket =
  | 'transportation'
  | 'accommodation'
  | 'food'
  | 'entry_tickets_activities'
  | 'other';

export type CostScope = 'per_person' | 'group';

export type DistanceSource = 'road' | 'straight_line' | 'none';

export type ReplanChangeType =
  | 'initial_plan'
  | 'weather_replan'
  | 'preference_change'
  | 'budget_change'
  | 'time_change';

export type AttractionCategory =
  | 'beach'
  | 'history'
  | 'museum'
  | 'temple'
  | 'culture'
  | 'food'
  | 'nature'
  | 'shopping'
  | 'adventure'
  | 'stay'
  | 'transport';

export interface SmartCatalogPlace {
  key: string;
  name: string;
  category: AttractionCategory;
  description: string;
  indoor: boolean;
  durationMinutes: number;
  estimatedEntryCostInr: number; // per person, clearly labeled estimated
  lat: number;
  lng: number;
  preferredSlot: 'Morning' | 'Afternoon' | 'Evening';
  sourceName: string;
}

export interface SmartDestinationCatalog {
  slug: string;
  name: string;
  region: string;
  country: string;
  centerLat: number;
  centerLng: number;
  tagline: string;
  estimatedStayPerNightGroupInr: {
    budget: number;
    standard: number;
    comfort: number;
  };
  estimatedLocalTransportPerDayGroupInr: {
    budget: number;
    standard: number;
    comfort: number;
  };
  estimatedFoodPerPersonPerDayInr: {
    budget: number;
    standard: number;
    comfort: number;
  };
  places: SmartCatalogPlace[];
}

export interface SmartItineraryItem {
  id: string;
  dayNumber: number;
  slot: 'Morning' | 'Afternoon' | 'Evening' | 'Stay' | 'Transport' | 'Food';
  sortOrder: number;
  title: string;
  category: AttractionCategory;
  description: string;
  indoor: boolean;
  durationMinutes: number;
  costInr: number;
  costScope: CostScope;
  budgetBucket: BudgetBucket;
  isEstimated: boolean;
  lat: number | null;
  lng: number | null;
  distanceFromPrevKm: number | null;
  travelMinutesFromPrev: number | null;
  distanceSource: DistanceSource;
  sourceName: string;
  status: 'planned' | 'replaced' | 'skipped';
  replanReason?: string | null;
}

export interface SmartBudgetBreakdown {
  currency: 'INR';
  travelers: number;
  budgetInr: number;
  transportation: number;
  accommodation: number;
  food: number;
  entry_tickets_activities: number;
  other: number;
  total_cost_inr: number;
  per_person_cost_inr: number;
  remaining_budget_inr: number;
  within_budget: boolean;
  estimated: true;
  note: string;
}

export interface SmartReplanResult {
  updatedItems: SmartItineraryItem[];
  affectedDays: number[];
  changeType: ReplanChangeType;
  reason: string;
  summary: string;
  beforeSnapshot: Array<{
    id: string;
    dayNumber: number;
    slot: string;
    title: string;
    category: string;
    indoor: boolean;
    costInr: number;
    status: string;
  }>;
  afterSnapshot: Array<{
    id: string;
    dayNumber: number;
    slot: string;
    title: string;
    category: string;
    indoor: boolean;
    costInr: number;
    status: string;
  }>;
  budget: SmartBudgetBreakdown;
}

export interface GroupCompanionInput {
  id: string;
  displayName: string;
  role: string;
}

export interface GroupExpenseInput {
  id: string;
  paidByName: string;
  title: string;
  category: BudgetBucket;
  amountInr: number;
  splitScope: 'equal' | 'personal';
}

export interface GroupSettlementSummary {
  totalSpentInr: number;
  equalSharedTotalInr: number;
  equalSharePerPersonInr: number;
  balances: Array<{
    displayName: string;
    paidInr: number;
    owedShareInr: number;
    netBalanceInr: number; // positive = should receive, negative = owes
  }>;
  settlements: Array<{
    from: string;
    to: string;
    amountInr: number;
  }>;
}

export const SMART_DESTINATION_CATALOG: SmartDestinationCatalog[] = [
  {
    slug: 'visakhapatnam',
    name: 'Visakhapatnam',
    region: 'Andhra Pradesh',
    country: 'India',
    centerLat: 17.6868,
    centerLng: 83.2185,
    tagline: 'Coastal heritage, Bay of Bengal beaches, naval museums, and spicy Andhra cuisine.',
    estimatedStayPerNightGroupInr: { budget: 1200, standard: 2200, comfort: 3800 },
    estimatedLocalTransportPerDayGroupInr: { budget: 350, standard: 750, comfort: 1400 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 700, comfort: 1200 },
    places: [
      {
        key: 'vizag-rk-beach',
        name: 'Ramakrishna (RK) Beach Promenade',
        category: 'beach',
        description:
          'Scenic Bay of Bengal promenade with sunrise views, Kali Temple edge, and coastal evening vibe. Swimming is discouraged due to strong currents.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 17.7143,
        lng: 83.3236,
        preferredSlot: 'Morning',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-ins-kurusura',
        name: 'INS Kurusura Submarine Museum',
        category: 'museum',
        description:
          'Walk inside a decommissioned Indian Navy Kalvari-class submarine displaying sonar, torpedo, and control rooms. Great sheltered rain-safe heritage stop.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 70,
        lat: 17.7169,
        lng: 83.3292,
        preferredSlot: 'Afternoon',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-tu142',
        name: 'TU 142 Aircraft Museum',
        category: 'museum',
        description:
          'Fully indoor maritime patrol aircraft museum across Beach Road featuring aviation cockpits, galleries, and naval history.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 70,
        lat: 17.7176,
        lng: 83.3297,
        preferredSlot: 'Afternoon',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-visakha-museum',
        name: 'Visakha Museum (Municipal Museum)',
        category: 'history',
        description:
          'Restored 19th-century Dutch bungalow preserving Kalinga sculptures, Vizianagaram dynasty artifacts, and coastal maritime history.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 30,
        lat: 17.7219,
        lng: 83.3347,
        preferredSlot: 'Morning',
        sourceName: 'India Heritage Reference',
      },
      {
        key: 'vizag-kailasagiri',
        name: 'Kailasagiri Hilltop Park',
        category: 'nature',
        description:
          'Elevated coastal park offering sweeping bay views, landscaped gardens, and Shiva-Parvati sculptures. Best in clear late afternoon light.',
        indoor: false,
        durationMinutes: 120,
        estimatedEntryCostInr: 100,
        lat: 17.7492,
        lng: 83.3422,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-rushikonda',
        name: 'Rushikonda Beach',
        category: 'beach',
        description:
          'Golden-sand bay framed by Eastern Ghats hills roughly 15 km north of central Vizag. Outdoor coastal stop best visited in dry weather.',
        indoor: false,
        durationMinutes: 120,
        estimatedEntryCostInr: 0,
        lat: 17.7825,
        lng: 83.3852,
        preferredSlot: 'Morning',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-thotlakonda',
        name: 'Thotlakonda Buddhist Complex',
        category: 'history',
        description:
          'Ancient Hinayana Buddhist monastic complex dating to the 2nd century BCE with stupas, viharas, and coastal hill panoramas.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 20,
        lat: 17.826,
        lng: 83.4106,
        preferredSlot: 'Afternoon',
        sourceName: 'Archaeological Heritage Reference',
      },
      {
        key: 'vizag-simhachalam',
        name: 'Simhachalam Varaha Narasimha Temple',
        category: 'temple',
        description:
          '11th-century Kalinga-Dravidian hilltop temple with covered carved mandapas offering rich architecture and sheltered darshan.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 50,
        lat: 17.7664,
        lng: 83.2506,
        preferredSlot: 'Morning',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-jagadamba-food',
        name: 'Jagadamba Junction Andhra Thali & Coastal Food Walk',
        category: 'food',
        description:
          'Covered indoor eateries around Jagadamba Junction and MVP serving authentic Andhra meals, coastal curries, and Vizag punugulu.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 180,
        lat: 17.7118,
        lng: 83.3016,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Cultural Reference',
      },
      {
        key: 'vizag-kurupam-culture',
        name: 'Kurupam Market & Local Handloom Precinct',
        category: 'culture',
        description:
          'Historic covered market lanes known for Andhra handloom textiles, brassware, temple crafts, and traditional sweets. Rain-friendly cultural stop.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 17.7016,
        lng: 83.2966,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Cultural Reference',
      },
      {
        key: 'vizag-dolphins-nose',
        name: "Dolphin's Nose & Lighthouse Viewpoint",
        category: 'history',
        description:
          'Iconic rocky headland overlooking Visakhapatnam harbor and Bay of Bengal shipping channel. Outdoor coastal viewpoint.',
        indoor: false,
        durationMinutes: 60,
        estimatedEntryCostInr: 20,
        lat: 17.6768,
        lng: 83.2905,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-victory-at-sea',
        name: 'Victory at Sea War Memorial',
        category: 'history',
        description:
          'Beach Road memorial commemorating the 1971 naval defense of Visakhapatnam harbor, adjacent to the submarine museum.',
        indoor: false,
        durationMinutes: 40,
        estimatedEntryCostInr: 0,
        lat: 17.7185,
        lng: 83.3309,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Tourism Reference',
      },
      {
        key: 'vizag-kalabharathi',
        name: 'Kalabharathi Cultural Auditorium & Art Gallery',
        category: 'culture',
        description:
          'Indoor community auditorium and cultural center hosting classical music, Kuchipudi dance, and local craft exhibitions.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 50,
        lat: 17.7379,
        lng: 83.3263,
        preferredSlot: 'Evening',
        sourceName: 'Andhra Pradesh Cultural Reference',
      },
    ],
  },
  {
    slug: 'goa',
    name: 'Goa',
    region: 'Goa',
    country: 'India',
    centerLat: 15.4909,
    centerLng: 73.8278,
    tagline: 'Sun-washed beaches, Indo-Portuguese heritage quarters, and vibrant coastal dining.',
    estimatedStayPerNightGroupInr: { budget: 1400, standard: 2800, comfort: 5200 },
    estimatedLocalTransportPerDayGroupInr: { budget: 450, standard: 900, comfort: 1600 },
    estimatedFoodPerPersonPerDayInr: { budget: 550, standard: 900, comfort: 1600 },
    places: [
      {
        key: 'goa-baga',
        name: 'Baga & Calangute Beach Strip',
        category: 'beach',
        description: 'Popular North Goa sandy shoreline with coastal shacks and sea views.',
        indoor: false,
        durationMinutes: 120,
        estimatedEntryCostInr: 0,
        lat: 15.5553,
        lng: 73.7517,
        preferredSlot: 'Morning',
        sourceName: 'Goa Tourism Reference',
      },
      {
        key: 'goa-fontainhas',
        name: 'Fontainhas Latin Quarter Walk',
        category: 'culture',
        description: 'UNESCO-listed heritage neighborhood in Panaji with pastel Portuguese villas and cafes.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 15.4981,
        lng: 73.8303,
        preferredSlot: 'Afternoon',
        sourceName: 'Goa Tourism Reference',
      },
      {
        key: 'goa-bom-jesus',
        name: 'Basilica of Bom Jesus & Old Goa Churches',
        category: 'history',
        description: '16th-century baroque basilica and sheltered heritage interiors in Old Goa.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 15.5009,
        lng: 73.9116,
        preferredSlot: 'Morning',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'goa-state-museum',
        name: 'Goa State Museum',
        category: 'museum',
        description: 'Indoor museum covering Konkan archaeology, sculpture, and Indo-Portuguese history.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 50,
        lat: 15.4932,
        lng: 73.8342,
        preferredSlot: 'Afternoon',
        sourceName: 'Goa Tourism Reference',
      },
      {
        key: 'goa-aguada',
        name: 'Fort Aguada Coastal Ramparts',
        category: 'history',
        description: '17th-century Portuguese sea fort overlooking the Arabian Sea and Mandovi estuary.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 50,
        lat: 15.4922,
        lng: 73.7736,
        preferredSlot: 'Evening',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'goa-panjim-market',
        name: 'Panjim Market & Goan Thali Lunch',
        category: 'food',
        description: 'Covered municipal market and family-run restaurants serving Goan fish curry and bebinca.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 250,
        lat: 15.496,
        lng: 73.8286,
        preferredSlot: 'Evening',
        sourceName: 'Goa Cultural Reference',
      },
    ],
  },
  {
    slug: 'jaipur',
    name: 'Jaipur',
    region: 'Rajasthan',
    country: 'India',
    centerLat: 26.9124,
    centerLng: 75.7873,
    tagline: 'Pink City forts, royal observatories, craft bazaars, and Rajasthani cuisine.',
    estimatedStayPerNightGroupInr: { budget: 1200, standard: 2400, comfort: 4500 },
    estimatedLocalTransportPerDayGroupInr: { budget: 400, standard: 850, comfort: 1500 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 800, comfort: 1400 },
    places: [
      {
        key: 'jaipur-amber',
        name: 'Amber Fort',
        category: 'history',
        description: 'Hilltop Rajput fortress blending red sandstone, marble courtyards, and Sheesh Mahal.',
        indoor: false,
        durationMinutes: 150,
        estimatedEntryCostInr: 100,
        lat: 26.9855,
        lng: 75.8513,
        preferredSlot: 'Morning',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'jaipur-city-palace',
        name: 'City Palace Museums',
        category: 'museum',
        description: 'Covered royal galleries displaying textiles, armory, and Kachwaha court history.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 300,
        lat: 26.9258,
        lng: 75.8237,
        preferredSlot: 'Afternoon',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'jaipur-albert-hall',
        name: 'Albert Hall Museum',
        category: 'museum',
        description: 'Indo-Saracenic indoor museum housing carpets, miniature paintings, and heritage artifacts.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 50,
        lat: 26.9116,
        lng: 75.8195,
        preferredSlot: 'Afternoon',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'jaipur-hawa-mahal',
        name: 'Hawa Mahal & Johari Bazaar',
        category: 'culture',
        description: 'Iconic sandstone facade surrounded by historic jewelry, textile, and sweet lanes.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 50,
        lat: 26.9239,
        lng: 75.8267,
        preferredSlot: 'Evening',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'jaipur-mi-road-food',
        name: 'Old City Rajasthani Thali & Lassi Tasting',
        category: 'food',
        description: 'Traditional dal baati churma, kachori, and kulhad lassi in sheltered heritage eateries.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 220,
        lat: 26.9189,
        lng: 75.8208,
        preferredSlot: 'Evening',
        sourceName: 'Rajasthan Cultural Reference',
      },
      {
        key: 'jaipur-govind-dev',
        name: 'Govind Dev Ji Temple',
        category: 'temple',
        description: 'Revered 18th-century temple inside the City Palace complex with covered prayer hall.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 26.9289,
        lng: 75.8245,
        preferredSlot: 'Morning',
        sourceName: 'Rajasthan Tourism Reference',
      },
    ],
  },
  {
    slug: 'hyderabad',
    name: 'Hyderabad',
    region: 'Telangana',
    country: 'India',
    centerLat: 17.385,
    centerLng: 78.4867,
    tagline: 'Nizami palaces, Charminar bazaars, pearls, museums, and iconic biryani.',
    estimatedStayPerNightGroupInr: { budget: 1100, standard: 2200, comfort: 4200 },
    estimatedLocalTransportPerDayGroupInr: { budget: 350, standard: 750, comfort: 1400 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 750, comfort: 1300 },
    places: [
      {
        key: 'hyd-charminar',
        name: 'Charminar & Laad Bazaar',
        category: 'history',
        description: 'Historic 1591 monument surrounded by bangle markets and heritage lanes.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 25,
        lat: 17.3616,
        lng: 78.4747,
        preferredSlot: 'Morning',
        sourceName: 'Telangana Tourism Reference',
      },
      {
        key: 'hyd-salar-jung',
        name: 'Salar Jung Museum',
        category: 'museum',
        description: 'One of India’s largest indoor art and antiques museums along the Musi River.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 50,
        lat: 17.3714,
        lng: 78.4804,
        preferredSlot: 'Afternoon',
        sourceName: 'Telangana Tourism Reference',
      },
      {
        key: 'hyd-chowmahalla',
        name: 'Chowmahalla Palace',
        category: 'culture',
        description: 'Restored seat of the Nizams with grand Darbar Hall interiors and courtyard gardens.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 100,
        lat: 17.3578,
        lng: 78.4717,
        preferredSlot: 'Afternoon',
        sourceName: 'Telangana Tourism Reference',
      },
      {
        key: 'hyd-golconda',
        name: 'Golconda Fort',
        category: 'history',
        description: 'Acoustic granite citadel offering sweeping skyline views at sunset.',
        indoor: false,
        durationMinutes: 150,
        estimatedEntryCostInr: 25,
        lat: 17.3833,
        lng: 78.4011,
        preferredSlot: 'Evening',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'hyd-biryani',
        name: 'Old City Irani Chai & Hyderabadi Biryani Stop',
        category: 'food',
        description: 'Indoor culinary stop featuring classic dum biryani, haleem (seasonal), and Osmania biscuits.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 240,
        lat: 17.3665,
        lng: 78.4749,
        preferredSlot: 'Evening',
        sourceName: 'Telangana Cultural Reference',
      },
    ],
  },
  ...EXTRA_INDIAN_DESTINATIONS,
];

export function findSmartDestination(query: string): SmartDestinationCatalog | null {
  const norm = query.trim().toLowerCase();
  if (!norm) return null;
  for (const dest of SMART_DESTINATION_CATALOG) {
    if (
      dest.slug === norm ||
      dest.name.toLowerCase() === norm ||
      norm.includes(dest.name.toLowerCase()) ||
      (dest.slug === 'visakhapatnam' && /\b(vizag|waltair|visakha)\b/.test(norm)) ||
      (dest.slug === 'varanasi' && /\b(banaras|benares|kashi)\b/.test(norm)) ||
      (dest.slug === 'kochi' && /\b(cochin|ernakulam)\b/.test(norm)) ||
      (dest.slug === 'mumbai' && /\b(bombay)\b/.test(norm)) ||
      (dest.slug === 'bengaluru' && /\b(bangalore|blr)\b/.test(norm)) ||
      (dest.slug === 'new-delhi' && /\b(delhi|ncr)\b/.test(norm)) ||
      (dest.slug === 'udaipur' && /\b(city of lakes)\b/.test(norm))
    ) {
      return dest;
    }
  }
  return null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function roundInr(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function newItemId(): string {
  return crypto.randomUUID();
}

export function normalizeInterestToCategories(interests: string[]): Set<AttractionCategory> {
  const out = new Set<AttractionCategory>();
  for (const raw of interests) {
    const s = raw.trim().toLowerCase();
    if (!s) continue;
    if (/beach|coast|sea|ocean/.test(s)) out.add('beach');
    if (/hist|heritage|fort|buddhist|monument|ancient/.test(s)) {
      out.add('history');
      out.add('museum');
    }
    if (/museum|naval|art|gallery|science/.test(s)) out.add('museum');
    if (/temple|spirit|pilgrim|sacred|church|mosque/.test(s)) out.add('temple');
    if (/cultur|market|craft|handloom|local/.test(s)) out.add('culture');
    if (/food|cuisine|street|culinary|dining/.test(s)) out.add('food');
    if (/nature|hill|park|view|waterfall|wildlife/.test(s)) out.add('nature');
    if (/shop|bazaar/.test(s)) out.add('shopping');
    if (/advent|trek|water\s*sport/.test(s)) out.add('adventure');
  }
  return out;
}

/**
 * Pure programmatic budget calculator (NO AI arithmetic).
 * Handles per_person vs group cost scope explicitly with zero double-counting.
 * Skipped items are excluded from the total.
 */
export function calculateSmartTripBudget(
  items: SmartItineraryItem[],
  travelers: number,
  budgetInr: number
): SmartBudgetBreakdown {
  const safeTravelers = Math.max(1, Math.floor(travelers || 1));
  const safeBudget = Math.max(0, roundInr(budgetInr));

  const totals: Record<BudgetBucket, number> = {
    transportation: 0,
    accommodation: 0,
    food: 0,
    entry_tickets_activities: 0,
    other: 0,
  };

  for (const item of items) {
    if (item.status === 'skipped') continue;
    const unit = Math.max(0, Number(item.costInr) || 0);
    const effectiveCost = item.costScope === 'per_person' ? unit * safeTravelers : unit;
    const bucket: BudgetBucket = totals[item.budgetBucket] !== undefined ? item.budgetBucket : 'other';
    totals[bucket] += effectiveCost;
  }

  const transportation = roundInr(totals.transportation);
  const accommodation = roundInr(totals.accommodation);
  const food = roundInr(totals.food);
  const entry_tickets_activities = roundInr(totals.entry_tickets_activities);
  const other = roundInr(totals.other);

  const total_cost_inr =
    transportation + accommodation + food + entry_tickets_activities + other;
  const remaining_budget_inr = safeBudget - total_cost_inr;
  const per_person_cost_inr = roundInr(total_cost_inr / safeTravelers);

  return {
    currency: 'INR',
    travelers: safeTravelers,
    budgetInr: safeBudget,
    transportation,
    accommodation,
    food,
    entry_tickets_activities,
    other,
    total_cost_inr,
    per_person_cost_inr,
    remaining_budget_inr,
    within_budget: total_cost_inr <= safeBudget,
    estimated: true,
    note: 'All costs are programmatic estimates in INR derived from catalog/user assumptions, never live booking fares.',
  };
}

/**
 * Picks an appropriate cost tier based on per-day-per-group budget target.
 */
function pickTier(
  catalog: SmartDestinationCatalog,
  days: number,
  travelers: number,
  budgetInr: number
): 'budget' | 'standard' | 'comfort' {
  const nights = Math.max(1, days - 1);
  const standardEstimate =
    nights * catalog.estimatedStayPerNightGroupInr.standard +
    days * catalog.estimatedLocalTransportPerDayGroupInr.standard +
    days * travelers * catalog.estimatedFoodPerPersonPerDayInr.standard +
    days * travelers * 150;
  const comfortEstimate =
    nights * catalog.estimatedStayPerNightGroupInr.comfort +
    days * catalog.estimatedLocalTransportPerDayGroupInr.comfort +
    days * travelers * catalog.estimatedFoodPerPersonPerDayInr.comfort +
    days * travelers * 300;

  if (budgetInr >= comfortEstimate * 1.05) return 'comfort';
  if (budgetInr >= standardEstimate * 1.05) return 'standard';
  return 'budget';
}

/**
 * Geographic clustering (greedy anchor + nearest neighbors) so nearby stops
 * share the same day, then orders stops within each day by nearest neighbor.
 */
export function clusterAndOrderPlacesByDay(
  places: SmartCatalogPlace[],
  days: number,
  perDay: number
): SmartCatalogPlace[][] {
  const remaining = [...places];
  const buckets: SmartCatalogPlace[][] = [];

  for (let d = 0; d < days; d += 1) {
    if (remaining.length === 0) {
      buckets.push([]);
      continue;
    }
    const seed = remaining.shift()!;
    const dayStops: SmartCatalogPlace[] = [seed];
    while (dayStops.length < perDay && remaining.length > 0) {
      const last = dayStops[dayStops.length - 1];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i += 1) {
        const dist = haversineKm(last.lat, last.lng, remaining[i].lat, remaining[i].lng);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      dayStops.push(remaining.splice(bestIdx, 1)[0]);
    }
    buckets.push(dayStops);
  }
  return buckets;
}

export function buildSmartItinerary(params: {
  destination: string;
  days: number;
  travelers: number;
  budgetInr: number;
  interests: string[];
  pace?: 'relaxed' | 'balanced' | 'packed';
  constraints?: string;
}): {
  catalog: SmartDestinationCatalog | null;
  items: SmartItineraryItem[];
  budget: SmartBudgetBreakdown;
  tier: 'budget' | 'standard' | 'comfort';
} {
  const days = Math.min(10, Math.max(1, Math.floor(params.days || 3)));
  const travelers = Math.min(20, Math.max(1, Math.floor(params.travelers || 1)));
  const budgetInr = Math.max(500, roundInr(params.budgetInr || 8000));
  const pace = params.pace ?? 'balanced';
  const stopsPerDay = pace === 'relaxed' ? 2 : pace === 'packed' ? 4 : 3;

  const catalog = findSmartDestination(params.destination);
  const interestCats = normalizeInterestToCategories(params.interests);
  const avoidBeaches = /no beach|avoid beach|without beach/i.test(params.constraints ?? '');
  const indoorOnly = /indoor only|rain only/i.test(params.constraints ?? '');

  if (!catalog) {
    // Honest generic fallback for destinations not in the curated coordinate catalog
    const nights = Math.max(0, days - 1);
    const estStayNight = Math.min(2500, Math.max(800, roundInr((budgetInr * 0.35) / Math.max(1, nights))));
    const estFoodDay = Math.min(800, Math.max(300, roundInr((budgetInr * 0.25) / (days * travelers))));
    const estTransDay = Math.min(900, Math.max(250, roundInr((budgetInr * 0.2) / days)));
    const items: SmartItineraryItem[] = [];

    for (let d = 1; d <= days; d += 1) {
      const slots: Array<'Morning' | 'Afternoon' | 'Evening'> =
        stopsPerDay === 2 ? ['Morning', 'Evening'] : ['Morning', 'Afternoon', 'Evening'];
      slots.forEach((slot, idx) => {
        const interestLabel = params.interests[(d + idx) % Math.max(1, params.interests.length)] ?? 'Local Highlights';
        items.push({
          id: newItemId(),
          dayNumber: d,
          slot,
          sortOrder: idx + 1,
          title: `${params.destination} — ${interestLabel} Exploration`,
          category: 'culture',
          description: `Custom slot for ${interestLabel}. Add verified local spots from the live Places search or RAG guide.`,
          indoor: slot === 'Afternoon',
          durationMinutes: 90,
          costInr: 100,
          costScope: 'per_person',
          budgetBucket: 'entry_tickets_activities',
          isEstimated: true,
          lat: null,
          lng: null,
          distanceFromPrevKm: null,
          travelMinutesFromPrev: null,
          distanceSource: 'none',
          sourceName: 'Estimated Custom Slot (Not Catalog-Verified)',
          status: 'planned',
        });
      });

      items.push({
        id: newItemId(),
        dayNumber: d,
        slot: 'Food',
        sortOrder: 90,
        title: `Day ${d} Local Meals (Breakfast, Lunch & Dinner)`,
        category: 'food',
        description: 'Estimated daily meal allowance per traveler at affordable local restaurants.',
        indoor: true,
        durationMinutes: 90,
        costInr: estFoodDay,
        costScope: 'per_person',
        budgetBucket: 'food',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'YatraSaathi Budget Model (Estimated)',
        status: 'planned',
      });

      items.push({
        id: newItemId(),
        dayNumber: d,
        slot: 'Transport',
        sortOrder: 91,
        title: `Day ${d} Local Transit (Bus / Auto / Shared Cab)`,
        category: 'transport',
        description: 'Estimated intra-city transit allowance per group.',
        indoor: true,
        durationMinutes: 60,
        costInr: estTransDay,
        costScope: 'group',
        budgetBucket: 'transportation',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'YatraSaathi Budget Model (Estimated)',
        status: 'planned',
      });

      if (d < days) {
        items.push({
          id: newItemId(),
          dayNumber: d,
          slot: 'Stay',
          sortOrder: 95,
          title: `Night ${d} Budget Accommodation (${params.destination})`,
          category: 'stay',
          description: 'Estimated nightly room cost (group total). Verify real availability separately.',
          indoor: true,
          durationMinutes: 0,
          costInr: estStayNight,
          costScope: 'group',
          budgetBucket: 'accommodation',
          isEstimated: true,
          lat: null,
          lng: null,
          distanceFromPrevKm: null,
          travelMinutesFromPrev: null,
          distanceSource: 'none',
          sourceName: 'YatraSaathi Budget Model (Estimated)',
          status: 'planned',
        });
      }
    }

    return {
      catalog: null,
      items,
      budget: calculateSmartTripBudget(items, travelers, budgetInr),
      tier: 'budget',
    };
  }

  const tier = pickTier(catalog, days, travelers, budgetInr);

  // Score places by interest match + indoor/beach constraints
  const filteredPlaces = catalog.places.filter((p) => {
    if (avoidBeaches && p.category === 'beach') return false;
    if (indoorOnly && !p.indoor) return false;
    return true;
  });

  const ranked = [...(filteredPlaces.length > 0 ? filteredPlaces : catalog.places)].sort((a, b) => {
    const scoreA =
      (interestCats.has(a.category) ? 10 : 0) +
      (a.category === 'beach' ? 2 : 0) +
      (a.estimatedEntryCostInr === 0 ? 1 : 0);
    const scoreB =
      (interestCats.has(b.category) ? 10 : 0) +
      (b.category === 'beach' ? 2 : 0) +
      (b.estimatedEntryCostInr === 0 ? 1 : 0);
    return scoreB - scoreA;
  });

  const targetCount = Math.min(ranked.length, days * stopsPerDay);
  const picked = ranked.slice(0, targetCount);

  // Cluster geographically so nearby stops share a day
  const dayBuckets = clusterAndOrderPlacesByDay(picked, days, stopsPerDay);

  const slotOrder: Array<'Morning' | 'Afternoon' | 'Evening'> =
    stopsPerDay === 2
      ? ['Morning', 'Evening']
      : stopsPerDay === 4
      ? ['Morning', 'Afternoon', 'Evening', 'Evening']
      : ['Morning', 'Afternoon', 'Evening'];

  // Scale stay/food/transport realistically if budget is very tight (e.g., Visakhapatnam 3d ₹8,000)
  const stayNights = Math.max(0, days - 1);
  let stayPerNight = catalog.estimatedStayPerNightGroupInr[tier];
  let transportPerDay = catalog.estimatedLocalTransportPerDayGroupInr[tier];
  let foodPerPersonDay = catalog.estimatedFoodPerPersonPerDayInr[tier];

  // Ensure a tight budget prefers realistic public transit + budget stay instead of silently exceeding
  const projectedTotal =
    stayNights * stayPerNight +
    days * transportPerDay +
    days * travelers * foodPerPersonDay +
    picked.reduce((s, p) => s + p.estimatedEntryCostInr * travelers, 0);

  if (projectedTotal > budgetInr && budgetInr >= days * 1200) {
    const activitySum = picked.reduce((s, p) => s + p.estimatedEntryCostInr * travelers, 0);
    const availForOps = Math.max(days * 900, budgetInr - activitySum - 300);
    const ratio = availForOps / Math.max(1, projectedTotal - activitySum);
    stayPerNight = Math.max(700, roundInr(stayPerNight * Math.min(1, ratio)));
    transportPerDay = Math.max(200, roundInr(transportPerDay * Math.min(1, ratio)));
    foodPerPersonDay = Math.max(250, roundInr(foodPerPersonDay * Math.min(1, ratio)));
  }

  const items: SmartItineraryItem[] = [];

  dayBuckets.forEach((stops, dIdx) => {
    const dayNumber = dIdx + 1;
    let prevLat: number | null = null;
    let prevLng: number | null = null;

    stops.forEach((stop, sIdx) => {
      const distKm =
        prevLat !== null && prevLng !== null
          ? haversineKm(prevLat, prevLng, stop.lat, stop.lng)
          : null;
      const travelMins = distKm !== null ? Math.max(8, Math.round(distKm * 3.2)) : null;

      items.push({
        id: newItemId(),
        dayNumber,
        slot: slotOrder[Math.min(sIdx, slotOrder.length - 1)],
        sortOrder: sIdx + 1,
        title: stop.name,
        category: stop.category,
        description: stop.description,
        indoor: stop.indoor,
        durationMinutes: stop.durationMinutes,
        costInr: stop.estimatedEntryCostInr,
        costScope: 'per_person',
        budgetBucket: stop.category === 'food' ? 'food' : 'entry_tickets_activities',
        isEstimated: true,
        lat: stop.lat,
        lng: stop.lng,
        distanceFromPrevKm: distKm,
        travelMinutesFromPrev: travelMins,
        distanceSource: distKm !== null ? 'straight_line' : 'none',
        sourceName: stop.sourceName,
        status: 'planned',
      });
      prevLat = stop.lat;
      prevLng = stop.lng;
    });

    items.push({
      id: newItemId(),
      dayNumber,
      slot: 'Food',
      sortOrder: 90,
      title: `Day ${dayNumber} Meals (Breakfast, Local Lunch & Dinner)`,
      category: 'food',
      description: `Estimated ${tier}-tier daily meals per traveler in ${catalog.name}.`,
      indoor: true,
      durationMinutes: 90,
      costInr: foodPerPersonDay,
      costScope: 'per_person',
      budgetBucket: 'food',
      isEstimated: true,
      lat: null,
      lng: null,
      distanceFromPrevKm: null,
      travelMinutesFromPrev: null,
      distanceSource: 'none',
      sourceName: 'YatraSaathi Budget Model (Estimated)',
      status: 'planned',
    });

    items.push({
      id: newItemId(),
      dayNumber,
      slot: 'Transport',
      sortOrder: 91,
      title: `Day ${dayNumber} Local Transit (${
        tier === 'budget'
          ? catalog.slug === 'visakhapatnam'
            ? 'APSRTC/Bus & Shared Auto'
            : 'City Bus & Shared Auto'
          : 'Auto / App Cab'
      })`,
      category: 'transport',
      description: `Estimated daily intra-city transport cost for the group (total, not per person).`,
      indoor: true,
      durationMinutes: 60,
      costInr: transportPerDay,
      costScope: 'group',
      budgetBucket: 'transportation',
      isEstimated: true,
      lat: null,
      lng: null,
      distanceFromPrevKm: null,
      travelMinutesFromPrev: null,
      distanceSource: 'none',
      sourceName: 'YatraSaathi Budget Model (Estimated)',
      status: 'planned',
    });

    if (dayNumber < days) {
      items.push({
        id: newItemId(),
        dayNumber,
        slot: 'Stay',
        sortOrder: 95,
        title: `Night ${dayNumber} ${tier === 'budget' ? 'Budget Guesthouse' : tier === 'standard' ? 'Standard Hotel' : 'Comfort Resort'} (${catalog.name})`,
        category: 'stay',
        description: `Estimated nightly room rate for the group in ${catalog.name}. Verify live availability before booking.`,
        indoor: true,
        durationMinutes: 0,
        costInr: stayPerNight,
        costScope: 'group',
        budgetBucket: 'accommodation',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'YatraSaathi Budget Model (Estimated)',
        status: 'planned',
      });
    }
  });

  const budget = calculateSmartTripBudget(items, travelers, budgetInr);
  return { catalog, items, budget, tier };
}

function snapshotItems(items: SmartItineraryItem[]) {
  return items.map((i) => ({
    id: i.id,
    dayNumber: i.dayNumber,
    slot: i.slot,
    title: i.title,
    category: i.category,
    indoor: i.indoor,
    costInr: i.costInr,
    status: i.status,
  }));
}

/**
 * Targeted dynamic AI replanning: modifies ONLY affected day(s)/slot(s) and
 * preserves unaffected items and IDs untouched.
 */
export function applyTargetedReplan(params: {
  destination: string;
  items: SmartItineraryItem[];
  travelers: number;
  budgetInr: number;
  changeType: Exclude<ReplanChangeType, 'initial_plan'>;
  targetDay?: number;
  targetItemId?: string;
  newBudgetInr?: number;
  reason?: string;
  preferredIndoorCategories?: AttractionCategory[];
  preferredNewCategories?: AttractionCategory[];
  avoidCategories?: AttractionCategory[];
}): SmartReplanResult {
  const beforeSnapshot = snapshotItems(params.items);
  const catalog = findSmartDestination(params.destination);
  const updatedItems: SmartItineraryItem[] = params.items.map((item) => ({ ...item }));
  const affectedDaySet = new Set<number>();
  const usedTitles = new Set(updatedItems.map((i) => i.title.toLowerCase()));
  const reasonText = (params.reason ?? '').trim() || `Requested ${params.changeType.replace(/_/g, ' ')}`;
  let summary = '';
  let effectiveBudgetInr = params.budgetInr;

  const pickReplacement = (
    preferIndoor: boolean,
    preferredCats: AttractionCategory[],
    avoidCats: Set<AttractionCategory>,
    nearLat?: number | null,
    nearLng?: number | null
  ): SmartCatalogPlace | null => {
    if (!catalog) return null;
    const candidates = catalog.places.filter((p) => {
      if (usedTitles.has(p.name.toLowerCase())) return false;
      if (preferIndoor && !p.indoor) return false;
      if (avoidCats.has(p.category)) return false;
      return true;
    });
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const catScoreA = preferredCats.includes(a.category) ? 10 : 0;
      const catScoreB = preferredCats.includes(b.category) ? 10 : 0;
      const distA =
        nearLat != null && nearLng != null ? haversineKm(nearLat, nearLng, a.lat, a.lng) : 0;
      const distB =
        nearLat != null && nearLng != null ? haversineKm(nearLat, nearLng, b.lat, b.lng) : 0;
      if (catScoreA !== catScoreB) return catScoreB - catScoreA;
      return distA - distB;
    });
    return candidates[0];
  };

  if (params.changeType === 'weather_replan') {
    const preferCats = params.preferredIndoorCategories ?? ['museum', 'history', 'temple', 'culture', 'food'];
    const avoidCats = new Set<AttractionCategory>(['beach', 'nature', 'adventure']);
    let replacedCount = 0;

    for (let idx = 0; idx < updatedItems.length; idx += 1) {
      const item = updatedItems[idx];
      if (item.status === 'skipped') continue;
      if (item.slot === 'Food' || item.slot === 'Transport' || item.slot === 'Stay') continue;
      const matchesTarget = params.targetItemId
        ? item.id === params.targetItemId
        : params.targetDay
        ? item.dayNumber === params.targetDay
        : true;
      if (!matchesTarget) continue;
      if (item.indoor) continue; // Keep indoor stops untouched

      const replacement = pickReplacement(true, preferCats, avoidCats, item.lat, item.lng);
      if (replacement) {
        usedTitles.add(replacement.name.toLowerCase());
        updatedItems[idx] = {
          ...item,
          title: replacement.name,
          category: replacement.category,
          description: `${replacement.description} (Rain-safe indoor replacement for "${item.title}".)`,
          indoor: true,
          durationMinutes: replacement.durationMinutes,
          costInr: replacement.estimatedEntryCostInr,
          lat: replacement.lat,
          lng: replacement.lng,
          sourceName: replacement.sourceName,
          status: 'replaced',
          replanReason: reasonText,
        };
      } else {
        updatedItems[idx] = {
          ...item,
          title: `${item.title} — Indoor Cultural/Cafe Alternative`,
          category: 'culture',
          description: `Replaced outdoor stop "${item.title}" with a sheltered indoor cultural or local dining break in ${params.destination}.`,
          indoor: true,
          status: 'replaced',
          replanReason: reasonText,
        };
      }
      affectedDaySet.add(item.dayNumber);
      replacedCount += 1;
    }

    // Recalculate straight-line leg distance ONLY on affected days
    recomputeStraightLineLegsForDays(updatedItems, affectedDaySet);

    summary =
      replacedCount > 0
        ? `Replaced ${replacedCount} outdoor stop(s) on Day ${Array.from(affectedDaySet).sort().join(', ')} with rain-safe indoor alternatives. All other days remain untouched.`
        : `No outdoor stops needed changing on the selected day(s); itinerary already rain-friendly.`;
  } else if (params.changeType === 'preference_change') {
    const avoidCats = new Set<AttractionCategory>(params.avoidCategories ?? ['beach']);
    const preferCats = params.preferredNewCategories ?? ['history', 'museum', 'temple', 'culture'];
    let replacedCount = 0;

    for (let idx = 0; idx < updatedItems.length; idx += 1) {
      const item = updatedItems[idx];
      if (item.status === 'skipped') continue;
      if (item.slot === 'Food' || item.slot === 'Transport' || item.slot === 'Stay') continue;
      const matchesTarget = params.targetItemId
        ? item.id === params.targetItemId
        : params.targetDay
        ? item.dayNumber === params.targetDay
        : true;
      if (!matchesTarget) continue;
      if (!params.targetItemId && !avoidCats.has(item.category)) continue;

      const replacement = pickReplacement(false, preferCats, avoidCats, item.lat, item.lng);
      if (replacement) {
        usedTitles.add(replacement.name.toLowerCase());
        updatedItems[idx] = {
          ...item,
          title: replacement.name,
          category: replacement.category,
          description: `${replacement.description} (Updated for preference; replaced "${item.title}".)`,
          indoor: replacement.indoor,
          durationMinutes: replacement.durationMinutes,
          costInr: replacement.estimatedEntryCostInr,
          lat: replacement.lat,
          lng: replacement.lng,
          sourceName: replacement.sourceName,
          status: 'replaced',
          replanReason: reasonText,
        };
      } else {
        updatedItems[idx] = {
          ...item,
          title: `${params.destination} Heritage & Local Culture Walk`,
          category: 'history',
          description: `Preference-based replacement for "${item.title}".`,
          status: 'replaced',
          replanReason: reasonText,
        };
      }
      affectedDaySet.add(item.dayNumber);
      replacedCount += 1;
    }

    recomputeStraightLineLegsForDays(updatedItems, affectedDaySet);
    summary =
      replacedCount > 0
        ? `Updated ${replacedCount} stop(s) on Day ${Array.from(affectedDaySet).sort().join(', ')} to match your updated interests. Unaffected stops preserved.`
        : `No matching stops found to replace for that preference.`;
  } else if (params.changeType === 'time_change') {
    for (let idx = 0; idx < updatedItems.length; idx += 1) {
      const item = updatedItems[idx];
      const matches = params.targetItemId
        ? item.id === params.targetItemId
        : params.targetDay
        ? item.dayNumber === params.targetDay && item.slot === 'Afternoon'
        : false;
      if (matches && item.status !== 'skipped') {
        updatedItems[idx] = {
          ...item,
          status: 'skipped',
          replanReason: reasonText,
        };
        affectedDaySet.add(item.dayNumber);
        break;
      }
    }
    recomputeStraightLineLegsForDays(updatedItems, affectedDaySet);
    summary =
      affectedDaySet.size > 0
        ? `Skipped the requested stop on Day ${Array.from(affectedDaySet).join(', ')} to lighten your schedule and recalculated budget.`
        : `Could not identify a matching stop to skip.`;
  } else if (params.changeType === 'budget_change') {
    effectiveBudgetInr = Math.max(500, roundInr(params.newBudgetInr ?? params.budgetInr));
    const current = calculateSmartTripBudget(updatedItems, params.travelers, effectiveBudgetInr);
    if (!current.within_budget) {
      const excess = current.total_cost_inr - effectiveBudgetInr;
      const adjustable = updatedItems.filter(
        (i) => i.status !== 'skipped' && (i.slot === 'Stay' || i.slot === 'Transport' || i.slot === 'Food')
      );
      const totalAdjustable = adjustable.reduce((sum, i) => {
        const mult = i.costScope === 'per_person' ? params.travelers : 1;
        return sum + i.costInr * mult;
      }, 0);
      if (totalAdjustable > 0) {
        const scale = Math.max(0.45, (totalAdjustable - excess) / totalAdjustable);
        for (let idx = 0; idx < updatedItems.length; idx += 1) {
          const item = updatedItems[idx];
          if (item.status === 'skipped') continue;
          if (item.slot === 'Stay' || item.slot === 'Transport' || item.slot === 'Food') {
            const minVal = item.slot === 'Stay' ? 600 : item.slot === 'Transport' ? 150 : 220;
            const nextCost = Math.max(minVal, roundInr(item.costInr * scale));
            if (nextCost !== item.costInr) {
              updatedItems[idx] = {
                ...item,
                costInr: nextCost,
                replanReason: `Scaled estimate to target budget ₹${effectiveBudgetInr.toLocaleString('en-IN')}`,
              };
              affectedDaySet.add(item.dayNumber);
            }
          }
        }
      }
    }
    const afterBudget = calculateSmartTripBudget(updatedItems, params.travelers, effectiveBudgetInr);
    summary = afterBudget.within_budget
      ? `Adjusted estimated stay/food/transit costs to fit within ₹${effectiveBudgetInr.toLocaleString('en-IN')} (new estimate: ₹${afterBudget.total_cost_inr.toLocaleString('en-IN')}). Sightseeing stops kept intact.`
      : `Reduced costs where realistic toward ₹${effectiveBudgetInr.toLocaleString('en-IN')}, though lowest estimated total is ₹${afterBudget.total_cost_inr.toLocaleString('en-IN')} (₹${Math.abs(afterBudget.remaining_budget_inr).toLocaleString('en-IN')} above target).`;
  }

  const budget = calculateSmartTripBudget(updatedItems, params.travelers, effectiveBudgetInr);
  return {
    updatedItems,
    affectedDays: Array.from(affectedDaySet).sort((a, b) => a - b),
    changeType: params.changeType,
    reason: reasonText,
    summary,
    beforeSnapshot,
    afterSnapshot: snapshotItems(updatedItems),
    budget,
  };
}

function recomputeStraightLineLegsForDays(
  items: SmartItineraryItem[],
  days: Set<number>
): void {
  for (const day of days) {
    const stops = items
      .filter(
        (i) =>
          i.dayNumber === day &&
          i.status !== 'skipped' &&
          i.slot !== 'Food' &&
          i.slot !== 'Transport' &&
          i.slot !== 'Stay'
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);

    let prevLat: number | null = null;
    let prevLng: number | null = null;
    for (const stop of stops) {
      if (stop.lat != null && stop.lng != null && prevLat != null && prevLng != null) {
        stop.distanceFromPrevKm = haversineKm(prevLat, prevLng, stop.lat, stop.lng);
        stop.travelMinutesFromPrev = Math.max(8, Math.round(stop.distanceFromPrevKm * 3.2));
        stop.distanceSource = 'straight_line';
      } else {
        stop.distanceFromPrevKm = null;
        stop.travelMinutesFromPrev = null;
        stop.distanceSource = 'none';
      }
      prevLat = stop.lat;
      prevLng = stop.lng;
    }
  }
}

export function formatHackathonTripJson(params: {
  destination: string;
  days: number;
  items: SmartItineraryItem[];
  budget: SmartBudgetBreakdown;
  replanned: boolean;
  distanceSource: DistanceSource;
  weather?: Record<string, unknown> | null;
  ragSources?: Array<Record<string, unknown>>;
  mcpToolsUsed?: Array<Record<string, unknown>>;
}) {
  const daysOut: Array<{
    day: number;
    activities: Array<{
      slot: string;
      title: string;
      category: string;
      indoor: boolean;
      duration_minutes: number;
      estimated_cost_inr: number;
      cost_scope: CostScope;
      distance_km: number | null;
      distance_source: DistanceSource;
      status: string;
    }>;
  }> = [];

  for (let d = 1; d <= params.days; d += 1) {
    const dayItems = params.items
      .filter((i) => i.dayNumber === d && i.slot !== 'Food' && i.slot !== 'Transport' && i.slot !== 'Stay')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    daysOut.push({
      day: d,
      activities: dayItems.map((a) => ({
        slot: a.slot,
        title: a.title,
        category: a.category,
        indoor: a.indoor,
        duration_minutes: a.durationMinutes,
        estimated_cost_inr: a.costInr,
        cost_scope: a.costScope,
        distance_km: a.distanceFromPrevKm,
        distance_source: a.distanceSource,
        status: a.status,
      })),
    });
  }

  return {
    destination: params.destination,
    days: daysOut,
    total_cost_inr: params.budget.total_cost_inr,
    within_budget: params.budget.within_budget,
    replanned: params.replanned,
    budget_breakdown: {
      transportation: params.budget.transportation,
      accommodation: params.budget.accommodation,
      food: params.budget.food,
      entry_tickets_activities: params.budget.entry_tickets_activities,
      other: params.budget.other,
      per_person_cost_inr: params.budget.per_person_cost_inr,
      remaining_budget_inr: params.budget.remaining_budget_inr,
      estimated: true,
    },
    distance_source: params.distanceSource,
    weather: params.weather ?? null,
    rag_sources: params.ragSources ?? [],
    mcp_tools_used: params.mcpToolsUsed ?? [],
  };
}

export function computeGroupExpenseSettlement(
  companions: GroupCompanionInput[],
  expenses: GroupExpenseInput[]
): GroupSettlementSummary {
  const memberNames =
    companions.length > 0
      ? companions.map((c) => c.displayName.trim()).filter(Boolean)
      : Array.from(new Set(expenses.map((e) => e.paidByName.trim()).filter(Boolean)));

  const uniqueMembers = Array.from(new Set(memberNames));
  const paidMap = new Map<string, number>();
  for (const name of uniqueMembers) paidMap.set(name, 0);

  let totalSpentInr = 0;
  let equalSharedTotalInr = 0;

  for (const exp of expenses) {
    const amt = Math.max(0, Number(exp.amountInr) || 0);
    totalSpentInr += amt;
    const payer = exp.paidByName.trim();
    if (!paidMap.has(payer)) {
      paidMap.set(payer, 0);
      uniqueMembers.push(payer);
    }
    paidMap.set(payer, (paidMap.get(payer) ?? 0) + amt);
    if (exp.splitScope === 'equal') {
      equalSharedTotalInr += amt;
    }
  }

  const count = Math.max(1, uniqueMembers.length);
  const equalSharePerPersonInr = roundInr(equalSharedTotalInr / count);

  const balances = uniqueMembers.map((name) => {
    const paid = roundInr(paidMap.get(name) ?? 0);
    const personalPaid = roundInr(
      expenses
        .filter((e) => e.splitScope === 'personal' && e.paidByName.trim() === name)
        .reduce((s, e) => s + Math.max(0, Number(e.amountInr) || 0), 0)
    );
    const owedShare = equalSharePerPersonInr + personalPaid;
    return {
      displayName: name,
      paidInr: paid,
      owedShareInr: owedShare,
      netBalanceInr: paid - owedShare,
    };
  });

  // Greedy minimum-transfer settlement
  const creditors = balances
    .filter((b) => b.netBalanceInr > 1)
    .map((b) => ({ name: b.displayName, amount: b.netBalanceInr }))
    .sort((a, b) => b.amount - a.amount);
  const debtors = balances
    .filter((b) => b.netBalanceInr < -1)
    .map((b) => ({ name: b.displayName, amount: Math.abs(b.netBalanceInr) }))
    .sort((a, b) => b.amount - a.amount);

  const settlements: Array<{ from: string; to: string; amountInr: number }> = [];
  let ci = 0;
  let di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const transfer = Math.min(creditors[ci].amount, debtors[di].amount);
    if (transfer > 0) {
      settlements.push({
        from: debtors[di].name,
        to: creditors[ci].name,
        amountInr: roundInr(transfer),
      });
    }
    creditors[ci].amount -= transfer;
    debtors[di].amount -= transfer;
    if (creditors[ci].amount <= 1) ci += 1;
    if (debtors[di].amount <= 1) di += 1;
  }

  return {
    totalSpentInr: roundInr(totalSpentInr),
    equalSharedTotalInr: roundInr(equalSharedTotalInr),
    equalSharePerPersonInr,
    balances,
    settlements,
  };
}

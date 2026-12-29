import type {
  Expense,
  GroupMember,
  BudgetBreakdown,
  ItineraryDay,
  Flight,
  BusSeat,
} from '../types/travel';

/**
 * Formats a number as Indian Rupees (INR), rounding to nearest whole rupee.
 */
export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

/**
 * Computes comprehensive trip cost breakdown and remaining budget.
 */
export function calculateTripBudget(params: {
  totalBudgetINR: number;
  transportFarePerPersonINR: number;
  hotelPricePerNightINR: number;
  hotelTaxesPerNightINR?: number;
  nights: number;
  adults: number;
  children: number;
  itinerary: ItineraryDay[];
  roundTrip?: boolean;
}): BudgetBreakdown {
  const {
    totalBudgetINR,
    transportFarePerPersonINR,
    hotelPricePerNightINR,
    hotelTaxesPerNightINR = 0,
    nights,
    adults,
    children,
    itinerary,
    roundTrip = true,
  } = params;

  const effectiveTravelers = Math.max(1, adults) + Math.max(0, children) * 0.65;
  const roomsNeeded = Math.max(1, Math.ceil(Math.max(1, adults) / 2));
  const tripMultiplier = roundTrip ? 2 : 1;

  const transport = Math.round(transportFarePerPersonINR * effectiveTravelers * tripMultiplier);
  const accommodation = Math.round(
    (hotelPricePerNightINR + hotelTaxesPerNightINR) * Math.max(1, nights) * roomsNeeded
  );

  let activities = 0;
  let food = 0;
  let localTransit = 0;

  for (const day of itinerary) {
    localTransit += day.localTransportCostINR || 0;
    for (const act of day.activities) {
      if (act.category === 'Dining') {
        food += Math.round(act.estimatedCostINR * effectiveTravelers);
      } else if (act.category !== 'Transit' && act.category !== 'Check-in') {
        activities += Math.round(act.estimatedCostINR * effectiveTravelers);
      }
    }
    for (const meal of day.diningSuggestions) {
      food += Math.round(meal.estimatedCostINR * effectiveTravelers);
    }
  }

  const totalEstimated = transport + accommodation + activities + food + localTransit;
  const remainingBudget = totalBudgetINR - totalEstimated;
  const isOverBudget = remainingBudget < 0;
  const utilizationPct =
    totalBudgetINR > 0 ? Math.min(200, Math.round((totalEstimated / totalBudgetINR) * 100)) : 0;

  return {
    transport,
    accommodation,
    activities,
    food,
    localTransit,
    totalEstimated,
    remainingBudget,
    isOverBudget,
    utilizationPct,
  };
}

export interface MemberBalance {
  memberId: string;
  name: string;
  paidINR: number;
  shareINR: number;
  netBalanceINR: number; // positive = owed money, negative = owes money
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountINR: number;
}

/**
 * Calculates per-member total paid, owed share, and net balance from group expenses.
 */
export function calculateGroupBalances(
  members: GroupMember[],
  expenses: Expense[]
): {
  totalSpentINR: number;
  balances: MemberBalance[];
  settlements: SettlementTransfer[];
} {
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
  }

  let totalSpentINR = 0;

  for (const exp of expenses) {
    const amount = Math.max(0, exp.amountINR);
    totalSpentINR += amount;

    if (paidMap.has(exp.paidByMemberId)) {
      paidMap.set(exp.paidByMemberId, (paidMap.get(exp.paidByMemberId) || 0) + amount);
    }

    const participants = exp.splitAmongMemberIds.filter((id) => shareMap.has(id));
    if (participants.length > 0) {
      const equalShare = amount / participants.length;
      for (const pid of participants) {
        shareMap.set(pid, (shareMap.get(pid) || 0) + equalShare);
      }
    }
  }

  const balances: MemberBalance[] = members.map((m) => {
    const paidINR = Math.round(paidMap.get(m.id) || 0);
    const shareINR = Math.round(shareMap.get(m.id) || 0);
    return {
      memberId: m.id,
      name: m.name,
      paidINR,
      shareINR,
      netBalanceINR: paidINR - shareINR,
    };
  });

  // Compute greedy minimal settlements
  const debtors = balances
    .filter((b) => b.netBalanceINR < -1)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: -b.netBalanceINR }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.netBalanceINR > 1)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: b.netBalanceINR }))
    .sort((a, b) => b.amount - a.amount);

  const settlements: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i].amount, creditors[j].amount);
    if (transfer >= 1) {
      settlements.push({
        fromMemberId: debtors[i].memberId,
        fromName: debtors[i].name,
        toMemberId: creditors[j].memberId,
        toName: creditors[j].name,
        amountINR: Math.round(transfer),
      });
    }
    debtors[i].amount -= transfer;
    creditors[j].amount -= transfer;
    if (debtors[i].amount < 1) i++;
    if (creditors[j].amount < 1) j++;
  }

  return { totalSpentINR: Math.round(totalSpentINR), balances, settlements };
}

/**
 * Computes total bus fare including base GST (5%).
 */
export function calculateBusSeatTotal(seats: BusSeat[]): {
  subtotalINR: number;
  taxINR: number;
  totalINR: number;
} {
  const subtotalINR = seats.reduce((sum, s) => sum + s.priceINR, 0);
  const taxINR = Math.round(subtotalINR * 0.05);
  return {
    subtotalINR,
    taxINR,
    totalINR: subtotalINR + taxINR,
  };
}

/**
 * Computes hotel total across nights and rooms with 12% GST estimate.
 */
export function calculateHotelTotal(
  pricePerNightINR: number,
  nights: number,
  rooms: number
): { baseINR: number; taxesINR: number; totalINR: number } {
  const safeNights = Math.max(1, nights);
  const safeRooms = Math.max(1, rooms);
  const baseINR = pricePerNightINR * safeNights * safeRooms;
  const taxesINR = Math.round(baseINR * 0.12);
  return { baseINR, taxesINR, totalINR: baseINR + taxesINR };
}

/**
 * Sorts flights by cheapest, fastest, or recommended (balanced price + duration + stops).
 */
export function sortFlights(
  flights: Flight[],
  sortBy: 'recommended' | 'cheapest' | 'fastest'
): Flight[] {
  const copy = [...flights];
  if (sortBy === 'cheapest') {
    return copy.sort((a, b) => a.priceINR - b.priceINR);
  }
  if (sortBy === 'fastest') {
    return copy.sort((a, b) => a.durationMinutes - b.durationMinutes);
  }
  return copy.sort((a, b) => {
    const scoreA = a.priceINR * 0.55 + a.durationMinutes * 18 + a.stops * 1400;
    const scoreB = b.priceINR * 0.55 + b.durationMinutes * 18 + b.stops * 1400;
    return scoreA - scoreB;
  });
}

/**
 * Calculates number of nights between two YYYY-MM-DD date strings.
 */
export function calculateNightsBetween(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffMs = end.getTime() - start.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, days);
}

export interface AdminMonthlyPoint {
  monthKey: string;
  month: string;
  revenueInr: number;
  bookingsCount: number;
  smartTripsCount: number;
}

export interface AdminModeSharePoint {
  mode: string;
  count: number;
  share: number;
}

export interface AdminDestinationStat {
  destination: string;
  count: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function buildLastSixMonthsSeries(params: {
  payments: Array<{ amountInr: number; status: string; createdAt: Date | string | null }>;
  bookings: Array<{ createdAt: Date | string | null }>;
  smartTrips: Array<{ createdAt: Date | string | null }>;
  now?: Date;
}): AdminMonthlyPoint[] {
  const now = params.now ?? new Date();
  const buckets = new Map<string, AdminMonthlyPoint>();
  const orderedKeys: string[] = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = toMonthKey(d);
    orderedKeys.push(key);
    buckets.set(key, {
      monthKey: key,
      month: MONTH_NAMES[d.getUTCMonth()],
      revenueInr: 0,
      bookingsCount: 0,
      smartTripsCount: 0,
    });
  }

  for (const p of params.payments) {
    if (p.status !== 'CAPTURED' || !p.createdAt) continue;
    const d = p.createdAt instanceof Date ? p.createdAt : new Date(p.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = buckets.get(toMonthKey(d));
    if (bucket) {
      bucket.revenueInr = Number((bucket.revenueInr + Number(p.amountInr || 0)).toFixed(2));
    }
  }

  for (const b of params.bookings) {
    if (!b.createdAt) continue;
    const d = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = buckets.get(toMonthKey(d));
    if (bucket) bucket.bookingsCount += 1;
  }

  for (const t of params.smartTrips) {
    if (!t.createdAt) continue;
    const d = t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = buckets.get(toMonthKey(d));
    if (bucket) bucket.smartTripsCount += 1;
  }

  return orderedKeys.map((k) => buckets.get(k)!);
}

export function buildBookingModeShare(
  bookingRows: Array<{ type: string | null }>
): AdminModeSharePoint[] {
  if (bookingRows.length === 0) return [];
  const counts = new Map<string, number>();
  for (const row of bookingRows) {
    const mode = (row.type || 'Other').trim() || 'Other';
    counts.set(mode, (counts.get(mode) ?? 0) + 1);
  }
  const total = bookingRows.length;
  return Array.from(counts.entries())
    .map(([mode, count]) => ({
      mode,
      count,
      share: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildTopPlannedDestinations(
  tripRows: Array<{ destination: string | null }>,
  limit = 6
): AdminDestinationStat[] {
  const counts = new Map<string, number>();
  for (const row of tripRows) {
    const name = (row.destination || '').trim();
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([destination, count]) => ({ destination, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

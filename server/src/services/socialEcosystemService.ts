import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
  communityMembers,
  contentReports,
  expenses,
  expenseSettlements,
  expenseSplits,
  groupMessages,
  groupPollOptions,
  groupPolls,
  socialProfiles,
  travelCommunities,
  travelPosts,
  travelReviews,
  travelRewardsLedger,
  tripMembers,
  trips,
} from '../../../src/db/schema.ts';

export const socialEventBus = new EventEmitter();
socialEventBus.setMaxListeners(100);

export function emitGroupUpdate(tripId: string, eventType: string) {
  socialEventBus.emit(`group:${tripId}`, { eventType, at: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// Topic-based community catalog (seeded idempotently as real category records)
// ---------------------------------------------------------------------------
export const DEFAULT_TRAVEL_COMMUNITIES: Array<{
  slug: string;
  name: string;
  category: string;
  description: string;
  rules: string;
}> = [
  {
    slug: 'india-travel',
    name: 'India Travel',
    category: 'Regional',
    description: 'Routes, rail tips, regional food, and cultural guidance across all 28 States and 8 Union Territories.',
    rules: 'Share factual route notes, respect local customs, and label estimated costs honestly.',
  },
  {
    slug: 'international-travel',
    name: 'International Travel',
    category: 'Global',
    description: 'Passports, visas, transit hacks, SIMs, and first-time advice for cross-border journeys.',
    rules: 'Always advise members to double-check official embassy visa rules before booking.',
  },
  {
    slug: 'budget-backpacking',
    name: 'Budget Backpacking',
    category: 'Budget',
    description: 'Hostels, public transit itineraries, low-cost meals, and realistic shoestring budgets.',
    rules: 'No affiliate spam. State currency and travel season when sharing prices.',
  },
  {
    slug: 'solo-travel',
    name: 'Solo Travel',
    category: 'Style',
    description: 'Independent trip planning, safety check-in habits, and meeting fellow travellers safely.',
    rules: 'Never post real-time exact locations or private contact numbers publicly.',
  },
  {
    slug: 'family-travel',
    name: 'Family Travel',
    category: 'Style',
    description: 'Kid-friendly pacing, accessible stays, multigenerational trips, and stress-free logistics.',
    rules: 'Share honest notes on stroller access, medical proximity, and travel fatigue.',
  },
  {
    slug: 'adventure-travel',
    name: 'Adventure & Treks',
    category: 'Outdoor',
    description: 'High-altitude treks, coastal water sports, gear checklists, and weather precautions.',
    rules: 'Highlight permit requirements, fitness levels, and emergency exit points.',
  },
  {
    slug: 'pilgrimage-heritage',
    name: 'Pilgrimage & Heritage',
    category: 'Culture',
    description: 'Sacred circuits, temple architecture, festival calendars, and respectful visitor etiquette.',
    rules: 'Be respectful across all traditions and avoid quoting unverified opening hours.',
  },
  {
    slug: 'food-cultural',
    name: 'Food & Culture',
    category: 'Culture',
    description: 'Local cuisines, street food safety, heritage markets, and culinary trails.',
    rules: 'Note dietary categories carefully; never guarantee allergen-free preparation.',
  },
  {
    slug: 'road-trips',
    name: 'Road Trips',
    category: 'Transport',
    description: 'Scenic highways, EV/fuel stops, toll planning, and multi-stop driving itineraries.',
    rules: 'Share road surface status honestly with travel month and vehicle type.',
  },
  {
    slug: 'photography-stories',
    name: 'Travel Photography',
    category: 'Creative',
    description: 'Golden-hour viewpoints, composition ideas, camera rules at monuments, and visual stories.',
    rules: 'Respect drone bans and privacy of local residents and worshippers.',
  },
];

let communitiesSeeded = false;
export async function ensureDefaultCommunitiesSeeded(): Promise<void> {
  if (communitiesSeeded) return;
  try {
    for (const c of DEFAULT_TRAVEL_COMMUNITIES) {
      await db
        .insert(travelCommunities)
        .values({
          slug: c.slug,
          name: c.name,
          category: c.category,
          description: c.description,
          rules: c.rules,
          isPrivate: false,
          memberCount: 0,
        })
        .onConflictDoNothing({ target: travelCommunities.slug });
    }
    communitiesSeeded = true;
  } catch {
    // Allow retry if DB briefly unavailable
  }
}

// ---------------------------------------------------------------------------
// 1. Group Role RBAC Matrix
// ---------------------------------------------------------------------------
export type GroupRole = 'Owner' | 'Organizer' | 'Editor' | 'Member' | 'Viewer';
export type GroupAction =
  | 'view'
  | 'chat'
  | 'vote'
  | 'add_expense'
  | 'create_poll'
  | 'edit_itinerary'
  | 'manage_invites'
  | 'manage_roles'
  | 'close_poll'
  | 'confirm_settlement';

export function evaluateGroupRolePermission(role: string, action: GroupAction): boolean {
  const norm = role.trim().toLowerCase();
  const level =
    norm === 'owner'
      ? 5
      : norm === 'organizer'
      ? 4
      : norm === 'editor'
      ? 3
      : norm === 'member'
      ? 2
      : norm === 'viewer'
      ? 1
      : 0;

  if (level === 0) return false;
  switch (action) {
    case 'view':
      return level >= 1;
    case 'chat':
    case 'vote':
      return level >= 2;
    case 'add_expense':
    case 'create_poll':
    case 'confirm_settlement':
      return level >= 2;
    case 'edit_itinerary':
      return level >= 3;
    case 'close_poll':
    case 'manage_invites':
      return level >= 4;
    case 'manage_roles':
      return level >= 5;
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// 2. Smart Expense Split Calculator (exact rounding reconciliation to 2 decimals)
// ---------------------------------------------------------------------------
export type SplitMode = 'equal' | 'percentage' | 'exact';

export function calculateExpenseSplits(params: {
  totalAmount: number;
  mode: SplitMode;
  memberIds: string[];
  percentages?: Record<string, number>;
  exactAmounts?: Record<string, number>;
}): { ok: true; splits: Array<{ memberId: string; amount: number }> } | { ok: false; error: string } {
  const totalCents = Math.round(params.totalAmount * 100);
  if (!Number.isFinite(totalCents) || totalCents <= 0) {
    return { ok: false, error: 'Expense total must be greater than zero.' };
  }
  const uniqueMembers = Array.from(new Set(params.memberIds.filter(Boolean)));
  if (uniqueMembers.length === 0) {
    return { ok: false, error: 'Select at least one participant.' };
  }

  if (params.mode === 'equal') {
    const base = Math.floor(totalCents / uniqueMembers.length);
    const remainder = totalCents - base * uniqueMembers.length;
    const splits = uniqueMembers.map((memberId, idx) => ({
      memberId,
      amount: (base + (idx === uniqueMembers.length - 1 ? remainder : 0)) / 100,
    }));
    return { ok: true, splits };
  }

  if (params.mode === 'percentage') {
    const pctMap = params.percentages ?? {};
    const pctSum = uniqueMembers.reduce((acc, id) => acc + Number(pctMap[id] ?? 0), 0);
    if (Math.abs(pctSum - 100) > 0.05) {
      return { ok: false, error: `Percentage split must sum to 100% (currently ${pctSum.toFixed(2)}%).` };
    }
    let allocated = 0;
    const splits = uniqueMembers.map((memberId, idx) => {
      if (idx === uniqueMembers.length - 1) {
        return { memberId, amount: (totalCents - allocated) / 100 };
      }
      const shareCents = Math.round((totalCents * Number(pctMap[memberId] ?? 0)) / 100);
      allocated += shareCents;
      return { memberId, amount: shareCents / 100 };
    });
    return { ok: true, splits };
  }

  // exact split
  const exactMap = params.exactAmounts ?? {};
  const exactCents = uniqueMembers.map((memberId) => Math.round(Number(exactMap[memberId] ?? 0) * 100));
  if (exactCents.some((c) => !Number.isFinite(c) || c < 0)) {
    return { ok: false, error: 'Exact split amounts must be non-negative numbers.' };
  }
  const sumCents = exactCents.reduce((a, b) => a + b, 0);
  if (Math.abs(sumCents - totalCents) > 1) {
    return {
      ok: false,
      error: `Exact split (${(sumCents / 100).toFixed(2)}) must equal total expense (${(totalCents / 100).toFixed(2)}).`,
    };
  }
  const splits = uniqueMembers.map((memberId, idx) => ({
    memberId,
    amount: (idx === uniqueMembers.length - 1 ? totalCents - exactCents.slice(0, -1).reduce((a, b) => a + b, 0) : exactCents[idx]) / 100,
  }));
  return { ok: true, splits };
}

// ---------------------------------------------------------------------------
// 3. Minimum-Transfer Group Balance & Settlement Optimizer
// ---------------------------------------------------------------------------
export interface OptimizedTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
  explanation: string;
}

export function computeGroupBalancesAndSettlements(params: {
  members: Array<{ id: string; name: string }>;
  expenses: Array<{ id: string; paidByMemberId: string; amountInr: number }>;
  splits: Array<{ expenseId: string; memberId: string; shareAmountInr: number }>;
}): {
  totalGroupSpend: number;
  balances: Array<{
    memberId: string;
    name: string;
    paid: number;
    share: number;
    netBalance: number;
  }>;
  transfers: OptimizedTransfer[];
} {
  const paidCents = new Map<string, number>();
  const shareCents = new Map<string, number>();
  const nameById = new Map<string, string>();
  for (const m of params.members) {
    paidCents.set(m.id, 0);
    shareCents.set(m.id, 0);
    nameById.set(m.id, m.name);
  }

  let totalCents = 0;
  for (const exp of params.expenses) {
    const c = Math.round(Number(exp.amountInr) * 100);
    if (!Number.isFinite(c) || c <= 0) continue;
    totalCents += c;
    paidCents.set(exp.paidByMemberId, (paidCents.get(exp.paidByMemberId) ?? 0) + c);
  }
  for (const sp of params.splits) {
    const c = Math.round(Number(sp.shareAmountInr) * 100);
    if (!Number.isFinite(c) || c < 0) continue;
    shareCents.set(sp.memberId, (shareCents.get(sp.memberId) ?? 0) + c);
  }

  const debtors: Array<{ id: string; cents: number }> = [];
  const creditors: Array<{ id: string; cents: number }> = [];
  const balances = params.members.map((m) => {
    const p = paidCents.get(m.id) ?? 0;
    const s = shareCents.get(m.id) ?? 0;
    const net = p - s;
    if (net < -1) debtors.push({ id: m.id, cents: -net });
    else if (net > 1) creditors.push({ id: m.id, cents: net });
    return {
      memberId: m.id,
      name: m.name,
      paid: p / 100,
      share: s / 100,
      netBalance: net / 100,
    };
  });

  debtors.sort((a, b) => b.cents - a.cents);
  creditors.sort((a, b) => b.cents - a.cents);

  const transfers: OptimizedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amountCents = Math.min(d.cents, c.cents);
    if (amountCents > 0) {
      const fromName = nameById.get(d.id) ?? 'Member';
      const toName = nameById.get(c.id) ?? 'Member';
      const amount = amountCents / 100;
      transfers.push({
        fromMemberId: d.id,
        fromName,
        toMemberId: c.id,
        toName,
        amount,
        explanation: `${fromName} pays ${toName} ₹${amount.toFixed(2)} to settle net balance.`,
      });
    }
    d.cents -= amountCents;
    c.cents -= amountCents;
    if (d.cents <= 1) i += 1;
    if (c.cents <= 1) j += 1;
  }

  return {
    totalGroupSpend: totalCents / 100,
    balances,
    transfers,
  };
}

// ---------------------------------------------------------------------------
// 4. Rewards, Badges & Referral Anti-Abuse Helpers
// ---------------------------------------------------------------------------
export interface BadgeCatalogItem {
  code: string;
  label: string;
  criteria: string;
  earned: boolean;
}

export function computeEarnedBadges(params: {
  completedTrips: number;
  publicPosts: number;
  reviewsCount: number;
  groupsOrganized: number;
  communitiesJoined: number;
  totalPoints: number;
}): BadgeCatalogItem[] {
  return [
    { code: 'first-journey', label: 'First Journey', criteria: 'Complete 1 trip', earned: params.completedTrips >= 1 },
    { code: 'explorer', label: 'Explorer', criteria: 'Complete 3+ trips', earned: params.completedTrips >= 3 },
    { code: 'storyteller', label: 'Community Contributor', criteria: 'Publish 1+ public travel post', earned: params.publicPosts >= 1 },
    { code: 'helpful-reviewer', label: 'Helpful Reviewer', criteria: 'Write 1+ travel review', earned: params.reviewsCount >= 1 },
    { code: 'group-organizer', label: 'Group Organizer', criteria: 'Organize 1+ group trip', earned: params.groupsOrganized >= 1 },
    { code: 'community-member', label: 'Circle Builder', criteria: 'Join 2+ travel communities', earned: params.communitiesJoined >= 2 },
    { code: 'voyager-points', label: 'Pathfinder', criteria: 'Earn 100+ verified points', earned: params.totalPoints >= 100 },
  ];
}

export function validateReferralEligibility(params: {
  referrerUserId: string;
  referredUserId: string;
  alreadyReferred: boolean;
}): { ok: true } | { ok: false; status: 'REJECTED_SELF' | 'REJECTED_DUPLICATE'; reason: string } {
  if (params.referrerUserId === params.referredUserId) {
    return { ok: false, status: 'REJECTED_SELF', reason: 'Self-referrals are not eligible for rewards.' };
  }
  if (params.alreadyReferred) {
    return { ok: false, status: 'REJECTED_DUPLICATE', reason: 'This account has already claimed a referral code.' };
  }
  return { ok: true };
}

export function generateReferralCode(seed: string): string {
  const hash = crypto.createHash('sha256').update(`${seed}:${Date.now()}:${crypto.randomUUID()}`).digest('hex');
  return `TM-${hash.slice(0, 6).toUpperCase()}`;
}

export async function awardRewardPointsIdempotent(params: {
  userId: string;
  eventKey: string;
  points: number;
  reason: string;
  badgeCode?: string;
}): Promise<boolean> {
  if (params.points <= 0) return false;
  const inserted = await db
    .insert(travelRewardsLedger)
    .values({
      userId: params.userId,
      eventKey: params.eventKey,
      points: params.points,
      reason: params.reason,
      badgeCode: params.badgeCode ?? '',
    })
    .onConflictDoNothing()
    .returning({ id: travelRewardsLedger.id });
  return inserted.length > 0;
}

// ---------------------------------------------------------------------------
// 5. Group Access Helper (membership verified strictly against Cloud SQL)
// ---------------------------------------------------------------------------
export async function getUserGroupMembership(tripId: string, userId: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return null;
  if (trip.userId === userId) {
    const [ownerRow] = await db
      .select()
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)))
      .limit(1);
    return { trip, role: 'Owner' as GroupRole, memberId: ownerRow?.id ?? null };
  }
  const [member] = await db
    .select()
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)))
    .limit(1);
  if (!member) return null;
  return { trip, role: member.role as GroupRole, memberId: member.id };
}

export async function getGroupWorkspaceSnapshot(tripId: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return null;

  const [members, groupExpenses, polls, messages, settlements] = await Promise.all([
    db.select().from(tripMembers).where(eq(tripMembers.tripId, tripId)),
    db.select().from(expenses).where(eq(expenses.tripId, tripId)).orderBy(desc(expenses.createdAt)),
    db.select().from(groupPolls).where(eq(groupPolls.tripId, tripId)).orderBy(desc(groupPolls.createdAt)),
    db
      .select({
        id: groupMessages.id,
        senderUserId: groupMessages.senderUserId,
        replyToId: groupMessages.replyToId,
        body: groupMessages.body,
        reactionsJson: groupMessages.reactionsJson,
        createdAt: groupMessages.createdAt,
      })
      .from(groupMessages)
      .where(and(eq(groupMessages.tripId, tripId), isNull(groupMessages.deletedAt)))
      .orderBy(groupMessages.createdAt)
      .limit(80),
    db.select().from(expenseSettlements).where(eq(expenseSettlements.tripId, tripId)).orderBy(desc(expenseSettlements.createdAt)),
  ]);

  const expenseIds = groupExpenses.map((e) => e.id);
  const splits =
    expenseIds.length > 0
      ? await db.select().from(expenseSplits).where(inArray(expenseSplits.expenseId, expenseIds))
      : [];

  const pollIds = polls.map((p) => p.id);
  const options =
    pollIds.length > 0
      ? await db.select().from(groupPollOptions).where(inArray(groupPollOptions.pollId, pollIds))
      : [];

  const computed = computeGroupBalancesAndSettlements({
    members: members.map((m) => ({ id: m.id, name: m.name })),
    expenses: groupExpenses.map((e) => ({ id: e.id, paidByMemberId: e.paidByMemberId, amountInr: Number(e.amountInr) })),
    splits: splits.map((s) => ({ expenseId: s.expenseId, memberId: s.memberId, shareAmountInr: Number(s.shareAmountInr) })),
  });

  // Never expose raw member emails to non-owners beyond initials/names in workspace snapshot
  return {
    trip: {
      id: trip.id,
      title: trip.title,
      destinationName: trip.destinationName,
      origin: trip.origin,
      departureDate: trip.departureDate,
      returnDate: trip.returnDate,
      days: trip.days,
      adults: trip.adults,
      currency: trip.currency,
      totalBudgetInr: Number(trip.totalBudgetInr ?? 0),
      status: trip.status,
      itineraryJson: trip.itineraryJson,
    },
    members: members.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.name,
      role: m.role,
      avatarInitials: m.avatarInitials,
    })),
    expenses: groupExpenses.map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      amountInr: Number(e.amountInr),
      currency: e.currency,
      paidByMemberId: e.paidByMemberId,
      expenseDate: e.expenseDate,
      notes: e.notes,
    })),
    balances: computed.balances,
    totalGroupSpend: computed.totalGroupSpend,
    suggestedTransfers: computed.transfers,
    settlements: settlements.map((s) => ({
      id: s.id,
      fromMemberId: s.fromMemberId,
      toMemberId: s.toMemberId,
      amountInr: Number(s.amountInr),
      currency: s.currency,
      status: s.status,
      notes: s.notes,
      providerPaymentRef: s.providerPaymentRef,
      updatedAt: s.updatedAt,
    })),
    polls: polls.map((p) => ({
      id: p.id,
      category: p.category,
      question: p.question,
      status: p.status,
      deadlineAt: p.deadlineAt,
      options: options.filter((o) => o.pollId === p.id),
    })),
    messages,
    serverTime: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 6. Admin Moderation Aggregate Overview (zero private DM content exposed)
// ---------------------------------------------------------------------------
export async function getAdminModerationOverview() {
  const [reports, counts] = await Promise.all([
    db.select().from(contentReports).orderBy(desc(contentReports.createdAt)).limit(50),
    Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(socialProfiles),
      db.select({ count: sql<number>`count(*)::int` }).from(travelPosts).where(isNull(travelPosts.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(travelCommunities),
      db.select({ count: sql<number>`count(*)::int` }).from(travelReviews),
      db.select({ count: sql<number>`count(*)::int` }).from(contentReports).where(eq(contentReports.status, 'OPEN')),
      db.select({ count: sql<number>`count(*)::int` }).from(trips).where(eq(trips.isGroupTrip, true)),
      db.select({ count: sql<number>`count(*)::int` }).from(bookings),
    ]),
  ]);

  return {
    reports,
    totals: {
      socialProfiles: counts[0][0]?.count ?? 0,
      travelPosts: counts[1][0]?.count ?? 0,
      communities: counts[2][0]?.count ?? 0,
      reviews: counts[3][0]?.count ?? 0,
      openReports: counts[4][0]?.count ?? 0,
      groupTrips: counts[5][0]?.count ?? 0,
    },
    privacyNote: 'Private group chats and DMs are never exposed in ordinary moderation overviews.',
    checkedAt: new Date().toISOString(),
  };
}

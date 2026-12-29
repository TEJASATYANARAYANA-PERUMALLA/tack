import type { WeatherForecastDTO, WeatherLocationDTO } from '../utils/weatherFormat';
import { getIdTokenOptional } from '../lib/firebase';
import type {
  User,
  Trip,
  TripPlanRequest,
  Booking,
  Notification,
  GroupTrip,
  GroupMember,
  Expense,
  ProviderStatus,
  TravelDocument,
  Payment,
  SupportTicket,
  AuditLogEntry,
} from '../types/travel';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly retryAfterSeconds: number | null;
  readonly retryable: boolean | null;
  readonly isDailyQuota: boolean;
  readonly requestId: string | null;

  constructor(
    message: string,
    meta: {
      status: number;
      code?: string | null;
      retryAfterSeconds?: number | null;
      retryable?: boolean | null;
      isDailyQuota?: boolean;
      requestId?: string | null;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = meta.status;
    this.code = meta.code ?? null;
    this.retryAfterSeconds = meta.retryAfterSeconds ?? null;
    this.retryable = meta.retryable ?? null;
    this.isDailyQuota = Boolean(meta.isDailyQuota);
    this.requestId = meta.requestId ?? null;
  }
}

function parseRetryAfter(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return val > 0 ? Math.min(3600, Math.max(1, Math.ceil(val))) : null;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    const delta = Math.ceil((parsed - Date.now()) / 1000);
    return delta > 0 ? Math.min(3600, delta) : null;
  }
  return null;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = await getIdTokenOptional();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (options.requireAuth) {
    throw new Error('Please sign in with Google to sync with the server.');
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (!res.ok) {
    const bodyRetry =
      data && typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
        ? Math.ceil(data.retryAfterSeconds)
        : null;
    const retryAfterSeconds = parseRetryAfter(res.headers.get('retry-after')) ?? bodyRetry;
    const requestId =
      (data && typeof data.requestId === 'string' && data.requestId) ||
      res.headers.get('x-correlation-id') ||
      res.headers.get('x-request-id') ||
      null;
    const defaultMsg =
      res.status === 429
        ? 'The AI service is busy. Please wait a moment.'
        : `Request failed (${res.status})`;
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      (data && typeof data.message === 'string' && data.message) ||
      defaultMsg;
    throw new ApiError(message, {
      status: res.status,
      code: data && typeof data.code === 'string' ? data.code : null,
      retryAfterSeconds,
      retryable: data && typeof data.retryable === 'boolean' ? data.retryable : null,
      isDailyQuota: Boolean(data && data.isDailyQuota),
      requestId,
    });
  }
  return data as T;
}

export interface CompanionSummaryDTO {
  serverTime: string;
  travelerStage: 'no_active_trip' | 'planning' | 'preparing' | 'travelling' | 'completed';
  upcomingTrip: {
    id: string;
    title: string;
    destinationName: string;
    startDate: string | null;
    endDate: string | null;
    days: number;
    adults: number;
    children: number;
    currency: string;
    totalBudgetInr: number;
    status: string;
    countdownMs: number | null;
    daysUntilDeparture: number | null;
    currentDayNumber: number | null;
    tripProgressPct: number;
  } | null;
  readiness: {
    scorePct: number;
    hasUpcomingTrip: boolean;
    hasTravelDocument: boolean;
    hasEmergencyContact: boolean;
    hasOfflinePack: boolean;
    checklistPackedCount: number;
    checklistTotalCount: number;
    checklistPackedPct: number;
  };
  reminderMetrics: {
    pending: number;
    overdue: number;
    dueNext24h: number;
    snoozed: number;
    completed: number;
  };
  counts: {
    trips: number;
    bookings: number;
    documents: number;
    pendingReminders: number;
    emergencyContacts: number;
    journalEntries: number;
    unreadNotifications: number;
    checklists: number;
    offlinePacks: number;
  };
  nextReminders: Array<{
    id: string;
    title: string;
    category: string;
    dueAt: string;
    timezone: string;
    notes: string;
    status: string;
    dueInMs: number;
    urgency: 'overdue' | 'due-soon' | 'upcoming' | 'snoozed' | 'completed';
  }>;
  recentNotifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    read: boolean;
    createdAt: string;
  }>;
}

export interface SocialFeedPostDTO {
  id: string;
  authorUserId: string;
  destinationName: string;
  title: string;
  body: string;
  visibility: string;
  createdAt: string;
  author: {
    userId: string;
    username: string;
    displayName: string;
    location: string;
  };
  likesCount: number;
  savesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
}

export interface SocialCommunityDTO {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  rules: string;
  isPrivate: boolean;
  memberCount: number;
  joined: boolean;
  myRole: string | null;
}

export interface SocialTravellerDTO {
  userId: string;
  username: string;
  displayName: string;
  bio: string;
  homeCountry: string;
  homeCity: string;
  preferredLanguages: string[];
  travelStyle: string;
  interests: string[];
  favoriteDestinations: string[];
  allowConnections: boolean;
  allowGroupInvites: boolean;
  isFollowing: boolean;
  isMe: boolean;
}

export interface SocialProfileDTO {
  id?: string;
  userId?: string;
  username: string;
  displayName: string;
  bio: string;
  homeCountry: string;
  homeCity: string;
  preferredLanguages: string[];
  travelStyle: string;
  interests: string[];
  favoriteDestinations: string[];
  visibility: 'PUBLIC' | 'PRIVATE';
  allowConnections: boolean;
  allowMessages: boolean;
  allowGroupInvites: boolean;
  showHistory: boolean;
  showJournal: boolean;
}

export interface SocialReviewDTO {
  id: string;
  entityType: string;
  entityName: string;
  countryCode: string;
  rating: number;
  title: string;
  body: string;
  visitDate: string;
  helpfulCount: number;
  isVerifiedBooking: boolean;
  createdAt: string;
  author: { displayName: string; username: string };
}

export interface SocialGroupSummaryDTO {
  id: string;
  title: string;
  destinationName: string;
  origin: string;
  departureDate: string;
  returnDate: string;
  days: number;
  adults: number;
  currency: string;
  totalBudgetInr: number;
  status: string;
  isOwner: boolean;
}

export interface SocialGroupWorkspaceDTO {
  trip: {
    id: string;
    title: string;
    destinationName: string;
    origin: string;
    departureDate: string;
    returnDate: string;
    days: number;
    adults: number;
    currency: string;
    totalBudgetInr: number;
    status: string;
  };
  myRole?: string;
  myMemberId?: string | null;
  pendingInvites?: Array<{ id: string; email: string; role: string; status: string; expiresAt: string }>;
  members: Array<{ id: string; userId: string | null; name: string; role: string; avatarInitials: string }>;
  expenses: Array<{
    id: string;
    title: string;
    category: string;
    amountInr: number;
    currency: string;
    paidByMemberId: string;
    expenseDate: string;
    notes: string;
  }>;
  balances: Array<{ memberId: string; name: string; paid: number; share: number; netBalance: number }>;
  totalGroupSpend: number;
  suggestedTransfers: Array<{
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amount: number;
    explanation: string;
  }>;
  settlements: Array<{
    id: string;
    fromMemberId: string;
    toMemberId: string;
    amountInr: number;
    currency: string;
    status: string;
    notes: string;
    providerPaymentRef: string;
    updatedAt: string;
  }>;
  polls: Array<{
    id: string;
    category: string;
    question: string;
    status: string;
    deadlineAt: string | null;
    options: Array<{ id: string; pollId: string; label: string; details: string; voteCount: number }>;
  }>;
  messages: Array<{
    id: string;
    senderUserId: string;
    replyToId: string | null;
    body: string;
    createdAt: string;
  }>;
  serverTime: string;
}

export interface SocialRewardsDTO {
  totalPoints: number;
  stats: {
    completedTrips: number;
    publicPosts: number;
    reviewsCount: number;
    groupsOrganized: number;
    communitiesJoined: number;
    totalPoints: number;
  };
  badges: Array<{ code: string; label: string; criteria: string; earned: boolean }>;
  ledger: Array<{ id: string; eventKey: string; points: number; reason: string; badgeCode: string; createdAt: string }>;
  honestyNote: string;
}

export interface SocialModerationOverviewDTO {
  reports: Array<{
    id: string;
    reporterUserId: string;
    targetType: string;
    targetId: string;
    reason: string;
    status: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  totals: {
    socialProfiles: number;
    travelPosts: number;
    communities: number;
    reviews: number;
    openReports: number;
    groupTrips: number;
  };
  privacyNote: string;
  checkedAt: string;
}

export const apiClient = {
  getProvidersStatus: () =>
    apiRequest<{
      providers: Array<{
        id: string;
        code?: string;
        name: string;
        category: string;
        configured: boolean;
        requiresApproval?: boolean;
        status: ProviderStatus['status'];
        mode: string;
        envVarNames?: readonly string[];
        setupHint?: string;
      }>;
      aiConfigured: boolean;
      voiceConfigured?: boolean;
      paymentsConfigured: boolean;
      freeMapsActive?: boolean;
      exchangeRateMode?: string;
    }>('/api/providers/status'),

  getMe: () => apiRequest<{ user: User }>('/api/auth/me', { requireAuth: true }),

  updateProfile: (patch: Partial<User>) =>
    apiRequest<{ user: User }>('/api/auth/profile', {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify({
        name: patch.name,
        phone: patch.phone,
        city: patch.city,
        preferences: patch.preferences,
      }),
    }),

  generateTripPlan: (request: TripPlanRequest) =>
    apiRequest<{
      data: Trip;
      priceSource: string;
      providerNotice: string;
      source: string;
      timestamp: string;
    }>('/api/planner/generate', {
      method: 'POST',
      body: JSON.stringify(request),
    }),

  getTrips: () => apiRequest<{ trips: Trip[] }>('/api/trips', { requireAuth: true }),

  saveTrip: (trip: Trip) =>
    apiRequest<{ trip: Trip }>('/api/trips', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({
        clientRefId: trip.id,
        title: trip.title,
        destinationId: trip.destinationId,
        destinationName: trip.destinationName,
        origin: trip.origin,
        departureDate: trip.departureDate,
        returnDate: trip.returnDate,
        days: trip.days,
        nights: trip.nights,
        adults: trip.adults,
        children: trip.children,
        totalBudgetINR: trip.totalBudgetINR,
        travelStyle: trip.travelStyle,
        travelPace: trip.travelPace,
        foodPref: trip.foodPref,
        accommodationPref: trip.accommodationPref,
        interests: trip.interests,
        heroImage: trip.heroImage,
        selectedTransport: trip.selectedTransport,
        alternativeTransports: trip.alternativeTransports,
        selectedHotel: trip.selectedHotel,
        alternativeHotels: trip.alternativeHotels,
        itinerary: trip.itinerary,
        status: trip.status,
        isDemo: trip.isDemo,
      }),
    }),

  updateTrip: (trip: Trip) =>
    apiRequest<{ trip: Trip }>(`/api/trips/${encodeURIComponent(trip.id)}`, {
      method: 'PUT',
      requireAuth: true,
      body: JSON.stringify({
        clientRefId: trip.id,
        title: trip.title,
        destinationId: trip.destinationId,
        destinationName: trip.destinationName,
        origin: trip.origin,
        departureDate: trip.departureDate,
        returnDate: trip.returnDate,
        days: trip.days,
        nights: trip.nights,
        adults: trip.adults,
        children: trip.children,
        totalBudgetINR: trip.totalBudgetINR,
        travelStyle: trip.travelStyle,
        travelPace: trip.travelPace,
        foodPref: trip.foodPref,
        accommodationPref: trip.accommodationPref,
        interests: trip.interests,
        heroImage: trip.heroImage,
        selectedTransport: trip.selectedTransport,
        alternativeTransports: trip.alternativeTransports,
        selectedHotel: trip.selectedHotel,
        alternativeHotels: trip.alternativeHotels,
        itinerary: trip.itinerary,
        status: trip.status,
        isDemo: trip.isDemo,
      }),
    }),

  deleteTrip: (tripId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/trips/${encodeURIComponent(tripId)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getSavedPlaces: () =>
    apiRequest<{ ids: string[] }>('/api/saved-places', { requireAuth: true }),

  toggleSavedPlace: (itemId: string, label?: string, itemType: 'destination' | 'hotel' | 'activity' = 'destination') =>
    apiRequest<{ saved: boolean; itemId: string }>('/api/saved-places/toggle', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ itemId, itemType, label: label ?? '' }),
    }),

  getBookings: () =>
    apiRequest<{ bookings: Booking[] }>('/api/bookings', { requireAuth: true }),

  createBooking: (booking: Omit<Booking, 'id' | 'reference' | 'createdAt'>) =>
    apiRequest<{ booking: Booking; providerNotice?: string }>('/api/bookings', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({
        type: booking.type,
        title: booking.title,
        subtitle: booking.subtitle,
        travelDate: booking.travelDate,
        travelers: booking.travelers,
        totalAmountINR: booking.totalAmountINR,
        provider: booking.provider,
        customerName: booking.customerName,
        details: booking.details,
        idempotencyKey: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      }),
    }),

  cancelBooking: (bookingId: string) =>
    apiRequest<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      requireAuth: true,
    }),

  getNotifications: () =>
    apiRequest<{ notifications: Notification[] }>('/api/notifications', { requireAuth: true }),

  markNotificationRead: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      requireAuth: true,
    }),

  markAllNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
      requireAuth: true,
    }),

  getGroups: () =>
    apiRequest<{ groups: GroupTrip[] }>('/api/groups', { requireAuth: true }),

  createGroup: (title: string, destination: string, dates: string, budgetINR: number) =>
    apiRequest<{ group: GroupTrip }>('/api/groups', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ title, destination, dates, budgetINR }),
    }),

  addGroupMember: (groupId: string, member: Omit<GroupMember, 'id'>) =>
    apiRequest<{ member: GroupMember }>(`/api/groups/${encodeURIComponent(groupId)}/members`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(member),
    }),

  addGroupExpense: (groupId: string, expense: Omit<Expense, 'id'>) =>
    apiRequest<{ expense: Expense }>(`/api/groups/${encodeURIComponent(groupId)}/expenses`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(expense),
    }),

  deleteGroupExpense: (groupId: string, expenseId: string) =>
    apiRequest<{ deleted: boolean }>(
      `/api/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(expenseId)}`,
      { method: 'DELETE', requireAuth: true }
    ),

  getDocuments: () =>
    apiRequest<{ documents: TravelDocument[] }>('/api/documents', { requireAuth: true }),

  createDocument: (doc: {
    title: string;
    category: TravelDocument['category'];
    tripName: string;
    reference: string;
    fileSize?: string;
  }) =>
    apiRequest<{ document: TravelDocument }>('/api/documents', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(doc),
    }),

  deleteDocument: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getAdminOverview: () =>
    apiRequest<{
      source?: string;
      generatedAt?: string;
      stats: { totalUsers: number; totalBookings: number; openTickets: number; capturedRevenueINR: number };
      smartPlanner?: {
        totalTrips: number;
        replannedTrips: number;
        totalItems: number;
        totalCompanions: number;
        totalExpenses: number;
      };
      knowledgeBase?: {
        totalRagChunks: number;
        citiesCovered: number;
        embeddedChunks: number;
      };
      mcp?: {
        totalServers: number;
        connectedServers: number;
        totalTools: number;
        totalCalls: number;
      };
      monthlySeries?: Array<{
        monthKey: string;
        month: string;
        revenueInr: number;
        bookingsCount: number;
        smartTripsCount: number;
      }>;
      modeShare?: Array<{ mode: string; count: number; share: number }>;
      topPlannedDestinations?: Array<{ destination: string; count: number }>;
      providers: Array<{ id: string; name: string; category: string; configured: boolean; status: string; mode: string }>;
    }>('/api/admin/overview', { requireAuth: true }),

  getAdminBookings: () =>
    apiRequest<{ bookings: Booking[] }>('/api/admin/bookings', { requireAuth: true }),

  getAdminUsers: () =>
    apiRequest<{
      users: Array<{ id: string; name: string; email: string; city: string; role: string; memberSince: string }>;
    }>('/api/admin/users', { requireAuth: true }),

  getAdminPayments: () =>
    apiRequest<{ payments: Payment[] }>('/api/admin/payments', { requireAuth: true }),

  refundAdminPayment: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/payments/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      requireAuth: true,
    }),

  getAdminTickets: () =>
    apiRequest<{ tickets: SupportTicket[] }>('/api/admin/tickets', { requireAuth: true }),

  updateAdminTicket: (id: string, status: SupportTicket['status']) =>
    apiRequest<{ ticket: SupportTicket }>(`/api/admin/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify({ status }),
    }),

  getAdminAuditLogs: () =>
    apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs', { requireAuth: true }),

  // ---------- TripMate Voice AI & Text Chat ----------
  getVoiceConfig: () =>
    apiRequest<{
      configured: boolean;
      model: string;
      textFallbackModel: string;
      maxSessionSeconds: number;
      languages: Array<{ code: string; label: string; nativeLabel: string }>;
      allowedTools: string[];
      audioPrivacyNotice: string;
      bookingSafetyNotice: string;
    }>('/api/voice/config'),

  createVoiceSession: (language: string) =>
    apiRequest<{
      voiceSessionId: string;
      agentSessionId: string;
      language: string;
      model: string;
      wsPath: string;
      ticket: string;
      expiresInSeconds: number;
    }>('/api/voice/session', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ language }),
    }),

  getVoiceSessions: () =>
    apiRequest<{
      sessions: Array<{
        id: string;
        language: string;
        model: string;
        status: string;
        durationSeconds: number;
        transcript: Array<{ role: 'user' | 'assistant'; text: string; timestamp: string }>;
        startedAt: string;
        endedAt: string | null;
      }>;
    }>('/api/voice/sessions', { requireAuth: true }),

  clearVoiceSessions: () =>
    apiRequest<{ cleared: boolean }>('/api/voice/sessions', {
      method: 'DELETE',
      requireAuth: true,
    }),

  deleteVoiceSession: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/voice/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  sendAgentChat: (payload: {
    sessionId?: string;
    message: string;
    language?: string;
    context?: { origin?: string; destination?: string; budgetINR?: number; days?: number };
  }) =>
    apiRequest<{
      sessionId: string;
      reply: string;
      model: string;
      toolsUsed: Array<{ name: string; status: string }>;
    }>('/api/agent/chat', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  // ---------- Phase 4: India-Wide Catalog, Universal Location & Multi-Modal Transport Discovery ----------
  getIndiaRegions: () =>
    apiRequest<{
      coverage: {
        totalDestinations: number;
        statesCoveredCount: number;
        unionTerritoriesCoveredCount: number;
        totalRegions: number;
      };
      categories: string[];
      states: Array<{
        code: string;
        name: string;
        type: 'state';
        capital: string;
        zone: string;
        officialTourismUrl: string;
        destinationCount: number;
      }>;
      unionTerritories: Array<{
        code: string;
        name: string;
        type: 'union_territory';
        capital: string;
        zone: string;
        officialTourismUrl: string;
        destinationCount: number;
      }>;
    }>('/api/india/regions'),

  getIndiaCatalog: (params: {
    q?: string;
    state?: string;
    district?: string;
    category?: string;
    hiddenGems?: boolean;
    popular?: boolean;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.state && params.state !== 'ALL') qs.set('state', params.state);
    if (params.district && params.district !== 'ALL') qs.set('district', params.district);
    if (params.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params.hiddenGems) qs.set('hiddenGems', 'true');
    if (params.popular) qs.set('popular', 'true');
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return apiRequest<{
      coverage: {
        totalDestinations: number;
        statesCoveredCount: number;
        unionTerritoriesCoveredCount: number;
        totalRegions: number;
      };
      totalMatches: number;
      returned: number;
      districts: string[];
      categories: string[];
      destinations: Array<{
        slug: string;
        name: string;
        stateCode: string;
        stateName: string;
        district: string;
        lat: number;
        lng: number;
        categories: string[];
        bestTime: string;
        avgDailyBudgetINR: number;
        summary: string;
        aliases: string[];
        isHiddenGem?: boolean;
        isPopular?: boolean;
        image: string;
      }>;
    }>(`/api/india/catalog${suffix ? `?${suffix}` : ''}`);
  },

  getIndiaCatalogDetail: (slug: string) =>
    apiRequest<{
      destination: {
        slug: string;
        name: string;
        stateCode: string;
        stateName: string;
        district: string;
        lat: number;
        lng: number;
        categories: string[];
        bestTime: string;
        avgDailyBudgetINR: number;
        summary: string;
        aliases: string[];
        isHiddenGem?: boolean;
        isPopular?: boolean;
        image: string;
        officialTourismUrl: string;
      };
      nearbyHubs: {
        airports: Array<Record<string, unknown>>;
        railwayStations: Array<Record<string, unknown>>;
        busTerminals: Array<Record<string, unknown>>;
        ferryTerminals: Array<Record<string, unknown>>;
      };
    }>(`/api/india/catalog/${encodeURIComponent(slug)}`),

  resolveLocation: (payload: {
    query: string;
    regionHint?: string;
    hint?: {
      name?: string;
      lat?: number;
      lng?: number;
      placeId?: string;
      formattedAddress?: string;
      stateName?: string;
      district?: string;
      countryCode?: string;
    };
  }) =>
    apiRequest<{
      location: {
        slug: string;
        name: string;
        stateCode?: string;
        stateName?: string;
        district?: string;
        countryCode: string;
        isInternational: boolean;
        lat: number | null;
        lng: number | null;
        formattedAddress: string;
        source: string;
        ambiguousMatches?: Array<{ slug: string; name: string; district: string; stateName: string }>;
      };
      nearbyHubs: {
        airports: Array<Record<string, unknown>>;
        railwayStations: Array<Record<string, unknown>>;
        busTerminals: Array<Record<string, unknown>>;
        ferryTerminals: Array<Record<string, unknown>>;
      } | null;
    }>('/api/locations/resolve', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  discoverTransport: (payload: {
    origin: string;
    destination: string;
    originHint?: {
      name?: string;
      lat?: number;
      lng?: number;
      placeId?: string;
      formattedAddress?: string;
      stateName?: string;
      district?: string;
      countryCode?: string;
    };
    destinationHint?: {
      name?: string;
      lat?: number;
      lng?: number;
      placeId?: string;
      formattedAddress?: string;
      stateName?: string;
      district?: string;
      countryCode?: string;
    };
  }) =>
    apiRequest<Record<string, unknown>>('/api/transport/discover', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ---------- Phase 5: Official India Tourism, IRCTC TIES, Ferries & Multi-Provider Comparison ----------

  getTourismSources: () =>
    apiRequest<{
      sources: Array<{
        sourceKey: string;
        name: string;
        url: string;
        authority: string;
        capability: string;
        dataSourceStatus: string;
        notes: string;
        lastVerifiedDate: string;
      }>;
      summary: {
        incredibleIndiaUrl: string;
        icpbDirectoryUrl: string;
        stateBoardsCount: number;
        utBoardsCount: number;
        curatedAttractionsCount: number;
      };
      disclaimer: string;
    }>('/api/tourism/sources'),

  getTourismBoards: () =>
    apiRequest<{
      directorySourceUrl: string;
      totalBoards: number;
      statesCount: number;
      utsCount: number;
      dataSourceStatus: string;
      boards: Array<{
        regionCode: string;
        regionName: string;
        regionType: 'state' | 'union_territory';
        boardName: string;
        officialWebsiteUrl: string;
        directorySourceUrl: string;
        retrievalStatus: string;
        verificationNote?: string;
        lastVerifiedDate: string;
      }>;
    }>('/api/tourism/boards'),

  getTourismAttractions: (params?: { state?: string; type?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.state && params.state !== 'ALL') sp.set('state', params.state);
    if (params?.type && params.type !== 'all') sp.set('type', params.type);
    if (params?.q) sp.set('q', params.q);
    const suffix = sp.toString();
    return apiRequest<{
      sourceUrl: string;
      dataSourceStatus: string;
      total: number;
      attractions: Array<{
        slug: string;
        name: string;
        stateCode: string;
        stateName: string;
        district: string;
        attractionType: string;
        lat: number;
        lng: number;
        description: string;
        sourceName: string;
        sourceUrl: string;
        lastVerifiedDate: string;
        isUnescoOrFlagship?: boolean;
      }>;
    }>(`/api/tourism/attractions${suffix ? `?${suffix}` : ''}`);
  },

  getRailPolicy: () =>
    apiRequest<{
      policy: {
        policyKey: string;
        title: string;
        edition: string;
        version: string;
        effectiveDate: string;
        policyUrl: string;
        bookingPermittedUnderTies: boolean;
        allowedEnquiryFeatures: string[];
      };
      enquiry: {
        provider: string;
        configured: boolean;
        approvalPending: boolean;
        bookingPermitted: boolean;
        status: string;
      };
      booking: {
        provider: string;
        approved: boolean;
        configured: boolean;
        status: string;
        externalAuthorizedBookingUrl: string;
        message: string;
      };
    }>('/api/rail/policy'),

  railEnquiryTrains: (payload: { fromCode: string; toCode: string; date?: string }) =>
    apiRequest<{
      ok: boolean;
      status?: string;
      dataSourceStatus?: string;
      message?: string;
      error?: string;
      policy: string;
      bookingPermitted: boolean;
      externalAuthorizedBookingUrl: string;
    }>('/api/rail/enquiry/trains', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  railEnquiryPnr: (payload: { pnrNumber: string }) =>
    apiRequest<{
      ok: boolean;
      dataSourceStatus?: string;
      message?: string;
      error?: string;
      bookingPermitted: boolean;
    }>('/api/rail/enquiry/pnr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  attemptRailBooking: (payload?: { viaTies?: boolean; trainNumber?: string; fromCode?: string; toCode?: string }) =>
    apiRequest<{
      ok: boolean;
      errorCode?: string;
      dataSourceStatus?: string;
      message?: string;
      externalBookingUrl?: string;
    }>('/api/rail/booking/attempt', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  getFerryTerminals: () =>
    apiRequest<{
      dataSourceStatus: string;
      total: number;
      terminals: Array<{
        code: string;
        name: string;
        city: string;
        stateCode: string;
        stateName: string;
        lat: number;
        lng: number;
        portType: string;
        sourceUrl: string;
      }>;
    }>('/api/ferries/terminals'),

  getFerryRoutes: (params?: { state?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.state && params.state !== 'ALL') sp.set('state', params.state);
    if (params?.q) sp.set('q', params.q);
    const suffix = sp.toString();
    return apiRequest<{
      dataSourceStatus: string;
      liveBookingStatus: string;
      total: number;
      disclaimer: string;
      routes: Array<{
        routeSlug: string;
        regionName: string;
        stateCode: string;
        departureTerminalCode: string;
        arrivalTerminalCode: string;
        departurePortName: string;
        arrivalPortName: string;
        knownOperators: string[];
        passengerCategories: string[];
        approxCrossingMinutes: number | null;
        seasonalNotes: string;
        bookingConditions: string;
        liveBookingStatus: string;
        officialInfoUrl: string;
        sourceStatus: string;
      }>;
    }>(`/api/ferries/routes${suffix ? `?${suffix}` : ''}`);
  },

  searchFerries: (payload: { departurePort?: string; arrivalPort?: string; date?: string }) =>
    apiRequest<{
      providerCheck: {
        ok: boolean;
        dataSourceStatus?: string;
        message?: string;
        error?: string;
      };
      referenceRoutes: Array<{
        routeSlug: string;
        regionName: string;
        stateCode: string;
        departurePortName: string;
        arrivalPortName: string;
        corridorType: string;
        operatingNotes: string;
        officialInfoUrl: string;
        liveBookingStatus: string;
      }>;
      referenceDataStatus: string;
    }>('/api/ferries/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTransportProvidersStatus: () =>
    apiRequest<{
      providers: Array<{
        name: string;
        category: string;
        configured: boolean;
        supportsLiveBooking: boolean;
        dataSourceStatus?: string;
        description: string;
      }>;
      railPolicy: {
        policyName: string;
        version: string;
        effectiveDate: string;
        policyUrl: string;
        bookingPermitted: boolean;
      };
      externalAuthorizedPortals: {
        rail: string;
        incredibleIndia: string;
        icpbDirectory: string;
      };
    }>('/api/transport/providers/status'),

  compareTransport: (payload: {
    origin: string;
    destination: string;
    departureDate?: string;
    returnDate?: string;
    passengers?: number;
    originHint?: {
      name?: string;
      lat?: number;
      lng?: number;
      placeId?: string;
      formattedAddress?: string;
      stateName?: string;
      district?: string;
      countryCode?: string;
    };
    destinationHint?: {
      name?: string;
      lat?: number;
      lng?: number;
      placeId?: string;
      formattedAddress?: string;
      stateName?: string;
      district?: string;
      countryCode?: string;
    };
  }) =>
    apiRequest<{
      discovery: Record<string, unknown>;
      modes: {
        flights: {
          tab: string;
          status: string;
          providers: Array<{ providerCode: string; name: string; configured: boolean; status: string; dataSourceStatus?: string; message?: string }>;
          bookingWorkflow: string[];
        };
        trains: {
          tab: string;
          enquiryProvider: { providerCode: string; name: string; configured: boolean; status: string; dataSourceStatus?: string; message?: string };
          bookingApproved: boolean;
          bookingStatus: string;
          policy: { policyKey: string; title: string; version: string; effectiveDate: string; policyUrl: string; bookingPermittedUnderTies: boolean };
          externalAuthorizedBookingUrl: string;
        };
        buses: {
          tab: string;
          status: string;
          providers: Array<{ providerCode: string; name: string; configured: boolean; status: string; dataSourceStatus?: string; message?: string }>;
        };
        ferries: {
          tab: string;
          status: string;
          liveBookingStatus: string;
          provider: { providerCode: string; name: string; configured: boolean; status: string; dataSourceStatus?: string; message?: string };
          referenceRoutes: Array<{
            routeSlug: string;
            regionName: string;
            stateCode: string;
            departurePortName: string;
            arrivalPortName: string;
            knownOperators: string[];
            seasonalNotes: string;
            officialInfoUrl: string;
          }>;
        };
        carsAndTaxis: {
          tab: string;
          status: string;
          transferNote: string;
          providers: Array<{ providerCode: string; name: string; configured: boolean; status: string; dataSourceStatus?: string; message?: string }>;
        };
      };
      tourismContext: {
        originBoard: { regionName: string; boardName: string; officialWebsiteUrl: string } | null;
        destinationBoard: { regionName: string; boardName: string; officialWebsiteUrl: string } | null;
      };
      comparedAt: string;
    }>('/api/transport/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ---------- Phase 6: Global Destination Video Explorer & Maps ----------
  getVideoCategories: () =>
    apiRequest<{
      categories: Array<{
        slug: string;
        label: string;
        description: string;
        queryTemplate?: string;
        sortOrder?: number;
      }>;
      languages: Array<{ code: string; label: string }>;
    }>('/api/videos/categories'),

  getVideoSources: () =>
    apiRequest<{
      sources: Array<{
        sourceCode: string;
        name: string;
        configurationStatus: string;
        requiresApiKey: boolean;
        embedAllowed: boolean;
        usagePolicyUrl: string;
        enabled: boolean;
      }>;
    }>('/api/videos/sources'),

  searchDestinationVideos: (params: {
    destination: string;
    category?: string;
    language?: string;
    provider?: 'all' | 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive';
    topic?: string;
  }) => {
    const sp = new URLSearchParams({ destination: params.destination });
    if (params.category) sp.set('category', params.category);
    if (params.language) sp.set('language', params.language);
    if (params.provider) sp.set('provider', params.provider);
    if (params.topic) sp.set('topic', params.topic);
    return apiRequest<{
      destination: {
        id: string;
        name: string;
        formattedAddress: string;
        stateOrCountry: string;
        lat: number | null;
        lng: number | null;
        isInternational: boolean;
        officialTourismBoardUrl: string | null;
        officialTourismBoardName: string | null;
      };
      category: { slug: string; label: string };
      language: string;
      queryUsed: string;
      primaryStatus: string;
      cacheHit: boolean;
      videos: Array<{
        id: string;
        destinationId: string;
        destinationName: string;
        placeId: string | null;
        provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
        providerVideoId: string;
        title: string;
        description: string;
        thumbnailUrl: string;
        originalVideoUrl: string;
        embedUrl: string | null;
        mediaType: 'iframe' | 'html5_video' | 'external_link';
        channelName: string;
        channelUrl: string;
        category: string;
        language: string;
        duration: string;
        publishedAt: string | null;
        license: string;
        relevanceScore: number;
        verificationStatus: string;
        isOfficialVerified: boolean;
        lastVerifiedAt: string;
      }>;
      providers: Array<{
        provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
        name: string;
        status: string;
        cacheHit: boolean;
        resultCount: number;
        message: string;
      }>;
      timestamp: string;
    }>(`/api/videos/search?${sp.toString()}`);
  },

  getMapsProvidersStatus: () =>
    apiRequest<{
      server: string;
      browser: string;
      apis: Array<{ api: string; status: string; keyScope: 'server' | 'browser' }>;
      timestamp: string;
    }>('/api/maps/providers/status'),

  getNearbyAttractionsApi: (params: {
    lat: number;
    lng: number;
    type?: string;
    radius?: number;
    destinationSlug?: string;
  }) => {
    const sp = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.type) sp.set('type', params.type);
    if (params.radius) sp.set('radius', String(params.radius));
    if (params.destinationSlug) sp.set('destinationSlug', params.destinationSlug);
    return apiRequest<{
      status: string;
      cacheHit: boolean;
      message?: string;
      places: Array<{
        googlePlaceId: string;
        name: string;
        category: string;
        lat: number;
        lng: number;
        rating: number | null;
        userRatingCount: number | null;
        address: string;
        googleMapsUri: string;
      }>;
    }>(`/api/maps/nearby?${sp.toString()}`);
  },

  computeMapRouteApi: (payload: {
    origin: { address?: string; placeId?: string; latitude?: number; longitude?: number };
    destination: { address?: string; placeId?: string; latitude?: number; longitude?: number };
    intermediates?: Array<{ address?: string; placeId?: string; latitude?: number; longitude?: number }>;
    travelMode: 'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT';
    refreshTraffic?: boolean;
  }) =>
    apiRequest<{
      status: string;
      cacheHit?: boolean;
      message?: string;
      route?: {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          staticDuration?: string;
          description?: string;
          warnings?: string[];
          polyline?: { encodedPolyline?: string };
          travelAdvisory?: {
            speedReadingIntervals?: Array<{
              startPolylinePointIndex?: number;
              endPolylinePointIndex?: number;
              speed?: string;
            }>;
          };
        }>;
      };
    }>('/api/maps/routes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminMediaProviders: () =>
    apiRequest<{
      providers: Array<{
        providerCode: string;
        providerName: string;
        category: string;
        status: string;
        lastErrorCode: string | null;
        lastErrorMessage: string | null;
        cacheTtlHours: number;
        lastCheckedAt: string | null;
      }>;
      usageSummary: Array<{
        providerCode: string;
        totalCalls: number;
        cacheHits: number;
        errors: number;
      }>;
      recentLogs: Array<{
        id: string;
        providerCode: string;
        action: string;
        cacheHit: boolean;
        statusCode: number;
        latencyMs: number;
        destinationQuery: string;
        errorCode: string | null;
        createdAt: string;
      }>;
      mapsLiveCheck: {
        server: string;
        browser: string;
        apis: Array<{ api: string; status: string; keyScope: string }>;
      };
    }>('/api/admin/media-providers'),

  updateAdminMediaSettings: (providerCode: string, cacheTtlHours: number) =>
    apiRequest<{ provider: { providerCode: string; cacheTtlHours: number } }>(
      `/api/admin/media-providers/${encodeURIComponent(providerCode)}/settings`,
      {
        method: 'PATCH',
        body: JSON.stringify({ cacheTtlHours }),
      }
    ),

  testAdminVideoProvider: (provider: 'youtube' | 'wikimedia') =>
    apiRequest<{ status: string; message: string; sampleCount?: number }>(
      `/api/admin/media-providers/${provider}/test`,
      { method: 'POST' }
    ),

  // ---------- Phase 7: India Temples, Sacred Heritage & Global Countries ----------
  getIndiaStatesWithCounts: () =>
    apiRequest<{
      statesCount: number;
      unionTerritoriesCount: number;
      items: Array<{
        code: string;
        name: string;
        isUnionTerritory: boolean;
        region: string;
        capital: string;
        tourismPortalUrl: string;
        tourismBoardName: string;
        templeCount: number;
        sacredPlaceCount: number;
        totalCount: number;
      }>;
    }>('/api/india/states'),

  searchIndiaTemples: (params: {
    q?: string;
    state?: string;
    deity?: string;
    circuit?: string;
    famous?: 'all' | 'famous' | 'hidden';
  }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.state && params.state !== 'ALL') sp.set('state', params.state);
    if (params.deity && params.deity !== 'ALL') sp.set('deity', params.deity);
    if (params.circuit && params.circuit !== 'all') sp.set('circuit', params.circuit);
    if (params.famous && params.famous !== 'all') sp.set('famous', params.famous);
    sp.set('limit', '100');
    return apiRequest<{
      total: number;
      items: Array<{
        slug: string;
        name: string;
        heritageType: string;
        heritageLabel: string;
        stateCode: string;
        stateName: string;
        isUnionTerritory: boolean;
        district: string;
        city: string;
        lat: number;
        lng: number;
        deity: string;
        tradition: string;
        shortIntro: string;
        bestSeason: string;
        pilgrimageCircuitsJson: string[];
        officialWebsiteUrl: string | null;
        tourismSourceUrl: string;
        tourismSourceName: string;
        isFamous: boolean;
        isHiddenGem: boolean;
      }>;
    }>(`/api/india/temples?${sp.toString()}`);
  },

  listIndiaSacredPlaces: (params?: { q?: string; state?: string; type?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.state && params.state !== 'ALL') sp.set('state', params.state);
    if (params?.type && params.type !== 'ALL') sp.set('type', params.type);
    return apiRequest<{
      total: number;
      typeLabels: Record<string, string>;
      items: Array<{
        slug: string;
        name: string;
        heritageType: string;
        heritageLabel: string;
        stateCode: string;
        stateName: string;
        isUnionTerritory: boolean;
        district: string;
        city: string;
        lat: number;
        lng: number;
        tradition: string;
        shortIntro: string;
        bestSeason: string;
        officialWebsiteUrl: string | null;
        tourismSourceUrl: string;
        tourismSourceName: string;
        isFamous: boolean;
        isHiddenGem: boolean;
      }>;
    }>(`/api/india/sacred-places?${sp.toString()}`);
  },

  getTempleOrSacredDetail: (slug: string) =>
    apiRequest<{
      recordType: 'temple' | 'sacred_place';
      item: {
        slug: string;
        name: string;
        heritageType: string;
        heritageLabel: string;
        stateCode: string;
        stateName: string;
        isUnionTerritory: boolean;
        district: string;
        city: string;
        lat: number;
        lng: number;
        deity: string;
        tradition: string;
        shortIntro: string;
        history: string;
        architecture: string;
        festivalsJson: string[];
        pilgrimageCircuitsJson: string[];
        bestSeason: string;
        officialWebsiteUrl: string | null;
        tourismSourceUrl: string;
        tourismSourceName: string;
        nearbyAttractionsJson: string[];
        nearestAirport: string;
        nearestRailway: string;
        aliases: string[];
        isFamous: boolean;
        isHiddenGem: boolean;
      };
      stateInfo: {
        code: string;
        name: string;
        tourismPortalUrl: string;
        tourismBoardName: string;
      } | null;
      relatedInState: Array<{ slug: string; name: string; city: string; deity: string; stateName: string }>;
      videoCategories: Array<{ slug: string; label: string; description: string }>;
    }>(`/api/india/temples/${encodeURIComponent(slug)}`),

  getTempleVideos: (slug: string, category = 'temple-overview') =>
    apiRequest<{
      templeSlug: string;
      templeName: string;
      category: string;
      generatedQuery: string;
      youtubeSearchUrl: string;
      usedCityFallback: boolean;
      youtubeApiConfigured: boolean;
      categories: Array<{ slug: string; label: string; description: string }>;
      videos: Array<{
        id: string;
        provider: 'youtube' | 'vimeo' | 'wikimedia_commons' | 'internet_archive' | 'official_tourism';
        providerVideoId: string;
        title: string;
        description: string;
        thumbnailUrl: string;
        originalVideoUrl: string;
        embedUrl: string | null;
        mediaType: 'iframe' | 'html5_video' | 'external_link';
        channelName: string;
        channelUrl: string;
        category: string;
        duration: string;
        license: string;
        isOfficialVerified: boolean;
      }>;
    }>(`/api/videos/temple/${encodeURIComponent(slug)}?category=${encodeURIComponent(category)}`),

  listWorldCountries: (params?: { continent?: string; q?: string; popular?: boolean }) => {
    const sp = new URLSearchParams();
    if (params?.continent && params.continent !== 'ALL') sp.set('continent', params.continent);
    if (params?.q) sp.set('q', params.q);
    if (params?.popular) sp.set('popular', 'true');
    return apiRequest<{
      total: number;
      continents: Array<{ code: string; name: string; sortOrder: number; description: string }>;
      items: Array<{
        isoCode: string;
        name: string;
        continent: string;
        region: string;
        capital: string;
        languagesJson: string[];
        currencyCode: string;
        timezone: string;
        flagEmoji: string;
        isPopular: boolean;
        curatedAttractionCount: number;
      }>;
    }>(`/api/countries?${sp.toString()}`);
  },

  getWorldCountryDetail: (code: string) =>
    apiRequest<{
      country: {
        isoCode: string;
        name: string;
        continent: string;
        region: string;
        capital: string;
        languagesJson: string[];
        currencyCode: string;
        timezone: string;
        flagEmoji: string;
        isPopular: boolean;
      };
      attractions: Array<{
        slug: string;
        countryIsoCode: string;
        name: string;
        city: string;
        category: string;
        lat: number;
        lng: number;
        shortDescription: string;
        bestSeason: string;
        sourceName: string;
        sourceUrl: string;
        isUnesco: boolean;
      }>;
      hasCuratedAttractions: boolean;
      dynamicPlacesFallbackQuery: string;
      indiaSummary: Record<string, number> | null;
    }>(`/api/countries/${encodeURIComponent(code)}`),

  // ---------- Phase 8: Security Dashboard, RBAC, Privacy & Document Controls ----------
  getSecurityDashboard: () =>
    apiRequest<{
      checkedAt: string;
      database: {
        healthy: boolean;
        latencyMs: number;
        engine: string;
        tableCount: number;
        foreignKeyCount: number;
        indexCount: number;
        rlsEnabledTables: number;
        backupStatus: string;
        backupNote: string;
      };
      authAndSecurity24h: {
        failedAuthCount: number;
        permissionDeniedCount: number;
        rateLimitHits: number;
        webhookSignatureFailures: number;
        webhookReplaysIgnored: number;
        paymentAmountMismatches: number;
        uploadRejections: number;
      };
      totals: {
        users: number;
        bookings: number;
        openTickets: number;
        pendingPrivacyRequests: number;
      };
      payments: {
        byStatus: Array<{ status: string; count: number; verifiedCount: number }>;
        webhookEvents: Array<{ processingStatus: string; count: number }>;
      };
      secretPresence: Record<string, boolean>;
      recentSecurityEvents: Array<{
        id: string;
        eventType: string;
        severity: string;
        routePath: string;
        outcome: string;
        safeMetadata: Record<string, unknown>;
        createdAt: string;
      }>;
    }>('/api/admin/security-dashboard', { requireAuth: true }),

  updateAdminUserRole: (userId: string, role: 'USER' | 'ADMIN' | 'SUPPORT' | 'CONTENT_MANAGER') =>
    apiRequest<{ user: { id: string; name: string; email: string; role: string; canonicalRole: string } }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ role }),
      }
    ),

  exportAccountData: () =>
    apiRequest<Record<string, unknown>>('/api/account/export', {
      method: 'GET',
      requireAuth: true,
    }),

  requestAccountDeletion: (confirmation: 'DELETE MY ACCOUNT', reason?: string) =>
    apiRequest<{ ok: boolean; accountStatus: string; requestedAt: string; message: string }>(
      '/api/account/delete-request',
      {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({ confirmation, reason }),
      }
    ),

  revokeAllSessions: () =>
    apiRequest<{ ok: boolean; revokedAt: string }>('/api/auth/logout-all', {
      method: 'POST',
      requireAuth: true,
    }),

  getDocumentDownloadUrl: (docId: string) =>
    apiRequest<{ downloadUrl: string; expiresAt: string; storageAttached: boolean; note: string }>(
      `/api/documents/${encodeURIComponent(docId)}/download-url`,
      { requireAuth: true }
    ),

  // Phase 9: Safety, Passport, Journal, Invoices, AI Vision & Operations
  getSafetyResources: (query?: string) =>
    apiRequest<{
      sourceStatus: string;
      disclaimer: string;
      resources: Array<{
        countryCode: string;
        countryName: string;
        universal: string;
        police: string;
        ambulance: string;
        fire: string;
        touristHelpline: string;
        womenHelpline?: string;
        officialNote: string;
        sourceUrl: string;
      }>;
    }>(`/api/safety/resources${query ? `?query=${encodeURIComponent(query)}` : ''}`),

  getEmergencyContacts: () =>
    apiRequest<{
      contacts: Array<{
        id: string;
        name: string;
        relationship: string;
        phone: string;
        email: string;
        countryCode: string;
        isPrimary: boolean;
      }>;
    }>('/api/safety/emergency-contacts', { requireAuth: true }),

  addEmergencyContact: (body: {
    name: string;
    relationship: string;
    phone: string;
    email?: string;
    countryCode?: string;
    isPrimary?: boolean;
  }) =>
    apiRequest<{ contact: { id: string; name: string; relationship: string; phone: string; email: string; countryCode: string; isPrimary: boolean } }>(
      '/api/safety/emergency-contacts',
      { method: 'POST', requireAuth: true, body: JSON.stringify(body) }
    ),

  deleteEmergencyContact: (id: string) =>
    apiRequest<{ ok: boolean; id: string }>(`/api/safety/emergency-contacts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getLocationShares: () =>
    apiRequest<{
      sessions: Array<{
        id: string;
        shareLabel: string;
        status: string;
        consentGranted: boolean;
        expiresAt: string;
        revokedAt: string | null;
        createdAt: string;
      }>;
    }>('/api/safety/location-shares', { requireAuth: true }),

  createLocationShare: (body: {
    shareLabel: string;
    durationMinutes: number;
    consentGranted: true;
    lastLat?: number;
    lastLng?: number;
  }) =>
    apiRequest<{
      session: { id: string; shareLabel: string; status: string; expiresAt: string; consentGranted: boolean };
      note: string;
    }>('/api/safety/location-shares', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(body),
    }),

  revokeLocationShare: (id: string) =>
    apiRequest<{ session: { id: string; status: string; revokedAt: string | null } }>(
      `/api/safety/location-shares/${encodeURIComponent(id)}/revoke`,
      { method: 'POST', requireAuth: true }
    ),

  getPassportSummary: () =>
    apiRequest<{
      stats: {
        totalTrips: number;
        completedTrips: number;
        confirmedBookings: number;
        destinationsVisited: number;
        countriesCount: number;
        journalEntries: number;
      };
      stamps: Array<{ destinationName: string; source: string }>;
      sourceNote: string;
    }>('/api/passport/summary', { requireAuth: true }),

  getJournalEntries: () =>
    apiRequest<{
      entries: Array<{
        id: string;
        title: string;
        destinationName: string;
        countryCode: string;
        visitDate: string;
        story: string;
        highlights: string[];
        rating: number | null;
        visibility: 'PRIVATE' | 'PUBLIC';
        createdAt: string;
      }>;
    }>('/api/journal', { requireAuth: true }),

  createJournalEntry: (body: {
    title: string;
    destinationName: string;
    countryCode?: string;
    visitDate?: string;
    story?: string;
    rating?: number;
    visibility: 'PRIVATE' | 'PUBLIC';
  }) =>
    apiRequest<{ entry: { id: string; title: string; destinationName: string; visibility: 'PRIVATE' | 'PUBLIC' } }>(
      '/api/journal',
      { method: 'POST', requireAuth: true, body: JSON.stringify(body) }
    ),

  deleteJournalEntry: (id: string) =>
    apiRequest<{ ok: boolean; id: string }>(`/api/journal/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  identifyLandmark: (body: {
    mimeType: string;
    base64Data: string;
    userConsentToProcess: true;
    optionalHint?: string;
  }) =>
    apiRequest<{
      analysis: {
        likelyLandmark: string;
        location: string;
        confidence: string;
        historySummary: string;
        nearbySuggestions: string[];
        uncertaintyNote: string;
      };
      imageStored: boolean;
      disclaimer: string;
    }>('/api/ai/identify-landmark', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(body),
    }),

  getAdminOperations: () =>
    apiRequest<{
      aiUsage24h: Array<{ status: string; feature: string; count: number; avgLatencyMs: number }>;
      recentAiLogs: Array<{
        id: string;
        provider: string;
        model: string;
        feature: string;
        status: string;
        toolsInvokedCount: number;
        redactionCount: number;
        latencyMs: number;
        safeErrorCode: string;
        createdAt: string;
      }>;
      recentJobs: Array<{
        id: string;
        jobName: string;
        status: string;
        itemsProcessed: number;
        safeSummary: string;
        createdAt: string;
      }>;
      settings: Array<{ key: string; description: string; updatedAt: string; valueJson: Record<string, unknown> }>;
      openContentReports: number;
    }>('/api/admin/operations', { requireAuth: true }),

  getNotificationPreferences: () =>
    apiRequest<{
      preferences: {
        bookingUpdates: boolean;
        paymentUpdates: boolean;
        travelReminders: boolean;
        safetyAlerts: boolean;
        documentExpiry: boolean;
        groupInvitations: boolean;
        priceAlerts: boolean;
        emailEnabled: boolean;
        pushEnabled: boolean;
      };
      deliveryStatus: {
        inApp: string;
        email: string;
        push: string;
      };
    }>('/api/notifications/preferences', { requireAuth: true }),

  updateNotificationPreferences: (body: {
    bookingUpdates?: boolean;
    paymentUpdates?: boolean;
    travelReminders?: boolean;
    safetyAlerts?: boolean;
    documentExpiry?: boolean;
    groupInvitations?: boolean;
    priceAlerts?: boolean;
    emailEnabled?: boolean;
    pushEnabled?: boolean;
  }) =>
    apiRequest<{
      preferences: {
        bookingUpdates: boolean;
        paymentUpdates: boolean;
        travelReminders: boolean;
        safetyAlerts: boolean;
        documentExpiry: boolean;
        groupInvitations: boolean;
        priceAlerts: boolean;
        emailEnabled: boolean;
        pushEnabled: boolean;
      };
    }>('/api/notifications/preferences', {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify(body),
    }),

  // Weather & Geocoding (Google Maps Platform Weather API primary, transparent Open-Meteo fallback)
  getWeatherStatus: () =>
    apiRequest<{
      googleWeatherConfigured: boolean;
      googleGeocodingConfigured: boolean;
      activePrimaryProvider: 'google-weather' | 'open-meteo';
      note: string;
    }>('/api/weather/status'),

  searchWeatherLocations: (query: string, count = 8, provider?: 'auto' | 'google' | 'open-meteo') => {
    const qs = new URLSearchParams({ q: query, count: String(count) });
    if (provider) qs.set('provider', provider);
    return apiRequest<{
      provider: 'google-weather' | 'open-meteo';
      billingRequired: boolean;
      apiKeyRequired: boolean;
      results: WeatherLocationDTO[];
    }>(`/api/weather/search?${qs.toString()}`);
  },

  getWeatherByCoords: (params: {
    lat: number;
    lng: number;
    name?: string;
    country?: string;
    admin1?: string;
    refresh?: boolean;
  }) => {
    const qs = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.name) qs.set('name', params.name);
    if (params.country) qs.set('country', params.country);
    if (params.admin1) qs.set('admin1', params.admin1);
    if (params.refresh) qs.set('refresh', '1');
    return apiRequest<WeatherForecastDTO>(`/api/weather/forecast?${qs.toString()}`);
  },

  getWeatherByPlace: (query: string, refresh = false, provider?: 'auto' | 'google' | 'open-meteo') => {
    const qs = new URLSearchParams({ q: query });
    if (refresh) qs.set('refresh', '1');
    if (provider) qs.set('provider', provider);
    return apiRequest<WeatherForecastDTO>(`/api/weather/by-place?${qs.toString()}`);
  },

  // Phase 11: Model Context Protocol (MCP) Ecosystem
  getMcpCapabilities: () =>
    apiRequest<{
      protocol: string;
      sdkPackage: string;
      domains: Array<{
        serverKey: string;
        name: string;
        category: string;
        transportType: string;
        authStatus: string;
        status: string;
        toolsCount: number;
        resourcesCount: number;
        promptsCount: number;
        tools: Array<{
          toolName: string;
          description: string;
          requiresAuth: boolean;
          requiresConfirmation: boolean;
        }>;
      }>;
      credentials: { youtubeConfigured: boolean; vimeoConfigured: boolean };
    }>('/api/mcp/capabilities'),

  askMcpAssistant: (message: string) =>
    apiRequest<{
      reply: string;
      model: string;
      degraded: boolean;
      ragSources: Array<{ title: string; sourceName: string; city: string; country: string }>;
      mcpToolsUsed: Array<{
        serverKey: string;
        toolName: string;
        status: string;
        cacheHit: boolean;
        durationMs: number;
      }>;
    }>('/api/mcp/assistant', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  getAdminMcpServers: () =>
    apiRequest<{
      servers: Array<{
        id: string;
        serverKey: string;
        name: string;
        description: string;
        category: string;
        transportType: string;
        endpointUrl: string | null;
        stdioCommandKey: string | null;
        authEnvVar: string | null;
        authStatus: 'NO_KEY_REQUIRED' | 'CONFIGURED' | 'MISSING_CREDENTIALS';
        enabled: boolean;
        isBuiltIn: boolean;
        isApproved: boolean;
        connectedInMemory: boolean;
        lastStatus: string;
        lastConnectedAt: string | null;
        lastFailedAt: string | null;
        lastError: string | null;
        timeoutMs: number;
        toolsCount: number;
        resourcesCount: number;
        promptsCount: number;
        usage: { totalCalls: number; errors: number; cacheHits: number };
        tools: Array<{
          toolName: string;
          description: string;
          requiresAuth: boolean;
          requiresConfirmation: boolean;
        }>;
        resources: Array<{
          uri: string;
          name: string;
          kind: string;
          description: string;
        }>;
      }>;
      allowlist: {
        allowedStdioKeys: Array<{ key: string; label: string; description: string }>;
        approvedHosts: string[];
        allowedAuthEnvVars: string[];
      };
      summary: {
        totalServers: number;
        connectedServers: number;
        awaitingCredentials: number;
        disabledServers: number;
        totalTools: number;
        totalResources: number;
        totalPrompts: number;
        totalCalls: number;
        totalErrors: number;
      };
    }>('/api/admin/mcp/servers', { requireAuth: true }),

  addAdminMcpServer: (payload: {
    serverKey: string;
    name: string;
    description: string;
    category: string;
    transportType: 'stdio' | 'streamable_http';
    endpointUrl?: string;
    stdioCommandKey?: string;
    authEnvVar?: string;
  }) =>
    apiRequest<{ server: { id: string; serverKey: string; name: string } }>('/api/admin/mcp/servers', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  connectAdminMcpServer: (serverKey: string) =>
    apiRequest<{ ok: boolean; status: string; toolsCount: number; resourcesCount: number; promptsCount: number }>(
      `/api/admin/mcp/servers/${encodeURIComponent(serverKey)}/connect`,
      { method: 'POST', requireAuth: true }
    ),

  disconnectAdminMcpServer: (serverKey: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/mcp/servers/${encodeURIComponent(serverKey)}/disconnect`, {
      method: 'POST',
      requireAuth: true,
    }),

  toggleAdminMcpServer: (serverKey: string, enabled: boolean) =>
    apiRequest<{ ok: boolean; enabled: boolean }>(
      `/api/admin/mcp/servers/${encodeURIComponent(serverKey)}/toggle`,
      { method: 'PATCH', requireAuth: true, body: JSON.stringify({ enabled }) }
    ),

  testAdminMcpServer: (serverKey: string) =>
    apiRequest<{ ok: boolean; status: string; toolsCount: number; resourcesCount: number; promptsCount: number }>(
      `/api/admin/mcp/servers/${encodeURIComponent(serverKey)}/test`,
      { method: 'POST', requireAuth: true }
    ),

  deleteAdminMcpServer: (serverKey: string) =>
    apiRequest<{ ok: boolean; deleted: boolean }>(`/api/admin/mcp/servers/${encodeURIComponent(serverKey)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  executeAdminMcpToolTest: (
    serverKey: string,
    toolName: string,
    args: Record<string, unknown>,
    confirmed?: boolean
  ) =>
    apiRequest<{ ok: boolean; data: unknown; isError: boolean; durationMs: number; errorMessage?: string }>(
      `/api/admin/mcp/servers/${encodeURIComponent(serverKey)}/execute-test`,
      { method: 'POST', requireAuth: true, body: JSON.stringify({ toolName, args, confirmed }) }
    ),

  getAdminMcpLogs: (limit = 40) =>
    apiRequest<{
      usage: Array<{
        id: string;
        serverKey: string;
        toolName: string;
        actionType: string;
        status: string;
        durationMs: number;
        cacheHit: boolean;
        errorCode: string | null;
        sanitizedSummary: string;
        createdAt: string;
      }>;
      audit: Array<{
        id: string;
        actorEmail: string;
        serverKey: string;
        action: string;
        outcome: string;
        details: string;
        createdAt: string;
      }>;
    }>(`/api/admin/mcp/logs?limit=${limit}`, { requireAuth: true }),

  // Phase 1 RAG Knowledge Base & Readiness Health
  getPhase1Health: () =>
    apiRequest<{
      status: string;
      phase: string;
      rag: { chunksIndexed: number; retriever: string };
      mcp: { serversRegistered: number; serversConnected: number; toolsDiscovered: number };
      providersConfigured: Record<string, boolean>;
    }>('/api/health/phase1'),

  getAdminRagDocuments: (params: { q?: string; country?: string; entityType?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.country) qs.set('country', params.country);
    if (params.entityType) qs.set('entityType', params.entityType);
    if (params.limit) qs.set('limit', String(params.limit));
    return apiRequest<{
      items: Array<{
        id: string;
        chunkKey: string;
        entityType: string;
        entityKey: string;
        title: string;
        content: string;
        city: string;
        region: string;
        country: string;
        sourceName: string;
        sourceUrl: string;
        hasEmbedding: boolean;
        updatedAt: string;
      }>;
      stats: {
        totalChunks: number;
        embeddedChunks: number;
        customDocs: number;
        countriesCount: number;
        retrieverMode: string;
        vectorExtensionNote: string;
      };
      countries: Array<{ country: string; count: number }>;
    }>(`/api/admin/rag/documents?${qs.toString()}`, { requireAuth: true });
  },

  ingestAdminRagDocument: (payload: {
    title: string;
    content: string;
    country?: string;
    city?: string;
    entityType: string;
    sourceName: string;
    sourceUrl?: string;
  }) =>
    apiRequest<{ ok: boolean; duplicate?: boolean; chunksCreated: number; embeddedCount: number }>(
      '/api/admin/rag/documents',
      { method: 'POST', requireAuth: true, body: JSON.stringify(payload) }
    ),

  updateAdminRagDocument: (
    id: string,
    payload: { title?: string; content?: string; country?: string; city?: string; sourceName?: string }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/admin/rag/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  deleteAdminRagDocument: (id: string) =>
    apiRequest<{ ok: boolean; deleted: boolean }>(`/api/admin/rag/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  reseedAdminRagCatalog: () =>
    apiRequest<{ ok: boolean; indexed: number; skipped: number }>('/api/admin/rag/reseed', {
      method: 'POST',
      requireAuth: true,
    }),

  // Phase 2 AI Intelligence Layer
  listAiConversations: () =>
    apiRequest<{ conversations: Array<{ id: string; title: string; updatedAt: string }> }>('/api/ai/conversations', { requireAuth: true }),

  createAiConversation: (title?: string) =>
    apiRequest<{ conversation: { id: string; title: string } }>('/api/ai/conversations', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ title }),
    }),

  getAiConversation: (id: string) =>
    apiRequest<{
      session: { id: string; title: string };
      messages: Array<{ id: string; role: string; content: string; toolsUsed: unknown[] }>;
    }>(`/api/ai/conversations/${encodeURIComponent(id)}`, { requireAuth: true }),

  sendAiConversationMessage: (id: string, content: string) =>
    apiRequest<{
      userMessage: { id: string; content: string };
      assistantMessage: { id: string; content: string };
      model: string;
      degraded: boolean;
      ragSources: Array<{ title: string; sourceName: string }>;
      mcpToolsUsed: Array<{ serverKey: string; toolName: string; status: string; durationMs: number }>;
    }>(`/api/ai/conversations/${encodeURIComponent(id)}/messages`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ content }),
    }),

  deleteAiConversation: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getAiPreferences: () =>
    apiRequest<{ preferences: Record<string, unknown> }>('/api/ai/preferences', { requireAuth: true }),

  saveAiPreferences: (preferences: Record<string, unknown>) =>
    apiRequest<{ ok: boolean; preferences: Record<string, unknown> }>('/api/ai/preferences', {
      method: 'PUT',
      requireAuth: true,
      body: JSON.stringify({ preferences }),
    }),

  estimateBudget: (payload: {
    destination: string;
    days: number;
    adults: number;
    children?: number;
    style: string;
    currency: string;
    targetBudget?: number | null;
  }) =>
    apiRequest<{
      destination: string;
      days: number;
      adults: number;
      children: number;
      style: string;
      currency: string;
      fxSource: string;
      totalEstimated: number;
      perDayEstimated: number;
      perPersonEstimated: number;
      breakdown: Record<string, number>;
      warnings: string[];
      lowerCostAlternatives: string[];
      disclaimer: string;
    }>('/api/ai/budget/estimate', { method: 'POST', body: JSON.stringify(payload) }),

  saveBudgetScenario: (payload: {
    name: string;
    destination: string;
    days: number;
    travelers: number;
    currency: string;
    style: string;
    totalEstimated: number;
    breakdownJson: Record<string, number>;
    sourceLabel: string;
  }) =>
    apiRequest<{ scenario: { id: string } }>('/api/ai/budget/scenarios', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  optimizeItinerary: (payload: {
    stops: Array<{ id: string; name: string; lat: number; lng: number; durationMins?: number; category?: string }>;
    pace: 'relaxed' | 'moderate' | 'packed';
    wetWeather?: boolean;
    accessibilityRequired?: boolean;
  }) =>
    apiRequest<{
      originalDistanceKm: number;
      optimizedDistanceKm: number;
      distanceSavedKm: number;
      estimatedTransitMins: number;
      optimizedOrder: Array<{ id: string; name: string; category?: string; durationMins?: number }>;
      recommendations: string[];
      disclaimer: string;
    }>('/api/ai/itinerary/optimize', { method: 'POST', body: JSON.stringify(payload) }),

  listItineraryVersions: () =>
    apiRequest<{ versions: Array<{ id: string; label: string; destination: string; versionNumber: number }> }>(
      '/api/ai/itinerary/versions',
      { requireAuth: true }
    ),

  saveItineraryVersion: (payload: {
    label: string;
    destination: string;
    daysCount: number;
    estimatedCostInr: number;
    optimizationSummary: string;
    scheduleJson: Array<Record<string, unknown>>;
  }) =>
    apiRequest<{ version: { id: string } }>('/api/ai/itinerary/versions', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  getPriceIntelligence: (mode: string, destination: string) =>
    apiRequest<{
      observationCount: number;
      verifiedLiveCount: number;
      predictionAvailable: boolean;
      honestNotice: string;
    }>(`/api/ai/price-intelligence?mode=${encodeURIComponent(mode)}&destination=${encodeURIComponent(destination)}`),

  listPriceAlerts: () =>
    apiRequest<{ alerts: Array<{ id: string; mode: string; destination: string; targetAmount: string; currency: string; lastNote: string }> }>(
      '/api/ai/price-alerts',
      { requireAuth: true }
    ),

  createPriceAlert: (payload: { mode: string; destination: string; targetAmount: number; currency: string }) =>
    apiRequest<{ alert: { id: string } }>('/api/ai/price-alerts', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  deletePriceAlert: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/ai/price-alerts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getAdminAiOverview: () =>
    apiRequest<{
      gemini: {
        configured: boolean;
        configuredModel: string;
        totalRequests: number;
        okRequests: number;
        degradedRequests: number;
        blockedRequests: number;
        avgLatencyMs: number;
      };
      conversationsCount: number;
      itineraryVersionsCount: number;
      priceAlertsCount: number;
      rag: { totalChunks: number; embeddedChunks: number };
      mcp: { totalServers: number; connectedServers: number; totalCalls: number; errorCalls: number };
    }>('/api/admin/ai/overview', { requireAuth: true }),

  // ---------- Phase 3: Maps, India 28+8, Multi-Stop Routing, Weather Overlay, Offline Packs & Admin ----------
  getIndiaRegionsSummary: () =>
    apiRequest<{
      totalRegions: number;
      statesCount: number;
      unionTerritoriesCount: number;
      totalCatalogDestinations: number;
      regions: Array<{
        code: string;
        name: string;
        type: 'state' | 'union_territory';
        capital: string;
        zone: string;
        officialTourismUrl: string;
        destinationCount: number;
        templeCount: number;
      }>;
    }>('/api/maps/india-regions'),

  computeMultiStopRoute: (payload: {
    stops: Array<{ id: string; name: string; lat: number; lng: number; category?: string }>;
    mode: 'driving' | 'walking' | 'cycling';
    optimizeOrder?: boolean;
    roundTrip?: boolean;
  }) =>
    apiRequest<{
      ok: boolean;
      mode: string;
      orderedStops: Array<{ id: string; name: string; lat: number; lng: number; category?: string }>;
      distanceSavedKm: number;
      optimizationNotes: string[];
      isRoadRouted: boolean;
      providerCode: string;
      providerName: string;
      isPublicDemo?: boolean;
      cacheHit: boolean;
      liveTrafficAvailable: boolean;
      warning?: string;
      disclaimer?: string;
      routes: Array<{
        distanceMeters: number;
        durationSeconds: number;
        geometry: { type: 'LineString'; coordinates: Array<[number, number]> };
        isRoadRouted: boolean;
        disclaimer: string;
      }>;
    }>('/api/maps/multi-stop-route', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMapWeatherOverlay: (lat: number, lng: number, name?: string) => {
    const sp = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    if (name) sp.set('name', name);
    return apiRequest<{
      locationName: string;
      latitude: number;
      longitude: number;
      temperatureC: number;
      feelsLikeC: number;
      humidityPct: number;
      windSpeedKmh: number;
      precipitationProbabilityPct: number;
      conditionLabel: string;
      outdoorAdvisory: string;
      dataKind: string;
      provider: string;
      fetchedAt: string;
      disclaimer: string;
    }>(`/api/maps/weather-overlay?${sp.toString()}`);
  },

  listOfflineMapPacks: () =>
    apiRequest<{
      packs: Array<{
        id: string;
        packKey: string;
        title: string;
        packType: string;
        regionCode: string;
        centerLat: string;
        centerLng: string;
        sizeBytes: number;
        itemCount: number;
        includesBaseTiles: boolean;
        downloadedAt: string;
      }>;
    }>('/api/maps/offline-packs', { requireAuth: true }),

  saveOfflineMapPackMeta: (payload: {
    packKey: string;
    title: string;
    packType: 'destination' | 'route' | 'itinerary' | 'region';
    regionCode?: string;
    centerLat: number;
    centerLng: number;
    zoomLevel: number;
    itemCount: number;
    sizeBytes: number;
    includesBaseTiles?: boolean;
    sourceAttribution?: string;
  }) =>
    apiRequest<{ pack: { id: string } }>('/api/maps/offline-packs', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  deleteOfflineMapPackMeta: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/maps/offline-packs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  getAdminGeospatialOverview: () =>
    apiRequest<{
      config: {
        budgetMode: string;
        tiles: { providerName: string; providerCode: string };
        geocoding: { providerName: string; providerCode: string };
        routing: { providerName: string; providerCode: string; isPublicDemo: boolean };
        terrain: { providerName: string; available: boolean };
        satellite: { available?: boolean; providerName?: string; note?: string };
        assistant: { geminiConfigured: boolean; vectorExtensionAvailable: boolean };
      };
      datasets: {
        countries: number;
        indiaStatesAndUts: number;
        indiaCatalogDestinations: number;
        coreDestinations: number;
        countryAttractions: number;
        temples: number;
        ragChunksIndexed: number;
        cachedRoutes: number;
        providerCacheEntries: number;
        userSavedMapPlaces: number;
      };
      offline: {
        registeredPacks: number;
        totalBytesReported: number;
        baseMapTilesOfflinePolicy: string;
      };
      telemetry: {
        totalRequests: number;
        cacheHits: number;
        cacheHitRatePct: number;
        errorRequests: number;
        avgLatencyMs: number;
        providerBreakdown: Array<{ providerCode: string; requests: number; cacheHits: number }>;
      };
      secretsExposed: boolean;
      checkedAt: string;
    }>('/api/admin/maps/overview', { requireAuth: true }),

  testAdminGeocode: (query: string) =>
    apiRequest<{
      ok: boolean;
      provider: string;
      query: string;
      cacheHit: boolean;
      resultCount: number;
      latencyMs: number;
      sample: { name: string; lat: number; lng: number } | null;
    }>('/api/admin/maps/test-geocode', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ query }),
    }),

  testAdminRoute: (mode: 'driving' | 'walking' | 'cycling') =>
    apiRequest<{
      ok: boolean;
      provider: string;
      isPublicDemo: boolean;
      cacheHit: boolean;
      latencyMs: number;
      distanceMeters: number | null;
      durationSeconds: number | null;
      warning: string | null;
    }>('/api/admin/maps/test-route', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ mode }),
    }),

  // ---------- Phase 4: Smart Travel Companion ----------
  getCompanionLanguages: () =>
    apiRequest<{
      languages: Array<{ code: string; label: string; nativeLabel: string; bcp47: string }>;
      voiceNote: string;
    }>('/api/companion/languages'),

  getOfflinePhrasebook: () =>
    apiRequest<{
      phrases: Array<{ id: string; category: string; en: string; translations: Record<string, string> }>;
      languages: Array<{ code: string; label: string; nativeLabel: string; bcp47: string }>;
      offlineReady: boolean;
    }>('/api/companion/phrasebook'),

  getCompanionSummary: () =>
    apiRequest<CompanionSummaryDTO>('/api/companion/summary', { requireAuth: true }),

  connectCompanionStream: async (params: {
    signal: AbortSignal;
    onSnapshot: (snapshot: CompanionSummaryDTO) => void;
    onHeartbeat: (serverTime: string) => void;
    onStatusChange: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
  }): Promise<void> => {
    const token = await getIdTokenOptional();
    if (!token) {
      params.onStatusChange('disconnected');
      return;
    }
    params.onStatusChange('reconnecting');
    const res = await fetch('/api/companion/stream', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      },
      signal: params.signal,
    });
    if (!res.ok || !res.body) {
      params.onStatusChange('reconnecting');
      throw new Error(`Stream failed (${res.status})`);
    }
    params.onStatusChange('connected');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (!params.signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        let eventName = 'message';
        let dataLine = '';
        for (const rawLine of block.split('\n')) {
          const line = rawLine.trim();
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        try {
          const payload = JSON.parse(dataLine) as Record<string, unknown>;
          if (eventName === 'companion:snapshot') {
            params.onSnapshot(payload as unknown as CompanionSummaryDTO);
          } else if (eventName === 'companion:heartbeat' && typeof payload['serverTime'] === 'string') {
            params.onHeartbeat(payload['serverTime']);
          }
        } catch {
          // ignore malformed chunk
        }
      }
    }
  },

  translateCompanionText: (payload: {
    text: string;
    sourceLang?: string;
    targetLang: string;
    modality?: 'text' | 'voice' | 'camera';
    saveHistory?: boolean;
  }) =>
    apiRequest<{
      translatedText: string;
      detectedLanguage: string;
      pronunciation: string;
      provider: string;
      note: string;
    }>('/api/companion/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listCompanionTranslations: () =>
    apiRequest<{
      translations: Array<{
        id: string;
        sourceText: string;
        translatedText: string;
        sourceLang: string;
        targetLang: string;
        createdAt: string;
      }>;
    }>('/api/companion/translations', { requireAuth: true }),

  analyzeCompanionCamera: (payload: {
    mode: 'landmark' | 'sign' | 'menu' | 'object';
    mimeType: string;
    base64Data: string;
    targetLang: string;
    optionalHint?: string;
    userConsentToProcess: true;
  }) =>
    apiRequest<{
      ok: boolean;
      mode: string;
      model: string;
      result: {
        title?: string;
        detectedLanguage?: string;
        originalText?: string;
        translatedText?: string;
        summary?: string;
        confidence?: string;
        highlights?: string[];
        safetyDisclaimer?: string;
      };
    }>('/api/companion/camera-analyze', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  listCompanionReminders: () =>
    apiRequest<{
      reminders: Array<{
        id: string;
        title: string;
        category: string;
        dueAt: string;
        timezone: string;
        notes: string;
        status: 'pending' | 'snoozed' | 'completed';
      }>;
      serverTime?: string;
    }>('/api/companion/reminders', { requireAuth: true }),

  createCompanionReminder: (payload: {
    title: string;
    category: string;
    dueAt: string;
    timezone: string;
    notes?: string;
  }) =>
    apiRequest<{ reminder: { id: string } }>('/api/companion/reminders', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  updateCompanionReminder: (id: string, payload: { status?: 'pending' | 'snoozed' | 'completed'; dueAt?: string }) =>
    apiRequest<{ reminder: { id: string; status: string } }>(`/api/companion/reminders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  deleteCompanionReminder: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/companion/reminders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  generateCompanionChecklist: (payload: {
    title: string;
    destination: string;
    tripStyle: string;
    isInternational: boolean;
    wetWeather: boolean;
    coldWeather: boolean;
    save: boolean;
  }) =>
    apiRequest<{
      checklist: { id: string } | null;
      items: Array<{ id: string; label: string; category: string; checked: boolean }>;
    }>('/api/companion/checklists/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listCompanionChecklists: () =>
    apiRequest<{
      checklists: Array<{
        id: string;
        title: string;
        destination: string;
        tripStyle: string;
        isInternational: boolean;
        itemsJson: Array<{ id: string; label: string; category: string; checked: boolean }>;
      }>;
    }>('/api/companion/checklists', { requireAuth: true }),

  updateCompanionChecklist: (
    id: string,
    itemsJson: Array<{ id: string; label: string; category: string; checked: boolean }>
  ) =>
    apiRequest<{ checklist: { id: string } }>(`/api/companion/checklists/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify({ itemsJson }),
    }),

  getAdminCompanionOverview: () =>
    apiRequest<{
      geminiConfigured: boolean;
      counts: {
        travelDocuments: number;
        voiceSessions: number;
        savedTranslations: number;
        travelReminders: number;
        travelChecklists: number;
        emergencyContacts: number;
        journalEntries: number;
      };
      aiVisionAndTranslation: { total: number; errors: number; avgLatencyMs: number };
      privacyPolicy: string;
      checkedAt: string;
    }>('/api/admin/companion/overview', { requireAuth: true }),

  // ---------- Phase 5: Social Travel Ecosystem ----------
  getSocialFeed: (params?: { q?: string; destination?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.destination) sp.set('destination', params.destination);
    const suffix = sp.toString();
    return apiRequest<{ posts: SocialFeedPostDTO[]; sourceNote: string }>(
      `/api/social/feed${suffix ? `?${suffix}` : ''}`
    );
  },

  getSocialCommunities: (params?: { category?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.q) sp.set('q', params.q);
    const suffix = sp.toString();
    return apiRequest<{ communities: SocialCommunityDTO[] }>(
      `/api/social/communities${suffix ? `?${suffix}` : ''}`
    );
  },

  createSocialCommunity: (payload: {
    name: string;
    category: string;
    description: string;
    rules?: string;
    isPrivate?: boolean;
  }) =>
    apiRequest<{ community: SocialCommunityDTO }>('/api/social/communities', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  joinSocialCommunity: (id: string) =>
    apiRequest<{ joined: boolean }>(`/api/social/communities/${encodeURIComponent(id)}/join`, {
      method: 'POST',
      requireAuth: true,
    }),

  leaveSocialCommunity: (id: string) =>
    apiRequest<{ joined: boolean }>(`/api/social/communities/${encodeURIComponent(id)}/leave`, {
      method: 'POST',
      requireAuth: true,
    }),

  getSocialTravellers: (params?: { q?: string; style?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.style && params.style !== 'All') sp.set('style', params.style);
    const suffix = sp.toString();
    return apiRequest<{ travellers: SocialTravellerDTO[]; privacyNotice: string }>(
      `/api/social/travellers${suffix ? `?${suffix}` : ''}`
    );
  },

  getMySocialProfile: () =>
    apiRequest<{ profile: SocialProfileDTO | null }>('/api/social/profile/me', { requireAuth: true }),

  updateMySocialProfile: (payload: Partial<SocialProfileDTO> & { displayName: string; visibility: 'PUBLIC' | 'PRIVATE' }) =>
    apiRequest<{ profile: SocialProfileDTO }>('/api/social/profile/me', {
      method: 'PUT',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  toggleSocialFollow: (targetUserId: string) =>
    apiRequest<{ following: boolean }>(`/api/social/follow/${encodeURIComponent(targetUserId)}`, {
      method: 'POST',
      requireAuth: true,
    }),

  socialConnectionAction: (targetUserId: string, action: 'request' | 'accept' | 'decline' | 'block') =>
    apiRequest<{ status: string }>('/api/social/connections', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ targetUserId, action }),
    }),

  getSocialConnections: () =>
    apiRequest<{
      connections: Array<{
        id: string;
        direction: 'OUTGOING' | 'INCOMING';
        status: string;
        peer: { userId: string; username: string; displayName: string; homeCity: string; homeCountry: string };
        updatedAt: string;
      }>;
    }>('/api/social/connections', { requireAuth: true }),

  createSocialPost: (payload: {
    destinationName: string;
    title: string;
    body: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    fromJournalId?: string;
  }) =>
    apiRequest<{ post: { id: string } }>('/api/social/posts', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  deleteSocialPost: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/social/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireAuth: true,
    }),

  reactSocialPost: (id: string, kind: 'LIKE' | 'SAVE') =>
    apiRequest<{ active: boolean; kind: string }>(`/api/social/posts/${encodeURIComponent(id)}/react`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ kind }),
    }),

  getSocialComments: (postId: string) =>
    apiRequest<{
      comments: Array<{
        id: string;
        postId: string;
        body: string;
        createdAt: string;
        author: { displayName: string; username: string };
      }>;
    }>(`/api/social/posts/${encodeURIComponent(postId)}/comments`),

  addSocialComment: (postId: string, body: string) =>
    apiRequest<{ comment: { id: string } }>(`/api/social/posts/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ body }),
    }),

  submitSocialReport: (payload: { targetType: 'POST' | 'JOURNAL' | 'REVIEW' | 'USER'; targetId: string; reason: string }) =>
    apiRequest<{ report: { id: string } }>('/api/social/reports', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  getSocialGroups: () =>
    apiRequest<{ groups: SocialGroupSummaryDTO[] }>('/api/social/groups', { requireAuth: true }),

  createSocialGroup: (payload: {
    title: string;
    destinationName: string;
    origin?: string;
    departureDate: string;
    returnDate: string;
    days: number;
    totalBudgetInr: number;
    currency?: string;
  }) =>
    apiRequest<{ group: { id: string; title: string } }>('/api/social/groups', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  getSocialGroupWorkspace: (tripId: string) =>
    apiRequest<SocialGroupWorkspaceDTO>(`/api/social/groups/${encodeURIComponent(tripId)}`, { requireAuth: true }),

  createSocialGroupInvite: (tripId: string, email: string, role: 'Organizer' | 'Editor' | 'Member' | 'Viewer') =>
    apiRequest<{ invite: { id: string; email: string; role: string; expiresAt: string }; inviteToken: string; note: string }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/invites`,
      { method: 'POST', requireAuth: true, body: JSON.stringify({ email, role }) }
    ),

  acceptSocialGroupInvite: (token: string) =>
    apiRequest<{ accepted: boolean; tripId: string; role: string }>('/api/social/groups/invites/accept', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ token }),
    }),

  revokeSocialGroupInvite: (tripId: string, inviteId: string) =>
    apiRequest<{ revoked: boolean }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/invites/${encodeURIComponent(inviteId)}`,
      { method: 'DELETE', requireAuth: true }
    ),

  updateSocialMemberRole: (tripId: string, memberId: string, role: 'Organizer' | 'Editor' | 'Member' | 'Viewer') =>
    apiRequest<{ member: { id: string; role: string } }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/members/${encodeURIComponent(memberId)}/role`,
      { method: 'PATCH', requireAuth: true, body: JSON.stringify({ role }) }
    ),

  createSocialGroupPoll: (tripId: string, payload: { category: string; question: string; options: string[] }) =>
    apiRequest<{ poll: { id: string } }>(`/api/social/groups/${encodeURIComponent(tripId)}/polls`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  voteSocialGroupPoll: (tripId: string, pollId: string, optionId: string) =>
    apiRequest<{ voted: boolean }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/polls/${encodeURIComponent(pollId)}/vote`,
      { method: 'POST', requireAuth: true, body: JSON.stringify({ optionId }) }
    ),

  closeSocialGroupPoll: (tripId: string, pollId: string) =>
    apiRequest<{ closed: boolean }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/polls/${encodeURIComponent(pollId)}/close`,
      { method: 'PATCH', requireAuth: true }
    ),

  sendSocialGroupMessage: (tripId: string, body: string) =>
    apiRequest<{ message: { id: string } }>(`/api/social/groups/${encodeURIComponent(tripId)}/messages`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ body }),
    }),

  addSocialGroupExpense: (
    tripId: string,
    payload: {
      title: string;
      category: string;
      amountInr: number;
      paidByMemberId: string;
      expenseDate: string;
      notes?: string;
      mode: 'equal' | 'percentage' | 'exact';
      participantMemberIds: string[];
      percentages?: Record<string, number>;
      exactAmounts?: Record<string, number>;
    }
  ) =>
    apiRequest<{ expense: { id: string } }>(`/api/social/groups/${encodeURIComponent(tripId)}/expenses`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  recordSocialSettlement: (
    tripId: string,
    payload: {
      fromMemberId: string;
      toMemberId: string;
      amountInr: number;
      status: 'PAID_MANUAL_CONFIRMED' | 'DISPUTED';
      notes?: string;
    }
  ) =>
    apiRequest<{ settlement: { id: string }; verificationNotice: string }>(
      `/api/social/groups/${encodeURIComponent(tripId)}/settlements`,
      { method: 'POST', requireAuth: true, body: JSON.stringify(payload) }
    ),

  getSocialReviews: (params?: { entityType?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.entityType && params.entityType !== 'all') sp.set('entityType', params.entityType);
    if (params?.q) sp.set('q', params.q);
    const suffix = sp.toString();
    return apiRequest<{ reviews: SocialReviewDTO[] }>(`/api/social/reviews${suffix ? `?${suffix}` : ''}`);
  },

  createSocialReview: (payload: {
    entityType: 'destination' | 'attraction' | 'hotel' | 'restaurant' | 'activity';
    entityName: string;
    countryCode?: string;
    rating: number;
    title: string;
    body: string;
    visitDate?: string;
    bookingId?: string;
  }) =>
    apiRequest<{ review: { id: string }; isVerifiedBooking: boolean }>('/api/social/reviews', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  markSocialReviewHelpful: (id: string) =>
    apiRequest<{ id: string; helpfulCount: number }>(`/api/social/reviews/${encodeURIComponent(id)}/helpful`, {
      method: 'POST',
      requireAuth: true,
    }),

  getMySocialRewards: () =>
    apiRequest<SocialRewardsDTO>('/api/social/rewards/me', { requireAuth: true }),

  getMySocialReferrals: () =>
    apiRequest<{
      referralCode: { id: string; code: string; usesCount: number; qualifiedCount: number };
      events: Array<{ id: string; status: string; createdAt: string }>;
    }>('/api/social/referrals/me', { requireAuth: true }),

  claimSocialReferral: (code: string) =>
    apiRequest<{ status: string; welcomePointsAwarded: number }>('/api/social/referrals/claim', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ code }),
    }),

  getAdminSocialModeration: () =>
    apiRequest<SocialModerationOverviewDTO>('/api/admin/social/moderation', { requireAuth: true }),

  resolveAdminSocialReport: (
    id: string,
    payload: { status: 'REVIEWED' | 'DISMISSED' | 'ACTION_TAKEN'; hideTargetContent?: boolean }
  ) =>
    apiRequest<{ report: { id: string; status: string } }>(
      `/api/admin/social/reports/${encodeURIComponent(id)}`,
      { method: 'PATCH', requireAuth: true, body: JSON.stringify(payload) }
    ),

  connectGroupStream: async (
    tripId: string,
    onSnapshot: (snapshot: SocialGroupWorkspaceDTO & { eventType?: string }) => void,
    onError?: () => void
  ): Promise<() => void> => {
    const token = await getIdTokenOptional();
    if (!token) {
      onError?.();
      return () => {};
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/social/groups/${encodeURIComponent(tripId)}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          onError?.();
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (dataLine) {
              try {
                const parsed = JSON.parse(dataLine.slice(6));
                onSnapshot(parsed);
              } catch {
                // ignore malformed frame
              }
            }
          }
        }
      } catch {
        if (!controller.signal.aborted) onError?.();
      }
    })();
    return () => controller.abort();
  },

  // ---------- Unified Checkout, Payments, Bookings, PDF Tickets & Admin Commerce ----------
  getCheckoutConfig: () =>
    apiRequest<{
      payment: {
        razorpayConfigured: boolean;
        webhookConfigured: boolean;
        mode: 'live' | 'test' | 'not_configured';
        keyId: string | null;
        currency: 'INR';
        supportedMethods: string[];
      };
      categories: Array<{
        category: string;
        providerCode: string;
        providerName: string;
        configured: boolean;
        supportsDirectBooking: boolean;
        supportsHold: boolean;
        supportsCancellation: boolean;
        paymentFlow: 'merchant_collect' | 'provider_redirect' | 'unavailable';
        requiresPartnerApproval: boolean;
        reason: string;
        handoffNotice?: string;
      }>;
    }>('/api/checkout/config'),

  createCheckoutDraft: (payload: {
    category: string;
    title: string;
    subtitle?: string;
    travelDate: string;
    travelDateTime?: string;
    travelers: number;
    baseAmountInr: number;
    providerFeeInr?: number;
    providerName?: string;
    providerCode?: string;
    providerOfferId?: string;
    providerCheckoutUrl?: string;
    seatsOrRooms?: string;
    cancellationPolicy?: string;
    customerName?: string;
    couponCode?: string;
    details?: Record<string, string>;
    passengers?: Array<Record<string, unknown>>;
    guests?: Array<Record<string, unknown>>;
  }) =>
    apiRequest<{
      bookingId: string;
      reference: string;
      checkoutPath: string;
      pricing: {
        baseAmountInr: number;
        taxRatePercent: number;
        taxAmountInr: number;
        serviceFeeInr: number;
        providerFeeInr: number;
        discountAmountInr: number;
        couponCode: string | null;
        totalAmountInr: number;
        totalPaise: number;
        currency: 'INR';
      };
      capability: {
        providerName: string;
        paymentFlow: 'merchant_collect' | 'provider_redirect' | 'unavailable';
        reason: string;
        handoffNotice?: string;
      };
    }>('/api/checkout/draft', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  getCheckoutDetails: (bookingId: string) =>
    apiRequest<Record<string, unknown>>(`/api/checkout/${encodeURIComponent(bookingId)}`, {
      requireAuth: true,
    }),

  updateCheckoutTravelers: (
    bookingId: string,
    payload: {
      passengers?: Array<Record<string, unknown>>;
      guests?: Array<Record<string, unknown>>;
      seatsOrRooms?: string;
    }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/checkout/${encodeURIComponent(bookingId)}/travelers`, {
      method: 'PUT',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  applyCheckoutCoupon: (bookingId: string, code: string) =>
    apiRequest<{ ok: boolean; pricing: Record<string, unknown> }>(
      `/api/checkout/${encodeURIComponent(bookingId)}/apply-coupon`,
      { method: 'POST', requireAuth: true, body: JSON.stringify({ code }) }
    ),

  revalidateCheckout: (bookingId: string) =>
    apiRequest<{ ok: boolean; quoteExpiresAt: string; totalAmountInr: number; priceChanged: boolean }>(
      `/api/checkout/${encodeURIComponent(bookingId)}/revalidate`,
      { method: 'POST', requireAuth: true }
    ),

  approveCheckoutPrice: (bookingId: string) =>
    apiRequest<{ ok: boolean; approvedAmountInr: number }>(
      `/api/checkout/${encodeURIComponent(bookingId)}/approve-price`,
      { method: 'POST', requireAuth: true }
    ),

  initiateCheckoutPayment: (bookingId: string, termsAccepted: boolean, idempotencyKey?: string) =>
    apiRequest<{
      ok: true;
      reused: boolean;
      keyId: string;
      mode: 'live' | 'sandbox';
      orderId: string;
      paymentReference: string;
      amountPaise: number;
      amountInr: number;
      currency: 'INR';
      bookingReference: string;
      customerName: string;
    }>(`/api/checkout/${encodeURIComponent(bookingId)}/pay`, {
      method: 'POST',
      requireAuth: true,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ termsAccepted }),
    }),

  verifyCheckoutPayment: (
    bookingId: string,
    payload: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }
  ) =>
    apiRequest<{
      ok: true;
      idempotent: boolean;
      paymentStatus: string;
      bookingStatus: string;
      bookingId: string;
      orchestrationMessage: string;
      invoiceNumber: string | null;
    }>(`/api/checkout/${encodeURIComponent(bookingId)}/verify-payment`, {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),

  reconcileCheckoutPayment: (bookingId: string) =>
    apiRequest<{ ok: boolean; status: string; message: string }>(
      `/api/checkout/${encodeURIComponent(bookingId)}/reconcile`,
      { method: 'POST', requireAuth: true }
    ),

  getMyBookings: (tab = 'all') =>
    apiRequest<{
      bookings: Array<{
        id: string;
        reference: string;
        type: string;
        title: string;
        subtitle: string;
        travelDate: string;
        travelDateTime: string;
        travelers: number;
        provider: string;
        totalAmountInr: number;
        currency: string;
        status: string;
        uiStatus: 'Confirmed' | 'Pending' | 'Cancelled' | 'Refunded';
        paymentStatus: string;
        ticketStatus: string;
        providerPaymentFlow: string;
        isDemo: boolean;
        hasTicket: boolean;
        ticketCode: string | null;
        ticketIssuerType: string | null;
        hasReceipt: boolean;
        refundCount: number;
        refundedAmountInr: number;
        createdAt: string;
      }>;
      counts: Record<string, number>;
    }>(`/api/bookings/me?tab=${encodeURIComponent(tab)}`, { requireAuth: true }),

  getBookingFullDetails: (id: string) =>
    apiRequest<Record<string, unknown>>(`/api/bookings/${encodeURIComponent(id)}/details`, {
      requireAuth: true,
    }),

  submitCancellationRequest: (id: string, reason: string) =>
    apiRequest<{ ok: boolean; requestId: string; stage: string; refundableAmountInr: number }>(
      `/api/bookings/${encodeURIComponent(id)}/cancel-request`,
      { method: 'POST', requireAuth: true, body: JSON.stringify({ reason }) }
    ),

  getTicketDownloadUrl: (id: string) =>
    apiRequest<{ downloadUrl: string; expiresAt: string; ticketCode: string; issuerType: string }>(
      `/api/bookings/${encodeURIComponent(id)}/ticket/download-url`,
      { requireAuth: true }
    ),

  getReceiptDownloadUrl: (id: string) =>
    apiRequest<{ downloadUrl: string; expiresAt: string }>(
      `/api/bookings/${encodeURIComponent(id)}/receipt/download-url`,
      { requireAuth: true }
    ),

  verifyTicketPublic: (code: string, sig?: string) =>
    apiRequest<{
      valid: boolean;
      ticketCode: string;
      documentKind?: string;
      issuerType?: string;
      status?: string;
      signatureChecked?: string;
      issuedAt?: string;
      bookingReference?: string | null;
      category?: string | null;
      bookingStatus?: string | null;
      travelDate?: string | null;
      provider?: string | null;
      message?: string;
    }>(
      `/api/tickets/verify/${encodeURIComponent(code)}${sig ? `?sig=${encodeURIComponent(sig)}` : ''}`
    ),

  getAdminCommerceOverview: () =>
    apiRequest<Record<string, unknown>>('/api/admin/commerce/overview', { requireAuth: true }),

  adminInitiateRefund: (
    paymentId: string,
    payload: {
      requestedRefundInr?: number;
      cancellationFeeInr?: number;
      reason: string;
      providerCancellationRef?: string;
      adminOverrideForFailedBooking?: boolean;
    }
  ) =>
    apiRequest<Record<string, unknown>>(
      `/api/admin/commerce/payments/${encodeURIComponent(paymentId)}/refund`,
      { method: 'POST', requireAuth: true, body: JSON.stringify(payload) }
    ),

  adminRetryTicket: (bookingId: string) =>
    apiRequest<Record<string, unknown>>(
      `/api/admin/commerce/bookings/${encodeURIComponent(bookingId)}/retry-ticket`,
      { method: 'POST', requireAuth: true }
    ),

  adminReconcileBooking: (bookingId: string) =>
    apiRequest<Record<string, unknown>>(
      `/api/admin/commerce/bookings/${encodeURIComponent(bookingId)}/reconcile`,
      { method: 'POST', requireAuth: true }
    ),

  adminConfirmProviderCancellation: (
    requestId: string,
    payload: { providerCancellationRef: string; cancellationFeeInr?: number; notes?: string }
  ) =>
    apiRequest<Record<string, unknown>>(
      `/api/admin/commerce/cancellations/${encodeURIComponent(requestId)}/confirm-provider`,
      { method: 'POST', requireAuth: true, body: JSON.stringify(payload) }
    ),

  adminCreateCoupon: (payload: {
    code: string;
    title: string;
    description?: string;
    discountType: 'PERCENT' | 'FIXED_INR';
    discountValue: number;
    maxDiscountInr?: number | null;
    minOrderAmountInr?: number;
    applicableCategories?: string[];
    maxUses?: number | null;
  }) =>
    apiRequest<Record<string, unknown>>('/api/admin/commerce/coupons', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify(payload),
    }),
};



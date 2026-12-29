import { getIdTokenOptional } from '../lib/firebase';

export type SmartBudgetBucket =
  | 'transportation'
  | 'accommodation'
  | 'food'
  | 'entry_tickets_activities'
  | 'other';

export interface SmartItineraryItemDTO {
  id: string;
  dayNumber: number;
  slot: 'Morning' | 'Afternoon' | 'Evening' | 'Stay' | 'Transport' | 'Food';
  sortOrder: number;
  title: string;
  category: string;
  description: string;
  indoor: boolean;
  durationMinutes: number;
  costInr: number;
  costScope: 'per_person' | 'group';
  budgetBucket: SmartBudgetBucket;
  isEstimated: boolean;
  lat: number | null;
  lng: number | null;
  distanceFromPrevKm: number | null;
  travelMinutesFromPrev: number | null;
  distanceSource: 'road' | 'straight_line' | 'none';
  sourceName: string;
  status: 'planned' | 'replaced' | 'skipped';
  replanReason?: string | null;
}

export interface SmartBudgetDTO {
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
  estimated: boolean;
  note: string;
}

export interface SmartWeatherDTO {
  available: boolean;
  destination: string;
  provider: string;
  fetchedAt?: string;
  attribution?: string;
  temperatureC?: number | null;
  condition?: string;
  humidityPct?: number | null;
  windKmh?: number | null;
  daily?: Array<{
    date: string;
    condition: string;
    tempMinC: number | null;
    tempMaxC: number | null;
    precipProbPct: number | null;
  }>;
  rainRisk?: boolean;
  note?: string;
  limitationNote?: string;
}

export interface SmartRagSourceDTO {
  chunkKey?: string;
  title: string;
  city: string;
  country: string;
  sourceName: string;
  sourceUrl?: string;
  entityType?: string;
  excerpt?: string;
  lat?: number | null;
  lng?: number | null;
  score?: number;
  origin?: 'plan' | 'agent';
}

export interface SmartMcpToolTraceDTO {
  serverKey: string;
  toolName: string;
  status: string;
  cacheHit: boolean;
  durationMs: number;
}

export interface SmartChangeRecordDTO {
  id: string;
  changeType: string;
  affectedDaysJson: number[];
  reason: string;
  summary: string;
  createdAt: string;
}

export interface SmartPlanResponseDTO {
  tripId: string | null;
  persisted: boolean;
  isOwner?: boolean;
  title: string;
  destination: string;
  startDate: string;
  days: number;
  travelers: number;
  budgetInr: number;
  pace: 'relaxed' | 'balanced' | 'packed';
  interests: string[];
  tier?: string;
  isCatalogVerified?: boolean;
  replanned: boolean;
  distanceSource: 'road' | 'straight_line' | 'none';
  osrmNote?: string;
  items: SmartItineraryItemDTO[];
  budget: SmartBudgetDTO;
  weather: SmartWeatherDTO;
  ragSources: SmartRagSourceDTO[];
  mcpToolsUsed: SmartMcpToolTraceDTO[];
  changes: SmartChangeRecordDTO[];
  hackathonJson: Record<string, unknown>;
}

export interface SmartProposedChangeDTO {
  requiresConfirmation: boolean;
  changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change';
  affectedDays: number[];
  summary: string;
  reason: string;
  newBudgetInr?: number;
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
  budget: SmartBudgetDTO;
  updatedItems: SmartItineraryItemDTO[];
}

export interface SmartAgentReplyDTO {
  reply: string;
  model: string;
  ragSources: SmartRagSourceDTO[];
  mcpToolsUsed: SmartMcpToolTraceDTO[];
  weather?: SmartWeatherDTO;
  proposedChange: SmartProposedChangeDTO | null;
}

export interface SmartGroupSummaryDTO {
  companions: Array<{ id: string; displayName: string; email: string; role: string }>;
  expenses: Array<{
    id: string;
    paidByName: string;
    title: string;
    category: string;
    amountInr: number;
    splitScope: 'equal' | 'personal';
    createdAt: string;
  }>;
  summary: {
    totalSpentInr: number;
    equalSharedTotalInr: number;
    equalSharePerPersonInr: number;
    balances: Array<{
      displayName: string;
      paidInr: number;
      owedShareInr: number;
      netBalanceInr: number;
    }>;
    settlements: Array<{ from: string; to: string; amountInr: number }>;
  };
}

async function reqJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = await getIdTokenOptional();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && (data.error || data.message)) || `Request failed (${res.status})`);
  }
  return data as T;
}

export const smartPlannerApi = {
  getCatalog: () =>
    reqJson<{
      destinations: Array<{
        slug: string;
        name: string;
        region: string;
        country: string;
        tagline: string;
        placesCount: number;
      }>;
      demoPreset: {
        destination: string;
        days: number;
        travelers: number;
        budgetInr: number;
        interests: string[];
        pace: 'balanced';
      };
    }>('/api/smart-planner/catalog'),

  generate: (payload: {
    destination: string;
    startDate?: string;
    days: number;
    travelers: number;
    budgetInr: number;
    interests: string[];
    pace: 'relaxed' | 'balanced' | 'packed';
    constraints?: string;
    saveToAccount?: boolean;
  }) =>
    reqJson<SmartPlanResponseDTO>('/api/smart-planner/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listTrips: () =>
    reqJson<{
      trips: Array<{
        id: string;
        title: string;
        destination: string;
        days: number;
        travelers: number;
        budgetInr: number;
        totalCostInr: number;
        withinBudget: boolean;
        replanned: boolean;
        updatedAt: string;
      }>;
    }>('/api/smart-planner/trips'),

  getTrip: (id: string) => reqJson<SmartPlanResponseDTO>(`/api/smart-planner/trips/${id}`),

  deleteTrip: (id: string) =>
    reqJson<{ deleted: boolean }>(`/api/smart-planner/trips/${id}`, { method: 'DELETE' }),

  replanSavedTrip: (
    tripId: string,
    payload: {
      changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change';
      targetDay?: number;
      targetItemId?: string;
      newBudgetInr?: number;
      reason?: string;
      previewOnly: boolean;
    }
  ) =>
    reqJson<
      SmartProposedChangeDTO & {
        previewOnly: boolean;
        changes?: SmartChangeRecordDTO[];
        hackathonJson: Record<string, unknown>;
        mcpToolsUsed: SmartMcpToolTraceDTO[];
      }
    >(`/api/smart-planner/trips/${tripId}/replan`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replanPreviewStateless: (payload: {
    destination: string;
    days: number;
    travelers: number;
    budgetInr: number;
    items: SmartItineraryItemDTO[];
    changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change';
    targetDay?: number;
    targetItemId?: string;
    newBudgetInr?: number;
    reason?: string;
  }) =>
    reqJson<SmartProposedChangeDTO & { hackathonJson: Record<string, unknown> }>(
      '/api/smart-planner/replan-preview',
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, previewOnly: true }),
      }
    ),

  askAgent: (payload: {
    message: string;
    tripId?: string;
    destination: string;
    days: number;
    travelers: number;
    budgetInr: number;
    items: SmartItineraryItemDTO[];
  }) =>
    reqJson<SmartAgentReplyDTO>('/api/smart-planner/agent', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGroupSummary: (tripId: string) =>
    reqJson<SmartGroupSummaryDTO>(`/api/smart-planner/trips/${tripId}/group-summary`),

  addCompanion: (tripId: string, payload: { displayName: string; email?: string }) =>
    reqJson(`/api/smart-planner/trips/${tripId}/companions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addExpense: (
    tripId: string,
    payload: {
      paidByName: string;
      title: string;
      category: SmartBudgetBucket;
      amountInr: number;
      splitScope: 'equal' | 'personal';
    }
  ) =>
    reqJson(`/api/smart-planner/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

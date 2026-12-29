import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agentSessions,
  aiMessages,
  aiUsageLogs,
  budgetScenarios,
  itineraryVersions,
  mcpServers,
  mcpUsageLogs,
  priceAlerts,
  priceObservations,
  ragKnowledgeChunks,
  userPreferences,
} from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';

// ---------------------------------------------------------------------------
// 1. Conversation Memory (reuses existing agent_sessions + ai_messages)
// ---------------------------------------------------------------------------

export async function listUserConversations(userId: string) {
  return db
    .select({
      id: agentSessions.id,
      title: agentSessions.title,
      model: agentSessions.model,
      tripId: agentSessions.tripId,
      status: agentSessions.status,
      createdAt: agentSessions.createdAt,
      updatedAt: agentSessions.updatedAt,
    })
    .from(agentSessions)
    .where(eq(agentSessions.userId, userId))
    .orderBy(desc(agentSessions.updatedAt))
    .limit(40);
}

export async function createUserConversation(params: {
  userId: string;
  title?: string;
  tripId?: string | null;
}) {
  const [created] = await db
    .insert(agentSessions)
    .values({
      userId: params.userId,
      title: (params.title ?? 'New Travel Chat').trim().slice(0, 120) || 'New Travel Chat',
      model: env.geminiTextModel,
      tripId: params.tripId ?? null,
      status: 'active',
    })
    .returning();
  return created;
}

export async function getConversationWithMessages(userId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(agentSessions)
    .where(and(eq(agentSessions.id, sessionId), eq(agentSessions.userId, userId)))
    .limit(1);
  if (!session) return null;

  const messages = await db
    .select({
      id: aiMessages.id,
      role: aiMessages.role,
      content: aiMessages.content,
      language: aiMessages.language,
      modality: aiMessages.modality,
      toolsUsed: aiMessages.toolsUsed,
      createdAt: aiMessages.createdAt,
    })
    .from(aiMessages)
    .where(and(eq(aiMessages.sessionId, sessionId), eq(aiMessages.userId, userId)))
    .orderBy(aiMessages.createdAt)
    .limit(120);

  return { session, messages };
}

export async function appendConversationMessage(params: {
  userId: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: Array<{ name: string; status: string }>;
}) {
  const [msg] = await db
    .insert(aiMessages)
    .values({
      sessionId: params.sessionId,
      userId: params.userId,
      role: params.role,
      content: params.content.slice(0, 16000),
      language: 'en',
      modality: 'text',
      toolsUsed: params.toolsUsed ?? [],
    })
    .returning();
  await db
    .update(agentSessions)
    .set({ updatedAt: new Date() })
    .where(and(eq(agentSessions.id, params.sessionId), eq(agentSessions.userId, params.userId)));
  return msg;
}

export async function renameUserConversation(userId: string, sessionId: string, title: string) {
  const [updated] = await db
    .update(agentSessions)
    .set({ title: title.trim().slice(0, 120), updatedAt: new Date() })
    .where(and(eq(agentSessions.id, sessionId), eq(agentSessions.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function deleteUserConversation(userId: string, sessionId: string): Promise<boolean> {
  const deleted = await db
    .delete(agentSessions)
    .where(and(eq(agentSessions.id, sessionId), eq(agentSessions.userId, userId)))
    .returning({ id: agentSessions.id });
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// 2. User Personalization Preferences (reuses existing user_preferences)
// ---------------------------------------------------------------------------

export const ALLOWED_PREF_KEYS = new Set([
  'budgetRange',
  'travelStyle',
  'interests',
  'preferredAccommodation',
  'preferredTransport',
  'dietaryPreferences',
  'preferredLanguage',
  'accessibilityNeeds',
  'groupProfile',
]);

export async function getUserAiPreferences(userId: string) {
  const rows = await db
    .select()
    .from(userPreferences)
    .where(and(eq(userPreferences.userId, userId), eq(userPreferences.category, 'ai_personalization')));
  const map: Record<string, unknown> = {};
  for (const r of rows) {
    if (ALLOWED_PREF_KEYS.has(r.prefKey)) map[r.prefKey] = r.prefValue;
  }
  return map;
}

export async function upsertUserAiPreferences(userId: string, prefs: Record<string, unknown>) {
  const saved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(prefs)) {
    if (!ALLOWED_PREF_KEYS.has(key)) continue;
    await db
      .insert(userPreferences)
      .values({
        userId,
        category: 'ai_personalization',
        prefKey: key,
        prefValue: value as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [userPreferences.userId, userPreferences.category, userPreferences.prefKey],
        set: { prefValue: value as Record<string, unknown>, updatedAt: new Date() },
      });
    saved[key] = value;
  }
  return saved;
}

export async function deleteUserAiPreference(userId: string, prefKey: string): Promise<boolean> {
  if (!ALLOWED_PREF_KEYS.has(prefKey)) return false;
  const rows = await db
    .delete(userPreferences)
    .where(
      and(
        eq(userPreferences.userId, userId),
        eq(userPreferences.category, 'ai_personalization'),
        eq(userPreferences.prefKey, prefKey)
      )
    )
    .returning({ id: userPreferences.id });
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// 3. Itinerary Versions, Budget Scenarios & Price Intelligence
// ---------------------------------------------------------------------------

export async function listItineraryVersions(userId: string, tripId?: string) {
  const cond = tripId
    ? and(eq(itineraryVersions.userId, userId), eq(itineraryVersions.tripId, tripId))
    : eq(itineraryVersions.userId, userId);
  return db.select().from(itineraryVersions).where(cond).orderBy(desc(itineraryVersions.createdAt)).limit(30);
}

export async function saveItineraryVersion(params: {
  userId: string;
  tripId?: string | null;
  label: string;
  destination: string;
  daysCount: number;
  estimatedCostInr: number;
  optimizationSummary: string;
  scheduleJson: Array<Record<string, unknown>>;
}) {
  const existing = await db
    .select({ maxV: sql<number>`coalesce(max(${itineraryVersions.versionNumber}), 0)::int` })
    .from(itineraryVersions)
    .where(eq(itineraryVersions.userId, params.userId));
  const nextVersion = (existing[0]?.maxV ?? 0) + 1;

  const [created] = await db
    .insert(itineraryVersions)
    .values({
      userId: params.userId,
      tripId: params.tripId ?? null,
      versionNumber: nextVersion,
      label: params.label.trim().slice(0, 120),
      destination: params.destination.trim().slice(0, 120),
      daysCount: Math.max(1, Math.min(30, params.daysCount)),
      estimatedCostInr: String(Math.max(0, Math.round(params.estimatedCostInr))),
      optimizationSummary: params.optimizationSummary.slice(0, 500),
      scheduleJson: params.scheduleJson.slice(0, 60),
      isEstimated: true,
    })
    .returning();
  return created;
}

export async function listBudgetScenarios(userId: string) {
  return db
    .select()
    .from(budgetScenarios)
    .where(eq(budgetScenarios.userId, userId))
    .orderBy(desc(budgetScenarios.createdAt))
    .limit(30);
}

export async function saveBudgetScenario(params: {
  userId: string;
  name: string;
  destination: string;
  days: number;
  travelers: number;
  currency: string;
  style: string;
  totalEstimated: number;
  breakdownJson: Record<string, number>;
  sourceLabel: string;
}) {
  const [row] = await db
    .insert(budgetScenarios)
    .values({
      userId: params.userId,
      name: params.name.trim().slice(0, 120),
      destination: params.destination.trim().slice(0, 120),
      days: params.days,
      travelers: params.travelers,
      currency: params.currency,
      style: params.style,
      totalEstimated: String(Math.round(params.totalEstimated)),
      breakdownJson: params.breakdownJson,
      sourceLabel: params.sourceLabel,
    })
    .returning();
  return row;
}

export async function getPriceIntelligence(params: {
  mode: string;
  destination: string;
  origin?: string;
}) {
  const rows = await db
    .select()
    .from(priceObservations)
    .where(
      and(
        eq(priceObservations.mode, params.mode),
        sql`lower(${priceObservations.destination}) = lower(${params.destination})`
      )
    )
    .orderBy(desc(priceObservations.observedAt))
    .limit(50);

  const verifiedCount = rows.filter((r) => r.isVerifiedLive).length;
  return {
    mode: params.mode,
    origin: params.origin ?? '',
    destination: params.destination,
    observations: rows,
    observationCount: rows.length,
    verifiedLiveCount: verifiedCount,
    predictionAvailable: verifiedCount >= 5,
    honestNotice:
      verifiedCount < 5
        ? 'Insufficient verified historical price observations to predict future price drops. Configure live provider credentials (e.g., Duffel/Amadeus) to collect genuine price history.'
        : 'Historical trend computed strictly from verified stored observations; future prices are never guaranteed.',
  };
}

export async function listUserPriceAlerts(userId: string) {
  return db
    .select()
    .from(priceAlerts)
    .where(eq(priceAlerts.userId, userId))
    .orderBy(desc(priceAlerts.createdAt))
    .limit(30);
}

export async function createUserPriceAlert(params: {
  userId: string;
  mode: string;
  origin?: string;
  destination: string;
  travelDate?: string;
  targetAmount: number;
  currency: string;
}) {
  const [alert] = await db
    .insert(priceAlerts)
    .values({
      userId: params.userId,
      mode: params.mode,
      origin: (params.origin ?? '').trim(),
      destination: params.destination.trim(),
      travelDate: (params.travelDate ?? '').trim(),
      targetAmount: String(Math.round(params.targetAmount)),
      currency: params.currency,
      isActive: true,
      lastNote:
        'Alert saved. Live price polling runs only when authorized travel provider credentials are configured on the server.',
    })
    .returning();
  return alert;
}

export async function deleteUserPriceAlert(userId: string, alertId: string): Promise<boolean> {
  const rows = await db
    .delete(priceAlerts)
    .where(and(eq(priceAlerts.id, alertId), eq(priceAlerts.userId, userId)))
    .returning({ id: priceAlerts.id });
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// 4. Safe AI Usage Logger & Admin AI Intelligence Overview (zero secrets)
// ---------------------------------------------------------------------------

export async function logPhase2AiUsage(entry: {
  userId?: string | null;
  model: string;
  feature: string;
  status: 'ok' | 'degraded' | 'blocked' | 'error';
  toolsInvokedCount: number;
  latencyMs: number;
  safeErrorCode?: string | null;
}) {
  try {
    await db.insert(aiUsageLogs).values({
      userId: entry.userId ?? null,
      provider: 'gemini',
      model: entry.model,
      feature: entry.feature,
      status: entry.status,
      toolsInvokedCount: entry.toolsInvokedCount,
      redactionCount: 0,
      latencyMs: Math.max(0, Math.round(entry.latencyMs)),
      safeErrorCode: entry.safeErrorCode ?? '',
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function getAdminAiIntelligenceOverview() {
  const [aiStats, convCount, ragStats, mcpStats, alertCount, versionCount] = await Promise.all([
    db
      .select({
        totalRequests: sql<number>`count(*)::int`,
        okRequests: sql<number>`count(*) filter (where ${aiUsageLogs.status} = 'ok')::int`,
        degradedRequests: sql<number>`count(*) filter (where ${aiUsageLogs.status} = 'degraded')::int`,
        blockedRequests: sql<number>`count(*) filter (where ${aiUsageLogs.status} = 'blocked')::int`,
        avgLatencyMs: sql<number>`coalesce(avg(${aiUsageLogs.latencyMs}), 0)::int`,
      })
      .from(aiUsageLogs),
    db.select({ count: sql<number>`count(*)::int` }).from(agentSessions),
    db
      .select({
        totalChunks: sql<number>`count(*)::int`,
        embeddedChunks: sql<number>`count(*) filter (where ${ragKnowledgeChunks.embeddingJson} is not null)::int`,
      })
      .from(ragKnowledgeChunks),
    db
      .select({
        totalServers: sql<number>`count(*)::int`,
        connectedServers: sql<number>`count(*) filter (where ${mcpServers.lastStatus} = 'connected')::int`,
      })
      .from(mcpServers),
    db.select({ count: sql<number>`count(*)::int` }).from(priceAlerts),
    db.select({ count: sql<number>`count(*)::int` }).from(itineraryVersions),
  ]);

  const [mcpCalls] = await db
    .select({
      totalCalls: sql<number>`count(*)::int`,
      errorCalls: sql<number>`count(*) filter (where ${mcpUsageLogs.status} in ('error','timeout','blocked'))::int`,
    })
    .from(mcpUsageLogs);

  return {
    gemini: {
      configured: Boolean(env.geminiApiKey),
      configuredModel: env.geminiTextModel,
      totalRequests: aiStats[0]?.totalRequests ?? 0,
      okRequests: aiStats[0]?.okRequests ?? 0,
      degradedRequests: aiStats[0]?.degradedRequests ?? 0,
      blockedRequests: aiStats[0]?.blockedRequests ?? 0,
      avgLatencyMs: aiStats[0]?.avgLatencyMs ?? 0,
    },
    conversationsCount: convCount[0]?.count ?? 0,
    itineraryVersionsCount: versionCount[0]?.count ?? 0,
    priceAlertsCount: alertCount[0]?.count ?? 0,
    rag: {
      totalChunks: ragStats[0]?.totalChunks ?? 0,
      embeddedChunks: ragStats[0]?.embeddedChunks ?? 0,
    },
    mcp: {
      totalServers: mcpStats[0]?.totalServers ?? 0,
      connectedServers: mcpStats[0]?.connectedServers ?? 0,
      totalCalls: mcpCalls?.totalCalls ?? 0,
      errorCalls: mcpCalls?.errorCalls ?? 0,
    },
  };
}

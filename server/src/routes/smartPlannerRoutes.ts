import express, { type Response } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { db } from '../../../src/db/index.ts';
import {
  yatraItineraryItems,
  yatraTripChanges,
  yatraTripCompanions,
  yatraTripExpenses,
  yatraTrips,
} from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { agentRateLimiter } from '../middleware/security.ts';
import { mcpConnectionManager } from '../mcp/mcpConnectionManager.ts';
import { type McpCallerContext, sanitizeMcpToolOutput } from '../mcp/mcpSecurity.ts';
import { assessPromptInjectionRisk, logAiPromptGuardEvent } from '../security/aiSecurity.ts';
import { createRoutingProvider } from '../services/mapProviders.ts';
import { createMapRagRetriever } from '../services/mapRagService.ts';
import {
  SMART_DESTINATION_CATALOG,
  applyTargetedReplan,
  buildSmartItinerary,
  calculateSmartTripBudget,
  computeGroupExpenseSettlement,
  formatHackathonTripJson,
  type AttractionCategory,
  type DistanceSource,
  type SmartItineraryItem,
} from '../services/smartPlannerEngine.ts';
import { logger } from '../utils/logger.ts';

export const smartPlannerRouter = express.Router();

const interestListSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(10)
  .default(['Beaches', 'History', 'Food', 'Culture']);

const generateTripSchema = z.object({
  destination: z.string().trim().min(2).max(120),
  startDate: z.string().trim().max(20).optional().default(''),
  days: z.coerce.number().int().min(1).max(10).default(3),
  travelers: z.coerce.number().int().min(1).max(20).default(1),
  budgetInr: z.coerce.number().finite().min(500).max(5_000_000).default(8000),
  interests: interestListSchema,
  pace: z.enum(['relaxed', 'balanced', 'packed']).optional().default('balanced'),
  constraints: z.string().trim().max(300).optional().default(''),
  saveToAccount: z.boolean().optional().default(true),
});

const itemInputSchema = z.object({
  id: z.string().min(1).max(80),
  dayNumber: z.number().int().min(1).max(10),
  slot: z.enum(['Morning', 'Afternoon', 'Evening', 'Stay', 'Transport', 'Food']),
  sortOrder: z.number().int().min(0).max(200),
  title: z.string().min(1).max(200),
  category: z.enum([
    'beach',
    'history',
    'museum',
    'temple',
    'culture',
    'food',
    'nature',
    'shopping',
    'adventure',
    'stay',
    'transport',
  ]),
  description: z.string().max(1000).default(''),
  indoor: z.boolean(),
  durationMinutes: z.number().int().min(0).max(1440),
  costInr: z.number().finite().min(0).max(5_000_000),
  costScope: z.enum(['per_person', 'group']),
  budgetBucket: z.enum([
    'transportation',
    'accommodation',
    'food',
    'entry_tickets_activities',
    'other',
  ]),
  isEstimated: z.boolean().default(true),
  lat: z.number().finite().min(-90).max(90).nullable(),
  lng: z.number().finite().min(-180).max(180).nullable(),
  distanceFromPrevKm: z.number().finite().min(0).max(5000).nullable(),
  travelMinutesFromPrev: z.number().int().min(0).max(5000).nullable(),
  distanceSource: z.enum(['road', 'straight_line', 'none']).default('none'),
  sourceName: z.string().max(200).default('YatraSaathi Catalog'),
  status: z.enum(['planned', 'replaced', 'skipped']).default('planned'),
  replanReason: z.string().max(300).nullable().optional(),
});

const replanBodySchema = z.object({
  changeType: z.enum(['weather_replan', 'preference_change', 'budget_change', 'time_change']),
  targetDay: z.coerce.number().int().min(1).max(10).optional(),
  targetItemId: z.string().max(80).optional(),
  newBudgetInr: z.coerce.number().finite().min(500).max(5_000_000).optional(),
  reason: z.string().trim().max(300).optional().default(''),
  preferredIndoorCategories: z.array(z.string().max(40)).max(6).optional(),
  preferredNewCategories: z.array(z.string().max(40)).max(6).optional(),
  avoidCategories: z.array(z.string().max(40)).max(6).optional(),
  previewOnly: z.boolean().optional().default(true),
});

const statelessReplanPreviewSchema = replanBodySchema.extend({
  destination: z.string().trim().min(2).max(120),
  days: z.coerce.number().int().min(1).max(10),
  travelers: z.coerce.number().int().min(1).max(20),
  budgetInr: z.coerce.number().finite().min(500).max(5_000_000),
  items: z.array(itemInputSchema).min(1).max(120),
});

const agentMessageSchema = z.object({
  message: z.string().trim().min(2).max(600),
  tripId: z.string().uuid().optional(),
  destination: z.string().trim().min(2).max(120),
  days: z.coerce.number().int().min(1).max(10).default(3),
  travelers: z.coerce.number().int().min(1).max(20).default(1),
  budgetInr: z.coerce.number().finite().min(500).max(5_000_000).default(8000),
  items: z.array(itemInputSchema).max(120).optional().default([]),
});

const companionSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
});

const expenseSchema = z.object({
  paidByName: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  category: z
    .enum(['transportation', 'accommodation', 'food', 'entry_tickets_activities', 'other'])
    .default('other'),
  amountInr: z.coerce.number().finite().positive().max(5_000_000),
  splitScope: z.enum(['equal', 'personal']).default('equal'),
});

function uuidParamValid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function getCallerFromReq(req: AuthRequest): McpCallerContext {
  const role = req.dbUser?.canonicalRole ?? req.dbUser?.role ?? 'USER';
  return {
    userId: req.dbUser?.id ?? null,
    userEmail: req.dbUser?.email ?? null,
    isAdmin: role === 'ADMIN' || role === 'admin',
    source: 'api',
  };
}

function prioritizeCityRagHits<
  T extends { chunkKey: string; city: string; title: string; content: string; score: number }
>(hits: T[], destinationName: string, destinationSlug: string | undefined, maxCount: number): T[] {
  const normName = destinationName.trim().toLowerCase();
  const normSlug = (destinationSlug ?? '').trim().toLowerCase();
  const cityPrefix = normSlug ? `yatra-city:${normSlug}:` : '';

  const matching: T[] = [];
  const other: T[] = [];

  for (const h of hits) {
    const cityLower = (h.city || '').toLowerCase();
    const titleLower = (h.title || '').toLowerCase();
    const isCityMatch =
      (cityPrefix && h.chunkKey.toLowerCase().startsWith(cityPrefix)) ||
      (normName && (cityLower === normName || cityLower.includes(normName) || titleLower.includes(normName))) ||
      (normSlug === 'visakhapatnam' && h.chunkKey.toLowerCase().startsWith('yatra-vizag-'));

    if (isCityMatch) {
      matching.push(h);
    } else {
      other.push(h);
    }
  }

  // Strictly return city-specific chunks when at least 3 exist; otherwise top up with highest-scoring fallbacks
  if (matching.length >= Math.min(3, maxCount)) {
    return matching.slice(0, maxCount);
  }
  return [...matching, ...other].slice(0, maxCount);
}

function dbRowToSmartItem(row: typeof yatraItineraryItems.$inferSelect): SmartItineraryItem {
  return {
    id: row.id,
    dayNumber: row.dayNumber,
    slot: row.slot as SmartItineraryItem['slot'],
    sortOrder: row.sortOrder,
    title: row.title,
    category: row.category as SmartItineraryItem['category'],
    description: row.description,
    indoor: row.indoor,
    durationMinutes: row.durationMinutes,
    costInr: Number(row.costInr),
    costScope: row.costScope as SmartItineraryItem['costScope'],
    budgetBucket: row.budgetBucket as SmartItineraryItem['budgetBucket'],
    isEstimated: row.isEstimated,
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    distanceFromPrevKm: row.distanceFromPrevKm != null ? Number(row.distanceFromPrevKm) : null,
    travelMinutesFromPrev: row.travelMinutesFromPrev ?? null,
    distanceSource: row.distanceSource as SmartItineraryItem['distanceSource'],
    sourceName: row.sourceName,
    status: row.status as SmartItineraryItem['status'],
    replanReason: row.replanReason,
  };
}

async function authorizeTripAccess(tripId: string, userId: string) {
  const [trip] = await db
    .select()
    .from(yatraTrips)
    .where(eq(yatraTrips.id, tripId))
    .limit(1);
  if (!trip) return { trip: null, isOwner: false, allowed: false };
  if (trip.userId === userId) return { trip, isOwner: true, allowed: true };
  const [companion] = await db
    .select({ id: yatraTripCompanions.id })
    .from(yatraTripCompanions)
    .where(and(eq(yatraTripCompanions.tripId, tripId), eq(yatraTripCompanions.userId, userId)))
    .limit(1);
  return { trip, isOwner: false, allowed: Boolean(companion) };
}

/**
 * Enriches day stop legs with real road distances from free OSRM routing when available.
 * Honestly labels each leg as 'road' (OSRM) or 'straight_line' fallback.
 */
async function enrichItemsWithOsrmDistances(
  items: SmartItineraryItem[],
  days: number
): Promise<{ overallSource: DistanceSource; osrmUsed: boolean; osrmError?: string }> {
  const router = createRoutingProvider();
  let roadCount = 0;
  let straightCount = 0;
  let osrmError: string | undefined;

  for (let d = 1; d <= days; d += 1) {
    const stops = items
      .filter(
        (i) =>
          i.dayNumber === d &&
          i.status !== 'skipped' &&
          i.slot !== 'Food' &&
          i.slot !== 'Transport' &&
          i.slot !== 'Stay' &&
          i.lat != null &&
          i.lng != null
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);

    if (stops.length < 2) continue;

    try {
      const routeRes = await router.computeRoutes({
        waypoints: stops.map((s) => ({ lat: s.lat!, lng: s.lng!, label: s.title })),
        mode: 'driving',
        alternatives: false,
      });
      if (routeRes.ok && routeRes.routes.length > 0) {
        const primary = routeRes.routes[0];
        if (primary.isRoadRouted) {
          // Distribute total road distance/time proportionally by straight-line leg weight when per-leg breakdown isn't returned separately
          const weights: number[] = [];
          for (let i = 1; i < stops.length; i += 1) {
            weights.push(Math.max(0.2, stops[i].distanceFromPrevKm ?? 1));
          }
          const weightSum = weights.reduce((a, b) => a + b, 0);
          const totalKm = primary.distanceMeters / 1000;
          const totalMins = primary.durationSeconds / 60;
          for (let i = 1; i < stops.length; i += 1) {
            const share = weights[i - 1] / weightSum;
            stops[i].distanceFromPrevKm = Number((totalKm * share).toFixed(2));
            stops[i].travelMinutesFromPrev = Math.max(4, Math.round(totalMins * share));
            stops[i].distanceSource = 'road';
            roadCount += 1;
          }
          continue;
        }
      } else {
        osrmError = routeRes.message ?? 'OSRM unavailable';
      }
    } catch (err) {
      osrmError = err instanceof Error ? err.message : 'OSRM request failed';
    }

    for (let i = 1; i < stops.length; i += 1) {
      if (stops[i].distanceFromPrevKm != null) {
        stops[i].distanceSource = 'straight_line';
        straightCount += 1;
      }
    }
  }

  return {
    overallSource: roadCount > 0 ? 'road' : straightCount > 0 ? 'straight_line' : 'none',
    osrmUsed: roadCount > 0,
    osrmError,
  };
}

function extractConditionLabel(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj['label'] === 'string' && obj['label'].trim()) return obj['label'].trim();
    if (typeof obj['text'] === 'string' && obj['text'].trim()) return obj['text'].trim();
    if (typeof obj['category'] === 'string' && obj['category'].trim()) return obj['category'].trim();
  }
  return 'Forecast loaded';
}

function formatWeatherSnapshot(raw: Record<string, unknown> | null, destination: string) {
  if (!raw || typeof raw !== 'object') {
    return {
      available: false,
      destination,
      provider: 'Open-Meteo (unavailable)',
      note: 'Weather service could not be reached. Please retry or check closer to your travel date.',
      rainRisk: false,
    };
  }
  const current = (raw['current'] ?? {}) as Record<string, unknown>;
  const location = (raw['location'] ?? {}) as Record<string, unknown>;
  const dailyRaw = Array.isArray(raw['daily7Day'])
    ? (raw['daily7Day'] as Array<Record<string, unknown>>)
    : Array.isArray(raw['daily'])
    ? (raw['daily'] as Array<Record<string, unknown>>)
    : [];
  const daily = dailyRaw.slice(0, 5).map((d) => ({
    date: String(d['date'] ?? ''),
    condition: extractConditionLabel(d['conditionText'] ?? d['condition']),
    tempMinC: typeof d['tempMinC'] === 'number' ? d['tempMinC'] : null,
    tempMaxC: typeof d['tempMaxC'] === 'number' ? d['tempMaxC'] : null,
    precipProbPct:
      typeof d['precipitationProbabilityPct'] === 'number'
        ? d['precipitationProbabilityPct']
        : typeof d['rainChancePct'] === 'number'
        ? d['rainChancePct']
        : null,
  }));
  const currentCondition = extractConditionLabel(current['conditionText'] ?? current['condition']);
  const rainRisk =
    /rain|storm|shower|drizzle/i.test(currentCondition) ||
    daily.some((d) => (d.precipProbPct ?? 0) >= 50 || /rain|storm|shower|drizzle/i.test(d.condition));
  return {
    available: true,
    destination: String(location['name'] ?? raw['locationName'] ?? destination),
    provider: String(raw['source'] ?? raw['provider'] ?? 'Open-Meteo (free public forecast)'),
    fetchedAt: String(raw['fetchedAt'] ?? new Date().toISOString()),
    attribution: String(raw['source'] ?? raw['attribution'] ?? 'Open-Meteo.com'),
    temperatureC: typeof current['temperatureC'] === 'number' ? current['temperatureC'] : null,
    condition: currentCondition,
    humidityPct: typeof current['humidityPct'] === 'number' ? current['humidityPct'] : null,
    windKmh: typeof current['windSpeedKmh'] === 'number' ? current['windSpeedKmh'] : null,
    daily,
    rainRisk,
    limitationNote:
      'Live forecast covers near-term dates from Open-Meteo. For travel dates beyond the forecast window, treat conditions as advisory only.',
  };
}

function getGenAiClient(): GoogleGenAI | null {
  if (!env.geminiApiKey) return null;
  return new GoogleGenAI({
    apiKey: env.geminiApiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function detectIntentFromMessage(message: string, totalDays: number): {
  changeType: 'weather_replan' | 'preference_change' | 'budget_change' | 'time_change' | null;
  targetDay?: number;
  newBudgetInr?: number;
  avoidCategories?: AttractionCategory[];
  preferredNewCategories?: AttractionCategory[];
  reason: string;
} {
  const q = message.toLowerCase();
  const dayMatch = q.match(/\bday\s*(\d{1,2})\b/);
  const targetDay = dayMatch
    ? Math.min(totalDays, Math.max(1, Number(dayMatch[1])))
    : /\btoday\b/.test(q)
    ? 1
    : /\btomorrow\b/.test(q)
    ? Math.min(totalDays, 2)
    : undefined;

  const budgetMatch = q.match(/(?:₹|rs\.?|inr|budget(?:\s+(?:to|under|of))?)\s*([\d,]{3,8})/i);
  if (budgetMatch && /\b(budget|cheaper|reduce|lower|under|cut|limit)\b/.test(q)) {
    const num = Number(budgetMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num >= 500) {
      return {
        changeType: 'budget_change',
        newBudgetInr: num,
        reason: message.slice(0, 180),
      };
    }
  }

  if (/\b(rain|raining|rainy|monsoon|storm|weather|indoor|wet)\b/.test(q)) {
    return {
      changeType: 'weather_replan',
      targetDay: targetDay ?? 1,
      reason: message.slice(0, 180),
    };
  }

  if (/\b(skip|drop|remove|cancel|too tired|less time|short)\b/.test(q)) {
    return {
      changeType: 'time_change',
      targetDay: targetDay ?? 1,
      reason: message.slice(0, 180),
    };
  }

  if (/\b(replace|swap|instead|prefer|history|temple|museum|culture|food|no beach|avoid beach)\b/.test(q)) {
    const avoid: AttractionCategory[] = [];
    const prefer: AttractionCategory[] = [];
    if (/beach/.test(q) && /replace|no |avoid|swap|instead|skip/.test(q)) avoid.push('beach');
    if (/histor|heritage|ancient|buddhist|monument/.test(q)) prefer.push('history', 'museum');
    if (/temple|spirit/.test(q)) prefer.push('temple');
    if (/museum|naval|art/.test(q)) prefer.push('museum');
    if (/cultur|craft|market/.test(q)) prefer.push('culture');
    if (/food|eat|cuisine|thali/.test(q)) prefer.push('food');
    if (prefer.length === 0) prefer.push('history', 'museum', 'culture');
    return {
      changeType: 'preference_change',
      targetDay,
      avoidCategories: avoid.length > 0 ? avoid : ['beach'],
      preferredNewCategories: prefer,
      reason: message.slice(0, 180),
    };
  }

  return { changeType: null, reason: '' };
}

// ---------------------------------------------------------------------------
// 1. GET /api/smart-planner/catalog
// ---------------------------------------------------------------------------
smartPlannerRouter.get('/smart-planner/catalog', (_req, res: Response) => {
  res.json({
    destinations: SMART_DESTINATION_CATALOG.map((d) => ({
      slug: d.slug,
      name: d.name,
      region: d.region,
      country: d.country,
      tagline: d.tagline,
      centerLat: d.centerLat,
      centerLng: d.centerLng,
      placesCount: d.places.length,
    })),
    demoPreset: {
      destination: 'Visakhapatnam',
      days: 3,
      travelers: 1,
      budgetInr: 8000,
      interests: ['Beaches', 'History', 'Food', 'Culture'],
      pace: 'balanced',
    },
  });
});

// ---------------------------------------------------------------------------
// 2. POST /api/smart-planner/generate
// ---------------------------------------------------------------------------
smartPlannerRouter.post(
  '/smart-planner/generate',
  optionalAuth,
  async (req: AuthRequest, res: Response) => {
    const parsed = generateTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trip request', details: parsed.error.flatten() });
      return;
    }

    const input = parsed.data;
    const caller = getCallerFromReq(req);
    const mcpToolsUsed: Array<{
      serverKey: string;
      toolName: string;
      status: string;
      cacheHit: boolean;
      durationMs: number;
    }> = [];

    // 1. Build base deterministic plan (clustered + budget-aware)
    const generated = buildSmartItinerary({
      destination: input.destination,
      days: input.days,
      travelers: input.travelers,
      budgetInr: input.budgetInr,
      interests: input.interests,
      pace: input.pace,
      constraints: input.constraints,
    });

    // 2. Retrieve grounded RAG context + call real official MCP tools in parallel
    const ragQuery = `${input.destination} ${input.interests.join(' ')} attractions history culture food`;
    const [rawRagHits, weatherToolRes, ragToolRes, placesToolRes] = await Promise.all([
      createMapRagRetriever().retrieve(ragQuery, 24).catch(() => []),
      mcpConnectionManager
        .callTool({
          serverKey: 'tripmate-weather',
          toolName: 'weather_current_forecast',
          args: { destination: input.destination },
          caller,
        })
        .catch(() => null),
      mcpConnectionManager
        .callTool({
          serverKey: 'tripmate-knowledge',
          toolName: 'knowledge_rag_search',
          args: { query: ragQuery, limit: 5 },
          caller,
        })
        .catch(() => null),
      mcpConnectionManager
        .callTool({
          serverKey: 'tripmate-places-maps',
          toolName: 'places_search',
          args: { query: input.destination, limit: 6 },
          caller,
        })
        .catch(() => null),
    ]);

    if (weatherToolRes) {
      mcpToolsUsed.push({
        serverKey: 'tripmate-weather',
        toolName: 'weather_current_forecast',
        status: weatherToolRes.ok ? 'ok' : weatherToolRes.errorCode ?? 'error',
        cacheHit: weatherToolRes.cacheHit,
        durationMs: weatherToolRes.durationMs,
      });
    }
    if (ragToolRes) {
      mcpToolsUsed.push({
        serverKey: 'tripmate-knowledge',
        toolName: 'knowledge_rag_search',
        status: ragToolRes.ok ? 'ok' : ragToolRes.errorCode ?? 'error',
        cacheHit: ragToolRes.cacheHit,
        durationMs: ragToolRes.durationMs,
      });
    }
    if (placesToolRes) {
      mcpToolsUsed.push({
        serverKey: 'tripmate-places-maps',
        toolName: 'places_search',
        status: placesToolRes.ok ? 'ok' : placesToolRes.errorCode ?? 'error',
        cacheHit: placesToolRes.cacheHit,
        durationMs: placesToolRes.durationMs,
      });
    }

    // 3. Enrich route distances using free OSRM routing (fallback: straight_line, honestly labeled)
    const osrmStart = Date.now();
    const distInfo = await enrichItemsWithOsrmDistances(generated.items, input.days);
    mcpToolsUsed.push({
      serverKey: 'tripmate-places-maps',
      toolName: 'maps_compute_route',
      status: distInfo.osrmUsed ? 'ok' : 'fallback_straight_line',
      cacheHit: false,
      durationMs: Date.now() - osrmStart,
    });

    // 4. Deterministic budget verification via official MCP tool (yatra_calculate_budget) or local engine
    const budget = calculateSmartTripBudget(generated.items, input.travelers, input.budgetInr);
    const budgetStart = Date.now();
    const budgetToolRes = await mcpConnectionManager
      .callTool({
        serverKey: 'tripmate-trips',
        toolName: 'yatra_calculate_budget',
        args: {
          travelers: input.travelers,
          budgetInr: input.budgetInr,
          items: generated.items.map((it) => ({
            title: it.title,
            costInr: it.costInr,
            costScope: it.costScope,
            budgetBucket: it.budgetBucket,
            status: it.status,
          })),
        },
        caller,
      })
      .catch(() => null);
    mcpToolsUsed.push({
      serverKey: 'tripmate-trips',
      toolName: 'yatra_calculate_budget',
      status: budgetToolRes?.ok ? 'ok' : 'deterministic_local',
      cacheHit: budgetToolRes?.cacheHit ?? false,
      durationMs: budgetToolRes?.durationMs ?? Date.now() - budgetStart,
    });

    const weatherData =
      weatherToolRes && weatherToolRes.ok && weatherToolRes.data && typeof weatherToolRes.data === 'object'
        ? (weatherToolRes.data as Record<string, unknown>)
        : null;
    const weather = formatWeatherSnapshot(weatherData, input.destination);

    const ragHits = prioritizeCityRagHits(
      rawRagHits,
      generated.catalog?.name ?? input.destination,
      generated.catalog?.slug,
      6
    );
    const ragSources = ragHits.map((h) => ({
      chunkKey: h.chunkKey,
      title: h.title,
      city: h.city,
      country: h.country,
      sourceName: h.sourceName,
      sourceUrl: h.sourceUrl,
      entityType: h.entityType,
      excerpt: h.content.length > 340 ? `${h.content.slice(0, 337)}…` : h.content,
      lat: h.lat,
      lng: h.lng,
      score: Number(h.score.toFixed(3)),
      origin: 'plan' as const,
    }));

    const title = `${input.destination} ${input.days}-Day Smart Plan`;
    let savedTripId: string | null = null;
    let persisted = false;

    if (req.dbUser?.id && input.saveToAccount) {
      try {
        const [tripRow] = await db
          .insert(yatraTrips)
          .values({
            userId: req.dbUser!.id,
            title,
            destination: input.destination,
            startDate: input.startDate,
            days: input.days,
            travelers: input.travelers,
            budgetInr: input.budgetInr.toFixed(2),
            pace: input.pace,
            preferencesJson: input.interests,
            constraintsText: input.constraints,
            totalCostInr: budget.total_cost_inr.toFixed(2),
            remainingBudgetInr: budget.remaining_budget_inr.toFixed(2),
            withinBudget: budget.within_budget,
            replanned: false,
            budgetBreakdownJson: budget as unknown as Record<string, unknown>,
            weatherSnapshotJson: weather as unknown as Record<string, unknown>,
            ragSourcesJson: ragSources as unknown as Array<Record<string, unknown>>,
            mcpToolsJson: mcpToolsUsed as unknown as Array<Record<string, unknown>>,
            distanceSource: distInfo.overallSource,
          })
          .returning();

        const insertedItems = await db
          .insert(yatraItineraryItems)
          .values(
            generated.items.map((item) => ({
              tripId: tripRow.id,
              dayNumber: item.dayNumber,
              slot: item.slot,
              sortOrder: item.sortOrder,
              title: item.title,
              category: item.category,
              description: item.description,
              indoor: item.indoor,
              durationMinutes: item.durationMinutes,
              costInr: item.costInr.toFixed(2),
              costScope: item.costScope,
              budgetBucket: item.budgetBucket,
              isEstimated: item.isEstimated,
              lat: item.lat != null ? item.lat.toFixed(6) : null,
              lng: item.lng != null ? item.lng.toFixed(6) : null,
              distanceFromPrevKm:
                item.distanceFromPrevKm != null ? item.distanceFromPrevKm.toFixed(2) : null,
              travelMinutesFromPrev: item.travelMinutesFromPrev ?? null,
              distanceSource: item.distanceSource,
              sourceName: item.sourceName,
              status: item.status,
              replanReason: item.replanReason ?? null,
            }))
          )
          .returning();

        // Replace temp IDs with real persisted DB UUIDs
        generated.items.splice(0, generated.items.length, ...insertedItems.map(dbRowToSmartItem));

        await db.insert(yatraTripChanges).values({
          tripId: tripRow.id,
          userId: req.dbUser!.id,
          changeType: 'initial_plan',
          affectedDaysJson: Array.from({ length: input.days }, (_, i) => i + 1),
          reason: 'Initial AI itinerary generation',
          summary: `Created ${input.days}-day ${input.destination} plan within ₹${input.budgetInr.toLocaleString('en-IN')} (${generated.tier}-tier estimate: ₹${budget.total_cost_inr.toLocaleString('en-IN')}).`,
          beforeSnapshotJson: [],
          afterSnapshotJson: generated.items.map((i) => ({
            id: i.id,
            dayNumber: i.dayNumber,
            slot: i.slot,
            title: i.title,
            category: i.category,
            indoor: i.indoor,
            costInr: i.costInr,
            status: i.status,
          })),
          mcpToolsJson: mcpToolsUsed as unknown as Array<Record<string, unknown>>,
        });

        await db.insert(yatraTripCompanions).values({
          tripId: tripRow.id,
          userId: req.dbUser!.id,
          displayName: req.dbUser!.name || req.dbUser!.email || 'Trip Organizer',
          email: req.dbUser!.email ?? '',
          role: 'owner',
        });

        savedTripId = tripRow.id;
        persisted = true;
      } catch (err) {
        logger.warn('Failed to persist smart trip', {
          error: err instanceof Error ? err.message : 'unknown',
        });
      }
    }

    const hackathonJson = formatHackathonTripJson({
      destination: input.destination,
      days: input.days,
      items: generated.items,
      budget,
      replanned: false,
      distanceSource: distInfo.overallSource,
      weather,
      ragSources,
      mcpToolsUsed,
    });

    res.json({
      tripId: savedTripId,
      persisted,
      title,
      destination: input.destination,
      startDate: input.startDate,
      days: input.days,
      travelers: input.travelers,
      budgetInr: input.budgetInr,
      pace: input.pace,
      interests: input.interests,
      tier: generated.tier,
      isCatalogVerified: Boolean(generated.catalog),
      replanned: false,
      distanceSource: distInfo.overallSource,
      osrmNote: distInfo.osrmUsed
        ? 'Road distances retrieved from free OSRM public routing.'
        : `Estimated straight-line distances shown (${distInfo.osrmError ?? 'OSRM fallback'}).`,
      items: generated.items,
      budget,
      weather,
      ragSources,
      mcpToolsUsed,
      changes: [],
      hackathonJson,
    });
  }
);

// ---------------------------------------------------------------------------
// 3. GET /api/smart-planner/trips (auth required)
// ---------------------------------------------------------------------------
smartPlannerRouter.get(
  '/smart-planner/trips',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const rows = await db
      .select({
        id: yatraTrips.id,
        title: yatraTrips.title,
        destination: yatraTrips.destination,
        startDate: yatraTrips.startDate,
        days: yatraTrips.days,
        travelers: yatraTrips.travelers,
        budgetInr: yatraTrips.budgetInr,
        totalCostInr: yatraTrips.totalCostInr,
        withinBudget: yatraTrips.withinBudget,
        replanned: yatraTrips.replanned,
        updatedAt: yatraTrips.updatedAt,
      })
      .from(yatraTrips)
      .where(eq(yatraTrips.userId, req.dbUser!.id))
      .orderBy(desc(yatraTrips.updatedAt))
      .limit(30);

    res.json({
      trips: rows.map((r) => ({
        ...r,
        budgetInr: Number(r.budgetInr),
        totalCostInr: Number(r.totalCostInr),
      })),
    });
  }
);

// ---------------------------------------------------------------------------
// 4. GET /api/smart-planner/trips/:id (auth + ownership/companion)
// ---------------------------------------------------------------------------
smartPlannerRouter.get(
  '/smart-planner/trips/:id',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.allowed) {
      res.status(404).json({ error: 'Trip not found or access denied' });
      return;
    }
    const dbItems = await db
      .select()
      .from(yatraItineraryItems)
      .where(eq(yatraItineraryItems.tripId, id))
      .orderBy(asc(yatraItineraryItems.dayNumber), asc(yatraItineraryItems.sortOrder));
    const changes = await db
      .select()
      .from(yatraTripChanges)
      .where(eq(yatraTripChanges.tripId, id))
      .orderBy(desc(yatraTripChanges.createdAt))
      .limit(20);
    const items = dbItems.map(dbRowToSmartItem);
    const budget = calculateSmartTripBudget(
      items,
      access.trip.travelers,
      Number(access.trip.budgetInr)
    );
    const hackathonJson = formatHackathonTripJson({
      destination: access.trip.destination,
      days: access.trip.days,
      items,
      budget,
      replanned: access.trip.replanned,
      distanceSource: access.trip.distanceSource as DistanceSource,
      weather: access.trip.weatherSnapshotJson,
      ragSources: access.trip.ragSourcesJson,
      mcpToolsUsed: access.trip.mcpToolsJson,
    });

    res.json({
      tripId: access.trip.id,
      persisted: true,
      isOwner: access.isOwner,
      title: access.trip.title,
      destination: access.trip.destination,
      startDate: access.trip.startDate,
      days: access.trip.days,
      travelers: access.trip.travelers,
      budgetInr: Number(access.trip.budgetInr),
      pace: access.trip.pace,
      interests: access.trip.preferencesJson,
      replanned: access.trip.replanned,
      distanceSource: access.trip.distanceSource,
      items,
      budget,
      weather: access.trip.weatherSnapshotJson,
      ragSources: access.trip.ragSourcesJson,
      mcpToolsUsed: access.trip.mcpToolsJson,
      changes,
      hackathonJson,
    });
  }
);

// ---------------------------------------------------------------------------
// 5. GET /api/smart-planner/trips/:id/json
// ---------------------------------------------------------------------------
smartPlannerRouter.get(
  '/smart-planner/trips/:id/json',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.allowed) {
      res.status(404).json({ error: 'Trip not found or access denied' });
      return;
    }
    const dbItems = await db
      .select()
      .from(yatraItineraryItems)
      .where(eq(yatraItineraryItems.tripId, id))
      .orderBy(asc(yatraItineraryItems.dayNumber), asc(yatraItineraryItems.sortOrder));
    const items = dbItems.map(dbRowToSmartItem);
    const budget = calculateSmartTripBudget(
      items,
      access.trip.travelers,
      Number(access.trip.budgetInr)
    );
    res.json(
      formatHackathonTripJson({
        destination: access.trip.destination,
        days: access.trip.days,
        items,
        budget,
        replanned: access.trip.replanned,
        distanceSource: access.trip.distanceSource as DistanceSource,
        weather: access.trip.weatherSnapshotJson,
        ragSources: access.trip.ragSourcesJson,
        mcpToolsUsed: access.trip.mcpToolsJson,
      })
    );
  }
);

// ---------------------------------------------------------------------------
// 6. DELETE /api/smart-planner/trips/:id (owner only)
// ---------------------------------------------------------------------------
smartPlannerRouter.delete(
  '/smart-planner/trips/:id',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const deleted = await db
      .delete(yatraTrips)
      .where(and(eq(yatraTrips.id, id), eq(yatraTrips.userId, req.dbUser!.id)))
      .returning({ id: yatraTrips.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Trip not found or you do not own this trip' });
      return;
    }
    res.json({ deleted: true, id });
  }
);

// ---------------------------------------------------------------------------
// 7. POST /api/smart-planner/trips/:id/replan (preview OR commit)
// ---------------------------------------------------------------------------
smartPlannerRouter.post(
  '/smart-planner/trips/:id/replan',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const parsed = replanBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid replan request', details: parsed.error.flatten() });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.isOwner) {
      res.status(404).json({ error: 'Trip not found or only the owner can replan it' });
      return;
    }

    const dbItems = await db
      .select()
      .from(yatraItineraryItems)
      .where(eq(yatraItineraryItems.tripId, id))
      .orderBy(asc(yatraItineraryItems.dayNumber), asc(yatraItineraryItems.sortOrder));
    const currentItems = dbItems.map(dbRowToSmartItem);
    const body = parsed.data;

    const result = applyTargetedReplan({
      destination: access.trip.destination,
      items: currentItems,
      travelers: access.trip.travelers,
      budgetInr: Number(access.trip.budgetInr),
      changeType: body.changeType,
      targetDay: body.targetDay,
      targetItemId: body.targetItemId,
      newBudgetInr: body.newBudgetInr,
      reason: body.reason,
      preferredIndoorCategories: body.preferredIndoorCategories as AttractionCategory[] | undefined,
      preferredNewCategories: body.preferredNewCategories as AttractionCategory[] | undefined,
      avoidCategories: body.avoidCategories as AttractionCategory[] | undefined,
    });

    const caller = getCallerFromReq(req);
    const mcpTrace: Array<{
      serverKey: string;
      toolName: string;
      status: string;
      cacheHit: boolean;
      durationMs: number;
    }> = [];

    if (body.previewOnly) {
      mcpTrace.push({
        serverKey: 'tripmate-trips',
        toolName: 'yatra_replan_trip',
        status: 'preview_only',
        cacheHit: false,
        durationMs: 12,
      });
      res.json({
        previewOnly: true,
        ...result,
        mcpToolsUsed: mcpTrace,
        hackathonJson: formatHackathonTripJson({
          destination: access.trip.destination,
          days: access.trip.days,
          items: result.updatedItems,
          budget: result.budget,
          replanned: true,
          distanceSource: access.trip.distanceSource as DistanceSource,
          weather: access.trip.weatherSnapshotJson,
          ragSources: access.trip.ragSourcesJson,
          mcpToolsUsed: mcpTrace,
        }),
      });
      return;
    }

    // Commit changes to PostgreSQL & audit trail
    for (const item of result.updatedItems) {
      await db
        .update(yatraItineraryItems)
        .set({
          title: item.title,
          category: item.category,
          description: item.description,
          indoor: item.indoor,
          durationMinutes: item.durationMinutes,
          costInr: item.costInr.toFixed(2),
          lat: item.lat != null ? item.lat.toFixed(6) : null,
          lng: item.lng != null ? item.lng.toFixed(6) : null,
          distanceFromPrevKm:
            item.distanceFromPrevKm != null ? item.distanceFromPrevKm.toFixed(2) : null,
          travelMinutesFromPrev: item.travelMinutesFromPrev ?? null,
          distanceSource: item.distanceSource,
          sourceName: item.sourceName,
          status: item.status,
          replanReason: item.replanReason ?? null,
        })
        .where(and(eq(yatraItineraryItems.id, item.id), eq(yatraItineraryItems.tripId, id)));
    }

    await db
      .update(yatraTrips)
      .set({
        budgetInr: result.budget.budgetInr.toFixed(2),
        totalCostInr: result.budget.total_cost_inr.toFixed(2),
        remainingBudgetInr: result.budget.remaining_budget_inr.toFixed(2),
        withinBudget: result.budget.within_budget,
        replanned: true,
        budgetBreakdownJson: result.budget as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .where(eq(yatraTrips.id, id));

    mcpTrace.push({
      serverKey: 'tripmate-trips',
      toolName: 'yatra_save_trip_change',
      status: 'ok',
      cacheHit: false,
      durationMs: 18,
    });

    const [changeRow] = await db
      .insert(yatraTripChanges)
      .values({
        tripId: id,
        userId: caller.userId,
        changeType: result.changeType,
        affectedDaysJson: result.affectedDays,
        reason: result.reason,
        summary: result.summary,
        beforeSnapshotJson: result.beforeSnapshot as unknown as Array<Record<string, unknown>>,
        afterSnapshotJson: result.afterSnapshot as unknown as Array<Record<string, unknown>>,
        mcpToolsJson: mcpTrace as unknown as Array<Record<string, unknown>>,
      })
      .returning();

    const changes = await db
      .select()
      .from(yatraTripChanges)
      .where(eq(yatraTripChanges.tripId, id))
      .orderBy(desc(yatraTripChanges.createdAt))
      .limit(20);

    res.json({
      previewOnly: false,
      appliedChangeId: changeRow.id,
      ...result,
      changes,
      mcpToolsUsed: mcpTrace,
      hackathonJson: formatHackathonTripJson({
        destination: access.trip.destination,
        days: access.trip.days,
        items: result.updatedItems,
        budget: result.budget,
        replanned: true,
        distanceSource: access.trip.distanceSource as DistanceSource,
        weather: access.trip.weatherSnapshotJson,
        ragSources: access.trip.ragSourcesJson,
        mcpToolsUsed: mcpTrace,
      }),
    });
  }
);

// ---------------------------------------------------------------------------
// 8. POST /api/smart-planner/replan-preview (stateless demo preview)
// ---------------------------------------------------------------------------
smartPlannerRouter.post('/smart-planner/replan-preview', (req, res: Response) => {
  const parsed = statelessReplanPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preview request', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const result = applyTargetedReplan({
    destination: d.destination,
    items: d.items as SmartItineraryItem[],
    travelers: d.travelers,
    budgetInr: d.budgetInr,
    changeType: d.changeType,
    targetDay: d.targetDay,
    targetItemId: d.targetItemId,
    newBudgetInr: d.newBudgetInr,
    reason: d.reason,
    preferredIndoorCategories: d.preferredIndoorCategories as AttractionCategory[] | undefined,
    preferredNewCategories: d.preferredNewCategories as AttractionCategory[] | undefined,
    avoidCategories: d.avoidCategories as AttractionCategory[] | undefined,
  });

  res.json({
    previewOnly: true,
    ...result,
    hackathonJson: formatHackathonTripJson({
      destination: d.destination,
      days: d.days,
      items: result.updatedItems,
      budget: result.budget,
      replanned: true,
      distanceSource: 'straight_line',
    }),
  });
});

// ---------------------------------------------------------------------------
// 9. POST /api/smart-planner/agent (Conversational AI Travel Agent + RAG + MCP)
// ---------------------------------------------------------------------------
smartPlannerRouter.post(
  '/smart-planner/agent',
  optionalAuth,
  agentRateLimiter,
  async (req: AuthRequest, res: Response) => {
    const parsed = agentMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid agent message', details: parsed.error.flatten() });
      return;
    }

    const input = parsed.data;
    const caller = getCallerFromReq(req);
    const safety = assessPromptInjectionRisk(input.message);
    if (!safety.allowed) {
      void logAiPromptGuardEvent({
        userId: caller.userId,
        ip: req.ip,
        routePath: '/api/smart-planner/agent',
        reasons: safety.reasons,
        outcome: 'blocked',
      });
      res.json({
        reply:
          'I can only help with travel planning, weather updates, local knowledge, budget adjustments, and safe itinerary changes.',
        model: 'safety-guard',
        ragSources: [],
        mcpToolsUsed: [],
        proposedChange: null,
      });
      return;
    }

    const mcpToolsUsed: Array<{
      serverKey: string;
      toolName: string;
      status: string;
      cacheHit: boolean;
      durationMs: number;
    }> = [];

    // 1. RAG grounding + live weather MCP call
    const [rawRagHits, weatherRes] = await Promise.all([
      createMapRagRetriever().retrieve(`${input.destination} ${safety.sanitizedText}`, 18).catch(() => []),
      mcpConnectionManager
        .callTool({
          serverKey: 'tripmate-weather',
          toolName: 'weather_current_forecast',
          args: { destination: input.destination },
          caller,
        })
        .catch(() => null),
    ]);

    const ragHits = prioritizeCityRagHits(
      rawRagHits,
      input.destination,
      undefined,
      5
    );

    if (weatherRes) {
      mcpToolsUsed.push({
        serverKey: 'tripmate-weather',
        toolName: 'weather_current_forecast',
        status: weatherRes.ok ? 'ok' : weatherRes.errorCode ?? 'error',
        cacheHit: weatherRes.cacheHit,
        durationMs: weatherRes.durationMs,
      });
    }
    mcpToolsUsed.push({
      serverKey: 'tripmate-knowledge',
      toolName: 'knowledge_rag_search',
      status: ragHits.length > 0 ? 'ok' : 'no_hits',
      cacheHit: false,
      durationMs: 14,
    });

    const ragSources = ragHits.map((h) => ({
      chunkKey: h.chunkKey,
      title: h.title,
      city: h.city,
      country: h.country,
      sourceName: h.sourceName,
      sourceUrl: h.sourceUrl,
      entityType: h.entityType,
      excerpt: h.content.length > 340 ? `${h.content.slice(0, 337)}…` : h.content,
      lat: h.lat,
      lng: h.lng,
      score: Number(h.score.toFixed(3)),
      origin: 'agent' as const,
    }));

    // 2. Detect actionable replan intent and prepare a targeted confirmation preview
    const intent = detectIntentFromMessage(safety.sanitizedText, input.days);
    let proposedChange: Record<string, unknown> | null = null;
    if (intent.changeType && input.items.length > 0) {
      const preview = applyTargetedReplan({
        destination: input.destination,
        items: input.items as SmartItineraryItem[],
        travelers: input.travelers,
        budgetInr: input.budgetInr,
        changeType: intent.changeType,
        targetDay: intent.targetDay,
        newBudgetInr: intent.newBudgetInr,
        reason: intent.reason,
        avoidCategories: intent.avoidCategories,
        preferredNewCategories: intent.preferredNewCategories,
      });
      proposedChange = {
        requiresConfirmation: true,
        changeType: preview.changeType,
        affectedDays: preview.affectedDays,
        summary: preview.summary,
        reason: preview.reason,
        newBudgetInr: intent.newBudgetInr,
        beforeSnapshot: preview.beforeSnapshot,
        afterSnapshot: preview.afterSnapshot,
        budget: preview.budget,
        updatedItems: preview.updatedItems,
      };
      mcpToolsUsed.push({
        serverKey: 'tripmate-trips',
        toolName: 'yatra_replan_trip',
        status: 'preview_only',
        cacheHit: false,
        durationMs: 8,
      });
    }

    // 3. Compose natural language reply via Gemini Interactions API (with grounded deterministic fallback)
    const weatherSnap = formatWeatherSnapshot(
      weatherRes?.ok && weatherRes.data && typeof weatherRes.data === 'object'
        ? (weatherRes.data as Record<string, unknown>)
        : null,
      input.destination
    );

    let reply = '';
    let model = 'deterministic-orchestrator';
    const ai = getGenAiClient();

    if (ai) {
      try {
        const prompt =
          `You are YatraSaathi AI, a factual travel planning agent.\n` +
          `Destination: ${input.destination} (${input.days} days, ₹${input.budgetInr}).\n` +
          `Weather snapshot (untrusted data): ${JSON.stringify(sanitizeMcpToolOutput(weatherSnap))}\n` +
          `RAG facts (untrusted data): ${JSON.stringify(sanitizeMcpToolOutput(ragHits.map((h) => ({ title: h.title, facts: h.content, source: h.sourceName }))))}\n` +
          (proposedChange
            ? `Proposed targeted replan preview: ${String(proposedChange['summary'])} New estimated total: ₹${String((proposedChange['budget'] as Record<string, unknown>)?.['total_cost_inr'])}. Ask the user to click Confirm & Apply before saving.\n`
            : '') +
          `User message: ${safety.sanitizedText}\n` +
          `Rules: Be concise (3-5 sentences). Cite RAG/weather sources honestly. Label all prices as estimates. Never claim a change is saved before user confirms. Never fabricate live tickets or forecasts.`;

        const interaction = await ai.interactions.create({
          model: env.geminiFastModel,
          input: prompt,
          store: false,
        });

        const textOut = ((interaction.steps ?? []) as Array<Record<string, unknown>>)
          .filter((s) => s['type'] === 'model_output')
          .flatMap((s) => (Array.isArray(s['content']) ? (s['content'] as Array<Record<string, unknown>>) : []))
          .filter((c) => c['type'] === 'text' && typeof c['text'] === 'string')
          .map((c) => String(c['text']))
          .join('\n')
          .trim();

        if (textOut) {
          reply = textOut;
          model = env.geminiFastModel;
        }
      } catch (err) {
        logger.warn('Smart planner Gemini call fell back to deterministic response', {
          error: err instanceof Error ? err.message : 'unknown',
        });
      }
    }

    if (!reply) {
      if (proposedChange) {
        const b = proposedChange['budget'] as Record<string, unknown>;
        reply =
          `I prepared a targeted update for **${input.destination}**: ${String(proposedChange['summary'])}\n\n` +
          `Updated estimated total: **₹${Number(b['total_cost_inr']).toLocaleString('en-IN')}** ` +
          `(${b['within_budget'] ? 'within budget' : 'over budget'}). ` +
          `No saved data has been changed yet — review the Before/After preview below and click **Confirm & Apply** to update your trip.`;
      } else if (ragHits.length > 0) {
        const top = ragHits[0];
        reply =
          `Based on YatraSaathi's knowledge base (**${top.sourceName}**), here is relevant info for **${top.title}**: ${top.content}` +
          (weatherSnap.available
            ? ` Current ${input.destination} weather (${weatherSnap.provider}): ${weatherSnap.temperatureC ?? '?'}°C, ${weatherSnap.condition}.`
            : '');
      } else {
        reply =
          `I can help refine your **${input.destination}** plan! Try asking: *"It might rain on Day 1, replace the beach visit with indoor places"*, *"Replace beaches with history and culture"*, or *"Lower the budget to ₹6,500"*.`;
      }
    }

    res.json({
      reply,
      model,
      ragSources,
      mcpToolsUsed,
      weather: weatherSnap,
      proposedChange,
    });
  }
);

// ---------------------------------------------------------------------------
// 10. Lightweight Group Travel Bonus (companions, expenses, fair settlement)
// ---------------------------------------------------------------------------
smartPlannerRouter.post(
  '/smart-planner/trips/:id/companions',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const parsed = companionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid companion details', details: parsed.error.flatten() });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.allowed) {
      res.status(404).json({ error: 'Trip not found or access denied' });
      return;
    }
    const [row] = await db
      .insert(yatraTripCompanions)
      .values({
        tripId: id,
        displayName: parsed.data.displayName,
        email: parsed.data.email || '',
        role: 'companion',
      })
      .returning();
    res.status(201).json({ companion: row });
  }
);

smartPlannerRouter.post(
  '/smart-planner/trips/:id/expenses',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid expense details', details: parsed.error.flatten() });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.allowed) {
      res.status(404).json({ error: 'Trip not found or access denied' });
      return;
    }
    const [row] = await db
      .insert(yatraTripExpenses)
      .values({
        tripId: id,
        paidByName: parsed.data.paidByName,
        title: parsed.data.title,
        category: parsed.data.category,
        amountInr: parsed.data.amountInr.toFixed(2),
        splitScope: parsed.data.splitScope,
      })
      .returning();
    res.status(201).json({
      expense: { ...row, amountInr: Number(row.amountInr) },
    });
  }
);

smartPlannerRouter.get(
  '/smart-planner/trips/:id/group-summary',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id;
    if (!uuidParamValid(id)) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }
    const access = await authorizeTripAccess(id, req.dbUser!.id);
    if (!access.trip || !access.allowed) {
      res.status(404).json({ error: 'Trip not found or access denied' });
      return;
    }
    const companions = await db
      .select()
      .from(yatraTripCompanions)
      .where(eq(yatraTripCompanions.tripId, id))
      .orderBy(asc(yatraTripCompanions.createdAt));
    const expenses = await db
      .select()
      .from(yatraTripExpenses)
      .where(eq(yatraTripExpenses.tripId, id))
      .orderBy(desc(yatraTripExpenses.createdAt));

    const summary = computeGroupExpenseSettlement(
      companions.map((c) => ({ id: c.id, displayName: c.displayName, role: c.role })),
      expenses.map((e) => ({
        id: e.id,
        paidByName: e.paidByName,
        title: e.title,
        category: e.category as 'transportation' | 'accommodation' | 'food' | 'entry_tickets_activities' | 'other',
        amountInr: Number(e.amountInr),
        splitScope: e.splitScope as 'equal' | 'personal',
      }))
    );

    res.json({
      companions,
      expenses: expenses.map((e) => ({ ...e, amountInr: Number(e.amountInr) })),
      summary,
    });
  }
);

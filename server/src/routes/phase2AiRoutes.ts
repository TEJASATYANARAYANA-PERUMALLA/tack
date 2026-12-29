import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { runMcpOrchestratedChat } from '../mcp/mcpOrchestrator.ts';
import {
  appendConversationMessage,
  createUserConversation,
  createUserPriceAlert,
  deleteUserAiPreference,
  deleteUserConversation,
  deleteUserPriceAlert,
  getAdminAiIntelligenceOverview,
  getConversationWithMessages,
  getPriceIntelligence,
  getUserAiPreferences,
  listBudgetScenarios,
  listItineraryVersions,
  listUserConversations,
  listUserPriceAlerts,
  logPhase2AiUsage,
  renameUserConversation,
  saveBudgetScenario,
  saveItineraryVersion,
  upsertUserAiPreferences,
} from '../services/aiIntelligenceService.ts';
import {
  calculateSmartBudget,
  type BudgetTravelStyle,
} from '../services/budgetIntelligenceService.ts';
import {
  diffItineraryVersions,
  optimizeDayStops,
} from '../services/itineraryOptimizerService.ts';

export const phase2AiRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI intelligence rate limit reached. Please wait a moment.' },
});

const budgetStyleEnum = z.enum([
  'budget',
  'backpacking',
  'mid-range',
  'luxury',
  'adventure',
  'family',
  'romantic',
  'pilgrimage',
  'cultural',
  'nature',
  'wildlife',
  'business',
  'solo',
]);

const budgetEstimateSchema = z.object({
  destination: z.string().trim().min(2).max(120),
  days: z.number().int().min(1).max(30).default(4),
  adults: z.number().int().min(1).max(12).default(2),
  children: z.number().int().min(0).max(10).default(0),
  style: budgetStyleEnum.default('mid-range'),
  currency: z.string().trim().length(3).default('INR'),
  targetBudget: z.number().positive().max(100_000_000).nullable().optional(),
});

const optimizeSchema = z.object({
  stops: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(120),
        lat: z.number().finite().min(-90).max(90),
        lng: z.number().finite().min(-180).max(180),
        durationMins: z.number().int().min(15).max(480).optional(),
        category: z.enum(['indoor', 'outdoor', 'temple', 'food', 'transit', 'hotel']).optional(),
        notes: z.string().max(300).optional(),
      })
    )
    .max(25),
  pace: z.enum(['relaxed', 'moderate', 'packed']).optional(),
  wetWeather: z.boolean().optional(),
  accessibilityRequired: z.boolean().optional(),
});

const saveVersionSchema = z.object({
  tripId: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  daysCount: z.number().int().min(1).max(30),
  estimatedCostInr: z.number().min(0).max(100_000_000),
  optimizationSummary: z.string().max(500).default(''),
  scheduleJson: z.array(z.record(z.string(), z.unknown())).max(60),
});

const saveScenarioSchema = z.object({
  name: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  days: z.number().int().min(1).max(30),
  travelers: z.number().int().min(1).max(20),
  currency: z.string().trim().length(3).default('INR'),
  style: z.string().trim().min(2).max(40),
  totalEstimated: z.number().min(0).max(100_000_000),
  breakdownJson: z.record(z.string(), z.number()),
  sourceLabel: z.string().max(200).default('Estimated reference calculation (not live pricing)'),
});

const createAlertSchema = z.object({
  mode: z.enum(['flight', 'hotel', 'train', 'bus']).default('flight'),
  origin: z.string().trim().max(80).optional(),
  destination: z.string().trim().min(2).max(120),
  travelDate: z.string().trim().max(40).optional(),
  targetAmount: z.number().positive().max(100_000_000),
  currency: z.string().trim().length(3).default('INR'),
});

// ---------------------------------------------------------------------------
// Conversations (strictly authenticated & isolated per user)
// ---------------------------------------------------------------------------
phase2AiRouter.get(
  '/ai/conversations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const items = await listUserConversations(req.dbUser!.id);
    res.json({ conversations: items });
  })
);

phase2AiRouter.post(
  '/ai/conversations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        title: z.string().trim().max(120).optional(),
        tripId: z.string().uuid().nullable().optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid conversation fields.' });
      return;
    }
    const created = await createUserConversation({
      userId: req.dbUser!.id,
      title: parsed.data.title,
      tripId: parsed.data.tripId,
    });
    res.status(201).json({ conversation: created });
  })
);

phase2AiRouter.get(
  '/ai/conversations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const found = await getConversationWithMessages(req.dbUser!.id, idParsed.data);
    if (!found) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json(found);
  })
);

phase2AiRouter.post(
  '/ai/conversations/:id/messages',
  aiLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    const bodyParsed = z.object({ content: z.string().trim().min(2).max(1600) }).safeParse(req.body);
    if (!idParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid conversation ID or message content.' });
      return;
    }
    const conv = await getConversationWithMessages(req.dbUser!.id, idParsed.data);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const userMsg = await appendConversationMessage({
      userId: req.dbUser!.id,
      sessionId: idParsed.data,
      role: 'user',
      content: bodyParsed.data.content,
    });

    // Load user personalization context (strictly own preferences)
    const prefs = await getUserAiPreferences(req.dbUser!.id);
    const prefHint =
      Object.keys(prefs).length > 0
        ? ` [User preferences: ${JSON.stringify(prefs).slice(0, 300)}]`
        : '';

    const started = Date.now();
    const orch = await runMcpOrchestratedChat({
      message: `${bodyParsed.data.content}${prefHint}`,
      caller: {
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        isAdmin: req.dbUser!.canonicalRole === 'ADMIN' || req.dbUser!.role === 'admin',
        source: 'agent',
      },
      ip: req.ip,
    });
    const latencyMs = Date.now() - started;

    const assistantMsg = await appendConversationMessage({
      userId: req.dbUser!.id,
      sessionId: idParsed.data,
      role: 'assistant',
      content: orch.reply,
      toolsUsed: orch.mcpToolsUsed.map((t) => ({ name: t.toolName, status: t.status })),
    });

    if (conv.messages.length === 0) {
      await renameUserConversation(
        req.dbUser!.id,
        idParsed.data,
        bodyParsed.data.content.slice(0, 60)
      );
    }

    void logPhase2AiUsage({
      userId: req.dbUser!.id,
      model: orch.model,
      feature: 'phase2_conversation',
      status: orch.model === 'safety-guard' ? 'blocked' : orch.degraded ? 'degraded' : 'ok',
      toolsInvokedCount: orch.mcpToolsUsed.length,
      latencyMs,
    });

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      model: orch.model,
      degraded: orch.degraded,
      ragSources: orch.ragSources,
      mcpToolsUsed: orch.mcpToolsUsed,
    });
  })
);

phase2AiRouter.patch(
  '/ai/conversations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    const bodyParsed = z.object({ title: z.string().trim().min(1).max(120) }).safeParse(req.body);
    if (!idParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid conversation ID or title.' });
      return;
    }
    const updated = await renameUserConversation(req.dbUser!.id, idParsed.data, bodyParsed.data.title);
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation: updated });
  })
);

phase2AiRouter.delete(
  '/ai/conversations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const deleted = await deleteUserConversation(req.dbUser!.id, idParsed.data);
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true, deleted: true });
  })
);

// ---------------------------------------------------------------------------
// Personalization Preferences
// ---------------------------------------------------------------------------
phase2AiRouter.get(
  '/ai/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const preferences = await getUserAiPreferences(req.dbUser!.id);
    res.json({ preferences });
  })
);

phase2AiRouter.put(
  '/ai/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z.record(z.string(), z.unknown()).safeParse(req.body?.preferences ?? req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preferences payload.' });
      return;
    }
    const saved = await upsertUserAiPreferences(req.dbUser!.id, parsed.data);
    res.json({ ok: true, preferences: saved });
  })
);

phase2AiRouter.delete(
  '/ai/preferences/:key',
  requireAuth,
  asyncHandler(async (req, res) => {
    const key = String(req.params['key'] ?? '');
    const deleted = await deleteUserAiPreference(req.dbUser!.id, key);
    res.json({ ok: true, deleted });
  })
);

// ---------------------------------------------------------------------------
// Smart Budget Intelligence
// ---------------------------------------------------------------------------
phase2AiRouter.post(
  '/ai/budget/estimate',
  aiLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = budgetEstimateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid budget estimate parameters.' });
      return;
    }
    const estimate = await calculateSmartBudget({
      ...parsed.data,
      style: parsed.data.style as BudgetTravelStyle,
    });
    res.json(estimate);
  })
);

phase2AiRouter.get(
  '/ai/budget/scenarios',
  requireAuth,
  asyncHandler(async (req, res) => {
    const scenarios = await listBudgetScenarios(req.dbUser!.id);
    res.json({ scenarios });
  })
);

phase2AiRouter.post(
  '/ai/budget/scenarios',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = saveScenarioSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid budget scenario.' });
      return;
    }
    const scenario = await saveBudgetScenario({
      userId: req.dbUser!.id,
      ...parsed.data,
    });
    res.status(201).json({ scenario });
  })
);

// ---------------------------------------------------------------------------
// Itinerary Optimizer & Version History
// ---------------------------------------------------------------------------
phase2AiRouter.post(
  '/ai/itinerary/optimize',
  aiLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = optimizeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid itinerary stops payload.' });
      return;
    }
    res.json(optimizeDayStops(parsed.data));
  })
);

phase2AiRouter.get(
  '/ai/itinerary/versions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripId = typeof req.query['tripId'] === 'string' ? req.query['tripId'] : undefined;
    const versions = await listItineraryVersions(req.dbUser!.id, tripId);
    let latestDiff = null;
    if (versions.length >= 2) {
      latestDiff = diffItineraryVersions(
        {
          label: versions[1].label,
          estimatedCostInr: Number(versions[1].estimatedCostInr),
          daysCount: versions[1].daysCount,
          scheduleJson: versions[1].scheduleJson,
        },
        {
          label: versions[0].label,
          estimatedCostInr: Number(versions[0].estimatedCostInr),
          daysCount: versions[0].daysCount,
          scheduleJson: versions[0].scheduleJson,
        }
      );
    }
    res.json({ versions, latestDiff });
  })
);

phase2AiRouter.post(
  '/ai/itinerary/versions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = saveVersionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid itinerary version payload.' });
      return;
    }
    const version = await saveItineraryVersion({
      userId: req.dbUser!.id,
      ...parsed.data,
    });
    res.status(201).json({ version });
  })
);

// ---------------------------------------------------------------------------
// Price Intelligence & Alerts (never fabricates history)
// ---------------------------------------------------------------------------
phase2AiRouter.get(
  '/ai/price-intelligence',
  aiLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const mode = typeof req.query['mode'] === 'string' ? req.query['mode'] : 'flight';
    const destination =
      typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';
    const origin = typeof req.query['origin'] === 'string' ? req.query['origin'].trim() : undefined;
    if (destination.length < 2) {
      res.status(400).json({ error: 'Destination query parameter is required.' });
      return;
    }
    const data = await getPriceIntelligence({ mode, destination, origin });
    res.json(data);
  })
);

phase2AiRouter.get(
  '/ai/price-alerts',
  requireAuth,
  asyncHandler(async (req, res) => {
    const alerts = await listUserPriceAlerts(req.dbUser!.id);
    res.json({ alerts });
  })
);

phase2AiRouter.post(
  '/ai/price-alerts',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = createAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid price alert fields.' });
      return;
    }
    const alert = await createUserPriceAlert({
      userId: req.dbUser!.id,
      ...parsed.data,
    });
    res.status(201).json({ alert });
  })
);

phase2AiRouter.delete(
  '/ai/price-alerts/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Invalid alert ID.' });
      return;
    }
    const deleted = await deleteUserPriceAlert(req.dbUser!.id, idParsed.data);
    if (!deleted) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    res.json({ ok: true, deleted: true });
  })
);

// ---------------------------------------------------------------------------
// Admin-Only AI Intelligence Monitoring Overview
// ---------------------------------------------------------------------------
phase2AiRouter.get(
  '/admin/ai/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const overview = await getAdminAiIntelligenceOverview();
    res.json(overview);
  })
);

import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  aiUsageLogs,
  translationHistory,
  travelChecklists,
  travelReminders,
} from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';
import { optionalAuth, requireAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { validateLandmarkImageUpload } from '../security/aiSecurity.ts';
import {
  OFFLINE_PHRASEBOOK,
  SUPPORTED_COMPANION_LANGUAGES,
  analyzeCompanionCameraImage,
  buildSmartChecklistItems,
  companionEventBus,
  emitCompanionUpdate,
  getAdminCompanionOverview,
  getCompanionDashboardSummary,
  isSupportedCompanionLanguage,
  translateTravelText,
} from '../services/phase4CompanionService.ts';

export const phase4CompanionRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const aiCompanionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many companion AI requests. Please wait a moment.' },
});

const translateSchema = z.object({
  text: z.string().trim().min(1).max(1200),
  sourceLang: z.string().trim().min(2).max(10).default('auto'),
  targetLang: z.string().trim().min(2).max(10).default('en'),
  modality: z.enum(['text', 'voice', 'camera']).default('text'),
  saveHistory: z.boolean().default(true),
});

const cameraSchema = z.object({
  mode: z.enum(['landmark', 'sign', 'menu', 'object']).default('landmark'),
  mimeType: z.string().trim().min(6).max(40),
  base64Data: z.string().min(20),
  targetLang: z.string().trim().min(2).max(10).default('en'),
  optionalHint: z.string().trim().max(120).optional(),
  userConsentToProcess: z.literal(true),
});

const reminderSchema = z.object({
  title: z.string().trim().min(2).max(140),
  category: z
    .enum(['departure', 'checkin', 'hotel', 'document_expiry', 'visa', 'packing', 'budget', 'safety_checkin'])
    .default('departure'),
  dueAt: z.string().datetime(),
  timezone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
  notes: z.string().trim().max(400).optional(),
  tripId: z.string().uuid().nullable().optional(),
});

const reminderPatchSchema = z.object({
  status: z.enum(['pending', 'snoozed', 'completed']).optional(),
  dueAt: z.string().datetime().optional(),
  title: z.string().trim().min(2).max(140).optional(),
});

const checklistGenerateSchema = z.object({
  title: z.string().trim().min(2).max(120).default('Trip Preparation Checklist'),
  destination: z.string().trim().max(120).default(''),
  tripStyle: z.string().trim().max(40).default('general'),
  isInternational: z.boolean().default(false),
  wetWeather: z.boolean().default(false),
  coldWeather: z.boolean().default(false),
  save: z.boolean().default(true),
});

const checklistUpdateSchema = z.object({
  itemsJson: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(200),
        category: z.string().trim().min(1).max(60),
        checked: z.boolean(),
      })
    )
    .max(80),
});

const uuidSchema = z.string().uuid();

// ---------------------------------------------------------------------------
// 1. Public Language Capabilities & Offline Phrasebook
// ---------------------------------------------------------------------------
phase4CompanionRouter.get('/companion/languages', (_req, res) => {
  res.json({
    languages: SUPPORTED_COMPANION_LANGUAGES,
    voiceNote:
      'Speech-to-text and pronunciation playback depend on browser Web Speech API support; text fallback is always available.',
  });
});

phase4CompanionRouter.get('/companion/phrasebook', (_req, res) => {
  res.json({
    phrases: OFFLINE_PHRASEBOOK,
    languages: SUPPORTED_COMPANION_LANGUAGES.filter((l) =>
      ['en', 'hi', 'te', 'ta', 'fr', 'es', 'de', 'ja', 'ar'].includes(l.code)
    ),
    offlineReady: true,
  });
});

// ---------------------------------------------------------------------------
// 2. Unified Companion Summary (owner-scoped real records only)
// ---------------------------------------------------------------------------
phase4CompanionRouter.get(
  '/companion/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const summary = await getCompanionDashboardSummary(req.dbUser!.id);
    res.json(summary);
  })
);

// ---------------------------------------------------------------------------
// 3. Multilingual Travel Translator & History
// ---------------------------------------------------------------------------
phase4CompanionRouter.post(
  '/companion/translate',
  aiCompanionLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const parsed = translateSchema.safeParse(req.body);
    if (!parsed.success || !isSupportedCompanionLanguage(parsed.data.targetLang)) {
      res.status(400).json({ error: 'Provide valid text (1–1200 chars) and supported target language code.' });
      return;
    }

    const out = await translateTravelText({
      text: parsed.data.text,
      sourceLang: parsed.data.sourceLang,
      targetLang: parsed.data.targetLang,
    });

    if (req.dbUser && parsed.data.saveHistory) {
      await db.insert(translationHistory).values({
        userId: req.dbUser.id,
        sourceText: parsed.data.text,
        translatedText: out.translatedText,
        sourceLang: out.detectedLanguage,
        targetLang: parsed.data.targetLang,
        modality: parsed.data.modality,
        pronunciation: out.pronunciation,
        provider: out.provider,
      });
    }

    try {
      await db.insert(aiUsageLogs).values({
        userId: req.dbUser?.id ?? null,
        provider: 'gemini',
        model: out.provider,
        feature: 'companion_translate',
        status: out.provider.includes('fallback') ? 'ok' : 'ok',
        toolsInvokedCount: 0,
        redactionCount: 0,
        latencyMs: Math.max(0, Date.now() - started),
        safeErrorCode: '',
      });
    } catch {
      // Non-blocking
    }

    res.json(out);
  })
);

phase4CompanionRouter.get(
  '/companion/translations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(translationHistory)
      .where(eq(translationHistory.userId, req.dbUser!.id))
      .orderBy(desc(translationHistory.createdAt))
      .limit(30);
    res.json({ translations: rows });
  })
);

phase4CompanionRouter.delete(
  '/companion/translations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idCheck = uuidSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid translation id.' });
      return;
    }
    const [deleted] = await db
      .delete(translationHistory)
      .where(and(eq(translationHistory.id, idCheck.data), eq(translationHistory.userId, req.dbUser!.id)))
      .returning({ id: translationHistory.id });
    if (!deleted) {
      res.status(404).json({ error: 'Translation record not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// 4. AI Camera (Landmark, Signboard Translation, Menu Assistant, Object)
// ---------------------------------------------------------------------------
phase4CompanionRouter.post(
  '/companion/camera-analyze',
  requireAuth,
  aiCompanionLimiter,
  asyncHandler(async (req, res) => {
    const started = Date.now();
    const parsed = cameraSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Explicit consent, valid mode, and image upload are required.' });
      return;
    }

    const validated = validateLandmarkImageUpload({
      mimeType: parsed.data.mimeType,
      base64Data: parsed.data.base64Data,
    });
    if (!validated.valid || !validated.cleanBase64 || !validated.mimeType) {
      res.status(400).json({ error: validated.error ?? 'Invalid image upload.' });
      return;
    }

    try {
      const out = await analyzeCompanionCameraImage({
        mode: parsed.data.mode,
        mimeType: validated.mimeType,
        base64Data: validated.cleanBase64,
        targetLang: parsed.data.targetLang,
        optionalHint: parsed.data.optionalHint,
      });

      if (!out.ok) {
        res.status(503).json({ error: out.message, status: out.status });
        return;
      }

      try {
        await db.insert(aiUsageLogs).values({
          userId: req.dbUser!.id,
          provider: 'gemini',
          model: out.model,
          feature: 'companion_camera',
          status: 'ok',
          toolsInvokedCount: 0,
          redactionCount: 0,
          latencyMs: Math.max(0, Date.now() - started),
          safeErrorCode: '',
        });
      } catch {
        // Non-blocking
      }

      res.json(out);
    } catch {
      try {
        await db.insert(aiUsageLogs).values({
          userId: req.dbUser!.id,
          provider: 'gemini',
          model: env.geminiFastModel,
          feature: 'companion_camera',
          status: 'error',
          toolsInvokedCount: 0,
          redactionCount: 0,
          latencyMs: Math.max(0, Date.now() - started),
          safeErrorCode: 'camera_analysis_failed',
        });
      } catch {
        // Non-blocking
      }
      res.status(502).json({ error: 'Image analysis temporarily unavailable. Please retry.' });
    }
  })
);

// ---------------------------------------------------------------------------
// 4b. Real-Time SSE Stream (authenticated, server-pushed snapshots + heartbeat)
// ---------------------------------------------------------------------------
phase4CompanionRouter.get(
  '/companion/stream',
  requireAuth,
  (req: Request, res: Response) => {
    const authReq = req as AuthRequest;
    const userId = authReq.dbUser!.id;

    res.setTimeout(0);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    const sendEvent = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const pushSnapshot = async () => {
      try {
        const snapshot = await getCompanionDashboardSummary(userId);
        sendEvent('companion:snapshot', snapshot);
      } catch {
        sendEvent('companion:heartbeat', { serverTime: new Date().toISOString() });
      }
    };

    void pushSnapshot();

    const channel = `user:${userId}`;
    const onUpdate = () => {
      void pushSnapshot();
    };
    companionEventBus.on(channel, onUpdate);

    const heartbeat = setInterval(() => {
      sendEvent('companion:heartbeat', { serverTime: new Date().toISOString() });
    }, 25000);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      companionEventBus.off(channel, onUpdate);
      if (!res.writableEnded) res.end();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  }
);

// ---------------------------------------------------------------------------
// 5. Smart Travel Reminders (owner-scoped timezone-aware CRUD)
// ---------------------------------------------------------------------------
phase4CompanionRouter.get(
  '/companion/reminders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(travelReminders)
      .where(eq(travelReminders.userId, req.dbUser!.id))
      .orderBy(travelReminders.dueAt)
      .limit(100);
    res.json({ reminders: rows, serverTime: new Date().toISOString() });
  })
);

phase4CompanionRouter.post(
  '/companion/reminders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid title, category, due date/time, and timezone.' });
      return;
    }
    const [created] = await db
      .insert(travelReminders)
      .values({
        userId: req.dbUser!.id,
        tripId: parsed.data.tripId ?? null,
        title: parsed.data.title,
        category: parsed.data.category,
        dueAt: new Date(parsed.data.dueAt),
        timezone: parsed.data.timezone,
        notes: parsed.data.notes ?? '',
        status: 'pending',
      })
      .returning();
    emitCompanionUpdate(req.dbUser!.id);
    res.status(201).json({ reminder: created });
  })
);

phase4CompanionRouter.patch(
  '/companion/reminders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idCheck = uuidSchema.safeParse(req.params['id']);
    const parsed = reminderPatchSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid reminder update payload.' });
      return;
    }
    const updates: Partial<typeof travelReminders.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.status) updates.status = parsed.data.status;
    if (parsed.data.dueAt) updates.dueAt = new Date(parsed.data.dueAt);
    if (parsed.data.title) updates.title = parsed.data.title;

    const [updated] = await db
      .update(travelReminders)
      .set(updates)
      .where(and(eq(travelReminders.id, idCheck.data), eq(travelReminders.userId, req.dbUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    emitCompanionUpdate(req.dbUser!.id);
    res.json({ reminder: updated });
  })
);

phase4CompanionRouter.delete(
  '/companion/reminders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idCheck = uuidSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid reminder id.' });
      return;
    }
    const [deleted] = await db
      .delete(travelReminders)
      .where(and(eq(travelReminders.id, idCheck.data), eq(travelReminders.userId, req.dbUser!.id)))
      .returning({ id: travelReminders.id });
    if (!deleted) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    emitCompanionUpdate(req.dbUser!.id);
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// 6. Pre-Trip Packing & Preparation Checklists
// ---------------------------------------------------------------------------
phase4CompanionRouter.post(
  '/companion/checklists/generate',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = checklistGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checklist request.' });
      return;
    }
    const items = buildSmartChecklistItems({
      isInternational: parsed.data.isInternational,
      tripStyle: parsed.data.tripStyle,
      wetWeather: parsed.data.wetWeather,
      coldWeather: parsed.data.coldWeather,
    });

    if (req.dbUser && parsed.data.save) {
      const [created] = await db
        .insert(travelChecklists)
        .values({
          userId: req.dbUser.id,
          title: parsed.data.title,
          destination: parsed.data.destination,
          tripStyle: parsed.data.tripStyle,
          isInternational: parsed.data.isInternational,
          itemsJson: items,
        })
        .returning();
      emitCompanionUpdate(req.dbUser.id);
      res.status(201).json({ checklist: created, items });
      return;
    }

    res.json({ checklist: null, items });
  })
);

phase4CompanionRouter.get(
  '/companion/checklists',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await db
      .select()
      .from(travelChecklists)
      .where(eq(travelChecklists.userId, req.dbUser!.id))
      .orderBy(desc(travelChecklists.updatedAt))
      .limit(30);
    res.json({ checklists: rows });
  })
);

phase4CompanionRouter.patch(
  '/companion/checklists/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idCheck = uuidSchema.safeParse(req.params['id']);
    const parsed = checklistUpdateSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid checklist update payload.' });
      return;
    }
    const [updated] = await db
      .update(travelChecklists)
      .set({ itemsJson: parsed.data.itemsJson, updatedAt: new Date() })
      .where(and(eq(travelChecklists.id, idCheck.data), eq(travelChecklists.userId, req.dbUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Checklist not found.' });
      return;
    }
    emitCompanionUpdate(req.dbUser!.id);
    res.json({ checklist: updated });
  })
);

phase4CompanionRouter.delete(
  '/companion/checklists/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const idCheck = uuidSchema.safeParse(req.params['id']);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid checklist id.' });
      return;
    }
    const [deleted] = await db
      .delete(travelChecklists)
      .where(and(eq(travelChecklists.id, idCheck.data), eq(travelChecklists.userId, req.dbUser!.id)))
      .returning({ id: travelChecklists.id });
    if (!deleted) {
      res.status(404).json({ error: 'Checklist not found.' });
      return;
    }
    emitCompanionUpdate(req.dbUser!.id);
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// 7. Admin Smart Travel Companion Monitoring (aggregate counts only, zero PII/secrets)
// ---------------------------------------------------------------------------
phase4CompanionRouter.get(
  '/admin/companion/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const overview = await getAdminCompanionOverview();
    res.json(overview);
  })
);

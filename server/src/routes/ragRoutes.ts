import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import { mcpServers, mcpTools, ragKnowledgeChunks } from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { ensureRagKnowledgeSeeded } from '../services/mapRagService.ts';
import {
  deleteRagDocumentChunk,
  ingestRagDocument,
  listRagDocuments,
  searchRagWithMetadata,
  updateRagDocumentChunk,
} from '../services/ragAdminService.ts';

export const ragRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const ragSearchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many knowledge search requests. Please try again shortly.' },
});

const ingestDocSchema = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(20).max(40000),
  country: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  entityType: z.enum(['guide', 'city', 'attraction', 'temple', 'policy', 'safety', 'faq', 'cultural']).default('guide'),
  sourceName: z.string().trim().min(2).max(120),
  sourceUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .refine((v) => !v || /^https:\/\//i.test(v), 'Source URL must use HTTPS.'),
});

const updateChunkSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  content: z.string().trim().min(10).max(12000).optional(),
  country: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  sourceName: z.string().trim().min(2).max(120).optional(),
  sourceUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .refine((v) => !v || /^https:\/\//i.test(v), 'Source URL must use HTTPS.'),
});

/**
 * Safe public Phase 1 health & readiness snapshot (booleans only — ZERO secrets).
 */
ragRouter.get(
  '/health/phase1',
  asyncHandler(async (_req, res) => {
    const [ragCount, mcpCounts] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(ragKnowledgeChunks),
      db
        .select({
          totalServers: sql<number>`count(*)::int`,
          connectedServers: sql<number>`count(*) filter (where ${mcpServers.lastStatus} = 'connected')::int`,
        })
        .from(mcpServers),
    ]);
    const [toolCount] = await db.select({ count: sql<number>`count(*)::int` }).from(mcpTools);

    res.json({
      status: 'ok',
      phase: 'Phase 1',
      timestamp: new Date().toISOString(),
      rag: {
        chunksIndexed: ragCount[0]?.count ?? 0,
        retriever: 'postgresql-hybrid-lexical+optional-gemini-embedding',
      },
      mcp: {
        serversRegistered: mcpCounts[0]?.totalServers ?? 0,
        serversConnected: mcpCounts[0]?.connectedServers ?? 0,
        toolsDiscovered: toolCount?.count ?? 0,
      },
      providersConfigured: {
        geminiAi: Boolean(env.geminiApiKey),
        openMeteoWeather: true,
        openFreeMapAndOsrm: true,
        youtubeDataApi: Boolean(env.providers.youtubeApiKey),
        vimeoApi: Boolean(env.providers.vimeoAccessToken),
        razorpayPayments: Boolean(env.providers.razorpayKeyId && env.providers.razorpayKeySecret),
        googleMapsServer: Boolean(process.env['GOOGLE_MAPS_SERVER_KEY'] || process.env['GOOGLE_MAPS_SERVER_API_KEY']),
        duffelFlights: Boolean(process.env['DUFFEL_API_KEY']),
        amadeusTravel: Boolean(process.env['AMADEUS_CLIENT_ID'] && process.env['AMADEUS_CLIENT_SECRET']),
        viatorActivities: Boolean(process.env['VIATOR_API_KEY']),
        bookingHotels: Boolean(process.env['BOOKING_API_TOKEN']),
      },
    });
  })
);

/**
 * Safe public metadata-filtered RAG search with source attribution.
 */
ragRouter.get(
  '/rag/search',
  ragSearchLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const country = typeof req.query['country'] === 'string' ? req.query['country'].trim() : undefined;
    const city = typeof req.query['city'] === 'string' ? req.query['city'].trim() : undefined;
    const limit = Number(req.query['limit'] ?? 6);
    if (q.length < 2) {
      res.status(400).json({ error: 'Query parameter "q" must be at least 2 characters.' });
      return;
    }
    const result = await searchRagWithMetadata({ q, country, city, limit });
    res.json(result);
  })
);

/**
 * Admin-only RAG document listing, filters & coverage stats.
 */
ragRouter.get(
  '/admin/rag/documents',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const country = typeof req.query['country'] === 'string' ? req.query['country'] : undefined;
    const city = typeof req.query['city'] === 'string' ? req.query['city'] : undefined;
    const entityType = typeof req.query['entityType'] === 'string' ? req.query['entityType'] : undefined;
    const limit = Number(req.query['limit'] ?? 30);
    const offset = Number(req.query['offset'] ?? 0);
    const data = await listRagDocuments({ q, country, city, entityType, limit, offset });
    res.json(data);
  })
);

/**
 * Admin-only RAG document ingest with validation, chunking, dedup, prompt-safety check & optional embedding.
 */
ragRouter.post(
  '/admin/rag/documents',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = ingestDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid RAG document payload.',
        issues: parsed.error.issues.map((i) => i.message),
      });
      return;
    }
    const result = await ingestRagDocument({
      ...parsed.data,
      createdByEmail: req.dbUser?.email ?? 'admin',
    });
    if (!result.ok) {
      res.status(400).json({ error: result.blockedReason ?? 'Document ingestion rejected.' });
      return;
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  })
);

ragRouter.patch(
  '/admin/rag/documents/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    const bodyParsed = updateChunkSchema.safeParse(req.body);
    if (!idParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid document ID or update fields.' });
      return;
    }
    try {
      const updated = await updateRagDocumentChunk(idParsed.data, bodyParsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Knowledge chunk not found.' });
        return;
      }
      res.json({ ok: true, item: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
    }
  })
);

ragRouter.delete(
  '/admin/rag/documents/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const idParsed = z.string().uuid().safeParse(req.params['id']);
    if (!idParsed.success) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const deleted = await deleteRagDocumentChunk(idParsed.data);
    if (!deleted) {
      res.status(404).json({ error: 'Knowledge chunk not found.' });
      return;
    }
    res.json({ ok: true, deleted: true });
  })
);

ragRouter.post(
  '/admin/rag/reseed',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await ensureRagKnowledgeSeeded(true);
    res.json({ ok: true, ...result });
  })
);

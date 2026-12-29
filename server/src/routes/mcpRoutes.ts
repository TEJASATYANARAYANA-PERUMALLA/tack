import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { mcpConnectionManager } from '../mcp/mcpConnectionManager.ts';
import { runMcpOrchestratedChat } from '../mcp/mcpOrchestrator.ts';
import {
  ALLOWED_AUTH_ENV_VARS,
  ALLOWED_STDIO_SERVERS,
  getApprovedRemoteMcpHosts,
  type McpCallerContext,
  validateAuthEnvVarName,
} from '../mcp/mcpSecurity.ts';

export const mcpRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const mcpAssistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'MCP assistant rate limit reached. Please try again shortly.' },
});

const mcpAdminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admin MCP requests. Please wait a moment.' },
});

const assistantBodySchema = z.object({
  message: z.string().trim().min(2).max(1200),
});

const addServerSchema = z.object({
  serverKey: z.string().trim().min(3).max(64),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).default(''),
  category: z
    .enum([
      'weather',
      'places_maps',
      'youtube',
      'knowledge',
      'trips',
      'currency',
      'transport',
      'all',
    ])
    .default('weather'),
  transportType: z.enum(['stdio', 'streamable_http']),
  endpointUrl: z.string().trim().max(500).optional(),
  stdioCommandKey: z.string().trim().max(80).optional(),
  authEnvVar: z.string().trim().max(80).optional(),
  allowedHosts: z.array(z.string().trim().max(120)).max(10).optional(),
  timeoutMs: z.number().int().min(2000).max(20000).optional(),
});

const toggleServerSchema = z.object({
  enabled: z.boolean(),
});

const executeTestSchema = z.object({
  toolName: z.string().trim().min(2).max(80),
  args: z.record(z.string(), z.unknown()).default({}),
  confirmed: z.boolean().optional(),
});

const serverKeyParamSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9_-]+$/i, 'Invalid server key format.');

const CONFIRMATION_TOOLS = new Set(['places_save_bookmark']);

function toCaller(req: AuthRequest, source: McpCallerContext['source']): McpCallerContext {
  return {
    userId: req.dbUser?.id ?? null,
    userEmail: req.dbUser?.email ?? null,
    isAdmin: Boolean(
      req.dbUser && (req.dbUser.canonicalRole === 'ADMIN' || req.dbUser.role === 'admin')
    ),
    source,
  };
}

function toActor(req: AuthRequest): { userId: string; userEmail: string } {
  return {
    userId: req.dbUser?.id ?? 'unknown',
    userEmail: req.dbUser?.email ?? 'unknown',
  };
}

/**
 * Public / signed-in safe capability list (never exposes secrets, internal URLs, or admin controls).
 */
mcpRouter.get(
  '/mcp/capabilities',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const overview = await mcpConnectionManager.getAdminOverview();
    const publicDomains = overview
      .filter((s) => s.isBuiltIn && s.enabled)
      .map((s) => ({
        serverKey: s.serverKey,
        name: s.name,
        category: s.category,
        transportType: s.transportType,
        authStatus: s.authStatus,
        status: s.lastStatus,
        toolsCount: s.toolsCount,
        resourcesCount: s.resourcesCount,
        promptsCount: s.promptsCount,
        tools: s.tools.map((t) => ({
          toolName: t.toolName,
          description: t.description,
          requiresAuth: t.requiresAuth,
          requiresConfirmation: t.requiresConfirmation,
        })),
      }));

    res.json({
      protocol: 'Model Context Protocol (MCP)',
      sdkPackage: '@modelcontextprotocol/sdk',
      domains: publicDomains,
      credentials: {
        youtubeConfigured: validateAuthEnvVarName('YOUTUBE_API_KEY').configured,
        vimeoConfigured: validateAuthEnvVarName('VIMEO_ACCESS_TOKEN').configured,
      },
    });
  })
);

/**
 * Gemini + RAG + MCP orchestrated travel assistant.
 */
mcpRouter.post(
  '/mcp/assistant',
  mcpAssistantLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = assistantBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid message (2–1200 characters).' });
      return;
    }

    const result = await runMcpOrchestratedChat({
      message: parsed.data.message,
      caller: toCaller(req, 'agent'),
      ip: req.ip,
    });

    res.json(result);
  })
);

/**
 * Admin-only MCP Server overview & allowlist metadata.
 */
mcpRouter.get(
  '/admin/mcp/servers',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const servers = await mcpConnectionManager.getAdminOverview();
    res.json({
      servers,
      allowlist: {
        allowedStdioKeys: Object.entries(ALLOWED_STDIO_SERVERS).map(([key, val]) => ({
          key,
          label: val.label,
          description: val.description,
        })),
        approvedHosts: Array.from(getApprovedRemoteMcpHosts()).sort(),
        allowedAuthEnvVars: Array.from(ALLOWED_AUTH_ENV_VARS).sort(),
      },
      summary: {
        totalServers: servers.length,
        connectedServers: servers.filter((s) => s.connectedInMemory || s.lastStatus === 'connected').length,
        awaitingCredentials: servers.filter((s) => s.authStatus === 'MISSING_CREDENTIALS').length,
        disabledServers: servers.filter((s) => !s.enabled).length,
        totalTools: servers.reduce((acc, s) => acc + s.toolsCount, 0),
        totalResources: servers.reduce((acc, s) => acc + s.resourcesCount, 0),
        totalPrompts: servers.reduce((acc, s) => acc + s.promptsCount, 0),
        totalCalls: servers.reduce((acc, s) => acc + s.usage.totalCalls, 0),
        totalErrors: servers.reduce((acc, s) => acc + s.usage.errors, 0),
      },
    });
  })
);

/**
 * Admin-only: register an approved stdio or HTTPS Streamable HTTP MCP server.
 */
mcpRouter.post(
  '/admin/mcp/servers',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = addServerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid MCP server configuration.',
        issues: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const created = await mcpConnectionManager.addApprovedServer(parsed.data, toActor(req));
      res.status(201).json({
        server: {
          id: created.id,
          serverKey: created.serverKey,
          name: created.name,
          category: created.category,
          transportType: created.transportType,
          enabled: created.enabled,
          lastStatus: created.lastStatus,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register MCP server.',
      });
    }
  })
);

mcpRouter.post(
  '/admin/mcp/servers/:serverKey/connect',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const result = await mcpConnectionManager.connectServer(keyParsed.data, toActor(req));
    res.status(result.ok ? 200 : 400).json(result);
  })
);

mcpRouter.post(
  '/admin/mcp/servers/:serverKey/disconnect',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const result = await mcpConnectionManager.disconnectServer(keyParsed.data, toActor(req));
    res.json(result);
  })
);

mcpRouter.patch(
  '/admin/mcp/servers/:serverKey/toggle',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    const bodyParsed = toggleServerSchema.safeParse(req.body);
    if (!keyParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid server key or enabled flag.' });
      return;
    }
    const updated = await mcpConnectionManager.setServerEnabled(
      keyParsed.data,
      bodyParsed.data.enabled,
      toActor(req)
    );
    if (!updated) {
      res.status(404).json({ error: 'MCP server not found.' });
      return;
    }
    res.json({
      ok: true,
      serverKey: updated.serverKey,
      enabled: updated.enabled,
      lastStatus: updated.lastStatus,
    });
  })
);

mcpRouter.post(
  '/admin/mcp/servers/:serverKey/test',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const result = await mcpConnectionManager.connectServer(keyParsed.data, toActor(req));
    res.status(result.ok ? 200 : 400).json({
      testedAt: new Date().toISOString(),
      ...result,
    });
  })
);

mcpRouter.post(
  '/admin/mcp/servers/:serverKey/refresh',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const result = await mcpConnectionManager.refreshServerCapabilities(
      keyParsed.data,
      toActor(req)
    );
    res.status(result.ok ? 200 : 400).json(result);
  })
);

mcpRouter.get(
  '/admin/mcp/servers/:serverKey/tools',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const overview = await mcpConnectionManager.getAdminOverview();
    const server = overview.find((s) => s.serverKey === keyParsed.data);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found.' });
      return;
    }
    res.json({
      serverKey: server.serverKey,
      name: server.name,
      tools: server.tools,
      resources: server.resources,
    });
  })
);

mcpRouter.post(
  '/admin/mcp/servers/:serverKey/execute-test',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    const bodyParsed = executeTestSchema.safeParse(req.body);
    if (!keyParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid tool test request.' });
      return;
    }
    if (CONFIRMATION_TOOLS.has(bodyParsed.data.toolName) && !bodyParsed.data.confirmed) {
      res.status(400).json({
        error: `Tool "${bodyParsed.data.toolName}" modifies user data and requires confirmed: true.`,
      });
      return;
    }

    const result = await mcpConnectionManager.callTool({
      serverKey: keyParsed.data,
      toolName: bodyParsed.data.toolName,
      args: bodyParsed.data.args,
      caller: toCaller(req, 'admin_test'),
      bypassCache: true,
    });
    res.status(result.ok ? 200 : 400).json(result);
  })
);

mcpRouter.delete(
  '/admin/mcp/servers/:serverKey',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const keyParsed = serverKeyParamSchema.safeParse(req.params['serverKey']);
    if (!keyParsed.success) {
      res.status(400).json({ error: 'Invalid server key.' });
      return;
    }
    const result = await mcpConnectionManager.removeCustomServer(keyParsed.data, toActor(req));
    if (!result.deleted) {
      res.status(400).json({ error: result.reason ?? 'Unable to remove server.' });
      return;
    }
    res.json({ ok: true, deleted: true });
  })
);

mcpRouter.get(
  '/admin/mcp/logs',
  mcpAdminLimiter,
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const limitRaw = Number(req.query['limit'] ?? 40);
    const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(5, Math.floor(limitRaw))) : 40;
    const logs = await mcpConnectionManager.getLogs(limit);
    res.json(logs);
  })
);

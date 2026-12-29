import crypto from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  mcpAuditEvents,
  mcpResources,
  mcpServers,
  mcpTools,
  mcpUsageLogs,
} from '../../../src/db/schema.ts';
import { logger } from '../utils/logger.ts';
import {
  createTripMateMcpServer,
  type TripMateMcpScope,
} from './createTripMateMcpServer.ts';
import {
  type McpCallerContext,
  classifyMcpError,
  runWithMcpCaller,
  sanitizeMcpToolOutput,
  sanitizeServerKey,
  validateAuthEnvVarName,
  validateRemoteMcpUrl,
  validateStdioCommandKey,
} from './mcpSecurity.ts';

interface ActiveSession {
  serverKey: string;
  serverId: string;
  transportType: string;
  client: Client;
  internalServer?: McpServer;
  connectedAt: Date;
}

const READ_ONLY_CACHEABLE_TOOLS = new Set([
  'weather_current_forecast',
  'weather_city_lookup',
  'places_search',
  'places_nearby',
  'maps_compute_route',
  'knowledge_rag_search',
  'knowledge_country_info',
  'knowledge_temples_search',
  'knowledge_tourism_boards',
  'currency_rates',
]);

const CONFIRMATION_REQUIRED_TOOLS = new Set([
  'places_save_bookmark',
  'yatra_save_trip_change',
]);

const AUTH_REQUIRED_TOOLS = new Set([
  'trips_list_mine',
  'trips_get_itinerary',
  'places_list_saved',
  'places_save_bookmark',
  'yatra_replan_trip',
  'yatra_save_trip_change',
]);

interface BuiltInSeedSpec {
  serverKey: string;
  name: string;
  description: string;
  category: TripMateMcpScope;
  transportType: 'in_memory' | 'stdio';
  stdioCommandKey?: string;
  authEnvVar?: string;
  enabled: boolean;
  timeoutMs: number;
}

const BUILT_IN_SERVERS: BuiltInSeedSpec[] = [
  {
    serverKey: 'tripmate-weather',
    name: 'TripMate Weather MCP',
    description:
      'Real destination weather, hourly highlights, 7-day forecast, and outdoor travel advisories powered by free Open-Meteo API.',
    category: 'weather',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 10_000,
  },
  {
    serverKey: 'tripmate-places-maps',
    name: 'TripMate Places & Maps MCP',
    description:
      'Verified catalog search, nearby attractions, and zero-cost OSRM road routing over OpenStreetMap/OpenFreeMap.',
    category: 'places_maps',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 10_000,
  },
  {
    serverKey: 'tripmate-youtube',
    name: 'TripMate YouTube Travel MCP',
    description:
      'Search verified embeddable YouTube travel guides. Reads YOUTUBE_API_KEY strictly from server Secrets.',
    category: 'youtube',
    transportType: 'in_memory',
    authEnvVar: 'YOUTUBE_API_KEY',
    enabled: true,
    timeoutMs: 12_000,
  },
  {
    serverKey: 'tripmate-knowledge',
    name: 'TripMate Travel Knowledge & RAG MCP',
    description:
      'Cooperating MCP tools over PostgreSQL RAG chunks, ISO 3166-1 countries, India temples, and official tourism board directories.',
    category: 'knowledge',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 8_000,
  },
  {
    serverKey: 'tripmate-trips',
    name: 'TripMate Personal Trips MCP',
    description:
      'User-scoped trips, itineraries, and saved places enforcing strict caller ownership and confirmation on mutations.',
    category: 'trips',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 8_000,
  },
  {
    serverKey: 'tripmate-currency',
    name: 'TripMate Currency MCP',
    description:
      'Travel currency conversion and exchange-rate snapshots with explicit source attribution and retrieval timestamps.',
    category: 'currency',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 8_000,
  },
  {
    serverKey: 'tripmate-transport',
    name: 'TripMate Transport & Booking MCP',
    description:
      'Honest read-only adapters for authorized flight, train, hotel, and activity providers. Never invents inventory or bookings.',
    category: 'transport',
    transportType: 'in_memory',
    enabled: true,
    timeoutMs: 10_000,
  },
  {
    serverKey: 'tripmate-stdio-weather',
    name: 'TripMate Local Stdio MCP (Weather)',
    description:
      'Opt-in standalone subprocess MCP server using official StdioClientTransport + StdioServerTransport (weather domain).',
    category: 'weather',
    transportType: 'stdio',
    stdioCommandKey: 'tripmate_stdio_readonly',
    enabled: false,
    timeoutMs: 15_000,
  },
];

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function hashCacheKey(serverKey: string, toolName: string, args: Record<string, unknown>): string {
  return crypto
    .createHash('sha256')
    .update(`${serverKey}|${toolName}|${JSON.stringify(args)}`)
    .digest('hex')
    .slice(0, 48);
}

class McpConnectionManager {
  private sessions = new Map<string, ActiveSession>();
  private readCache = new Map<string, { value: unknown; expiresAt: number }>();
  private seeded = false;
  private readonly MAX_CACHE = 180;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  async ensureMcpServersSeeded(force = false): Promise<void> {
    if (this.seeded && !force) return;
    this.seeded = true;
    try {
      for (const spec of BUILT_IN_SERVERS) {
        const authCheck = validateAuthEnvVarName(spec.authEnvVar);
        const initialStatus = !spec.enabled
          ? 'disabled'
          : spec.authEnvVar && !authCheck.configured
            ? 'awaiting_credentials'
            : 'disconnected';

        await db
          .insert(mcpServers)
          .values({
            serverKey: spec.serverKey,
            name: spec.name,
            description: spec.description,
            category: spec.category,
            transportType: spec.transportType,
            stdioCommandKey: spec.stdioCommandKey ?? null,
            authEnvVar: spec.authEnvVar ?? null,
            enabled: spec.enabled,
            isBuiltIn: true,
            isApproved: true,
            timeoutMs: spec.timeoutMs,
            maxRetries: 1,
            lastStatus: initialStatus,
          })
          .onConflictDoUpdate({
            target: mcpServers.serverKey,
            set: {
              name: sql`excluded.name`,
              description: sql`excluded.description`,
              authEnvVar: sql`excluded.auth_env_var`,
              updatedAt: new Date(),
            },
          });
      }
    } catch (err) {
      logger.warn('MCP server seed skipped', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  private async logAudit(entry: {
    actorUserId?: string | null;
    actorEmail?: string | null;
    serverKey: string;
    action: string;
    outcome: 'success' | 'blocked' | 'failed';
    details: string;
  }): Promise<void> {
    try {
      await db.insert(mcpAuditEvents).values({
        actorUserId: entry.actorUserId ?? null,
        actorEmail: entry.actorEmail ?? 'system',
        serverKey: entry.serverKey,
        action: entry.action,
        outcome: entry.outcome,
        details: entry.details.slice(0, 500),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  private async logUsage(entry: {
    serverId?: string | null;
    userId?: string | null;
    serverKey: string;
    toolName: string;
    actionType: 'tool_call' | 'resource_read' | 'prompt_get' | 'discover' | 'connect' | 'disconnect';
    status: 'ok' | 'error' | 'timeout' | 'blocked' | 'awaiting_credentials';
    durationMs: number;
    cacheHit?: boolean;
    errorCode?: string | null;
    sanitizedSummary?: string;
  }): Promise<void> {
    try {
      await db.insert(mcpUsageLogs).values({
        serverId: entry.serverId ?? null,
        userId: entry.userId ?? null,
        serverKey: entry.serverKey,
        toolName: entry.toolName,
        actionType: entry.actionType,
        status: entry.status,
        durationMs: Math.max(0, Math.round(entry.durationMs)),
        cacheHit: entry.cacheHit ?? false,
        errorCode: entry.errorCode ?? null,
        sanitizedSummary: (entry.sanitizedSummary ?? '').slice(0, 260),
      });
    } catch {
      // Non-blocking telemetry
    }
  }

  async connectServer(
    serverKey: string,
    actor?: { userId?: string | null; userEmail?: string | null }
  ): Promise<{
    ok: boolean;
    status: string;
    toolsCount: number;
    resourcesCount: number;
    promptsCount: number;
    error?: string;
  }> {
    await this.ensureMcpServersSeeded();
    const [row] = await db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.serverKey, serverKey))
      .limit(1);

    if (!row) {
      return {
        ok: false,
        status: 'error',
        toolsCount: 0,
        resourcesCount: 0,
        promptsCount: 0,
        error: `MCP server "${serverKey}" not found.`,
      };
    }

    if (!row.enabled) {
      return {
        ok: false,
        status: 'disabled',
        toolsCount: 0,
        resourcesCount: 0,
        promptsCount: 0,
        error: `MCP server "${serverKey}" is disabled.`,
      };
    }

    if (!row.isApproved) {
      await this.logAudit({
        actorUserId: actor?.userId,
        actorEmail: actor?.userEmail,
        serverKey,
        action: 'connect_rejected',
        outcome: 'blocked',
        details: 'Unapproved MCP server connection blocked by allowlist policy.',
      });
      return {
        ok: false,
        status: 'error',
        toolsCount: 0,
        resourcesCount: 0,
        promptsCount: 0,
        error: 'Server is not approved.',
      };
    }

    // Close existing session if reconnecting
    if (this.sessions.has(serverKey)) {
      await this.disconnectServer(serverKey, actor, true);
    }

    const authCheck = validateAuthEnvVarName(row.authEnvVar);
    if (!authCheck.valid) {
      return {
        ok: false,
        status: 'error',
        toolsCount: 0,
        resourcesCount: 0,
        promptsCount: 0,
        error: authCheck.reason,
      };
    }

    const started = Date.now();
    try {
      const client = new Client({
        name: 'tripmate-ai-mcp-client',
        version: '1.0.0',
      });
      let internalServer: McpServer | undefined;

      if (row.transportType === 'in_memory') {
        const scope = (row.category || 'all') as TripMateMcpScope;
        internalServer = createTripMateMcpServer(scope);
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        await withTimeout(internalServer.connect(serverTransport), row.timeoutMs, `${serverKey} server`);
        await withTimeout(client.connect(clientTransport), row.timeoutMs, `${serverKey} client`);
      } else if (row.transportType === 'stdio') {
        const cmdCheck = validateStdioCommandKey(row.stdioCommandKey);
        if (!cmdCheck.valid || !cmdCheck.entry) {
          throw new Error(cmdCheck.reason ?? 'Stdio server command not allowlisted.');
        }
        const transport = new StdioClientTransport({
          command: cmdCheck.entry.command,
          args: [...cmdCheck.entry.args, row.category === 'all' ? 'weather' : row.category],
          stderr: 'pipe',
        });
        await withTimeout(client.connect(transport), Math.max(row.timeoutMs, 15_000), `${serverKey} stdio`);
      } else if (row.transportType === 'streamable_http') {
        const urlCheck = validateRemoteMcpUrl(
          row.endpointUrl ?? '',
          row.allowedHostsJson ?? []
        );
        if (!urlCheck.valid || !urlCheck.normalizedUrl) {
          throw new Error(urlCheck.reason ?? 'Remote MCP URL rejected.');
        }
        const headers: Record<string, string> = {};
        if (row.authEnvVar && authCheck.configured) {
          const token = (process.env[row.authEnvVar] ?? '').trim();
          if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        const transport = new StreamableHTTPClientTransport(new URL(urlCheck.normalizedUrl), {
          requestInit: Object.keys(headers).length > 0 ? { headers } : undefined,
        });
        await withTimeout(client.connect(transport), row.timeoutMs, `${serverKey} http`);
      } else {
        throw new Error(`Unsupported MCP transport type: ${row.transportType}`);
      }

      const session: ActiveSession = {
        serverKey,
        serverId: row.id,
        transportType: row.transportType,
        client,
        internalServer,
        connectedAt: new Date(),
      };
      this.sessions.set(serverKey, session);

      const discovered = await this.discoverAndSyncCapabilities(session, row.category);
      const nextStatus =
        row.authEnvVar && !authCheck.configured ? 'awaiting_credentials' : 'connected';

      await db
        .update(mcpServers)
        .set({
          lastStatus: nextStatus,
          lastConnectedAt: new Date(),
          lastError:
            nextStatus === 'awaiting_credentials'
              ? `Connected via MCP protocol; awaiting server secret ${row.authEnvVar} for live API calls.`
              : null,
          capabilitiesJson: {
            toolsCount: discovered.toolsCount,
            resourcesCount: discovered.resourcesCount,
            promptsCount: discovered.promptsCount,
            serverCapabilities: client.getServerCapabilities() ?? {},
          },
          updatedAt: new Date(),
        })
        .where(eq(mcpServers.id, row.id));

      await this.logUsage({
        serverId: row.id,
        userId: actor?.userId,
        serverKey,
        toolName: 'connect_discover',
        actionType: 'connect',
        status: nextStatus === 'awaiting_credentials' ? 'awaiting_credentials' : 'ok',
        durationMs: Date.now() - started,
        sanitizedSummary: `Discovered ${discovered.toolsCount} tool(s), ${discovered.resourcesCount} resource(s), ${discovered.promptsCount} prompt(s).`,
      });

      if (actor?.userEmail) {
        await this.logAudit({
          actorUserId: actor.userId,
          actorEmail: actor.userEmail,
          serverKey,
          action: 'connect',
          outcome: 'success',
          details: `Connected (${row.transportType}); tools=${discovered.toolsCount}, resources=${discovered.resourcesCount}, prompts=${discovered.promptsCount}.`,
        });
      }

      return {
        ok: true,
        status: nextStatus,
        ...discovered,
      };
    } catch (err) {
      const classified = classifyMcpError(err);
      await db
        .update(mcpServers)
        .set({
          lastStatus: 'error',
          lastFailedAt: new Date(),
          lastError: classified.message,
          updatedAt: new Date(),
        })
        .where(eq(mcpServers.id, row.id));

      await this.logUsage({
        serverId: row.id,
        userId: actor?.userId,
        serverKey,
        toolName: 'connect',
        actionType: 'connect',
        status: classified.code === 'TIMEOUT' ? 'timeout' : classified.code === 'SECURITY_BLOCKED' ? 'blocked' : 'error',
        durationMs: Date.now() - started,
        errorCode: classified.code,
        sanitizedSummary: classified.message,
      });

      await this.logAudit({
        actorUserId: actor?.userId,
        actorEmail: actor?.userEmail,
        serverKey,
        action: 'connect',
        outcome: classified.code === 'SECURITY_BLOCKED' ? 'blocked' : 'failed',
        details: classified.message,
      });

      return {
        ok: false,
        status: 'error',
        toolsCount: 0,
        resourcesCount: 0,
        promptsCount: 0,
        error: classified.message,
      };
    }
  }

  private async discoverAndSyncCapabilities(
    session: ActiveSession,
    category: string
  ): Promise<{ toolsCount: number; resourcesCount: number; promptsCount: number }> {
    const toolsRes = await session.client.listTools().catch(() => ({ tools: [] }));
    const resourcesRes = await session.client.listResources().catch(() => ({ resources: [] }));
    const promptsRes = await session.client.listPrompts().catch(() => ({ prompts: [] }));

    // Refresh synced tools
    await db.delete(mcpTools).where(eq(mcpTools.serverId, session.serverId));
    if (toolsRes.tools.length > 0) {
      await db.insert(mcpTools).values(
        toolsRes.tools.map((tool) => ({
          serverId: session.serverId,
          toolName: tool.name,
          description: tool.description ?? '',
          inputSchemaJson: (tool.inputSchema ?? {}) as Record<string, unknown>,
          category,
          requiresConfirmation: CONFIRMATION_REQUIRED_TOOLS.has(tool.name),
          requiresAuth: AUTH_REQUIRED_TOOLS.has(tool.name),
          enabled: true,
        }))
      );
    }

    // Refresh synced resources & prompts
    await db.delete(mcpResources).where(eq(mcpResources.serverId, session.serverId));
    const metaRows: Array<typeof mcpResources.$inferInsert> = [];
    for (const r of resourcesRes.resources) {
      metaRows.push({
        serverId: session.serverId,
        uri: r.uri,
        name: r.name,
        description: r.description ?? '',
        mimeType: r.mimeType ?? 'application/json',
        kind: 'resource',
      });
    }
    for (const p of promptsRes.prompts) {
      metaRows.push({
        serverId: session.serverId,
        uri: `prompt://${p.name}`,
        name: p.name,
        description: p.description ?? '',
        mimeType: 'text/plain',
        kind: 'prompt',
      });
    }
    if (metaRows.length > 0) {
      await db.insert(mcpResources).values(metaRows);
    }

    return {
      toolsCount: toolsRes.tools.length,
      resourcesCount: resourcesRes.resources.length,
      promptsCount: promptsRes.prompts.length,
    };
  }

  async disconnectServer(
    serverKey: string,
    actor?: { userId?: string | null; userEmail?: string | null },
    silent = false
  ): Promise<{ ok: boolean }> {
    const existing = this.sessions.get(serverKey);
    if (existing) {
      this.sessions.delete(serverKey);
      await existing.client.close().catch(() => {});
      await existing.internalServer?.close().catch(() => {});
    }
    try {
      await db
        .update(mcpServers)
        .set({ lastStatus: 'disconnected', updatedAt: new Date() })
        .where(eq(mcpServers.serverKey, serverKey));
    } catch {
      // Non-blocking
    }
    if (!silent && actor?.userEmail) {
      await this.logAudit({
        actorUserId: actor.userId,
        actorEmail: actor.userEmail,
        serverKey,
        action: 'disconnect',
        outcome: 'success',
        details: 'MCP client session closed cleanly.',
      });
    }
    return { ok: true };
  }

  async refreshServerCapabilities(
    serverKey: string,
    actor?: { userId?: string | null; userEmail?: string | null }
  ) {
    return this.connectServer(serverKey, actor);
  }

  async ensureConnected(serverKey: string): Promise<ActiveSession | null> {
    const active = this.sessions.get(serverKey);
    if (active) return active;
    const res = await this.connectServer(serverKey);
    if (!res.ok) return null;
    return this.sessions.get(serverKey) ?? null;
  }

  async callTool(params: {
    serverKey: string;
    toolName: string;
    args: Record<string, unknown>;
    caller: McpCallerContext;
    bypassCache?: boolean;
  }): Promise<{
    ok: boolean;
    data: unknown;
    isError: boolean;
    cacheHit: boolean;
    durationMs: number;
    errorCode?: string;
    errorMessage?: string;
  }> {
    await this.ensureMcpServersSeeded();
    const [serverRow] = await db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.serverKey, params.serverKey))
      .limit(1);

    if (!serverRow || !serverRow.enabled || !serverRow.isApproved) {
      return {
        ok: false,
        data: null,
        isError: true,
        cacheHit: false,
        durationMs: 0,
        errorCode: 'SERVER_DISABLED_OR_UNAPPROVED',
        errorMessage: `MCP server "${params.serverKey}" is not active.`,
      };
    }

    if (AUTH_REQUIRED_TOOLS.has(params.toolName) && !params.caller.userId) {
      return {
        ok: false,
        data: null,
        isError: true,
        cacheHit: false,
        durationMs: 0,
        errorCode: 'AUTH_REQUIRED',
        errorMessage: 'Please sign in to access personal trip tools.',
      };
    }

    const canCache =
      !params.bypassCache &&
      READ_ONLY_CACHEABLE_TOOLS.has(params.toolName) &&
      !AUTH_REQUIRED_TOOLS.has(params.toolName);
    const cacheKey = hashCacheKey(params.serverKey, params.toolName, params.args);

    if (canCache) {
      const hit = this.readCache.get(cacheKey);
      if (hit && Date.now() < hit.expiresAt) {
        await this.logUsage({
          serverId: serverRow.id,
          userId: params.caller.userId,
          serverKey: params.serverKey,
          toolName: params.toolName,
          actionType: 'tool_call',
          status: 'ok',
          durationMs: 1,
          cacheHit: true,
          sanitizedSummary: 'Served from MCP read-only TTL cache.',
        });
        return {
          ok: true,
          data: hit.value,
          isError: false,
          cacheHit: true,
          durationMs: 1,
        };
      }
    }

    const session = await this.ensureConnected(params.serverKey);
    if (!session) {
      return {
        ok: false,
        data: null,
        isError: true,
        cacheHit: false,
        durationMs: 0,
        errorCode: 'UNAVAILABLE',
        errorMessage: `Unable to establish MCP connection to "${params.serverKey}".`,
      };
    }

    const started = Date.now();
    const maxAttempts = Math.min(2, Math.max(1, serverRow.maxRetries + 1));
    let lastErr: unknown = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const result = await runWithMcpCaller(params.caller, () =>
          withTimeout(
            session.client.callTool({
              name: params.toolName,
              arguments: params.args,
            }),
            serverRow.timeoutMs,
            `${params.serverKey}:${params.toolName}`
          )
        );
        const durationMs = Date.now() - started;
        const textPart = Array.isArray(result.content)
          ? (result.content as Array<{ type?: string; text?: string }>).find(
              (c) => c.type === 'text' && typeof c.text === 'string'
            )?.text ?? ''
          : '';
        let parsed: unknown = textPart;
        if (textPart) {
          try {
            parsed = JSON.parse(textPart);
          } catch {
            parsed = textPart;
          }
        }
        const safeData = sanitizeMcpToolOutput(parsed);
        const isErr = Boolean(result.isError);

        if (!isErr && canCache) {
          if (this.readCache.size >= this.MAX_CACHE) {
            const oldest = this.readCache.keys().next().value;
            if (oldest) this.readCache.delete(oldest);
          }
          this.readCache.set(cacheKey, {
            value: safeData,
            expiresAt: Date.now() + this.CACHE_TTL_MS,
          });
        }

        await this.logUsage({
          serverId: serverRow.id,
          userId: params.caller.userId,
          serverKey: params.serverKey,
          toolName: params.toolName,
          actionType: 'tool_call',
          status: isErr ? 'error' : 'ok',
          durationMs,
          cacheHit: false,
          errorCode: isErr ? 'TOOL_ERROR' : null,
          sanitizedSummary: isErr ? 'Tool returned structured error.' : 'MCP tool executed successfully.',
        });

        return {
          ok: !isErr,
          data: safeData,
          isError: isErr,
          cacheHit: false,
          durationMs,
        };
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 250 * attempt));
        }
      }
    }

    const classified = classifyMcpError(lastErr);
    await this.logUsage({
      serverId: serverRow.id,
      userId: params.caller.userId,
      serverKey: params.serverKey,
      toolName: params.toolName,
      actionType: 'tool_call',
      status: classified.code === 'TIMEOUT' ? 'timeout' : 'error',
      durationMs: Date.now() - started,
      errorCode: classified.code,
      sanitizedSummary: classified.message,
    });

    return {
      ok: false,
      data: null,
      isError: true,
      cacheHit: false,
      durationMs: Date.now() - started,
      errorCode: classified.code,
      errorMessage: classified.message,
    };
  }

  async readResource(serverKey: string, uri: string, caller: McpCallerContext) {
    const session = await this.ensureConnected(serverKey);
    if (!session) throw new Error(`MCP server "${serverKey}" unavailable.`);
    return runWithMcpCaller(caller, () =>
      withTimeout(session.client.readResource({ uri }), 8_000, `readResource:${uri}`)
    );
  }

  async getPrompt(serverKey: string, name: string, args: Record<string, string>) {
    const session = await this.ensureConnected(serverKey);
    if (!session) throw new Error(`MCP server "${serverKey}" unavailable.`);
    return withTimeout(
      session.client.getPrompt({ name, arguments: args }),
      8_000,
      `getPrompt:${name}`
    );
  }

  async listActiveBuiltInToolMappings(): Promise<
    Array<{
      serverKey: string;
      toolName: string;
      description: string;
      category: string;
      inputSchema: Record<string, unknown>;
      requiresAuth: boolean;
      requiresConfirmation: boolean;
    }>
  > {
    await this.ensureMcpServersSeeded();
    const servers = await db
      .select()
      .from(mcpServers)
      .where(and(eq(mcpServers.enabled, true), eq(mcpServers.isApproved, true)));

    const active = servers.filter((s) => s.transportType === 'in_memory');
    // Lazily ensure built-in tools are synced
    for (const s of active) {
      if (!this.sessions.has(s.serverKey)) {
        await this.connectServer(s.serverKey);
      }
    }

    const serverMap = new Map(active.map((s) => [s.id, s]));
    const rows = await db
      .select()
      .from(mcpTools)
      .where(eq(mcpTools.enabled, true));

    return rows
      .filter((t) => serverMap.has(t.serverId))
      .map((t) => ({
        serverKey: serverMap.get(t.serverId)!.serverKey,
        toolName: t.toolName,
        description: t.description,
        category: t.category,
        inputSchema: t.inputSchemaJson,
        requiresAuth: t.requiresAuth,
        requiresConfirmation: t.requiresConfirmation,
      }));
  }

  async addApprovedServer(
    input: {
      serverKey: string;
      name: string;
      description: string;
      category: string;
      transportType: 'stdio' | 'streamable_http';
      endpointUrl?: string;
      stdioCommandKey?: string;
      authEnvVar?: string;
      allowedHosts?: string[];
      timeoutMs?: number;
    },
    actor: { userId: string; userEmail: string }
  ) {
    await this.ensureMcpServersSeeded();
    const key = sanitizeServerKey(input.serverKey);
    if (key.length < 3) throw new Error('Server key must be at least 3 valid characters.');

    if (input.transportType === 'streamable_http') {
      const check = validateRemoteMcpUrl(input.endpointUrl ?? '', input.allowedHosts ?? []);
      if (!check.valid) {
        await this.logAudit({
          actorUserId: actor.userId,
          actorEmail: actor.userEmail,
          serverKey: key,
          action: 'add_server_blocked',
          outcome: 'blocked',
          details: check.reason ?? 'Disallowed remote URL.',
        });
        throw new Error(check.reason ?? 'Remote endpoint URL failed security check.');
      }
    } else if (input.transportType === 'stdio') {
      const check = validateStdioCommandKey(input.stdioCommandKey);
      if (!check.valid) {
        throw new Error(check.reason ?? 'Stdio command key is not allowlisted.');
      }
    }

    const authCheck = validateAuthEnvVarName(input.authEnvVar);
    if (!authCheck.valid) throw new Error(authCheck.reason ?? 'Invalid auth env var name.');

    const [created] = await db
      .insert(mcpServers)
      .values({
        serverKey: key,
        name: input.name.trim(),
        description: input.description.trim(),
        category: input.category.trim(),
        transportType: input.transportType,
        endpointUrl: input.transportType === 'streamable_http' ? input.endpointUrl?.trim() : null,
        stdioCommandKey: input.transportType === 'stdio' ? input.stdioCommandKey?.trim() : null,
        authEnvVar: input.authEnvVar?.trim() || null,
        allowedHostsJson: input.allowedHosts ?? [],
        enabled: true,
        isBuiltIn: false,
        isApproved: true,
        timeoutMs: Math.min(20_000, Math.max(2_000, input.timeoutMs ?? 10_000)),
        lastStatus: input.authEnvVar && !authCheck.configured ? 'awaiting_credentials' : 'disconnected',
        createdBy: actor.userId,
      })
      .returning();

    await this.logAudit({
      actorUserId: actor.userId,
      actorEmail: actor.userEmail,
      serverKey: key,
      action: 'add_server',
      outcome: 'success',
      details: `Registered approved ${input.transportType} MCP server "${input.name}".`,
    });

    return created;
  }

  async setServerEnabled(
    serverKey: string,
    enabled: boolean,
    actor: { userId: string; userEmail: string }
  ) {
    if (!enabled) {
      await this.disconnectServer(serverKey, actor, true);
    }
    const [updated] = await db
      .update(mcpServers)
      .set({
        enabled,
        lastStatus: enabled ? 'disconnected' : 'disabled',
        updatedAt: new Date(),
      })
      .where(eq(mcpServers.serverKey, serverKey))
      .returning();

    if (updated) {
      await this.logAudit({
        actorUserId: actor.userId,
        actorEmail: actor.userEmail,
        serverKey,
        action: enabled ? 'enable' : 'disable',
        outcome: 'success',
        details: `Server ${enabled ? 'enabled' : 'disabled'} by admin.`,
      });
    }
    return updated ?? null;
  }

  async removeCustomServer(
    serverKey: string,
    actor: { userId: string; userEmail: string }
  ): Promise<{ deleted: boolean; reason?: string }> {
    const [row] = await db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.serverKey, serverKey))
      .limit(1);
    if (!row) return { deleted: false, reason: 'Server not found.' };
    if (row.isBuiltIn) {
      return { deleted: false, reason: 'Built-in core servers cannot be deleted; disable them instead.' };
    }
    await this.disconnectServer(serverKey, actor, true);
    await db.delete(mcpServers).where(eq(mcpServers.id, row.id));
    await this.logAudit({
      actorUserId: actor.userId,
      actorEmail: actor.userEmail,
      serverKey,
      action: 'remove_server',
      outcome: 'success',
      details: `Removed custom MCP server "${row.name}".`,
    });
    return { deleted: true };
  }

  async getAdminOverview() {
    await this.ensureMcpServersSeeded();
    const [servers, tools, resources, usageRows] = await Promise.all([
      db.select().from(mcpServers).orderBy(mcpServers.name),
      db.select().from(mcpTools),
      db.select().from(mcpResources),
      db
        .select({
          serverKey: mcpUsageLogs.serverKey,
          totalCalls: sql<number>`count(*)::int`,
          errors: sql<number>`count(*) filter (where ${mcpUsageLogs.status} in ('error','timeout','blocked'))::int`,
          cacheHits: sql<number>`count(*) filter (where ${mcpUsageLogs.cacheHit} = true)::int`,
        })
        .from(mcpUsageLogs)
        .groupBy(mcpUsageLogs.serverKey),
    ]);

    const usageMap = new Map(usageRows.map((u) => [u.serverKey, u]));

    return servers.map((s) => {
      const auth = validateAuthEnvVarName(s.authEnvVar);
      const serverTools = tools.filter((t) => t.serverId === s.id);
      const serverResources = resources.filter((r) => r.serverId === s.id);
      const stats = usageMap.get(s.serverKey);
      return {
        id: s.id,
        serverKey: s.serverKey,
        name: s.name,
        description: s.description,
        category: s.category,
        transportType: s.transportType,
        endpointUrl: s.endpointUrl,
        stdioCommandKey: s.stdioCommandKey,
        authEnvVar: s.authEnvVar,
        authStatus: !s.authEnvVar
          ? 'NO_KEY_REQUIRED'
          : auth.configured
            ? 'CONFIGURED'
            : 'MISSING_CREDENTIALS',
        enabled: s.enabled,
        isBuiltIn: s.isBuiltIn,
        isApproved: s.isApproved,
        connectedInMemory: this.sessions.has(s.serverKey),
        lastStatus: s.lastStatus,
        lastConnectedAt: s.lastConnectedAt,
        lastFailedAt: s.lastFailedAt,
        lastError: s.lastError,
        timeoutMs: s.timeoutMs,
        toolsCount: serverTools.length,
        resourcesCount: serverResources.filter((r) => r.kind === 'resource').length,
        promptsCount: serverResources.filter((r) => r.kind === 'prompt').length,
        usage: {
          totalCalls: stats?.totalCalls ?? 0,
          errors: stats?.errors ?? 0,
          cacheHits: stats?.cacheHits ?? 0,
        },
        tools: serverTools.map((t) => ({
          toolName: t.toolName,
          description: t.description,
          requiresAuth: t.requiresAuth,
          requiresConfirmation: t.requiresConfirmation,
        })),
        resources: serverResources.map((r) => ({
          uri: r.uri,
          name: r.name,
          kind: r.kind,
          description: r.description,
        })),
      };
    });
  }

  async getLogs(limit = 40) {
    const [usage, audit] = await Promise.all([
      db.select().from(mcpUsageLogs).orderBy(desc(mcpUsageLogs.createdAt)).limit(limit),
      db.select().from(mcpAuditEvents).orderBy(desc(mcpAuditEvents.createdAt)).limit(limit),
    ]);
    return { usage, audit };
  }
}

export const mcpConnectionManager = new McpConnectionManager();

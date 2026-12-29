import { AsyncLocalStorage } from 'node:async_hooks';
import {
  redactSensitiveInput,
  sanitizeExternalToolOutput,
} from '../security/aiSecurity.ts';

export interface McpCallerContext {
  userId: string | null;
  userEmail: string | null;
  isAdmin: boolean;
  source: 'agent' | 'admin_test' | 'api' | 'stdio' | 'system';
}

export const mcpCallerStorage = new AsyncLocalStorage<McpCallerContext>();

export function getMcpCallerContext(): McpCallerContext {
  return (
    mcpCallerStorage.getStore() ?? {
      userId: null,
      userEmail: null,
      isAdmin: false,
      source: 'system',
    }
  );
}

export function runWithMcpCaller<T>(ctx: McpCallerContext, fn: () => Promise<T>): Promise<T> {
  return mcpCallerStorage.run(ctx, fn);
}

/**
 * Strict allowlist of local stdio MCP server keys (NEVER executes raw shell commands).
 */
export const ALLOWED_STDIO_SERVERS: Record<
  string,
  { command: string; args: string[]; label: string; description: string }
> = {
  tripmate_stdio_readonly: {
    command: 'npx',
    args: ['tsx', 'server/src/mcp/stdioServer.ts'],
    label: 'TripMate Local Stdio MCP Server (Read-Only)',
    description:
      'Runs the official TripMate MCP server over stdio transport for weather, places, knowledge, and currency tools.',
  },
};

/**
 * Strictly allowlisted server-side secret environment variable NAMES that an approved
 * MCP server entry may reference. Raw secret values are NEVER stored in PostgreSQL or sent to UI.
 */
export const ALLOWED_AUTH_ENV_VARS = new Set([
  'YOUTUBE_API_KEY',
  'VIMEO_ACCESS_TOKEN',
  'GOOGLE_MAPS_SERVER_KEY',
  'DUFFEL_API_KEY',
  'AMADEUS_CLIENT_SECRET',
  'BOOKING_API_TOKEN',
  'VIATOR_API_KEY',
  'EXCHANGE_RATE_API_KEY',
  'MCP_REMOTE_BEARER_TOKEN',
]);

/**
 * Default approved remote HTTPS hosts for Streamable HTTP MCP servers.
 * Admins may only register remote MCP endpoints whose hostname matches an approved entry
 * (or explicitly configured MCP_ALLOWED_HOSTS env allowlist).
 */
export function getApprovedRemoteMcpHosts(): Set<string> {
  const defaults = [
    'mcp.open-meteo.com',
    'api.open-meteo.com',
    'mcp.openstreetmap.org',
    'router.project-osrm.org',
  ];
  const fromEnv = (process.env['MCP_ALLOWED_HOSTS'] ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...defaults, ...fromEnv]);
}

function isBlockedPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  // IPv4 literals
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
  }
  // IPv6 private / loopback / link-local
  if (/^(fc|fd|fe80|::ffff:127\.|::ffff:10\.|::ffff:169\.254\.)/i.test(host)) {
    return true;
  }
  return false;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

/**
 * Validates remote MCP Streamable HTTP endpoint URLs:
 * - HTTPS only
 * - No embedded credentials
 * - Blocks loopback, private RFC1918, IPv6 private, and cloud metadata endpoints
 * - Requires hostname to appear on the approved allowlist
 */
export function validateRemoteMcpUrl(
  rawUrl: string,
  extraAllowedHosts: string[] = []
): UrlValidationResult {
  const cleaned = String(rawUrl ?? '').trim();
  if (!cleaned) {
    return { valid: false, reason: 'Endpoint URL is required for Streamable HTTP MCP servers.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return { valid: false, reason: 'Endpoint URL is not a valid URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Remote MCP endpoints must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Embedded credentials are not allowed in MCP endpoint URLs.' };
  }
  if (isBlockedPrivateOrLocalHost(parsed.hostname)) {
    return { valid: false, reason: 'Private, loopback, and internal network hosts are blocked.' };
  }
  const hostLower = parsed.hostname.toLowerCase();
  const approved = getApprovedRemoteMcpHosts();
  for (const h of extraAllowedHosts) {
    const t = h.trim().toLowerCase();
    if (t && !isBlockedPrivateOrLocalHost(t)) approved.add(t);
  }
  if (!approved.has(hostLower)) {
    return {
      valid: false,
      reason: `Host "${hostLower}" is not in the approved MCP server allowlist. Add it via server MCP_ALLOWED_HOSTS first.`,
    };
  }
  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: hostLower,
  };
}

export function validateStdioCommandKey(key: string | null | undefined): {
  valid: boolean;
  entry?: (typeof ALLOWED_STDIO_SERVERS)[string];
  reason?: string;
} {
  const k = String(key ?? '').trim();
  const entry = ALLOWED_STDIO_SERVERS[k];
  if (!entry) {
    return {
      valid: false,
      reason: `Stdio server key "${k}" is not on the local allowlist.`,
    };
  }
  return { valid: true, entry };
}

export function validateAuthEnvVarName(name: string | null | undefined): {
  valid: boolean;
  configured: boolean;
  reason?: string;
} {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return { valid: true, configured: true };
  if (!ALLOWED_AUTH_ENV_VARS.has(trimmed)) {
    return {
      valid: false,
      configured: false,
      reason: `Environment variable "${trimmed}" is not in the allowlisted MCP auth variable set.`,
    };
  }
  const val = (process.env[trimmed] ?? '').trim();
  return { valid: true, configured: val.length > 0 };
}

/**
 * Sanitizes external MCP tool results before returning them to Gemini or HTTP callers.
 */
export function sanitizeMcpToolOutput<T>(payload: T): T {
  const stripped = sanitizeExternalToolOutput(payload);
  if (typeof stripped === 'string') {
    return redactSensitiveInput(stripped).text as T;
  }
  if (stripped && typeof stripped === 'object') {
    try {
      const json = JSON.stringify(stripped);
      const { text } = redactSensitiveInput(json);
      return JSON.parse(text) as T;
    } catch {
      return stripped;
    }
  }
  return stripped;
}

export function classifyMcpError(err: unknown): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown MCP error');
  const safeMsg = redactSensitiveInput(raw).text.slice(0, 260);
  if (/timeout|timed out|abort/i.test(raw)) {
    return { code: 'TIMEOUT', message: safeMsg };
  }
  if (/unauthorized|401|403|forbidden|api key|credentials/i.test(raw)) {
    return { code: 'AUTH_ERROR', message: safeMsg };
  }
  if (/allowlist|ssrf|private|loopback|https/i.test(raw)) {
    return { code: 'SECURITY_BLOCKED', message: safeMsg };
  }
  if (/econnrefused|enotfound|fetch failed|network/i.test(raw)) {
    return { code: 'UNAVAILABLE', message: safeMsg };
  }
  return { code: 'MCP_ERROR', message: safeMsg };
}

export function sanitizeServerKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

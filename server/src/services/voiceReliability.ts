import crypto from 'node:crypto';

export type VoiceErrorCode =
  | 'RATE_LIMIT_TEMP'
  | 'QUOTA_EXHAUSTED_DAILY'
  | 'CONCURRENCY_LIMIT'
  | 'NOT_CONFIGURED'
  | 'AUTH_ERROR'
  | 'MODEL_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'BAD_MESSAGE'
  | 'UPSTREAM_ERROR';

export interface ClassifiedVoiceError {
  status: number;
  code: VoiceErrorCode;
  message: string;
  retryable: boolean;
  isDailyQuota: boolean;
  retryAfterSeconds: number | null;
  requestId: string;
  diagnosticSummary: string;
}

export const VOICE_USER_MESSAGES = {
  tempRateLimit: 'The AI service is busy. Please wait a moment.',
  dailyQuota: 'The voice service has reached its usage limit. Please check your API quota.',
  notConfigured: 'The voice service is not configured correctly.',
  networkFailure: 'Connection interrupted. Please check your internet.',
} as const;

export const MAX_AUDIO_CHUNK_BASE64_BYTES = 256 * 1024;
export const MAX_VOICE_BACKOFF_RETRIES = 2;

const DAILY_QUOTA_PATTERNS = [
  /per[\s_-]*day/i,
  /daily[\s_-]*(quota|limit|allowance)/i,
  /billing/i,
  /exceeded your current quota/i,
  /free[\s_-]*tier.*limit[\s_-]*:?\s*0/i,
  /quota[\s_-]*limit[\s_-]*:?\s*0/i,
  /limit:\s*0\b/i,
  /insufficient[\s_-]*funds/i,
  /credit[\s_-]*balance/i,
  /account[\s_-]*suspended/i,
  /generate_content_free_tier_requests/i,
];

const TEMP_RATE_LIMIT_PATTERNS = [
  /\b429\b/,
  /resource[\s_-]*exhausted/i,
  /too many requests/i,
  /rate[\s_-]*limit/i,
  /per[\s_-]*minute/i,
  /\brpm\b/i,
  /\btpm\b/i,
  /concurrent/i,
  /overloaded/i,
  /temporarily unavailable/i,
  /capacity/i,
  /quota/i,
];

const AUTH_ERROR_PATTERNS = [
  /\b401\b/,
  /\b403\b/,
  /permission[\s_-]*denied/i,
  /api[\s_-]*key[\s_-]*(invalid|not valid|expired)/i,
  /unauthenticated/i,
  /unauthorized/i,
  /invalid[\s_-]*api[\s_-]*key/i,
];

const MODEL_NOT_FOUND_PATTERNS = [
  /\b404\b/,
  /not[\s_-]*found/i,
  /model.*not supported/i,
  /does not support bidi/i,
];

const NETWORK_ERROR_PATTERNS = [
  /econnreset/i,
  /econnrefused/i,
  /enotfound/i,
  /etimedout/i,
  /timeout/i,
  /network/i,
  /socket hang up/i,
  /fetch failed/i,
  /connection (closed|reset|interrupted|refused)/i,
];

export function isValidLiveModelName(name: string | undefined | null): boolean {
  if (!name) return false;
  return /^[a-zA-Z0-9._-]{3,80}$/.test(name.trim());
}

/**
 * Removes potential API keys, bearer tokens, and query secrets before writing
 * error details to server logs. Never preserves raw audio or private prompts.
 */
export function redactSensitiveText(input: string, maxLen = 280): string {
  const scrubbed = input
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:key|api_key|token|ticket)=)[^&\s"'}\]]+/gi, '$1[REDACTED]')
    .replace(/\b(?:sk|pk)-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_KEY]')
    .replace(/\s+/g, ' ')
    .trim();
  return scrubbed.slice(0, maxLen);
}

/**
 * Parses Retry-After header values (numeric seconds or HTTP date) as well as
 * Google RPC duration strings such as "12s", "1.5s", or "1m20s".
 */
export function parseRetryAfterSeconds(raw: unknown, nowMs = Date.now()): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.min(3600, Math.max(1, Math.ceil(raw)));
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Plain numeric seconds: "15" or "12.4"
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    if (val > 0) return Math.min(3600, Math.max(1, Math.ceil(val)));
    return null;
  }

  // Google duration format: "12s", "1.5s", "2m10s"
  const durationMatch = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)?s$/i);
  if (durationMatch && (durationMatch[1] || durationMatch[2] || durationMatch[3])) {
    const hours = Number(durationMatch[1] ?? 0);
    const mins = Number(durationMatch[2] ?? 0);
    const secs = Number(durationMatch[3] ?? 0);
    const total = hours * 3600 + mins * 60 + secs;
    if (total > 0) return Math.min(3600, Math.max(1, Math.ceil(total)));
  }

  // HTTP-date format
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const deltaSec = Math.ceil((parsedDate - nowMs) / 1000);
    if (deltaSec > 0) return Math.min(3600, deltaSec);
  }

  return null;
}

function getHeaderValue(
  headers: Headers | Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(name) ?? undefined;
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

function extractRawErrorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const parts: string[] = [];
    for (const key of ['message', 'error', 'reason', 'status', 'code']) {
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) parts.push(val);
      else if (typeof val === 'number') parts.push(String(val));
      else if (val && typeof val === 'object' && typeof (val as { message?: unknown }).message === 'string') {
        parts.push((val as { message: string }).message);
      }
    }
    if (parts.length > 0) return parts.join(' | ');
    try {
      return JSON.stringify(err);
    } catch {
      return 'unknown_object_error';
    }
  }
  return '';
}

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode', 'code']) {
    const val = obj[key];
    if (typeof val === 'number' && val >= 400 && val < 600) return val;
  }
  const resp = obj['response'];
  if (resp && typeof resp === 'object') {
    const rs = (resp as Record<string, unknown>)['status'];
    if (typeof rs === 'number' && rs >= 400 && rs < 600) return rs;
  }
  const text = extractRawErrorText(err);
  const match = text.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

function extractRetryDelayFromErrorObject(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  const direct = parseRetryAfterSeconds(obj['retryAfterSeconds'] ?? obj['retryDelay'] ?? obj['retryAfter']);
  if (direct) return direct;

  // Check nested Google RPC error.details RetryInfo
  const nestedError = obj['error'] && typeof obj['error'] === 'object' ? (obj['error'] as Record<string, unknown>) : null;
  const detailsCandidates = [obj['details'], nestedError?.['details']];
  for (const details of detailsCandidates) {
    if (Array.isArray(details)) {
      for (const item of details) {
        if (item && typeof item === 'object') {
          const d = item as Record<string, unknown>;
          const parsed = parseRetryAfterSeconds(d['retryDelay']);
          if (parsed) return parsed;
        }
      }
    }
  }

  // Fallback: inspect message text for retry hints like "retry in 12.5s" or "retryDelay":"15s"
  const raw = extractRawErrorText(err);
  const delayMatch = raw.match(/retry(?:\s+(?:in|after)|Delay"?\s*:\s*"?)\s*(\d+(?:\.\d+)?s?|\d+m\d+s)/i);
  if (delayMatch?.[1]) {
    return parseRetryAfterSeconds(delayMatch[1]);
  }
  return null;
}

function extractRequestId(
  err: unknown,
  headers?: Headers | Record<string, string | string[] | undefined>
): string {
  const fromHeader =
    getHeaderValue(headers, 'x-goog-request-id') ||
    getHeaderValue(headers, 'x-request-id') ||
    getHeaderValue(headers, 'x-correlation-id');
  if (fromHeader && fromHeader.trim()) return redactSensitiveText(fromHeader, 80);

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const candidate = obj['requestId'] ?? obj['correlationId'];
    if (typeof candidate === 'string' && candidate.trim()) return redactSensitiveText(candidate, 80);
    const respHeaders = (obj['response'] as { headers?: Headers | Record<string, string | undefined> } | undefined)
      ?.headers;
    const fromResp =
      getHeaderValue(respHeaders, 'x-goog-request-id') ||
      getHeaderValue(respHeaders, 'x-request-id');
    if (fromResp && fromResp.trim()) return redactSensitiveText(fromResp, 80);
  }
  return crypto.randomUUID();
}

export function classifyGeminiVoiceError(
  err: unknown,
  options?: {
    isConfigured?: boolean;
    headers?: Headers | Record<string, string | string[] | undefined>;
    nowMs?: number;
  }
): ClassifiedVoiceError {
  const requestId = extractRequestId(err, options?.headers);
  if (options?.isConfigured === false) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message: VOICE_USER_MESSAGES.notConfigured,
      retryable: false,
      isDailyQuota: false,
      retryAfterSeconds: null,
      requestId,
      diagnosticSummary: 'GEMINI_API_KEY is not configured on the server.',
    };
  }

  const rawText = extractRawErrorText(err);
  const diagnosticSummary = redactSensitiveText(rawText || 'unknown_voice_error');
  const httpStatus = extractHttpStatus(err);
  const retryFromHeader = parseRetryAfterSeconds(getHeaderValue(options?.headers, 'retry-after'), options?.nowMs);
  const retryAfterSeconds = retryFromHeader ?? extractRetryDelayFromErrorObject(err);

  const isDailyQuota = DAILY_QUOTA_PATTERNS.some((re) => re.test(rawText));
  const isRateLimited = httpStatus === 429 || TEMP_RATE_LIMIT_PATTERNS.some((re) => re.test(rawText));

  if (isDailyQuota && (isRateLimited || httpStatus === 429 || httpStatus === 403 || httpStatus === null)) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED_DAILY',
      message: VOICE_USER_MESSAGES.dailyQuota,
      retryable: false,
      isDailyQuota: true,
      retryAfterSeconds: retryAfterSeconds,
      requestId,
      diagnosticSummary,
    };
  }

  if (isRateLimited) {
    return {
      status: 429,
      code: 'RATE_LIMIT_TEMP',
      message: VOICE_USER_MESSAGES.tempRateLimit,
      retryable: true,
      isDailyQuota: false,
      retryAfterSeconds: retryAfterSeconds ?? 10,
      requestId,
      diagnosticSummary,
    };
  }

  if (httpStatus === 401 || httpStatus === 403 || AUTH_ERROR_PATTERNS.some((re) => re.test(rawText))) {
    return {
      status: httpStatus === 401 ? 401 : 403,
      code: 'AUTH_ERROR',
      message: VOICE_USER_MESSAGES.notConfigured,
      retryable: false,
      isDailyQuota: false,
      retryAfterSeconds: null,
      requestId,
      diagnosticSummary,
    };
  }

  if (httpStatus === 404 || MODEL_NOT_FOUND_PATTERNS.some((re) => re.test(rawText))) {
    return {
      status: 404,
      code: 'MODEL_UNAVAILABLE',
      message: VOICE_USER_MESSAGES.notConfigured,
      retryable: false,
      isDailyQuota: false,
      retryAfterSeconds: null,
      requestId,
      diagnosticSummary,
    };
  }

  if (NETWORK_ERROR_PATTERNS.some((re) => re.test(rawText)) || httpStatus === 502 || httpStatus === 503 || httpStatus === 504) {
    return {
      status: httpStatus && httpStatus >= 500 ? httpStatus : 503,
      code: 'NETWORK_ERROR',
      message: VOICE_USER_MESSAGES.networkFailure,
      retryable: true,
      isDailyQuota: false,
      retryAfterSeconds: retryAfterSeconds ?? 3,
      requestId,
      diagnosticSummary,
    };
  }

  return {
    status: httpStatus ?? 502,
    code: 'UPSTREAM_ERROR',
    message: VOICE_USER_MESSAGES.networkFailure,
    retryable: true,
    isDailyQuota: false,
    retryAfterSeconds: retryAfterSeconds ?? 5,
    requestId,
    diagnosticSummary,
  };
}

/**
 * Bounded exponential backoff with jitter. Returns null when retries are exhausted
 * or when the error must not be auto-retried (e.g., daily quota exhausted).
 */
export function computeBackoffDelayMs(params: {
  attempt: number;
  retryable: boolean;
  isDailyQuota?: boolean;
  retryAfterSeconds?: number | null;
  maxRetries?: number;
  randomValue?: number;
}): number | null {
  const maxRetries = params.maxRetries ?? MAX_VOICE_BACKOFF_RETRIES;
  if (!params.retryable || params.isDailyQuota || params.attempt >= maxRetries) {
    return null;
  }
  const serverMs = params.retryAfterSeconds ? params.retryAfterSeconds * 1000 : 0;
  const expMs = Math.min(60_000, 2000 * Math.pow(2, Math.max(0, params.attempt)));
  const baseMs = Math.max(serverMs, expMs);
  const rand = typeof params.randomValue === 'number' ? params.randomValue : Math.random();
  const jitterMs = Math.round(baseMs * 0.2 * Math.min(1, Math.max(0, rand)));
  return Math.min(65_000, baseMs + jitterMs);
}

export function validateAudioChunkPayload(audio: unknown): audio is string {
  if (typeof audio !== 'string') return false;
  if (audio.length === 0 || audio.length > MAX_AUDIO_CHUNK_BASE64_BYTES) return false;
  return /^[A-Za-z0-9+/=_-]+$/.test(audio);
}

/**
 * Per-user in-memory sliding window + short cooldown limiter to prevent rapid
 * double-clicks, reconnect storms, or duplicate session creation while keeping
 * separate users isolated from one another.
 */
export class UserVoiceRateLimiter {
  private readonly windowMs: number;
  private readonly maxPerWindow: number;
  private readonly minCooldownMs: number;
  private readonly timestampsByUser = new Map<string, number[]>();

  constructor(options?: { windowMs?: number; maxPerWindow?: number; minCooldownMs?: number }) {
    this.windowMs = options?.windowMs ?? 60_000;
    this.maxPerWindow = options?.maxPerWindow ?? 6;
    this.minCooldownMs = options?.minCooldownMs ?? 1_500;
  }

  check(userId: string, nowMs = Date.now()): {
    allowed: boolean;
    retryAfterSeconds: number;
    reason?: 'cooldown' | 'window_limit';
  } {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.timestampsByUser.get(userId) ?? []).filter((ts) => ts > cutoff);

    const lastTs = recent[recent.length - 1];
    if (lastTs !== undefined && nowMs - lastTs < this.minCooldownMs) {
      const waitMs = this.minCooldownMs - (nowMs - lastTs);
      this.timestampsByUser.set(userId, recent);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
        reason: 'cooldown',
      };
    }

    if (recent.length >= this.maxPerWindow) {
      const oldest = recent[0];
      const waitMs = this.windowMs - (nowMs - oldest);
      this.timestampsByUser.set(userId, recent);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
        reason: 'window_limit',
      };
    }

    recent.push(nowMs);
    this.timestampsByUser.set(userId, recent);

    // Opportunistic cleanup to keep map bounded
    if (this.timestampsByUser.size > 1000) {
      for (const [uid, list] of this.timestampsByUser.entries()) {
        const filtered = list.filter((ts) => ts > cutoff);
        if (filtered.length === 0) this.timestampsByUser.delete(uid);
        else this.timestampsByUser.set(uid, filtered);
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(userId?: string): void {
    if (userId) this.timestampsByUser.delete(userId);
    else this.timestampsByUser.clear();
  }
}

export interface VoiceHealthSelfChecks {
  passed: boolean;
  concurrencyLimiter: {
    passed: boolean;
    cooldownBlocked: boolean;
    otherUserIsolated: boolean;
  };
  rateLimit429Temp: {
    passed: boolean;
    code: string;
    status: number;
    retryable: boolean;
    retryAfterSeconds: number | null;
    backoffDelayMs: number | null;
  };
  dailyQuota429: {
    passed: boolean;
    code: string;
    status: number;
    retryable: boolean;
    isDailyQuota: boolean;
    autoRetryStopped: boolean;
  };
  secretRedaction: {
    passed: boolean;
  };
}

/**
 * Deterministic zero-quota self-check verifying concurrency isolation,
 * temporary HTTP 429 backoff handling, daily quota non-retry handling,
 * and log secret redaction without consuming live Gemini API quota.
 */
export function runVoiceReliabilitySelfChecks(): VoiceHealthSelfChecks {
  const testLimiter = new UserVoiceRateLimiter({
    windowMs: 60_000,
    maxPerWindow: 6,
    minCooldownMs: 1_500,
  });
  const baseTs = 1_000_000;
  const first = testLimiter.check('__health_a__', baseTs);
  const rapidDup = testLimiter.check('__health_a__', baseTs + 250);
  const otherUser = testLimiter.check('__health_b__', baseTs + 250);
  const cooldownBlocked = first.allowed && !rapidDup.allowed && rapidDup.reason === 'cooldown';
  const otherUserIsolated = otherUser.allowed;

  const tempErr = classifyGeminiVoiceError(
    {
      status: 429,
      message: 'RESOURCE_EXHAUSTED: Rate limit exceeded per minute',
      details: [{ retryDelay: '12s' }],
    },
    { isConfigured: true, headers: { 'Retry-After': '12' } }
  );
  const tempBackoff = computeBackoffDelayMs({
    attempt: 0,
    retryable: tempErr.retryable,
    isDailyQuota: tempErr.isDailyQuota,
    retryAfterSeconds: tempErr.retryAfterSeconds,
    randomValue: 0,
  });
  const tempPassed =
    tempErr.status === 429 &&
    tempErr.code === 'RATE_LIMIT_TEMP' &&
    tempErr.retryable === true &&
    tempErr.retryAfterSeconds === 12 &&
    tempBackoff === 12_000;

  const dailyErr = classifyGeminiVoiceError(
    new Error('429 RESOURCE_EXHAUSTED: You exceeded your current quota. Quota limit: 0 per day. Check billing.'),
    { isConfigured: true }
  );
  const dailyBackoff = computeBackoffDelayMs({
    attempt: 0,
    retryable: dailyErr.retryable,
    isDailyQuota: dailyErr.isDailyQuota,
    retryAfterSeconds: dailyErr.retryAfterSeconds,
  });
  const dailyPassed =
    dailyErr.status === 429 &&
    dailyErr.code === 'QUOTA_EXHAUSTED_DAILY' &&
    dailyErr.retryable === false &&
    dailyErr.isDailyQuota === true &&
    dailyBackoff === null;

  const redacted = redactSensitiveText(
    'err key=AIzaSyHealthCheckDummyKey1234567890 Authorization: Bearer tok_health_secret'
  );
  const redactionPassed =
    !redacted.includes('AIzaSyHealthCheckDummyKey1234567890') &&
    !redacted.includes('tok_health_secret') &&
    redacted.includes('[REDACTED');

  return {
    passed: cooldownBlocked && otherUserIsolated && tempPassed && dailyPassed && redactionPassed,
    concurrencyLimiter: {
      passed: cooldownBlocked && otherUserIsolated,
      cooldownBlocked,
      otherUserIsolated,
    },
    rateLimit429Temp: {
      passed: tempPassed,
      code: tempErr.code,
      status: tempErr.status,
      retryable: tempErr.retryable,
      retryAfterSeconds: tempErr.retryAfterSeconds,
      backoffDelayMs: tempBackoff,
    },
    dailyQuota429: {
      passed: dailyPassed,
      code: dailyErr.code,
      status: dailyErr.status,
      retryable: dailyErr.retryable,
      isDailyQuota: dailyErr.isDailyQuota,
      autoRetryStopped: dailyBackoff === null,
    },
    secretRedaction: {
      passed: redactionPassed,
    },
  };
}

export type ClientVoiceErrorCode =
  | 'RATE_LIMIT_TEMP'
  | 'QUOTA_EXHAUSTED_DAILY'
  | 'CONCURRENCY_LIMIT'
  | 'NOT_CONFIGURED'
  | 'AUTH_ERROR'
  | 'MODEL_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'BAD_MESSAGE'
  | 'UPSTREAM_ERROR';

export interface ClientVoiceErrorInfo {
  code: ClientVoiceErrorCode;
  status: number | null;
  message: string;
  retryable: boolean;
  isDailyQuota: boolean;
  retryAfterSeconds: number | null;
  requestId: string | null;
}

export const VOICE_CLIENT_MESSAGES = {
  tempRateLimit: 'The AI service is busy. Please wait a moment.',
  dailyQuota: 'The voice service has reached its usage limit. Please check your API quota.',
  notConfigured: 'The voice service is not configured correctly.',
  networkFailure: 'Connection interrupted. Please check your internet.',
} as const;

export const MAX_CLIENT_AUTO_RETRIES = 2;

export function parseRetryAfterHeader(raw: string | null | undefined, nowMs = Date.now()): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return val > 0 ? Math.min(3600, Math.max(1, Math.ceil(val))) : null;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const delta = Math.ceil((dateMs - nowMs) / 1000);
    return delta > 0 ? Math.min(3600, delta) : null;
  }
  return null;
}

export function normalizeVoiceClientError(input: {
  status?: number | null;
  code?: string | null;
  message?: string | null;
  retryable?: boolean | null;
  isDailyQuota?: boolean | null;
  retryAfterSeconds?: number | null;
  requestId?: string | null;
}): ClientVoiceErrorInfo {
  const status = typeof input.status === 'number' ? input.status : null;
  const codeRaw = (input.code ?? '').toUpperCase();
  const msgRaw = (input.message ?? '').trim();
  const lower = msgRaw.toLowerCase();

  const dailyHint =
    Boolean(input.isDailyQuota) ||
    codeRaw === 'QUOTA_EXHAUSTED_DAILY' ||
    /daily|per[\s_-]*day|billing|exceeded your current quota|usage limit/.test(lower);

  if (dailyHint) {
    return {
      code: 'QUOTA_EXHAUSTED_DAILY',
      status: status ?? 429,
      message: VOICE_CLIENT_MESSAGES.dailyQuota,
      retryable: false,
      isDailyQuota: true,
      retryAfterSeconds: input.retryAfterSeconds ?? null,
      requestId: input.requestId ?? null,
    };
  }

  if (
    status === 429 ||
    codeRaw === 'RATE_LIMIT_TEMP' ||
    codeRaw === 'QUOTA_EXCEEDED' ||
    codeRaw === 'CONCURRENCY_LIMIT' ||
    /429|resource_exhausted|too many requests|rate limit|service is busy/.test(lower)
  ) {
    return {
      code: codeRaw === 'CONCURRENCY_LIMIT' ? 'CONCURRENCY_LIMIT' : 'RATE_LIMIT_TEMP',
      status: status ?? 429,
      message: VOICE_CLIENT_MESSAGES.tempRateLimit,
      retryable: input.retryable ?? true,
      isDailyQuota: false,
      retryAfterSeconds:
        typeof input.retryAfterSeconds === 'number' && input.retryAfterSeconds > 0
          ? Math.ceil(input.retryAfterSeconds)
          : 10,
      requestId: input.requestId ?? null,
    };
  }

  if (
    codeRaw === 'NOT_CONFIGURED' ||
    codeRaw === 'AUTH_ERROR' ||
    codeRaw === 'MODEL_UNAVAILABLE' ||
    status === 503 && /not configured/.test(lower) ||
    status === 404
  ) {
    return {
      code:
        codeRaw === 'AUTH_ERROR'
          ? 'AUTH_ERROR'
          : codeRaw === 'MODEL_UNAVAILABLE'
          ? 'MODEL_UNAVAILABLE'
          : 'NOT_CONFIGURED',
      status,
      message: VOICE_CLIENT_MESSAGES.notConfigured,
      retryable: false,
      isDailyQuota: false,
      retryAfterSeconds: null,
      requestId: input.requestId ?? null,
    };
  }

  if (
    codeRaw === 'NETWORK_ERROR' ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /failed to fetch|network|connection interrupted|offline|timeout|socket/.test(lower)
  ) {
    return {
      code: 'NETWORK_ERROR',
      status,
      message: VOICE_CLIENT_MESSAGES.networkFailure,
      retryable: input.retryable ?? true,
      isDailyQuota: false,
      retryAfterSeconds:
        typeof input.retryAfterSeconds === 'number' && input.retryAfterSeconds > 0
          ? Math.ceil(input.retryAfterSeconds)
          : 4,
      requestId: input.requestId ?? null,
    };
  }

  return {
    code: 'UPSTREAM_ERROR',
    status,
    message: msgRaw || VOICE_CLIENT_MESSAGES.networkFailure,
    retryable: input.retryable ?? true,
    isDailyQuota: false,
    retryAfterSeconds: input.retryAfterSeconds ?? null,
    requestId: input.requestId ?? null,
  };
}

export function computeClientRetryDelayMs(params: {
  attempt: number;
  retryable: boolean;
  isDailyQuota?: boolean;
  retryAfterSeconds?: number | null;
  maxRetries?: number;
  randomValue?: number;
}): number | null {
  const maxRetries = params.maxRetries ?? MAX_CLIENT_AUTO_RETRIES;
  if (!params.retryable || params.isDailyQuota || params.attempt >= maxRetries) {
    return null;
  }
  const serverMs = params.retryAfterSeconds ? params.retryAfterSeconds * 1000 : 0;
  const expMs = Math.min(60_000, 2000 * Math.pow(2, Math.max(0, params.attempt)));
  const baseMs = Math.max(serverMs, expMs);
  const rand = typeof params.randomValue === 'number' ? params.randomValue : Math.random();
  return Math.min(65_000, baseMs + Math.round(baseMs * 0.2 * Math.min(1, Math.max(0, rand))));
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

export function computeRmsEnergy(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}

/**
 * Simple RMS speech activity gate with hangover frames so quiet room silence
 * isn't streamed continuously while speech tails stay intact.
 */
export class SpeechActivityGate {
  private readonly threshold: number;
  private readonly hangoverFrames: number;
  private remainingHangover = 0;

  constructor(options?: { threshold?: number; hangoverFrames?: number }) {
    this.threshold = options?.threshold ?? 0.008;
    this.hangoverFrames = options?.hangoverFrames ?? 4;
  }

  shouldSend(samples: Float32Array): boolean {
    const rms = computeRmsEnergy(samples);
    if (rms >= this.threshold) {
      this.remainingHangover = this.hangoverFrames;
      return true;
    }
    if (this.remainingHangover > 0) {
      this.remainingHangover -= 1;
      return true;
    }
    return false;
  }

  reset(): void {
    this.remainingHangover = 0;
  }
}

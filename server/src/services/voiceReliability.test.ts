import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UserVoiceRateLimiter,
  VOICE_USER_MESSAGES,
  classifyGeminiVoiceError,
  computeBackoffDelayMs,
  isValidLiveModelName,
  parseRetryAfterSeconds,
  redactSensitiveText,
  validateAudioChunkPayload,
} from './voiceReliability.ts';

test('parseRetryAfterSeconds handles numeric seconds, Google duration strings, and HTTP dates', () => {
  assert.equal(parseRetryAfterSeconds('12'), 12);
  assert.equal(parseRetryAfterSeconds('12.2'), 13);
  assert.equal(parseRetryAfterSeconds('15s'), 15);
  assert.equal(parseRetryAfterSeconds('1.5s'), 2);
  assert.equal(parseRetryAfterSeconds('1m30s'), 90);
  const now = Date.parse('2026-12-26T00:00:00.000Z');
  assert.equal(parseRetryAfterSeconds('Sat, 26 Dec 2026 00:00:25 GMT', now), 25);
  assert.equal(parseRetryAfterSeconds(''), null);
  assert.equal(parseRetryAfterSeconds('invalid'), null);
});

test('redactSensitiveText removes API keys, bearer tokens, and query secrets', () => {
  const sample =
    'Failed calling wss://host?key=AIzaSyFakeKey1234567890abcdef&ticket=secretTicket Authorization: Bearer tok_12345';
  const cleaned = redactSensitiveText(sample);
  assert.equal(cleaned.includes('AIzaSyFakeKey1234567890abcdef'), false);
  assert.equal(cleaned.includes('secretTicket'), false);
  assert.equal(cleaned.includes('tok_12345'), false);
  assert.match(cleaned, /\[REDACTED/);
});

test('classifyGeminiVoiceError distinguishes temporary 429 from daily quota / billing exhaustion', () => {
  const temp = classifyGeminiVoiceError(
    {
      status: 429,
      message: 'RESOURCE_EXHAUSTED: Rate limit exceeded per minute',
      details: [{ retryDelay: '14s' }],
    },
    { isConfigured: true, headers: { 'x-goog-request-id': 'req-temp-1' } }
  );
  assert.equal(temp.status, 429);
  assert.equal(temp.code, 'RATE_LIMIT_TEMP');
  assert.equal(temp.retryable, true);
  assert.equal(temp.isDailyQuota, false);
  assert.equal(temp.retryAfterSeconds, 14);
  assert.equal(temp.requestId, 'req-temp-1');
  assert.equal(temp.message, VOICE_USER_MESSAGES.tempRateLimit);

  const daily = classifyGeminiVoiceError(
    new Error('429 RESOURCE_EXHAUSTED: You exceeded your current quota, check your billing details. Quota limit: 0 per day.'),
    { isConfigured: true }
  );
  assert.equal(daily.status, 429);
  assert.equal(daily.code, 'QUOTA_EXHAUSTED_DAILY');
  assert.equal(daily.retryable, false);
  assert.equal(daily.isDailyQuota, true);
  assert.equal(daily.message, VOICE_USER_MESSAGES.dailyQuota);

  const headerRetry = classifyGeminiVoiceError(
    { status: 429, message: 'Too many requests' },
    { isConfigured: true, headers: { 'Retry-After': '22' } }
  );
  assert.equal(headerRetry.retryAfterSeconds, 22);
});

test('classifyGeminiVoiceError handles unconfigured, auth, 404 model, and network failures', () => {
  const missing = classifyGeminiVoiceError(new Error('anything'), { isConfigured: false });
  assert.equal(missing.code, 'NOT_CONFIGURED');
  assert.equal(missing.retryable, false);
  assert.equal(missing.message, VOICE_USER_MESSAGES.notConfigured);

  const auth = classifyGeminiVoiceError(new Error('403 PERMISSION_DENIED API_KEY_INVALID'), {
    isConfigured: true,
  });
  assert.equal(auth.code, 'AUTH_ERROR');
  assert.equal(auth.retryable, false);
  assert.equal(auth.message, VOICE_USER_MESSAGES.notConfigured);

  const missingModel = classifyGeminiVoiceError(new Error('404 NOT_FOUND model does not support bidi'), {
    isConfigured: true,
  });
  assert.equal(missingModel.code, 'MODEL_UNAVAILABLE');
  assert.equal(missingModel.retryable, false);

  const network = classifyGeminiVoiceError(new Error('ECONNRESET socket hang up'), {
    isConfigured: true,
  });
  assert.equal(network.code, 'NETWORK_ERROR');
  assert.equal(network.retryable, true);
  assert.equal(network.message, VOICE_USER_MESSAGES.networkFailure);
});

test('computeBackoffDelayMs respects bounds, jitter, server delay, and stops on daily quota or max retries', () => {
  assert.equal(
    computeBackoffDelayMs({ attempt: 0, retryable: false, isDailyQuota: true, retryAfterSeconds: 10 }),
    null
  );
  assert.equal(
    computeBackoffDelayMs({ attempt: 2, retryable: true, maxRetries: 2, retryAfterSeconds: 5 }),
    null
  );

  const d0 = computeBackoffDelayMs({
    attempt: 0,
    retryable: true,
    retryAfterSeconds: 10,
    randomValue: 0.5,
  });
  assert.equal(d0, 11_000);

  const d1 = computeBackoffDelayMs({
    attempt: 1,
    retryable: true,
    retryAfterSeconds: null,
    randomValue: 0,
  });
  assert.equal(d1, 4_000);
});

test('UserVoiceRateLimiter enforces cooldown and per-user window while isolating simultaneous users', () => {
  const limiter = new UserVoiceRateLimiter({ windowMs: 60_000, maxPerWindow: 3, minCooldownMs: 1_500 });
  const t0 = 1_000_000;

  assert.equal(limiter.check('user-a', t0).allowed, true);
  // Rapid double-click within cooldown blocked
  const rapid = limiter.check('user-a', t0 + 400);
  assert.equal(rapid.allowed, false);
  assert.equal(rapid.reason, 'cooldown');
  assert.ok(rapid.retryAfterSeconds >= 1);

  // Separate user is unaffected by user-a cooldown or quota
  assert.equal(limiter.check('user-b', t0 + 400).allowed, true);

  assert.equal(limiter.check('user-a', t0 + 2_000).allowed, true);
  assert.equal(limiter.check('user-a', t0 + 4_000).allowed, true);

  const fourth = limiter.check('user-a', t0 + 6_000);
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.reason, 'window_limit');
  assert.ok(fourth.retryAfterSeconds > 50);

  // After window expires, user-a is allowed again
  assert.equal(limiter.check('user-a', t0 + 61_000).allowed, true);
});

test('validateAudioChunkPayload and isValidLiveModelName reject unsafe inputs', () => {
  assert.equal(isValidLiveModelName('gemini-4-live'), true);
  assert.equal(isValidLiveModelName('gemini/bad model!'), false);
  assert.equal(validateAudioChunkPayload('AAAA'), true);
  assert.equal(validateAudioChunkPayload(''), false);
  assert.equal(validateAudioChunkPayload('bad payload!'), false);
  assert.equal(validateAudioChunkPayload('A'.repeat(300 * 1024)), false);
});

test('runVoiceReliabilitySelfChecks passes concurrency, temp 429, daily quota, and redaction checks', async () => {
  const { runVoiceReliabilitySelfChecks } = await import('./voiceReliability.ts');
  const checks = runVoiceReliabilitySelfChecks();
  assert.equal(checks.passed, true);
  assert.equal(checks.concurrencyLimiter.passed, true);
  assert.equal(checks.rateLimit429Temp.passed, true);
  assert.equal(checks.dailyQuota429.passed, true);
  assert.equal(checks.dailyQuota429.autoRetryStopped, true);
  assert.equal(checks.secretRedaction.passed, true);
});

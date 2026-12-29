import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SpeechActivityGate,
  VOICE_CLIENT_MESSAGES,
  computeClientRetryDelayMs,
  computeRmsEnergy,
  formatCountdown,
  normalizeVoiceClientError,
  parseRetryAfterHeader,
} from './voiceReliability.ts';

test('normalizeVoiceClientError maps 429, daily quota, config, and network errors to friendly messages', () => {
  const temp = normalizeVoiceClientError({ status: 429, retryAfterSeconds: 12 });
  assert.equal(temp.code, 'RATE_LIMIT_TEMP');
  assert.equal(temp.retryable, true);
  assert.equal(temp.retryAfterSeconds, 12);
  assert.equal(temp.message, VOICE_CLIENT_MESSAGES.tempRateLimit);

  const daily = normalizeVoiceClientError({
    status: 429,
    code: 'QUOTA_EXHAUSTED_DAILY',
    retryable: false,
    isDailyQuota: true,
  });
  assert.equal(daily.code, 'QUOTA_EXHAUSTED_DAILY');
  assert.equal(daily.retryable, false);
  assert.equal(daily.isDailyQuota, true);
  assert.equal(daily.message, VOICE_CLIENT_MESSAGES.dailyQuota);

  const cfg = normalizeVoiceClientError({ code: 'NOT_CONFIGURED', status: 503 });
  assert.equal(cfg.retryable, false);
  assert.equal(cfg.message, VOICE_CLIENT_MESSAGES.notConfigured);

  const net = normalizeVoiceClientError({ message: 'Failed to fetch' });
  assert.equal(net.code, 'NETWORK_ERROR');
  assert.equal(net.retryable, true);
  assert.equal(net.message, VOICE_CLIENT_MESSAGES.networkFailure);
});

test('computeClientRetryDelayMs stops immediately on non-retryable or max retries', () => {
  assert.equal(
    computeClientRetryDelayMs({ attempt: 0, retryable: false, isDailyQuota: true }),
    null
  );
  assert.equal(
    computeClientRetryDelayMs({ attempt: 2, retryable: true, maxRetries: 2 }),
    null
  );
  assert.equal(
    computeClientRetryDelayMs({
      attempt: 0,
      retryable: true,
      retryAfterSeconds: 8,
      randomValue: 0,
    }),
    8_000
  );
});

test('parseRetryAfterHeader and formatCountdown handle common values', () => {
  assert.equal(parseRetryAfterHeader('15'), 15);
  assert.equal(parseRetryAfterHeader('invalid'), null);
  assert.equal(formatCountdown(9), '9s');
  assert.equal(formatCountdown(60), '1m');
  assert.equal(formatCountdown(75), '1m 15s');
});

test('SpeechActivityGate filters pure silence while keeping speech onset and hangover tails', () => {
  const gate = new SpeechActivityGate({ threshold: 0.01, hangoverFrames: 2 });
  const silence = new Float32Array(256).fill(0);
  const loud = new Float32Array(256).fill(0.05);

  assert.equal(computeRmsEnergy(silence), 0);
  assert.equal(gate.shouldSend(silence), false);
  assert.equal(gate.shouldSend(loud), true);
  // 2 hangover frames stay open to avoid clipping word endings
  assert.equal(gate.shouldSend(silence), true);
  assert.equal(gate.shouldSend(silence), true);
  // Closed again after hangover completes
  assert.equal(gate.shouldSend(silence), false);
});

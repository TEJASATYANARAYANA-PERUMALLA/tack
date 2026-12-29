import test from 'node:test';
import assert from 'node:assert/strict';
import {
  env,
  isPlaceholderSecret,
  readOptionalSecret,
  sanitizeSecret,
  validateYouTubeApiKeyFormat,
  getYouTubeApiKey,
  getVimeoAccessToken,
  getVideoCredentialsHealth,
} from './env.ts';

test('sanitizeSecret trims whitespace and removes accidental wrapping quotes', () => {
  assert.equal(sanitizeSecret(undefined), '');
  assert.equal(sanitizeSecret('   '), '');
  assert.equal(sanitizeSecret('  "abc123"  '), 'abc123');
  assert.equal(sanitizeSecret(" 'xyz789' \n"), 'xyz789');
  assert.equal(sanitizeSecret('plain_token-1'), 'plain_token-1');
});

test('validateYouTubeApiKeyFormat rejects missing, placeholder, and malformed values', () => {
  assert.equal(validateYouTubeApiKeyFormat('').status, 'MISSING_CREDENTIALS');
  assert.equal(validateYouTubeApiKeyFormat('   ').status, 'MISSING_CREDENTIALS');
  assert.equal(validateYouTubeApiKeyFormat('YOUR_YOUTUBE_API_KEY').status, 'INVALID_FORMAT');
  assert.equal(validateYouTubeApiKeyFormat('<paste-key-here>').status, 'INVALID_FORMAT');
  assert.equal(validateYouTubeApiKeyFormat('too-short').status, 'INVALID_FORMAT');
  assert.equal(
    validateYouTubeApiKeyFormat('key with spaces inside it 1234567890').status,
    'INVALID_FORMAT'
  );
  assert.equal(
    validateYouTubeApiKeyFormat('bad?query=param&injection=12345').status,
    'INVALID_FORMAT'
  );
});

test('validateYouTubeApiKeyFormat accepts well-formed keys even when wrapped in quotes', () => {
  const sample = 'TEST_SYNTHETIC_KEY_FORMAT_0123456789abc';
  const check = validateYouTubeApiKeyFormat(`  "${sample}"  `);
  assert.equal(check.configured, true);
  assert.equal(check.validFormat, true);
  assert.equal(check.status, 'CONFIGURED');
});

test('readOptionalSecret rejects placeholders and supports canonical-first aliases', () => {
  const prevPrimary = process.env['TEST_CANONICAL_SECRET'];
  const prevLegacy = process.env['TEST_LEGACY_SECRET'];
  try {
    assert.equal(isPlaceholderSecret('MY_GEMINI_API_KEY'), true);
    assert.equal(isPlaceholderSecret('YOUR_API_KEY'), true);
    assert.equal(isPlaceholderSecret('<paste-here>'), true);
    assert.equal(isPlaceholderSecret('real_key_value_998877'), false);

    process.env['TEST_CANONICAL_SECRET'] = 'MY_FAKE_PLACEHOLDER';
    process.env['TEST_LEGACY_SECRET'] = '  "real_legacy_value_1234"  ';
    assert.equal(readOptionalSecret('TEST_CANONICAL_SECRET', 'TEST_LEGACY_SECRET'), 'real_legacy_value_1234');

    process.env['TEST_CANONICAL_SECRET'] = 'real_canonical_value_5678';
    assert.equal(readOptionalSecret('TEST_CANONICAL_SECRET', 'TEST_LEGACY_SECRET'), 'real_canonical_value_5678');

    process.env['TEST_CANONICAL_SECRET'] = 'replace_me';
    process.env['TEST_LEGACY_SECRET'] = '   ';
    assert.equal(readOptionalSecret('TEST_CANONICAL_SECRET', 'TEST_LEGACY_SECRET'), '');
  } finally {
    if (prevPrimary === undefined) delete process.env['TEST_CANONICAL_SECRET'];
    else process.env['TEST_CANONICAL_SECRET'] = prevPrimary;
    if (prevLegacy === undefined) delete process.env['TEST_LEGACY_SECRET'];
    else process.env['TEST_LEGACY_SECRET'] = prevLegacy;
  }
});

test('env voice defaults keep gemini-4-live and safe concurrency of 1', () => {
  if (!process.env['GEMINI_LIVE_MODEL']) {
    assert.equal(env.geminiLiveModel, 'gemini-4-live');
  }
  if (!process.env['VOICE_MAX_CONCURRENT_SESSIONS']) {
    assert.equal(env.voiceMaxConcurrentSessions, 1);
  }
});

test('runtime getters and health report never leak secret values', () => {
  const prevYt = process.env['YOUTUBE_API_KEY'];
  const prevVimeo = process.env['VIMEO_ACCESS_TOKEN'];
  const fakeYt = 'SYNTHETIC_NONREAL_TESTKEY_0123456789';
  const fakeVimeo = 'SYNTHETIC_NONREAL_VIMEO_TOKEN_012345';

  try {
    process.env['YOUTUBE_API_KEY'] = `"${fakeYt}"`;
    process.env['VIMEO_ACCESS_TOKEN'] = fakeVimeo;

    assert.equal(getYouTubeApiKey(), fakeYt);
    assert.equal(getVimeoAccessToken(), fakeVimeo);

    const health = getVideoCredentialsHealth();
    const serialized = JSON.stringify(health);
    assert.equal(health.youtube.status, 'CONFIGURED');
    assert.equal(health.vimeo.status, 'CONFIGURED');
    assert.equal(health.wikimediaCommons.status, 'NO_KEY_REQUIRED');
    assert.equal(health.internetArchive.status, 'NO_KEY_REQUIRED');
    assert.ok(!serialized.includes(fakeYt));
    assert.ok(!serialized.includes(fakeVimeo));

    process.env['YOUTUBE_API_KEY'] = 'YOUR_API_KEY';
    assert.equal(getYouTubeApiKey(), '');
    assert.equal(getVideoCredentialsHealth().youtube.status, 'INVALID_FORMAT');
  } finally {
    if (prevYt === undefined) delete process.env['YOUTUBE_API_KEY'];
    else process.env['YOUTUBE_API_KEY'] = prevYt;
    if (prevVimeo === undefined) delete process.env['VIMEO_ACCESS_TOKEN'];
    else process.env['VIMEO_ACCESS_TOKEN'] = prevVimeo;
  }
});

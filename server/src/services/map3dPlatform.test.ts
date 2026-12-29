import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeConfiguredHttpsBase,
  normalizeCacheKey,
  buildHonestStraightLineFallback,
} from './mapProviders.ts';
import {
  tokenizeForRag,
  cosineSimilarity,
  computeLexicalScore,
  validateToolAction,
} from './mapRagService.ts';

test('sanitizeConfiguredHttpsBase accepts valid https URLs and rejects unsafe ones', () => {
  const fallback = 'https://router.project-osrm.org';
  assert.equal(sanitizeConfiguredHttpsBase(undefined, fallback), fallback);
  assert.equal(sanitizeConfiguredHttpsBase('', fallback), fallback);
  assert.equal(sanitizeConfiguredHttpsBase('http://insecure.example.com', fallback), fallback);
  assert.equal(sanitizeConfiguredHttpsBase('https://user:pass@secret.example.com', fallback), fallback);
  assert.equal(sanitizeConfiguredHttpsBase('javascript:alert(1)', fallback), fallback);
  assert.equal(sanitizeConfiguredHttpsBase('not-a-url', fallback), fallback);
  assert.equal(
    sanitizeConfiguredHttpsBase('https://routing.example.org/', fallback),
    'https://routing.example.org'
  );
});

test('normalizeCacheKey produces deterministic case-insensitive trimmed hash keys', () => {
  const k1 = normalizeCacheKey(['om-geo', 'Hyderabad ', '10']);
  const k2 = normalizeCacheKey(['OM-GEO', 'hyderabad', '10']);
  const k3 = normalizeCacheKey(['om-geo', 'Mumbai', '10']);
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.equal(k1.length, 48);
});

test('buildHonestStraightLineFallback explicitly marks isRoadRouted as false', () => {
  const result = buildHonestStraightLineFallback(
    [
      { lat: 17.385, lng: 78.4867, label: 'Hyderabad Center' },
      { lat: 17.3616, lng: 78.4747, label: 'Charminar' },
    ],
    'OSRM unreachable'
  );
  assert.equal(result.isRoadRouted, false);
  assert.equal(result.providerCode, 'straight_line_fallback');
  assert.equal(result.durationSeconds, 0);
  assert.equal(result.steps.length, 0);
  assert.ok(result.distanceMeters > 2000 && result.distanceMeters < 4000);
  assert.equal(result.geometry.type, 'LineString');
  assert.equal(result.geometry.coordinates.length, 2);
  assert.match(result.disclaimer, /NOT road navigation/i);
});

test('tokenizeForRag strips stopwords, punctuation, and short tokens', () => {
  const tokens = tokenizeForRag('Show me the famous temples in Hyderabad, India!');
  assert.ok(tokens.includes('famous'));
  assert.ok(tokens.includes('temples'));
  assert.ok(tokens.includes('hyderabad'));
  assert.ok(tokens.includes('india'));
  assert.ok(!tokens.includes('the'));
  assert.ok(!tokens.includes('show'));
  assert.ok(!tokens.includes('in'));
});

test('cosineSimilarity computes exact cosine similarity and guards mismatches', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 2], [1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
});

test('computeLexicalScore boosts title matches over body-only matches', () => {
  const tokens = tokenizeForRag('charminar hyderabad');
  const titleMatch = computeLexicalScore(tokens, 'Historic monument in Telangana', 'Charminar Hyderabad');
  const bodyOnly = computeLexicalScore(tokens, 'Near Charminar in Hyderabad city', 'Birla Mandir');
  assert.ok(titleMatch > bodyOnly);
  assert.equal(computeLexicalScore([], 'Charminar', 'Charminar'), 0);
});

test('validateToolAction enforces schemas, valid coordinates, and blocks unauthorized trip IDOR', () => {
  const allowedTrip = '11111111-1111-4111-8111-111111111111';
  const otherUsersTrip = '22222222-2222-4222-8222-222222222222';
  const authSet = new Set([allowedTrip]);

  // Authorized trip allowed
  const okTrip = validateToolAction('show_itinerary', { tripId: allowedTrip }, authSet);
  assert.ok(okTrip);
  assert.equal(okTrip.type, 'show_itinerary');

  // Unauthorized trip blocked (IDOR prevention)
  assert.equal(validateToolAction('show_itinerary', { tripId: otherUsersTrip }, authSet), null);
  assert.equal(validateToolAction('show_itinerary', { tripId: 'not-a-uuid' }, authSet), null);

  // Valid city view allowed
  const okCity = validateToolAction(
    'set_view_city',
    { name: 'London', lat: 51.5074, lng: -0.1278, dimension: '3d' },
    authSet
  );
  assert.ok(okCity);
  assert.equal(okCity.type, 'set_view_city');

  // Out-of-range coordinates rejected
  assert.equal(
    validateToolAction('set_view_city', { name: 'Bad', lat: 999, lng: 0 }, authSet),
    null
  );

  // Unknown tool names / injection attempts rejected
  assert.equal(
    validateToolAction('execute_sql', { query: 'DROP TABLE users' }, authSet),
    null
  );
  assert.equal(
    validateToolAction('open_url', { url: 'javascript:alert(1)' }, authSet),
    null
  );
});

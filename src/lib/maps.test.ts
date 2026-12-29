import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyMapsErrorMessage, isTransientMapsError } from './maps.ts';

describe('Maps transient error detection', () => {
  it('detects Google Places UNAVAILABLE errors accurately', () => {
    const err = new Error(
      'PLACES_SEARCH_TEXT: UNAVAILABLE: Error in searchByText: The service is currently unavailable.'
    );
    assert.equal(isTransientMapsError(err), true);
    assert.match(
      friendlyMapsErrorMessage(err, 'map locations'),
      /temporarily unavailable/i
    );
  });

  it('detects DEADLINE_EXCEEDED, INTERNAL, and 503 errors', () => {
    assert.equal(isTransientMapsError(new Error('DEADLINE_EXCEEDED')), true);
    assert.equal(isTransientMapsError(new Error('503 Service Unavailable')), true);
    assert.equal(isTransientMapsError({ code: 'INTERNAL' }), true);
  });

  it('does not treat auth or quota errors as transient', () => {
    assert.equal(isTransientMapsError(new Error('PERMISSION_DENIED')), false);
    assert.equal(isTransientMapsError(new Error('RESOURCE_EXHAUSTED')), false);
    assert.equal(isTransientMapsError(new Error('ZERO_RESULTS')), false);
  });
});

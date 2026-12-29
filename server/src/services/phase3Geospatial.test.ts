import test from 'node:test';
import assert from 'node:assert/strict';
import { INDIA_STATES_AND_UTS, INDIA_STATES_COUNT, INDIA_UTS_COUNT } from '../../../src/data/indiaRegions.ts';
import { prepareJourneyWaypoints } from './phase3GeospatialService.ts';

test('India region registry contains all 28 states and 8 union territories with unique codes', () => {
  assert.equal(INDIA_STATES_COUNT, 28);
  assert.equal(INDIA_UTS_COUNT, 8);
  assert.equal(INDIA_STATES_AND_UTS.length, 36);
  const codes = new Set(INDIA_STATES_AND_UTS.map((r) => r.code.toUpperCase()));
  assert.equal(codes.size, 36);
});

test('prepareJourneyWaypoints validates coordinates and rejects fewer than 2 valid stops', () => {
  assert.throws(() =>
    prepareJourneyWaypoints({
      stops: [{ id: '1', name: 'Invalid', lat: 999, lng: 78 }],
    })
  );
  assert.throws(() =>
    prepareJourneyWaypoints({
      stops: [{ id: '1', name: 'Only One', lat: 17.3616, lng: 78.4747 }],
    })
  );
});

test('prepareJourneyWaypoints optimizes zigzag stops and builds round-trip loops accurately', () => {
  const out = prepareJourneyWaypoints({
    stops: [
      { id: '1', name: 'Charminar', lat: 17.3616, lng: 78.4747, category: 'landmark' },
      { id: '2', name: 'Hussain Sagar', lat: 17.4239, lng: 78.4738, category: 'outdoor' },
      { id: '3', name: 'Salar Jung', lat: 17.3713, lng: 78.4804, category: 'indoor' },
    ],
    optimizeOrder: true,
    roundTrip: true,
  });

  assert.equal(out.orderedStops.length, 4);
  assert.equal(out.orderedStops[0].id, '1');
  assert.equal(out.orderedStops[1].id, '3');
  assert.equal(out.orderedStops[2].id, '2');
  assert.equal(out.orderedStops[3].id, '1-return');
  assert.ok(out.distanceSavedKm > 4);
});

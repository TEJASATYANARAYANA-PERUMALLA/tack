import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canGoBackInHistory,
  evaluateTrafficCondition,
  normalizeHeading,
  parseIsoDurationSeconds,
  summarizeSpeedIntervals,
} from './trafficNotifications.ts';

describe('trafficNotifications helpers', () => {
  it('parses Google Routes API duration strings accurately', () => {
    assert.equal(parseIsoDurationSeconds('742s'), 742);
    assert.equal(parseIsoDurationSeconds('123.5s'), 123.5);
    assert.equal(parseIsoDurationSeconds('0s'), 0);
    assert.equal(parseIsoDurationSeconds(90), 90);
    assert.equal(parseIsoDurationSeconds('12m'), null);
    assert.equal(parseIsoDurationSeconds(undefined), null);
    assert.equal(parseIsoDurationSeconds('-10s'), null);
    assert.equal(parseIsoDurationSeconds(''), null);
  });

  it('summarizes speedReadingIntervals without mutating input', () => {
    const summary = summarizeSpeedIntervals([
      { startPolylinePointIndex: 0, endPolylinePointIndex: 4, speed: 'NORMAL' },
      { startPolylinePointIndex: 4, endPolylinePointIndex: 6, speed: 'SLOW' },
      { startPolylinePointIndex: 6, endPolylinePointIndex: 9, speed: 'TRAFFIC_JAM' },
      { startPolylinePointIndex: 9, endPolylinePointIndex: 12, speed: 'normal' },
    ]);
    assert.deepEqual(summary, { normal: 2, slow: 1, trafficJam: 1 });
    assert.deepEqual(summarizeSpeedIntervals(null), { normal: 0, slow: 0, trafficJam: 0 });
  });

  it('returns unknown honestly when staticDuration and intervals are missing', () => {
    const result = evaluateTrafficCondition({
      durationSeconds: 1200,
      staticDurationSeconds: null,
      routeLabel: 'Hyderabad to Charminar',
    });
    assert.equal(result.level, 'unknown');
    assert.equal(result.hasLiveData, false);
    assert.equal(result.delaySeconds, null);
    assert.equal(result.shouldNotify, false);
  });

  it('classifies clear traffic accurately with zero delay', () => {
    const result = evaluateTrafficCondition({
      durationSeconds: 1200,
      staticDurationSeconds: 1180,
      speedReadingIntervals: [{ speed: 'NORMAL' }],
      routeLabel: 'Airport Express',
    });
    assert.equal(result.level, 'clear');
    assert.equal(result.hasLiveData, true);
    assert.equal(result.shouldNotify, false);
  });

  it('classifies light, moderate, and heavy traffic from real delay deltas', () => {
    const light = evaluateTrafficCondition({
      durationSeconds: 1380,
      staticDurationSeconds: 1200,
    });
    assert.equal(light.level, 'light');
    assert.equal(light.delayMinutes, 3);
    assert.equal(light.shouldNotify, true);

    const moderate = evaluateTrafficCondition({
      durationSeconds: 1560,
      staticDurationSeconds: 1200,
      speedReadingIntervals: [{ speed: 'SLOW' }, { speed: 'SLOW' }],
    });
    assert.equal(moderate.level, 'moderate');
    assert.equal(moderate.delayMinutes, 6);
    assert.equal(moderate.shouldNotify, true);

    const heavy = evaluateTrafficCondition({
      durationSeconds: 2220,
      staticDurationSeconds: 1200,
      speedReadingIntervals: [{ speed: 'TRAFFIC_JAM' }],
    });
    assert.equal(heavy.level, 'heavy');
    assert.equal(heavy.delayMinutes, 17);
    assert.equal(heavy.shouldNotify, true);
    assert.match(heavy.message, /1 congested segment/);
  });

  it('flags route warnings even without live traffic durations', () => {
    const result = evaluateTrafficCondition({
      warnings: ['This route includes a toll road.'],
      routeLabel: 'Mumbai Expressway',
    });
    assert.equal(result.level, 'unknown');
    assert.equal(result.shouldNotify, true);
    assert.match(result.message, /toll road/);
  });

  it('checks React Router history index safely for back button navigation', () => {
    assert.equal(canGoBackInHistory({ idx: 2 }), true);
    assert.equal(canGoBackInHistory({ idx: 1 }), true);
    assert.equal(canGoBackInHistory({ idx: 0 }), false);
    assert.equal(canGoBackInHistory(null), false);
    assert.equal(canGoBackInHistory({}), false);
  });

  it('normalizes compass headings into [0, 360)', () => {
    assert.equal(normalizeHeading(0), 0);
    assert.equal(normalizeHeading(405), 45);
    assert.equal(normalizeHeading(-45), 315);
    assert.equal(normalizeHeading(Number.NaN), 0);
  });
});

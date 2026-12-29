import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateSmartBudget,
  isLikelyInternationalDestination,
} from './budgetIntelligenceService.ts';
import {
  diffItineraryVersions,
  haversineKm,
  optimizeDayStops,
} from './itineraryOptimizerService.ts';

test('isLikelyInternationalDestination distinguishes domestic and international destinations', () => {
  assert.equal(isLikelyInternationalDestination('Goa'), false);
  assert.equal(isLikelyInternationalDestination('Hyderabad'), false);
  assert.equal(isLikelyInternationalDestination('Japan'), true);
  assert.equal(isLikelyInternationalDestination('Singapore'), true);
});

test('calculateSmartBudget computes honest estimates, warnings, and lower-cost alternatives', async () => {
  const res = await calculateSmartBudget({
    destination: 'Japan',
    days: 7,
    adults: 2,
    children: 0,
    style: 'mid-range',
    currency: 'INR',
    targetBudget: 50000,
  });
  assert.equal(res.isEstimated, true);
  assert.equal(res.isInternational, true);
  assert.equal(res.withinTargetBudget, false);
  assert.ok(res.totalEstimated > 50000);
  assert.ok(res.warnings.length >= 1);
  assert.ok(res.lowerCostAlternatives.length >= 1);
});

test('haversineKm measures real geographic distances accurately', () => {
  // Hyderabad Charminar to Salar Jung Museum (~1.2 km)
  const d = haversineKm(17.3616, 78.4747, 17.3713, 78.4804);
  assert.ok(d > 1.0 && d < 1.6);
});

test('optimizeDayStops reduces zigzag distance and emits wet-weather guidance', () => {
  const stops = [
    { id: '1', name: 'Charminar', lat: 17.3616, lng: 78.4747, durationMins: 90, category: 'outdoor' as const },
    { id: '2', name: 'Hussain Sagar', lat: 17.4239, lng: 78.4738, durationMins: 90, category: 'outdoor' as const },
    { id: '3', name: 'Salar Jung', lat: 17.3713, lng: 78.4804, durationMins: 120, category: 'indoor' as const },
    { id: '4', name: 'Golconda Fort', lat: 17.3833, lng: 78.4011, durationMins: 150, category: 'outdoor' as const },
  ];
  const res = optimizeDayStops({ stops, pace: 'relaxed', wetWeather: true, accessibilityRequired: true });
  assert.ok(res.optimizedDistanceKm <= res.originalDistanceKm);
  assert.ok(res.distanceSavedKm > 0);
  assert.ok(res.recommendations.some((r) => /wet weather/i.test(r)));
  assert.ok(res.recommendations.some((r) => /accessibility/i.test(r)));
});

test('diffItineraryVersions computes accurate deltas', () => {
  const diff = diffItineraryVersions(
    { label: 'v1', estimatedCostInr: 25000, daysCount: 3, scheduleJson: [{}, {}] },
    { label: 'v2', estimatedCostInr: 21000, daysCount: 4, scheduleJson: [{}, {}, {}] }
  );
  assert.equal(diff.costDeltaInr, -4000);
  assert.equal(diff.daysDelta, 1);
  assert.equal(diff.stopsDelta, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SMART_DESTINATION_CATALOG,
  applyTargetedReplan,
  buildSmartItinerary,
  calculateSmartTripBudget,
  computeGroupExpenseSettlement,
  findSmartDestination,
  formatHackathonTripJson,
  haversineKm,
} from './smartPlannerEngine.ts';
import { buildIndianCityRagChunks } from './indianCitiesKnowledge.ts';
import {
  buildBookingModeShare,
  buildLastSixMonthsSeries,
  buildTopPlannedDestinations,
} from './adminMetricsHelper.ts';

test('buildSmartItinerary generates a valid Visakhapatnam 3-day plan within ₹8,000', () => {
  const plan = buildSmartItinerary({
    destination: 'Visakhapatnam',
    days: 3,
    travelers: 1,
    budgetInr: 8000,
    interests: ['Beaches', 'History', 'Food', 'Culture'],
    pace: 'balanced',
  });

  assert.equal(plan.catalog?.slug, 'visakhapatnam');
  assert.ok(plan.items.length >= 12);
  assert.equal(plan.budget.within_budget, true);
  assert.ok(plan.budget.total_cost_inr <= 8000, `Expected <= 8000, got ${plan.budget.total_cost_inr}`);
  assert.equal(plan.budget.estimated, true);
  assert.equal(
    plan.budget.total_cost_inr,
    plan.budget.transportation +
      plan.budget.accommodation +
      plan.budget.food +
      plan.budget.entry_tickets_activities +
      plan.budget.other
  );
});

test('calculateSmartTripBudget handles per_person vs group scopes with zero double-counting', () => {
  const budget = calculateSmartTripBudget(
    [
      {
        id: '1',
        dayNumber: 1,
        slot: 'Stay',
        sortOrder: 1,
        title: 'Hotel',
        category: 'stay',
        description: '',
        indoor: true,
        durationMinutes: 0,
        costInr: 2000,
        costScope: 'group',
        budgetBucket: 'accommodation',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'test',
        status: 'planned',
      },
      {
        id: '2',
        dayNumber: 1,
        slot: 'Food',
        sortOrder: 2,
        title: 'Meals',
        category: 'food',
        description: '',
        indoor: true,
        durationMinutes: 60,
        costInr: 500,
        costScope: 'per_person',
        budgetBucket: 'food',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'test',
        status: 'planned',
      },
      {
        id: '3',
        dayNumber: 1,
        slot: 'Morning',
        sortOrder: 3,
        title: 'Skipped stop',
        category: 'museum',
        description: '',
        indoor: true,
        durationMinutes: 60,
        costInr: 900,
        costScope: 'per_person',
        budgetBucket: 'entry_tickets_activities',
        isEstimated: true,
        lat: null,
        lng: null,
        distanceFromPrevKm: null,
        travelMinutesFromPrev: null,
        distanceSource: 'none',
        sourceName: 'test',
        status: 'skipped',
      },
    ],
    3,
    4000
  );

  // Stay is group = 2000 (not 6000!), Food is 500 * 3 = 1500, Skipped excluded
  assert.equal(budget.accommodation, 2000);
  assert.equal(budget.food, 1500);
  assert.equal(budget.entry_tickets_activities, 0);
  assert.equal(budget.total_cost_inr, 3500);
  assert.equal(budget.remaining_budget_inr, 500);
  assert.equal(budget.within_budget, true);
});

test('targeted weather_replan replaces only outdoor stops on affected day and preserves other days', () => {
  const initial = buildSmartItinerary({
    destination: 'Visakhapatnam',
    days: 3,
    travelers: 1,
    budgetInr: 8000,
    interests: ['Beaches', 'History', 'Food', 'Culture'],
  });

  const day2Before = initial.items.filter((i) => i.dayNumber === 2).map((i) => ({ id: i.id, title: i.title }));
  const day3Before = initial.items.filter((i) => i.dayNumber === 3).map((i) => ({ id: i.id, title: i.title }));

  const replan = applyTargetedReplan({
    destination: 'Visakhapatnam',
    items: initial.items,
    travelers: 1,
    budgetInr: 8000,
    changeType: 'weather_replan',
    targetDay: 1,
    reason: 'Heavy rain expected on Day 1',
  });

  const day1SightseeingAfter = replan.updatedItems.filter(
    (i) => i.dayNumber === 1 && i.slot !== 'Food' && i.slot !== 'Transport' && i.slot !== 'Stay'
  );
  for (const stop of day1SightseeingAfter) {
    assert.equal(stop.indoor, true, `Expected Day 1 stop "${stop.title}" to be indoor after rain replan`);
  }

  const day2After = replan.updatedItems.filter((i) => i.dayNumber === 2).map((i) => ({ id: i.id, title: i.title }));
  const day3After = replan.updatedItems.filter((i) => i.dayNumber === 3).map((i) => ({ id: i.id, title: i.title }));
  assert.deepEqual(day2After, day2Before);
  assert.deepEqual(day3After, day3Before);
});

test('budget_change scales operational costs toward lower target budget', () => {
  const initial = buildSmartItinerary({
    destination: 'Visakhapatnam',
    days: 3,
    travelers: 1,
    budgetInr: 8000,
    interests: ['Beaches', 'History', 'Food', 'Culture'],
  });

  const replan = applyTargetedReplan({
    destination: 'Visakhapatnam',
    items: initial.items,
    travelers: 1,
    budgetInr: 8000,
    changeType: 'budget_change',
    newBudgetInr: 6000,
    reason: 'Lower budget to ₹6,000',
  });

  assert.ok(replan.budget.total_cost_inr <= initial.budget.total_cost_inr);
  assert.equal(replan.budget.budgetInr, 6000);
});

test('formatHackathonTripJson outputs required schema fields', () => {
  const plan = buildSmartItinerary({
    destination: 'Visakhapatnam',
    days: 3,
    travelers: 1,
    budgetInr: 8000,
    interests: ['Beaches', 'History', 'Food', 'Culture'],
  });
  const json = formatHackathonTripJson({
    destination: 'Visakhapatnam',
    days: 3,
    items: plan.items,
    budget: plan.budget,
    replanned: false,
    distanceSource: 'straight_line',
  });
  assert.equal(json.destination, 'Visakhapatnam');
  assert.equal(json.days.length, 3);
  assert.equal(typeof json.total_cost_inr, 'number');
  assert.equal(typeof json.within_budget, 'boolean');
  assert.equal(json.replanned, false);
});

test('computeGroupExpenseSettlement balances equal expenses fairly', () => {
  const summary = computeGroupExpenseSettlement(
    [
      { id: 'a', displayName: 'Asha', role: 'owner' },
      { id: 'b', displayName: 'Ravi', role: 'companion' },
      { id: 'c', displayName: 'Neha', role: 'companion' },
    ],
    [
      { id: 'e1', paidByName: 'Asha', title: 'Stay', category: 'accommodation', amountInr: 3000, splitScope: 'equal' },
      { id: 'e2', paidByName: 'Ravi', title: 'Food', category: 'food', amountInr: 900, splitScope: 'equal' },
    ]
  );

  assert.equal(summary.totalSpentInr, 3900);
  assert.equal(summary.equalSharePerPersonInr, 1300);
  assert.ok(summary.settlements.length >= 1);
  const totalTransferred = summary.settlements.reduce((s, t) => s + t.amountInr, 0);
  assert.equal(totalTransferred, 1700); // Asha paid 3000 vs 1300 share -> +1700 owed to her
});

test('haversineKm computes sensible Visakhapatnam coastal distance', () => {
  const km = haversineKm(17.7143, 83.3236, 17.7825, 83.3852); // RK Beach -> Rushikonda Beach
  assert.ok(km > 8 && km < 15, `Expected 8-15 km, got ${km}`);
});

test('SMART_DESTINATION_CATALOG covers 10 Indian cities with valid coords and indoor rain backups', () => {
  assert.equal(SMART_DESTINATION_CATALOG.length, 10);
  const slugs = new Set<string>();
  const placeKeys = new Set<string>();
  for (const dest of SMART_DESTINATION_CATALOG) {
    assert.equal(slugs.has(dest.slug), false, `Duplicate city slug: ${dest.slug}`);
    slugs.add(dest.slug);
    assert.ok(dest.places.length >= 5, `${dest.name} needs >= 5 stops`);
    const indoorStops = dest.places.filter((p) => p.indoor).length;
    assert.ok(indoorStops >= 2, `${dest.name} needs >= 2 indoor rain alternatives`);
    for (const p of dest.places) {
      assert.equal(placeKeys.has(p.key), false, `Duplicate place key: ${p.key}`);
      placeKeys.add(p.key);
      assert.ok(p.lat >= 6 && p.lat <= 37, `Unexpected lat for ${p.name}: ${p.lat}`);
      assert.ok(p.lng >= 68 && p.lng <= 98, `Unexpected lng for ${p.name}: ${p.lng}`);
    }
  }
  assert.equal(findSmartDestination('Delhi')?.slug, 'new-delhi');
  assert.equal(findSmartDestination('Bangalore')?.slug, 'bengaluru');
  assert.equal(findSmartDestination('Kashi')?.slug, 'varanasi');
  assert.equal(findSmartDestination('Cochin')?.slug, 'kochi');
  assert.equal(findSmartDestination('Bombay')?.slug, 'mumbai');
});

test('buildIndianCityRagChunks emits deterministic unique chunks with valid metadata for all 10 cities', () => {
  const chunks = buildIndianCityRagChunks(SMART_DESTINATION_CATALOG);
  const expectedCount =
    SMART_DESTINATION_CATALOG.length +
    SMART_DESTINATION_CATALOG.reduce((sum, d) => sum + d.places.length, 0);
  assert.equal(chunks.length, expectedCount);
  const keys = new Set(chunks.map((c) => c.chunkKey));
  assert.equal(keys.size, expectedCount);
  assert.ok(chunks.some((c) => c.chunkKey === 'yatra-city:varanasi:overview'));
  assert.ok(chunks.some((c) => c.chunkKey === 'yatra-city:kochi:cok-mattancherry-palace'));
  assert.ok(chunks.every((c) => c.content.length > 40 && c.city.length > 0));
});

test('adminMetricsHelper computes accurate live series and returns empty arrays with zero data', () => {
  assert.deepEqual(buildBookingModeShare([]), []);
  assert.deepEqual(buildTopPlannedDestinations([]), []);

  const modes = buildBookingModeShare([
    { type: 'Flight' },
    { type: 'Flight' },
    { type: 'Hotel' },
    { type: 'Train' },
  ]);
  assert.equal(modes[0].mode, 'Flight');
  assert.equal(modes[0].count, 2);
  assert.equal(modes[0].share, 50);

  const topDests = buildTopPlannedDestinations([
    { destination: 'Varanasi' },
    { destination: 'Visakhapatnam' },
    { destination: 'Varanasi' },
  ]);
  assert.deepEqual(topDests[0], { destination: 'Varanasi', count: 2 });

  const series = buildLastSixMonthsSeries({
    payments: [
      { amountInr: 4500, status: 'CAPTURED', createdAt: '2026-12-05T10:00:00Z' },
      { amountInr: 9999, status: 'FAILED', createdAt: '2026-12-06T10:00:00Z' },
    ],
    bookings: [{ createdAt: '2026-12-05T10:00:00Z' }],
    smartTrips: [
      { createdAt: '2026-11-12T10:00:00Z' },
      { createdAt: '2026-12-10T10:00:00Z' },
    ],
    now: new Date('2026-12-28T00:00:00Z'),
  });
  assert.equal(series.length, 6);
  const dec = series.find((s) => s.monthKey === '2026-12')!;
  const nov = series.find((s) => s.monthKey === '2026-11')!;
  assert.equal(dec.revenueInr, 4500);
  assert.equal(dec.bookingsCount, 1);
  assert.equal(dec.smartTripsCount, 1);
  assert.equal(nov.smartTripsCount, 1);
});

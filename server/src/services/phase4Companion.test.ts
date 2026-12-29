import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_PHRASEBOOK,
  SUPPORTED_COMPANION_LANGUAGES,
  buildSmartChecklistItems,
  classifyCompanionReminders,
  computeReadinessMetrics,
  computeTripLifecycleMetrics,
  isSupportedCompanionLanguage,
} from './phase4CompanionService.ts';

test('companion supports all 17 prioritized global and Indian languages', () => {
  assert.equal(SUPPORTED_COMPANION_LANGUAGES.length, 17);
  for (const code of ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'fr', 'es', 'de', 'ja', 'ko', 'zh', 'ar']) {
    assert.equal(isSupportedCompanionLanguage(code), true, `Missing language ${code}`);
  }
  assert.equal(isSupportedCompanionLanguage('xx'), false);
});

test('offline phrasebook contains emergency, dining, directions, and greeting phrases', () => {
  const categories = new Set(OFFLINE_PHRASEBOOK.map((p) => p.category));
  assert.ok(categories.has('greeting'));
  assert.ok(categories.has('directions'));
  assert.ok(categories.has('dining'));
  assert.ok(categories.has('emergency'));
  for (const entry of OFFLINE_PHRASEBOOK) {
    assert.ok(entry.translations['hi']);
    assert.ok(entry.translations['te']);
    assert.ok(entry.translations['ja']);
  }
});

test('buildSmartChecklistItems adapts for international, pilgrimage, wet and cold weather', () => {
  const items = buildSmartChecklistItems({
    isInternational: true,
    tripStyle: 'pilgrimage',
    wetWeather: true,
    coldWeather: true,
  });
  const ids = new Set(items.map((i) => i.id));
  assert.ok(ids.has('intl-passport'));
  assert.ok(ids.has('intl-visa'));
  assert.ok(ids.has('pilg-attire'));
  assert.ok(ids.has('wx-rain'));
  assert.ok(ids.has('wx-layers'));
  assert.ok(items.every((i) => i.checked === false));
});

test('computeTripLifecycleMetrics classifies preparing, travelling, and completed trips accurately', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  const preparing = computeTripLifecycleMetrics({ startDate: '2026-12-29', endDate: '2027-01-03', days: 6 }, now);
  assert.equal(preparing.travelerStage, 'preparing');
  assert.ok(preparing.countdownMs !== null && preparing.countdownMs > 0);
  assert.equal(preparing.daysUntilDeparture, 3);

  const travelling = computeTripLifecycleMetrics({ startDate: '2026-12-25', endDate: '2026-12-28', days: 4 }, now);
  assert.equal(travelling.travelerStage, 'travelling');
  assert.equal(travelling.currentDayNumber, 2);
  assert.ok(travelling.tripProgressPct > 0 && travelling.tripProgressPct < 100);

  const completed = computeTripLifecycleMetrics({ startDate: '2026-12-10', endDate: '2026-12-15', days: 6 }, now);
  assert.equal(completed.travelerStage, 'completed');
  assert.equal(completed.tripProgressPct, 100);
});

test('computeReadinessMetrics calculates weighted percentage honestly from real counts', () => {
  const full = computeReadinessMetrics({
    hasUpcomingTrip: true,
    documentCount: 2,
    emergencyContactCount: 1,
    offlinePackCount: 1,
    checklistPackedCount: 10,
    checklistTotalCount: 10,
  });
  assert.equal(full.scorePct, 100);
  assert.equal(full.checklistPackedPct, 100);

  const partial = computeReadinessMetrics({
    hasUpcomingTrip: true,
    documentCount: 0,
    emergencyContactCount: 1,
    offlinePackCount: 0,
    checklistPackedCount: 5,
    checklistTotalCount: 10,
  });
  assert.equal(partial.scorePct, 55); // 20 trip + 25 contact + 10 (50% of 20)
  assert.equal(partial.hasTravelDocument, false);
});

test('classifyCompanionReminders separates overdue, due-soon, upcoming, snoozed, and completed reminders', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  const res = classifyCompanionReminders(
    [
      { id: '1', title: 'Overdue check-in', category: 'check-in', dueAt: new Date('2026-12-26T11:30:00Z'), timezone: 'UTC', notes: '', status: 'pending' },
      { id: '2', title: 'Airport transfer', category: 'departure', dueAt: new Date('2026-12-26T18:00:00Z'), timezone: 'UTC', notes: '', status: 'pending' },
      { id: '3', title: 'Hotel booking', category: 'hotel', dueAt: new Date('2026-12-30T12:00:00Z'), timezone: 'UTC', notes: '', status: 'pending' },
      { id: '4', title: 'Snoozed packing', category: 'packing', dueAt: new Date('2026-12-26T14:00:00Z'), timezone: 'UTC', notes: '', status: 'snoozed' },
      { id: '5', title: 'Visa printed', category: 'document', dueAt: new Date('2026-12-20T09:00:00Z'), timezone: 'UTC', notes: '', status: 'completed' },
    ],
    now
  );
  assert.deepEqual(res.counts, { pending: 3, overdue: 1, dueNext24h: 2, snoozed: 1, completed: 1 });
  assert.equal(res.nextReminders.length, 4);
  assert.equal(res.nextReminders[0].id, '1');
  assert.equal(res.nextReminders[0].urgency, 'overdue');
  assert.equal(res.nextReminders[1].id, '4');
  assert.equal(res.nextReminders[1].urgency, 'snoozed');
  assert.equal(res.nextReminders[2].id, '2');
  assert.equal(res.nextReminders[2].urgency, 'due-soon');
});

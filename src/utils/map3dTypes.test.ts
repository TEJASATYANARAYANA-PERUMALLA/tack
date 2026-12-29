import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAP_3D_PREFERENCES,
  mergeMap3DPreferences,
  isCategoryVisibleInLayers,
  formatRouteDistance,
  formatRouteDuration,
  savedPlaceToGlobePlace,
  type SavedMapPlaceDTO,
} from './map3dTypes.ts';

test('mergeMap3DPreferences returns defaults for null or invalid input', () => {
  assert.deepEqual(mergeMap3DPreferences(null), DEFAULT_MAP_3D_PREFERENCES);
  assert.deepEqual(mergeMap3DPreferences(undefined), DEFAULT_MAP_3D_PREFERENCES);
});

test('mergeMap3DPreferences sanitizes invalid enums and merges nested flags', () => {
  const merged = mergeMap3DPreferences({
    viewMode: 'invalid' as 'globe',
    dimensionMode: '2d',
    styleId: 'paid-satellite' as 'liberty',
    terrainEnabled: true,
    buildingsEnabled: false,
    labelDensity: 'reduced',
    layers: {
      ...DEFAULT_MAP_3D_PREFERENCES.layers,
      hotels: true,
      temples: false,
    },
    accessibility: {
      ...DEFAULT_MAP_3D_PREFERENCES.accessibility,
      highContrast: true,
      largerControls: true,
    },
  });

  assert.equal(merged.viewMode, 'globe');
  assert.equal(merged.dimensionMode, '2d');
  assert.equal(merged.styleId, 'liberty');
  assert.equal(merged.terrainEnabled, true);
  assert.equal(merged.buildingsEnabled, false);
  assert.equal(merged.roadsEnabled, true);
  assert.equal(merged.labelDensity, 'reduced');
  assert.equal(merged.layers.hotels, true);
  assert.equal(merged.layers.temples, false);
  assert.equal(merged.layers.attractions, true);
  assert.equal(merged.accessibility.highContrast, true);
  assert.equal(merged.accessibility.largerControls, true);
});

test('isCategoryVisibleInLayers respects layer flags accurately', () => {
  const layers = {
    ...DEFAULT_MAP_3D_PREFERENCES.layers,
    temples: false,
    attractions: true,
    airports: true,
    railways: false,
    hotels: false,
    itinerary: false,
  };

  assert.equal(isCategoryVisibleInLayers('temple', layers), false);
  assert.equal(isCategoryVisibleInLayers('sacred', layers), false);
  assert.equal(isCategoryVisibleInLayers('attraction', layers), true);
  assert.equal(isCategoryVisibleInLayers('airport', layers), true);
  assert.equal(isCategoryVisibleInLayers('railway', layers), false);
  assert.equal(isCategoryVisibleInLayers('hotel', layers), false);
  assert.equal(isCategoryVisibleInLayers('itinerary_stop', layers), false);
  assert.equal(isCategoryVisibleInLayers('city', layers), true);
});

test('formatRouteDistance handles meters, decimals, and large distances', () => {
  assert.equal(formatRouteDistance(-5), '—');
  assert.equal(formatRouteDistance(Number.NaN), '—');
  assert.equal(formatRouteDistance(420.4), '420 m');
  assert.equal(formatRouteDistance(3450), '3.5 km');
  assert.equal(formatRouteDistance(12450), '12 km');
  assert.equal(formatRouteDistance(1250000), '1,250 km');
});

test('formatRouteDuration formats minutes and hours cleanly', () => {
  assert.equal(formatRouteDuration(0), '—');
  assert.equal(formatRouteDuration(-10), '—');
  assert.equal(formatRouteDuration(120), '2 min');
  assert.equal(formatRouteDuration(3600), '1 hr');
  assert.equal(formatRouteDuration(5100), '1 hr 25 min');
});

test('savedPlaceToGlobePlace maps saved DTO cleanly to GlobePlace', () => {
  const saved: SavedMapPlaceDTO = {
    id: 'uuid-123',
    placeKey: 'charminar-hyd',
    name: 'Charminar',
    subtitle: 'Old City, Hyderabad',
    city: 'Hyderabad',
    region: 'Telangana',
    country: 'India',
    category: 'attraction',
    lat: 17.3616,
    lng: 78.4747,
    notes: 'Historic 1591 monument.',
    sourceName: 'TripMate Verified Catalog',
    sourceUrl: 'https://example.org',
    detailRoute: '/destinations/hyderabad',
    createdAt: '2026-12-25T00:00:00Z',
  };

  const place = savedPlaceToGlobePlace(saved);
  assert.equal(place.id, 'charminar-hyd');
  assert.equal(place.name, 'Charminar');
  assert.equal(place.lat, 17.3616);
  assert.equal(place.lng, 78.4747);
  assert.equal(place.description, 'Historic 1591 monument.');
  assert.equal(place.sourceName, 'TripMate Verified Catalog');
});

test('mergeMapVisualOptions safely clamps terrain exaggeration and preserves defaults', async () => {
  const {
    DEFAULT_MAP_VISUAL_OPTIONS,
    mergeMapVisualOptions,
    sanitizeTerrainExaggeration,
  } = await import('./map3dTypes.ts');

  assert.deepEqual(mergeMapVisualOptions(null), DEFAULT_MAP_VISUAL_OPTIONS);
  assert.equal(sanitizeTerrainExaggeration(0.1), 0.5);
  assert.equal(sanitizeTerrainExaggeration(4.2), 2.5);
  assert.equal(sanitizeTerrainExaggeration(Number.NaN), 1.35);

  const custom = mergeMapVisualOptions({
    terrainExaggeration: 2.1,
    atmosphereEnabled: false,
    solarLightingEnabled: false,
    performanceMode: 'low',
  });
  assert.equal(custom.terrainExaggeration, 2.1);
  assert.equal(custom.atmosphereEnabled, false);
  assert.equal(custom.solarLightingEnabled, false);
  assert.equal(custom.performanceMode, 'low');

  const invalidMode = mergeMapVisualOptions({
    performanceMode: 'turbo' as 'auto',
  });
  assert.equal(invalidMode.performanceMode, 'auto');
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_MAP_ATTRIBUTION_TEXT,
  FREE_MAP_STYLES,
  FEATURED_3D_CITIES,
  GLOBE_INITIAL_CAMERA,
  SAFE_MERCATOR_MAX_LAT,
  STRAIGHT_LINE_DISCLAIMER,
  build3DBuildingExtrusionLayer,
  buildBuildingColorExpression,
  buildItineraryRouteGeoJson,
  buildTerrainHillshadeLayer,
  clampLatForMap,
  clampTerrainExaggeration,
  computeFlightDurationMs,
  detectLowPowerDevice,
  extractBuildingHeightInfo,
  findNearbyPlaces,
  formatDistanceKm,
  getCategoryColor,
  getCategoryForegroundColor,
  getCityCameraOptions,
  getGlobeBackdropConfig,
  getMulticolorLightConfig,
  getSkyConfigForStyle,
  getSolarLightConfig,
  getThemePalette,
  haversineKm,
  isDegenerateBounds,
  isFreeTileUrl,
  isValidCoord,
  MAP_THEME_PALETTES,
  MULTICOLOR_MAP_PALETTE,
  normalizeBearing,
  resolveEffectivePerformance,
  sanitizeCameraTarget,
  sanitizeCoordinateList,
  sanitizeDurationMs,
  type GlobePlace,
} from './globeExplorer';

test('all OpenFreeMap style URLs are strictly free with zero paid providers or keys', () => {
  assert.ok(FREE_MAP_STYLES.length >= 4);
  for (const style of FREE_MAP_STYLES) {
    assert.equal(isFreeTileUrl(style.url), true, `Expected free URL for ${style.id}: ${style.url}`);
    assert.doesNotMatch(style.url, /googleapis|mapbox|cesium|api_key|access_token/i);
  }
  assert.equal(isFreeTileUrl('https://api.mapbox.com/styles/v1/mapbox/streets-v12'), false);
  assert.equal(isFreeTileUrl('https://maps.googleapis.com/maps/api/tile'), false);
  assert.equal(isFreeTileUrl('https://assets.cesium.com/1/tileset.json'), false);
  assert.equal(isFreeTileUrl('https://tiles.openfreemap.org/styles/liberty?key=abc'), false);
});

test('attribution text credits OpenFreeMap, OpenMapTiles, and OpenStreetMap', () => {
  assert.match(FREE_MAP_ATTRIBUTION_TEXT, /OpenFreeMap/i);
  assert.match(FREE_MAP_ATTRIBUTION_TEXT, /OpenMapTiles/i);
  assert.match(FREE_MAP_ATTRIBUTION_TEXT, /OpenStreetMap/i);
});

test('all 6 required test cities exist with valid WGS84 coordinates', () => {
  const names = FEATURED_3D_CITIES.map((c) => c.name);
  for (const required of ['Hyderabad', 'Mumbai', 'New Delhi', 'Singapore', 'London', 'New York']) {
    assert.ok(names.includes(required), `Missing required city: ${required}`);
  }
  for (const city of FEATURED_3D_CITIES) {
    assert.equal(isValidCoord(city.lat, city.lng), true);
  }
});

test('isValidCoord validates geographic ranges and rejects bad inputs', () => {
  assert.equal(isValidCoord(17.385, 78.4867), true);
  assert.equal(isValidCoord(-90, -180), true);
  assert.equal(isValidCoord(90, 180), true);
  assert.equal(isValidCoord(91, 0), false);
  assert.equal(isValidCoord(0, 181), false);
  assert.equal(isValidCoord(Number.NaN, 78), false);
  assert.equal(isValidCoord(17, Number.POSITIVE_INFINITY), false);
  assert.equal(isValidCoord('17.38', 78.48), false);
  assert.equal(isValidCoord(null, undefined), false);
});

test('haversineKm calculates accurate great-circle distances', () => {
  const hyd = { lat: 17.385, lng: 78.4867 };
  const bom = { lat: 19.076, lng: 72.8777 };
  const lon = { lat: 51.5074, lng: -0.1278 };
  const nyc = { lat: 40.7128, lng: -74.006 };

  assert.equal(haversineKm(hyd, hyd), 0);
  const hydBom = haversineKm(hyd, bom);
  assert.ok(hydBom > 610 && hydBom < 635, `Expected Hyderabad-Mumbai ~622km, got ${hydBom}`);

  const lonNyc = haversineKm(lon, nyc);
  assert.ok(lonNyc > 5540 && lonNyc < 5600, `Expected London-NYC ~5570km, got ${lonNyc}`);

  assert.equal(formatDistanceKm(0.45), '450 m');
  assert.equal(formatDistanceKm(4.26), '4.3 km');
  assert.equal(formatDistanceKm(1234.4), '1,234 km');
});

test('findNearbyPlaces filters by radius and sorts nearest-first', () => {
  const places: GlobePlace[] = [
    { id: 'far', name: 'Far', category: 'attraction', lat: 19.0, lng: 78.4867, sourceName: 'test' },
    { id: 'near', name: 'Near', category: 'temple', lat: 17.39, lng: 78.49, sourceName: 'test' },
    { id: 'mid', name: 'Mid', category: 'airport', lat: 17.24, lng: 78.43, sourceName: 'test' },
  ];
  const nearby = findNearbyPlaces({ lat: 17.385, lng: 78.4867 }, places, 25);
  assert.deepEqual(
    nearby.map((n) => n.place.id),
    ['near', 'mid']
  );
  assert.ok(nearby[0].distanceKm < nearby[1].distanceKm);
});

test('buildItineraryRouteGeoJson creates ordered straight-line GeoJSON with honest disclaimer', () => {
  const stops: GlobePlace[] = [
    { id: 's1', name: 'Stop 1', category: 'itinerary_stop', lat: 17.385, lng: 78.4867, sourceName: 'test' },
    { id: 'bad', name: 'Invalid', category: 'itinerary_stop', lat: 999, lng: 78, sourceName: 'test' },
    { id: 's2', name: 'Stop 2', category: 'itinerary_stop', lat: 17.4344, lng: 78.5013, sourceName: 'test' },
  ];
  const route = buildItineraryRouteGeoJson(stops);
  assert.equal(route.validStopCount, 2);
  assert.equal(route.lineGeoJson.features.length, 1);
  assert.equal(route.stopsGeoJson.features.length, 2);
  assert.equal(route.disclaimer, STRAIGHT_LINE_DISCLAIMER);
  assert.match(route.disclaimer, /not road navigation/i);
  assert.deepEqual(route.lineGeoJson.features[0].geometry.coordinates, [
    [78.4867, 17.385],
    [78.5013, 17.4344],
  ]);
  assert.equal(route.stopsGeoJson.features[0].properties?.stopNumber, 1);
  assert.equal(route.stopsGeoJson.features[1].properties?.stopNumber, 2);
  assert.ok(route.totalDistanceKm > 5 && route.totalDistanceKm < 7);
});

test('extractBuildingHeightInfo distinguishes measured heights from untagged fallbacks', () => {
  const tall = extractBuildingHeightInfo({ render_height: 185, render_min_height: 0, name: 'Tower One' });
  assert.equal(tall.hasMeasuredHeight, true);
  assert.equal(tall.heightMeters, 185);
  assert.equal(tall.name, 'Tower One');

  const leveled = extractBuildingHeightInfo({ 'building:levels': '4', building: 'residential' });
  assert.equal(leveled.hasMeasuredHeight, true);
  assert.equal(leveled.levels, 4);
  assert.equal(leveled.buildingType, 'residential');

  const untagged = extractBuildingHeightInfo({ render_height: 5 });
  assert.equal(untagged.hasMeasuredHeight, false);
  assert.match(untagged.sourceLabel, /no height tag/i);
});

test('build3DBuildingExtrusionLayer creates valid fill-extrusion layer specs', () => {
  const darkLayer = build3DBuildingExtrusionLayer('dark');
  assert.equal(darkLayer.type, 'fill-extrusion');
  assert.equal(darkLayer.source, 'openmaptiles');
  assert.equal((darkLayer as { 'source-layer': string })['source-layer'], 'building');

  const lightLayer = build3DBuildingExtrusionLayer('positron');
  assert.equal(lightLayer.type, 'fill-extrusion');
});

test('Apple Maps-inspired themes provide 4 distinct harmonious palettes without rainbow buildings', () => {
  assert.deepEqual(
    FREE_MAP_STYLES.map((s) => s.label),
    ['Natural', 'Modern', 'Vibrant', 'Dark']
  );

  // All 4 presets have distinct land & water colours
  const landSet = new Set(Object.values(MAP_THEME_PALETTES).map((p) => p.terrain.land));
  const waterSet = new Set(Object.values(MAP_THEME_PALETTES).map((p) => p.terrain.water));
  assert.equal(landSet.size, 4);
  assert.equal(waterSet.size, 4);

  // Natural palette avoids purple horizon and loud coral/yellow/pink building colors
  const nat = getThemePalette('liberty');
  assert.equal(nat.isDark, false);
  assert.equal(MULTICOLOR_MAP_PALETTE.roads.selectedRoute, '#0A84FF');
  assert.equal(MULTICOLOR_MAP_PALETTE.roads.alternativeRoute, '#FF9F0A');

  const expr = buildBuildingColorExpression('liberty');
  assert.equal(expr[0], 'match');
  assert.ok(expr.includes(nat.buildings.residential));
  assert.ok(expr.includes(nat.buildings.commercial));
  assert.ok(expr.includes(nat.buildings.landmark));
  assert.ok(!expr.includes('#F07858'));
  assert.ok(!expr.includes('#9673D8'));
  assert.ok(!expr.includes('#D77BBA'));
  const fallback = expr[expr.length - 1] as unknown[];
  assert.equal(fallback[0], 'interpolate');

  // Natural blue Rayleigh sky (no purple horizon)
  const lightSky = getSkyConfigForStyle('liberty', true);
  assert.equal(lightSky['horizon-color'], '#88C5F5');
  const darkSky = getSkyConfigForStyle('dark', true);
  assert.equal(darkSky['horizon-color'], '#2A6CB8');
  const flatSky = getSkyConfigForStyle('liberty', false);
  assert.notEqual(flatSky['horizon-color'], lightSky['horizon-color']);

  // Dark backdrop shows starfield; light backdrop does not
  assert.equal(getGlobeBackdropConfig('dark').showStars, true);
  assert.equal(getGlobeBackdropConfig('liberty').showStars, false);

  // Directional & solar lighting keep map anchor and readable intensity
  const light = getMulticolorLightConfig('liberty');
  assert.equal(light.anchor, 'map');
  assert.ok(light.intensity > 0.3 && light.intensity < 0.8);
  const noonLight = getSolarLightConfig('liberty', 12);
  const duskLight = getSolarLightConfig('liberty', 19);
  assert.equal(noonLight.anchor, 'map');
  assert.notEqual(noonLight.position[1], duskLight.position[1]);

  // Hillshade layer & exaggeration clamp
  assert.equal(clampTerrainExaggeration(0.1), 0.5);
  assert.equal(clampTerrainExaggeration(9), 2.5);
  assert.equal(clampTerrainExaggeration(Number.NaN), 1.35);
  const hs = buildTerrainHillshadeLayer('liberty', 'tripmate-terrarium-dem', 1.8);
  assert.equal(hs.type, 'hillshade');
  assert.equal(hs.source, 'tripmate-terrarium-dem');

  // Low-power device heuristics
  assert.equal(detectLowPowerDevice({ hardwareConcurrency: 2, deviceMemory: 8, reducedMotion: false, screenWidth: 1440 }), true);
  assert.equal(detectLowPowerDevice({ hardwareConcurrency: 8, deviceMemory: 16, reducedMotion: true, screenWidth: 1440 }), true);
  assert.equal(detectLowPowerDevice({ hardwareConcurrency: 8, deviceMemory: 16, reducedMotion: false, screenWidth: 390 }), true);
  assert.equal(detectLowPowerDevice({ hardwareConcurrency: 8, deviceMemory: 16, reducedMotion: false, screenWidth: 1440 }), false);
  assert.equal(resolveEffectivePerformance('auto', true), 'low');
  assert.equal(resolveEffectivePerformance('high', true), 'high');
  assert.equal(resolveEffectivePerformance('low', false), 'low');

  // Marker colors remain high-contrast and distinct
  assert.equal(getCategoryColor('attraction', true), '#FF375F');
  assert.equal(getCategoryForegroundColor('hotel'), '#111827');
  assert.equal(getCategoryForegroundColor('airport'), '#FFFFFF');
});

test('camera sanitization prevents NaN, Infinity, pole singularities, and out-of-range values', () => {
  assert.equal(clampLatForMap(90), SAFE_MERCATOR_MAX_LAT);
  assert.equal(clampLatForMap(-90), -SAFE_MERCATOR_MAX_LAT);
  assert.equal(clampLatForMap(Number.NaN), GLOBE_INITIAL_CAMERA.center[1]);
  assert.equal(clampLatForMap(17.385), 17.385);

  assert.equal(normalizeBearing(370), 10);
  assert.equal(normalizeBearing(-190), 170);
  assert.equal(normalizeBearing(Number.NaN), 0);

  assert.equal(sanitizeDurationMs(Number.NaN, 700), 700);
  assert.equal(sanitizeDurationMs(-200, 700), 0);
  assert.equal(sanitizeDurationMs(99999, 700), 5000);

  const badCam = sanitizeCameraTarget({
    center: [Number.NaN, Number.POSITIVE_INFINITY],
    zoom: Number.NaN,
    pitch: 120,
    bearing: Number.NEGATIVE_INFINITY,
  });
  assert.deepEqual(badCam.center, GLOBE_INITIAL_CAMERA.center);
  assert.equal(badCam.zoom, GLOBE_INITIAL_CAMERA.zoom);
  assert.equal(badCam.pitch, 75);
  assert.equal(badCam.bearing, 0);

  const poleCam = sanitizeCameraTarget({
    center: [12, 90],
    zoom: 99,
    pitch: -10,
    bearing: 540,
  });
  assert.deepEqual(poleCam.center, [12, SAFE_MERCATOR_MAX_LAT]);
  assert.equal(poleCam.zoom, 19);
  assert.equal(poleCam.pitch, 0);
  assert.equal(poleCam.bearing, 180);

  const cityCam = getCityCameraOptions(
    {
      id: 'bad-city',
      name: 'Corrupt',
      category: 'city',
      lat: Number.NaN,
      lng: Number.NaN,
      sourceName: 'test',
      defaultZoom: Number.NaN,
      defaultPitch: Number.POSITIVE_INFINITY,
      defaultBearing: Number.NaN,
    },
    '3d'
  );
  assert.deepEqual(cityCam.center, GLOBE_INITIAL_CAMERA.center);
  assert.ok(Number.isFinite(cityCam.zoom));
  assert.ok(Number.isFinite(cityCam.pitch));
  assert.ok(Number.isFinite(cityCam.bearing));
});

test('coordinate list filtering, degenerate bounds check, and flight duration are safe', () => {
  const filtered = sanitizeCoordinateList([
    [Number.NaN, 17],
    [78.4867, 17.385],
    [200, 10],
    [0, 90],
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
  ]);
  assert.deepEqual(filtered, [
    [78.4867, 17.385],
    [0, SAFE_MERCATOR_MAX_LAT],
  ]);

  assert.equal(isDegenerateBounds([]), true);
  assert.equal(isDegenerateBounds([[78.4867, 17.385]]), true);
  assert.equal(
    isDegenerateBounds([
      [78.4867, 17.385],
      [78.4867, 17.385],
    ]),
    true
  );
  assert.equal(
    isDegenerateBounds([
      [78.4867, 17.385],
      [72.8777, 19.076],
    ]),
    false
  );

  assert.equal(
    computeFlightDurationMs({ lat: 17.385, lng: 78.4867 }, { lat: 19.076, lng: 72.8777 }, true),
    0
  );
  const dur = computeFlightDurationMs(
    { lat: 17.385, lng: 78.4867 },
    { lat: 51.5074, lng: -0.1278 },
    false
  );
  assert.ok(Number.isFinite(dur) && dur >= 600 && dur <= 2200);
});

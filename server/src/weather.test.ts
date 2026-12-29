import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  describeGoogleConditionType,
  describeWmoCode,
  formatLocalDateTime,
  GOOGLE_MAPS_ATTRIBUTION_HEADER,
  GOOGLE_MAPS_SOLUTION_ID,
  GOOGLE_WEATHER_ATTRIBUTION_URL,
  GOOGLE_WEATHER_BASE_URL,
  mapGoogleWeatherError,
  normalizeForecastPayload,
  normalizeGeocodingPayload,
  normalizeGoogleAlertsPayload,
  normalizeGoogleGeocodingPayload,
  normalizeGoogleWeatherPayload,
  OPEN_METEO_FORECAST_URL,
  OPEN_METEO_GEOCODING_URL,
  WeatherServiceError,
} from './services/weatherService.ts';
import {
  computeTempBarRange,
  formatAlertSeverity,
  formatDailyLabel,
  formatHourLabel,
  formatMoonPhase,
  formatSunTime,
  formatTempC,
  getUvCategory,
} from '../../src/utils/weatherFormat.ts';

test('Weather service uses official Google Weather API endpoints and GMP attribution override', () => {
  assert.equal(GOOGLE_WEATHER_BASE_URL, 'https://weather.googleapis.com/v1');
  assert.equal(GOOGLE_MAPS_ATTRIBUTION_HEADER, 'X-Goog-Maps-Solution-ID');
  assert.equal(GOOGLE_MAPS_SOLUTION_ID, 'gmp_mcp_codeassist_v1_aistudio');
  assert.ok(GOOGLE_WEATHER_ATTRIBUTION_URL.includes('utm_campaign=gmp_mcp_codeassist_v1_aistudio'));
  assert.equal(OPEN_METEO_FORECAST_URL, 'https://api.open-meteo.com/v1/forecast');
  assert.equal(OPEN_METEO_GEOCODING_URL, 'https://geocoding-api.open-meteo.com/v1/search');

  // Verify no raw client-side weather.googleapis.com calls (CF1 — CORS Trap)
  const cardSrc = fs.readFileSync('src/components/weather/WeatherCard.tsx', 'utf8');
  assert.equal(cardSrc.includes('weather.googleapis.com'), false);
  const pageSrc = fs.readFileSync('src/pages/WeatherPage.tsx', 'utf8');
  assert.equal(pageSrc.includes('weather.googleapis.com'), false);
});

test('describeGoogleConditionType maps Google Weather enums and sanitizes iconBaseUri', () => {
  const clear = describeGoogleConditionType(
    'CLEAR',
    'Sunny',
    'https://maps.gstatic.com/weather/v1/sunny'
  );
  assert.equal(clear.category, 'clear');
  assert.equal(clear.label, 'Sunny');
  assert.equal(clear.iconUrl, 'https://maps.gstatic.com/weather/v1/sunny.svg');
  assert.equal(clear.iconDarkUrl, 'https://maps.gstatic.com/weather/v1/sunny_dark.svg');

  assert.equal(describeGoogleConditionType('PARTLY_CLOUDY').category, 'partly_cloudy');
  assert.equal(describeGoogleConditionType('HEAVY_RAIN_SHOWERS').category, 'showers');
  assert.equal(describeGoogleConditionType('LIGHT_RAIN').category, 'rain');
  assert.equal(describeGoogleConditionType('SCATTERED_THUNDERSTORMS').category, 'thunderstorm');
  assert.equal(describeGoogleConditionType('SNOW_SHOWERS').category, 'snow');
  assert.equal(describeGoogleConditionType('HAZE').category, 'fog');

  // Rejects untrusted icon hosts & not_available placeholder icons
  const unsafe = describeGoogleConditionType('CLEAR', 'Clear', 'https://evil.example/icon');
  assert.equal(unsafe.iconUrl, null);
  const jpKr = describeGoogleConditionType('CLEAR', 'Clear', 'https://maps.gstatic.com/weather/v1/not_available');
  assert.equal(jpKr.iconUrl, null);
});

test('normalizeGoogleWeatherPayload parses current, hourly, daily, sunEvents, and extended metrics', () => {
  const out = normalizeGoogleWeatherPayload(
    {
      latitude: 17.385,
      longitude: 78.4867,
      name: 'Hyderabad',
      country: 'India',
      admin1: 'Telangana',
      current: {
        currentTime: '2026-12-26T04:30:00Z',
        timeZone: { id: 'Asia/Kolkata' },
        isDaytime: true,
        weatherCondition: {
          type: 'PARTLY_CLOUDY',
          description: { text: 'Partly cloudy', languageCode: 'en' },
          iconBaseUri: 'https://maps.gstatic.com/weather/v1/partly_cloudy',
        },
        temperature: { degrees: 24.4, unit: 'CELSIUS' },
        feelsLikeTemperature: { degrees: 25.1, unit: 'CELSIUS' },
        dewPoint: { degrees: 15.2, unit: 'CELSIUS' },
        relativeHumidity: 56,
        uvIndex: 5,
        precipitation: {
          probability: { percent: 10, type: 'RAIN' },
          qpf: { quantity: 0.2, unit: 'MILLIMETERS' },
        },
        thunderstormProbability: 5,
        airPressure: { meanSeaLevelMillibars: 1015.6 },
        wind: {
          direction: { degrees: 135, cardinal: 'SOUTHEAST' },
          speed: { value: 9, unit: 'KILOMETERS_PER_HOUR' },
          gust: { value: 18, unit: 'KILOMETERS_PER_HOUR' },
        },
        visibility: { distance: 10, unit: 'KILOMETERS' },
        cloudCover: 35,
      },
      hourly: {
        timeZone: { id: 'Asia/Kolkata' },
        forecastHours: [
          {
            displayDateTime: { year: 2026, month: 12, day: 26, hours: 10 },
            isDaytime: true,
            weatherCondition: {
              type: 'PARTLY_CLOUDY',
              description: { text: 'Partly cloudy' },
              iconBaseUri: 'https://maps.gstatic.com/weather/v1/partly_cloudy',
            },
            temperature: { degrees: 24.4 },
            feelsLikeTemperature: { degrees: 25.1 },
            relativeHumidity: 56,
            uvIndex: 5,
            precipitation: { probability: { percent: 10 }, qpf: { quantity: 0 } },
            wind: { speed: { value: 9 } },
          },
        ],
      },
      daily: {
        timeZone: { id: 'Asia/Kolkata' },
        forecastDays: [
          {
            displayDate: { year: 2026, month: 12, day: 26 },
            maxTemperature: { degrees: 29.2 },
            minTemperature: { degrees: 17.6 },
            daytimeForecast: {
              weatherCondition: {
                type: 'MOSTLY_CLEAR',
                description: { text: 'Mostly sunny' },
                iconBaseUri: 'https://maps.gstatic.com/weather/v1/mostly_sunny',
              },
              uvIndex: 7,
              precipitation: { probability: { percent: 5 }, qpf: { quantity: 0 } },
              wind: { speed: { value: 10 }, gust: { value: 19 } },
            },
            nighttimeForecast: {
              precipitation: { probability: { percent: 15 }, qpf: { quantity: 0.4 } },
            },
            sunEvents: {
              sunriseTime: '2026-12-26T01:14:00Z',
              sunsetTime: '2026-12-26T12:18:00Z',
            },
          },
        ],
      },
    },
    new Date('2026-12-26T04:30:00Z')
  );

  assert.equal(out.provider, 'google-weather');
  assert.equal(out.accuracyTier, 'hyperlocal-google');
  assert.equal(out.fallbackActive, false);
  assert.equal(out.location.timezone, 'Asia/Kolkata');
  assert.equal(out.current.temperatureC, 24.4);
  assert.equal(out.current.feelsLikeC, 25.1);
  assert.equal(out.current.dewPointC, 15.2);
  assert.equal(out.current.windGustKmh, 18);
  assert.equal(out.current.windDirectionCardinal, 'SE');
  assert.equal(out.current.visibilityKm, 10);
  assert.equal(out.current.cloudCoverPct, 35);
  assert.equal(out.current.pressureHpa, 1016);
  assert.equal(out.current.thunderstormProbabilityPct, 5);
  assert.equal(out.hourly.length, 1);
  assert.equal(out.hourly[0]!.time, '2026-12-26T10:00');
  assert.equal(out.daily.length, 1);
  assert.equal(out.daily[0]!.precipitationProbabilityMaxPct, 15);
  assert.equal(out.daily[0]!.precipitationSumMm, 0.4);
  // 01:14 UTC == 06:44 IST
  assert.equal(out.daily[0]!.sunrise, '2026-12-26T06:44');
});

test('mapGoogleWeatherError maps 403 disabled API and 429 quota cleanly without leaking secrets', () => {
  const err403 = mapGoogleWeatherError(
    403,
    JSON.stringify({
      error: {
        status: 'PERMISSION_DENIED',
        message: 'Weather API has not been used in project 123 or it is disabled.',
      },
    })
  );
  assert.equal(err403.status, 403);
  assert.equal(err403.code, 'GOOGLE_WEATHER_PERMISSION_DENIED');
  assert.ok(err403.message.includes('not enabled'));

  const err429 = mapGoogleWeatherError(
    429,
    JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded.' } })
  );
  assert.equal(err429.status, 429);
  assert.equal(err429.code, 'GOOGLE_WEATHER_QUOTA_EXCEEDED');
});

test('normalizeGoogleGeocodingPayload extracts locality, admin1, country, and coordinates', () => {
  const results = normalizeGoogleGeocodingPayload({
    status: 'OK',
    results: [
      {
        place_id: 'ChIJx9gk6f1zyzsR0l1Q9nQ4F9A',
        formatted_address: 'Hyderabad, Telangana, India',
        geometry: { location: { lat: 17.385, lng: 78.4867 } },
        address_components: [
          { long_name: 'Hyderabad', short_name: 'Hyderabad', types: ['locality', 'political'] },
          { long_name: 'Telangana', short_name: 'TS', types: ['administrative_area_level_1', 'political'] },
          { long_name: 'India', short_name: 'IN', types: ['country', 'political'] },
        ],
      },
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0]!.name, 'Hyderabad');
  assert.equal(results[0]!.admin1, 'Telangana');
  assert.equal(results[0]!.country, 'India');
  assert.equal(results[0]!.source, 'google-weather');
});

test('Open-Meteo fallback aligns hourly[0] with current reading and parses extended fields', () => {
  const hourlyTimes = Array.from({ length: 24 }, (_, i) => `2026-12-26T${String(i).padStart(2, '0')}:00`);
  const dailyTimes = ['2026-12-26', '2026-12-27'];
  const out = normalizeForecastPayload(
    {
      latitude: 17.38,
      longitude: 78.48,
      timezone: 'Asia/Kolkata',
      timezone_abbreviation: 'GMT+5:30',
      utc_offset_seconds: 19800,
      current: {
        time: '2026-12-26T10:00',
        temperature_2m: 23.1,
        apparent_temperature: 23.6,
        relative_humidity_2m: 60,
        wind_speed_10m: 8.4,
        wind_gusts_10m: 16.2,
        cloud_cover: 40,
        pressure_msl: 1014.4,
        precipitation: 0,
        weather_code: 2,
        is_day: 1,
      },
      hourly: {
        time: hourlyTimes,
        temperature_2m: hourlyTimes.map(() => 29),
        apparent_temperature: hourlyTimes.map(() => 29),
        dew_point_2m: hourlyTimes.map(() => 14.5),
        relative_humidity_2m: hourlyTimes.map(() => 45),
        precipitation_probability: hourlyTimes.map(() => 10),
        precipitation: hourlyTimes.map(() => 0),
        wind_speed_10m: hourlyTimes.map(() => 12),
        uv_index: hourlyTimes.map((_, i) => (i === 10 ? 5.2 : 1)),
        visibility: hourlyTimes.map(() => 12000),
        weather_code: hourlyTimes.map(() => 0),
        is_day: hourlyTimes.map(() => 1),
      },
      daily: {
        time: dailyTimes,
        weather_code: [2, 0],
        temperature_2m_max: [28, 29],
        temperature_2m_min: [16, 17],
        precipitation_sum: [0, 0],
        precipitation_probability_max: [10, 5],
        wind_speed_10m_max: [14, 12],
        uv_index_max: [7, 7],
        sunrise: ['2026-12-26T06:44', '2026-12-27T06:44'],
        sunset: ['2026-12-26T17:48', '2026-12-27T17:48'],
      },
    },
    { name: 'Hyderabad', country: 'India', fallbackReason: 'Key pending' },
    new Date('2026-12-26T04:30:00Z')
  );

  assert.equal(out.provider, 'open-meteo');
  assert.equal(out.fallbackActive, true);
  assert.equal(out.current.temperatureC, 23.1);
  // hourly[0] ("Now") must align with current temperature & condition
  assert.equal(out.hourly[0]!.temperatureC, 23.1);
  assert.equal(out.hourly[0]!.humidityPct, 60);
  assert.equal(out.hourly[0]!.weatherCode, 2);
  assert.equal(out.current.windGustKmh, 16.2);
  assert.equal(out.current.dewPointC, 14.5);
  assert.equal(out.current.visibilityKm, 12);
  assert.equal(out.current.pressureHpa, 1014);
});

test('incomplete payloads throw WeatherServiceError and never fabricate fake weather', () => {
  assert.throws(
    () => normalizeGoogleWeatherPayload({ current: {}, hourly: {}, daily: {}, latitude: 0, longitude: 0 }),
    (err: unknown) => err instanceof WeatherServiceError && err.code === 'WEATHER_INVALID_PAYLOAD'
  );
  assert.throws(
    () => normalizeForecastPayload({ latitude: 0, longitude: 0 }),
    (err: unknown) => err instanceof WeatherServiceError && err.code === 'WEATHER_INVALID_PAYLOAD'
  );
});

test('describeWmoCode, geocoding, and weather formatting helpers remain accurate', () => {
  assert.deepEqual(describeWmoCode(0), { code: 0, label: 'Clear sky', category: 'clear' });
  assert.equal(describeWmoCode(95).category, 'thunderstorm');
  assert.equal(normalizeGeocodingPayload({ results: [{ id: 1, name: 'London', latitude: 51.5, longitude: -0.1, country: 'UK', country_code: 'GB', timezone: 'Europe/London' }, { name: 'Bad' }] }).length, 1);
  assert.equal(formatTempC(26.6), '27°C');
  assert.equal(getUvCategory(6.8).label, 'High');
  assert.equal(formatHourLabel('2026-12-25T14:00'), '2 PM');
  assert.equal(formatSunTime('2026-12-25T06:44'), '6:44 AM');
  assert.equal(formatDailyLabel('2026-12-25', 0).day, 'Today');
  assert.deepEqual(computeTempBarRange(18, 28, 10, 30), { leftPct: 40, widthPct: 50 });
  assert.equal(formatMoonPhase('WAXING_GIBBOUS'), 'Waxing Gibbous');
  assert.equal(formatAlertSeverity('SEVERE').label, 'Severe');
  assert.equal(formatAlertSeverity('EXTREME').label, 'Extreme');
  const tz = formatLocalDateTime('Asia/Kolkata', new Date('2026-12-25T06:30:00Z'));
  assert.ok(tz.localTimeFormatted.includes('12:00'));
});

test('normalizeGoogleAlertsPayload parses valid alerts, skips empty/unsafe authorityUri, and handles no-alert responses', () => {
  assert.deepEqual(normalizeGoogleAlertsPayload({ regionCode: 'IN' }), []);
  const alerts = normalizeGoogleAlertsPayload({
    weatherAlerts: [
      {
        alertId: 'a1',
        alertTitle: { text: 'Heavy Rain Advisory', languageCode: 'en' },
        eventType: 'HEAVY_RAIN',
        areaName: 'Hyderabad District',
        severity: 'MODERATE',
        urgency: 'EXPECTED',
        certainty: 'LIKELY',
        description: 'Localized heavy rainfall expected.',
        instruction: ['Avoid waterlogged underpasses.'],
        startTime: '2026-12-26T06:00:00Z',
        expirationTime: '2026-12-26T18:00:00Z',
        dataSource: { publisher: 'IMD', name: 'India Meteorological Department', authorityUri: 'https://mausam.imd.gov.in/' },
      },
      {
        alertId: 'a2',
        alertTitle: { text: 'Test Unsafe Link' },
        dataSource: { authorityUri: 'javascript:alert(1)' },
      },
    ],
  });
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0]!.publisher, 'India Meteorological Department');
  assert.equal(alerts[0]!.authorityUri, 'https://mausam.imd.gov.in/');
  assert.equal(alerts[0]!.instructions.length, 1);
  assert.equal(alerts[1]!.authorityUri, null);
});

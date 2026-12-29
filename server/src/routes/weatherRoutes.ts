import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  getWeatherByPlaceName,
  getWeatherForecastByCoords,
  getWeatherProviderStatus,
  searchWeatherLocations,
  WeatherServiceError,
} from '../services/weatherService.ts';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };

export const weatherRouter = express.Router();

const weatherLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many weather requests. Please wait a moment and try again.' },
});

const providerEnum = z.enum(['auto', 'google', 'open-meteo']).default('auto');

const searchSchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters to search.').max(120),
  count: z.coerce.number().int().min(1).max(10).default(8),
  provider: providerEnum,
});

const forecastSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  name: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  admin1: z.string().trim().max(120).optional(),
  refresh: z.string().optional(),
  provider: providerEnum,
});

const byPlaceSchema = z.object({
  q: z.string().trim().min(2, 'Provide a destination or city name.').max(160),
  refresh: z.string().optional(),
  provider: providerEnum,
});

function sendWeatherError(res: express.Response, err: unknown): void {
  if (err instanceof WeatherServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: err.issues[0]?.message || 'Invalid weather request parameters.',
      code: 'VALIDATION_ERROR',
    });
    return;
  }
  res.status(502).json({
    error: 'Weather service is temporarily unavailable. No placeholder data is shown.',
    code: 'WEATHER_UNAVAILABLE',
  });
}

weatherRouter.get('/weather/status', (_req, res) => {
  res.json(getWeatherProviderStatus());
});

weatherRouter.get(
  '/weather/search',
  weatherLimiter,
  asyncHandler(async (req, res) => {
    try {
      const parsed = searchSchema.parse(req.query);
      const { provider, results } = await searchWeatherLocations(parsed.q, parsed.count, parsed.provider);
      res.json({
        provider,
        billingRequired: provider === 'google-weather',
        apiKeyRequired: provider === 'google-weather',
        results,
      });
    } catch (err) {
      sendWeatherError(res, err);
    }
  })
);

weatherRouter.get(
  '/weather/forecast',
  weatherLimiter,
  asyncHandler(async (req, res) => {
    try {
      const parsed = forecastSchema.parse(req.query);
      const bypassCache = parsed.refresh === '1' || parsed.refresh === 'true';
      const data = await getWeatherForecastByCoords({
        latitude: parsed.lat,
        longitude: parsed.lng,
        name: parsed.name,
        country: parsed.country,
        admin1: parsed.admin1,
        bypassCache,
        provider: parsed.provider,
      });
      res.json(data);
    } catch (err) {
      sendWeatherError(res, err);
    }
  })
);

weatherRouter.get(
  '/weather/by-place',
  weatherLimiter,
  asyncHandler(async (req, res) => {
    try {
      const parsed = byPlaceSchema.parse(req.query);
      const bypassCache = parsed.refresh === '1' || parsed.refresh === 'true';
      const data = await getWeatherByPlaceName(parsed.q, bypassCache, parsed.provider);
      res.json(data);
    } catch (err) {
      sendWeatherError(res, err);
    }
  })
);

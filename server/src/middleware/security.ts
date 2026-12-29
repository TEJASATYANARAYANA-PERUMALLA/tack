import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';
import { db } from '../../../src/db/index.ts';
import { apiRequestLogs } from '../../../src/db/schema.ts';
import { recordSecurityEvent } from '../services/securityEventService.ts';

export const securityHeaders = helmet({
  contentSecurityPolicy: false, // Preserves Vite dev scripts, Google Maps JS SDK, and YouTube iframe embeds inside AI Studio preview
  frameguard: false, // Allows AI Studio cross-origin preview iframe embedding
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: false, // Allows embedded cross-origin preview assets
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // Required for Firebase Google signInWithPopup
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: env.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  noSniff: true,
});

export function extraSecurityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(self), microphone=(self), payment=(self), usb=()'
  );
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
}

function extractHostFromHeader(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return '';
  return value.split(',')[0].trim().toLowerCase();
}

export function isRequestOriginAllowed(origin: string | undefined, req: Request): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
  if (
    normalized.startsWith('http://localhost:') ||
    normalized.startsWith('http://127.0.0.1:') ||
    normalized.startsWith('https://localhost:')
  ) {
    return true;
  }

  // Always permit same-origin requests on deployed Cloud Run / custom domains
  try {
    const originUrl = new URL(normalized);
    const reqHost =
      extractHostFromHeader(req.headers['x-forwarded-host']) ||
      extractHostFromHeader(req.headers.host);
    if (reqHost && originUrl.host.toLowerCase() === reqHost) {
      return true;
    }
  } catch {
    return false;
  }

  const normalizedAppUrl = env.appUrl ? env.appUrl.trim().replace(/\/+$/, '').toLowerCase() : '';
  if (normalizedAppUrl && normalized === normalizedAppUrl) return true;
  if (env.allowedOrigins.some((o) => o.replace(/\/+$/, '') === normalized)) return true;

  if (
    (!env.isProduction && normalized.endsWith('.run.app')) ||
    normalized.endsWith('.aistudio.google.com')
  ) {
    return true;
  }

  return false;
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  cors({
    origin: (origin, callback) => {
      if (isRequestOriginAllowed(origin, req)) {
        callback(null, true);
        return;
      }
      void recordSecurityEvent({
        eventType: 'AUTHZ_DENIED',
        severity: 'WARN',
        routePath: '/cors',
        outcome: 'blocked',
        metadata: { reason: 'disallowed_origin' },
      });
      callback(new Error('Origin not permitted by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Requested-With'],
  })(req, res, next);
}

function rateLimitHandler(label: string, retryAfterSeconds = 60) {
  return (req: Request, res: Response) => {
    const requestId =
      (typeof res.getHeader('X-Correlation-Id') === 'string'
        ? (res.getHeader('X-Correlation-Id') as string)
        : undefined) ?? crypto.randomUUID();
    void recordSecurityEvent({
      eventType: 'RATE_LIMIT_HIT',
      severity: 'WARN',
      ip: req.ip,
      routePath: req.baseUrl + req.path,
      outcome: 'blocked',
      metadata: { limiter: label, requestId },
    });
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: `Too many ${label} requests. Please wait a moment and try again.`,
      code: 'RATE_LIMIT_TEMP',
      retryable: true,
      isDailyQuota: false,
      retryAfterSeconds,
      requestId,
    });
  };
}

export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('API'),
});

export const authSensitiveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('authentication or privacy'),
});

export const mapsRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('maps'),
});

export const agentRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('AI planner'),
});

export const bookingPaymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler('booking or payment'),
});

/**
 * Ensures stalled HTTP requests time out safely without leaking socket descriptors.
 */
export function requestTimeoutMiddleware(timeoutMs = 30000) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setTimeout(timeoutMs, () => {
      if (!res.headersSent) {
        res.status(504).json({ error: 'Request timed out. Please try again.' });
      }
    });
    next();
  };
}

/**
 * Sanitized API telemetry middleware: stores method, path template, status,
 * latency, and correlation ID. NEVER logs Authorization headers, cookies,
 * request bodies, query secrets, or PII.
 */
export function sanitizedApiLogger(req: Request, res: Response, next: NextFunction): void {
  const correlationId = crypto.randomUUID();
  const started = Date.now();
  res.setHeader('X-Correlation-Id', correlationId);

  res.on('finish', () => {
    const cleanPath = (req.baseUrl + req.path)
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
      .slice(0, 160);
    if (cleanPath === '/api/health') return;
    const authenticated = Boolean(req.headers.authorization?.startsWith('Bearer '));
    db.insert(apiRequestLogs)
      .values({
        correlationId,
        method: req.method.slice(0, 10),
        routePath: cleanPath || '/',
        statusCode: res.statusCode,
        latencyMs: Date.now() - started,
        authenticated,
      })
      .catch(() => {
        // Non-blocking telemetry
      });
  });

  next();
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed.',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not permitted by CORS policy') {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }

  const statusCode =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : 500;

  logger.error('Unhandled API error', {
    statusCode,
    message: err instanceof Error ? err.message : 'unknown_error',
  });

  res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
    error:
      statusCode < 500 && err instanceof Error
        ? err.message
        : 'An unexpected error occurred. Please try again later.',
  });
}

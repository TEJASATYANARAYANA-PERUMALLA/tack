import http from 'node:http';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { env } from './server/src/config/env.ts';
import {
  securityHeaders,
  extraSecurityHeaders,
  corsMiddleware,
  generalApiLimiter,
  requestTimeoutMiddleware,
  sanitizedApiLogger,
  errorHandler,
} from './server/src/middleware/security.ts';
import { apiRouter } from './server/src/routes/api.ts';
import { attachVoiceWebSocketServer } from './server/src/services/voiceService.ts';
import { logger } from './server/src/utils/logger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(extraSecurityHeaders);
  app.use(corsMiddleware);
  app.use(requestTimeoutMiddleware(30000));

  // Preserve raw body for HMAC-verified webhooks
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        if ((req as Request).originalUrl?.startsWith('/api/webhooks/')) {
          (req as Request & { rawBody?: Buffer }).rawBody = buf;
        }
      },
    })
  );

  // API Routes
  app.use('/api', generalApiLimiter, sanitizedApiLogger, apiRouter);

  // Unknown API route returns JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (env.isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized error handler (must come after routes)
  app.use(errorHandler);

  const server = http.createServer(app);
  attachVoiceWebSocketServer(server);

  server.listen(env.port, '0.0.0.0', () => {
    logger.info('TripMate AI server listening', {
      port: env.port,
      mode: env.isProduction ? 'production' : 'development',
    });
  });
}

startServer().catch((err) => {
  logger.error('Fatal server startup failure', {
    error: err instanceof Error ? err.message : 'unknown_error',
  });
  process.exit(1);
});

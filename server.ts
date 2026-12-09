import { execFile } from 'node:child_process';
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AnalysisServiceError,
  analyzeFollowUp,
  analyzeMultimodalInput,
} from './src/server/analyze.ts';
import { metricsStore } from './src/server/metrics.ts';
import { SlidingWindowRateLimiter } from './src/server/rateLimit.ts';
import {
  validateAnalyzePayload,
  validateFollowUpPayload,
} from './src/server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY_FILE) {
  const keyFile = path.resolve(__dirname, process.env.GEMINI_API_KEY_FILE);
  if (fs.existsSync(keyFile)) process.env.GEMINI_API_KEY = fs.readFileSync(keyFile, 'utf8').trim();
}

const rateLimiter = new SlidingWindowRateLimiter(25, 60_000);

async function startServer(): Promise<void> {
  const app = express();
  const host = '127.0.0.1';
  const port = Number(process.env.PORT ?? 3000);
  const allowedHosts = new Set<string>();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const authority = req.get('host')?.toLowerCase();
    const origin = req.get('origin');
    if (!authority || !allowedHosts.has(authority) || (origin && origin !== 'http://' + authority)) {
      res.status(403).json({ error: 'Open RescueEcho directly on this computer.' });
      return;
    }
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; object-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    next();
  });

  app.post(['/api/analyze', '/api/followup'], (req, res, next) => {
    const clientIp = req.socket.remoteAddress || 'local';
    const rate = rateLimiter.check(clientIp);
    res.setHeader('X-RateLimit-Remaining', String(rate.remaining));

    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before trying again.`,
        code: 'RATE_LIMIT_EXCEEDED',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Supports up to 3 images + 3 audio clips + 2 short videos (decoded limits enforced per file)
  app.use(express.json({ limit: '45mb' }));

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err instanceof SyntaxError && 'status' in err) {
        res.status(400).json({
          error: 'Malformed JSON request body.',
          code: 'INVALID_JSON',
        });
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'type' in err &&
        (err as { type?: string }).type === 'entity.too.large'
      ) {
        res.status(413).json({
          error: 'Combined request payload exceeds the 45 MB limit. Please reduce media sizes.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      next(err);
    },
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rescueecho',
      modalities: ['text', 'audio', 'image', 'video', 'location'],
      metrics: metricsStore.snapshot(),
    });
  });

  app.post('/api/analyze', async (req, res) => {
    const validation = validateAnalyzePayload(req.body, { trackMetrics: true });
    if (!validation.valid) {
      res.status(400).json({
        error: validation.error,
        code: validation.code,
      });
      return;
    }

    const requestAbort = new AbortController();
    const handleClose = () => {
      if (!res.writableFinished) {
        requestAbort.abort();
      }
    };
    res.on('close', handleClose);

    try {
      const result = await analyzeMultimodalInput(validation.data, requestAbort.signal);
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (error) {
      if (error instanceof AnalysisServiceError) {
        if (error.code === 'CLIENT_ABORTED' || res.writableEnded) {
          return;
        }
        console.error(`[analyze] failed code=${error.code} status=${error.statusCode}`);
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      if (res.writableEnded) {
        return;
      }
      console.error('[analyze] unexpected failure');
      res.status(500).json({
        error: 'Internal server error while analyzing inputs.',
        code: 'INTERNAL_ERROR',
      });
    } finally {
      res.off('close', handleClose);
    }
  });

  app.post('/api/followup', async (req, res) => {
    const validation = validateFollowUpPayload(req.body);
    if (!validation.valid) {
      res.status(400).json({
        error: validation.error,
        code: validation.code,
      });
      return;
    }

    const requestAbort = new AbortController();
    const handleClose = () => {
      if (!res.writableFinished) {
        requestAbort.abort();
      }
    };
    res.on('close', handleClose);

    try {
      const updated = await analyzeFollowUp(validation.data, requestAbort.signal);
      res.setHeader('Cache-Control', 'no-store');
      res.json(updated);
    } catch (error) {
      if (error instanceof AnalysisServiceError) {
        if (error.code === 'CLIENT_ABORTED' || res.writableEnded) {
          return;
        }
        console.error(`[followup] failed code=${error.code} status=${error.statusCode}`);
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      if (res.writableEnded) {
        return;
      }
      console.error('[followup] unexpected failure');
      res.status(500).json({
        error: 'Internal server error while updating follow-up.',
        code: 'INTERNAL_ERROR',
      });
    } finally {
      res.off('close', handleClose);
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get(/.*/, (_req, res) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  const server = app.listen(port, host, () => {
    const address = server.address();
    if (!address || typeof address === 'string') return;
    const boundPort = address.port;
    for (const name of [host, 'localhost']) allowedHosts.add(boundPort === 80 ? name : name + ':' + boundPort);
    if (process.platform === 'win32' && process.env.RESCUEECHO_OPEN_BROWSER === '1') {
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', 'http://' + host + ':' + boundPort], { windowsHide: true });
    }
    console.log(
      `RescueEcho server listening on http://${host}:${boundPort} (mode=${isProduction ? 'production' : 'development'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start RescueEcho server:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});

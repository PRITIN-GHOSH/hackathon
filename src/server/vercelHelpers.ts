import type { IncomingMessage, ServerResponse } from 'node:http';
import { AnalysisServiceError } from './analyze.ts';
import { SlidingWindowRateLimiter } from './rateLimit.ts';

const vercelRateLimiter = new SlidingWindowRateLimiter(25, 60_000);

export function applySecurityHeaders(res: ServerResponse, noStore = false): void {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  if (noStore) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

export function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function enforceMethod(
  req: IncomingMessage,
  res: ServerResponse,
  expectedMethod: 'GET' | 'POST',
): boolean {
  if (req.method !== expectedMethod) {
    res.setHeader('Allow', expectedMethod);
    sendJson(res, 405, {
      error: `Method ${req.method ?? 'UNKNOWN'} not allowed. Use ${expectedMethod}.`,
      code: 'METHOD_NOT_ALLOWED',
    });
    return false;
  }
  return true;
}

export function enforceRateLimit(req: IncomingMessage, res: ServerResponse): boolean {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : forwarded?.[0]) ||
    req.socket?.remoteAddress ||
    'vercel';
  const rate = vercelRateLimiter.check(clientIp);
  res.setHeader('X-RateLimit-Remaining', String(rate.remaining));

  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    sendJson(res, 429, {
      error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before trying again.`,
      code: 'RATE_LIMIT_EXCEEDED',
    });
    return false;
  }
  return true;
}

export async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const isVercel = process.env.VERCEL === '1';
  const maxBytes = isVercel ? 4_500_000 : 45 * 1024 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new AnalysisServiceError(
        isVercel
          ? 'Combined request payload exceeds Vercel serverless 4.5 MB limit. Reduce media sizes or run locally for up to 45 MB.'
          : 'Combined request payload exceeds the 45 MB limit. Please reduce media sizes.',
        413,
        'PAYLOAD_TOO_LARGE',
      );
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new AnalysisServiceError('Malformed JSON request body.', 400, 'INVALID_JSON');
  }
}

export function handleServiceError(
  res: ServerResponse,
  error: unknown,
  context: 'analyze' | 'followup',
): void {
  if (error instanceof AnalysisServiceError) {
    if (error.code === 'CLIENT_ABORTED' || res.writableEnded) {
      return;
    }
    console.error(`[${context}] failed code=${error.code} status=${error.statusCode}`);
    sendJson(res, error.statusCode, {
      error: error.message,
      code: error.code,
    });
    return;
  }

  if (res.writableEnded) {
    return;
  }
  console.error(`[${context}] unexpected failure`);
  sendJson(res, 500, {
    error:
      context === 'analyze'
        ? 'Internal server error while analyzing inputs.'
        : 'Internal server error while updating follow-up.',
    code: 'INTERNAL_ERROR',
  });
}

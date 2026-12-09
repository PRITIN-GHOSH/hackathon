import type { IncomingMessage, ServerResponse } from 'node:http';
import { metricsStore } from '../src/server/metrics.ts';
import {
  applySecurityHeaders,
  enforceMethod,
  sendJson,
} from '../src/server/vercelHelpers.ts';
export default function handler(req: IncomingMessage, res: ServerResponse): void {
  applySecurityHeaders(res, true);
  if (!enforceMethod(req, res, 'GET')) return;
  sendJson(res, 200, {
    status: 'ok',
    service: 'rescueecho',
    modalities: ['text', 'audio', 'image', 'video', 'location'],
    metrics: metricsStore.snapshot(),
  });
}
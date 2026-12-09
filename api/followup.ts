import type { IncomingMessage, ServerResponse } from 'node:http';
import { analyzeFollowUp } from '../src/server/analyze.ts';
import { validateFollowUpPayload } from '../src/server/validation.ts';
import {
  applySecurityHeaders,
  enforceMethod,
  enforceRateLimit,
  handleServiceError,
  readJsonBody,
  sendJson,
} from '../src/server/vercelHelpers.ts';
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res, true);
  if (!enforceMethod(req, res, 'POST')) return;
  if (!enforceRateLimit(req, res)) return;
  const requestAbort = new AbortController();
  const handleClose = () => {
    if (!res.writableFinished) {
      requestAbort.abort();
    }
  };
  res.on('close', handleClose);
  try {
    const body = await readJsonBody(req);
    const validation = validateFollowUpPayload(body);
    if (!validation.valid) {
      sendJson(res, 400, {
        error: validation.error,
        code: validation.code,
      });
      return;
    }
    const updated = await analyzeFollowUp(validation.data, requestAbort.signal);
    sendJson(res, 200, updated);
  } catch (error) {
    handleServiceError(res, error, 'followup');
  } finally {
    res.off('close', handleClose);
  }
}
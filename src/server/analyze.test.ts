import assert from 'node:assert/strict';
import test from 'node:test';
import type { GoogleGenAI } from '@google/genai';
import {
  AnalysisServiceError,
  invokeGeminiWithFallback,
  resetPrimaryCooldownForTests,
} from './analyze.ts';

test('invokeGeminiWithFallback aborts stalled primary call and fails over to fallback before deadline', async () => {
  resetPrimaryCooldownForTests();
  const calledModels: string[] = [];
  let primaryAborted = false;

  const fakeAi = {
    models: {
      generateContent: async (params: {
        model: string;
        config?: { abortSignal?: AbortSignal };
      }) => {
        calledModels.push(params.model);
        if (params.model === 'gemini-4-hydrogen') {
          return await new Promise<never>((_, reject) => {
            params.config?.abortSignal?.addEventListener(
              'abort',
              () => {
                primaryAborted = true;
                reject(new Error('aborted'));
              },
              { once: true },
            );
          });
        }
        return { text: '{"ok":true}' };
      },
    },
  } as unknown as Pick<GoogleGenAI, 'models'>;

  const now = Date.now();
  // Give a 4.5s overall deadline so attemptTimeout on primary caps around ~3.5s
  const result = await invokeGeminiWithFallback(
    fakeAi,
    [{ text: 'Help' }],
    { deadlineAtMs: now + 4_500 },
  );

  assert.equal(primaryAborted, true);
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  assert.equal(result.modelUsed, 'gemini-3.1-flash-lite');
  assert.equal(result.apiCallsUsed, 2);

  // Subsequent call during cooldown skips stalled primary immediately
  const secondCalledModels: string[] = [];
  const fakeAi2 = {
    models: {
      generateContent: async (params: { model: string }) => {
        secondCalledModels.push(params.model);
        return { text: '{"ok":true}' };
      },
    },
  } as unknown as Pick<GoogleGenAI, 'models'>;

  const secondResult = await invokeGeminiWithFallback(fakeAi2, [{ text: 'Follow up' }]);
  assert.deepEqual(secondCalledModels, ['gemini-3.1-flash-lite']);
  assert.equal(secondResult.modelUsed, 'gemini-3.1-flash-lite');
  resetPrimaryCooldownForTests();
});

test('invokeGeminiWithFallback throws CLIENT_ABORTED when outerSignal aborts', async () => {
  resetPrimaryCooldownForTests();
  const outer = new AbortController();

  const fakeAi = {
    models: {
      generateContent: async (params: {
        config?: { abortSignal?: AbortSignal };
      }) =>
        await new Promise<never>((_, reject) => {
          params.config?.abortSignal?.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    },
  } as unknown as Pick<GoogleGenAI, 'models'>;

  setTimeout(() => outer.abort(), 50);

  await assert.rejects(
    () => invokeGeminiWithFallback(fakeAi, [{ text: 'Hello' }], { outerSignal: outer.signal }),
    (err: unknown) => err instanceof AnalysisServiceError && err.code === 'CLIENT_ABORTED',
  );
  resetPrimaryCooldownForTests();
});

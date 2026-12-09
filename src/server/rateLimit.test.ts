import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './rateLimit.ts';

test('SlidingWindowRateLimiter allows requests within window and blocks above limit', () => {
  const limiter = new SlidingWindowRateLimiter(3, 10_000);
  const t0 = 1_000_000;

  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 100).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 200).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Separate IP remains unaffected
  assert.equal(limiter.check('5.6.7.8', t0 + 300).allowed, true);

  // Window resets after expiry
  assert.equal(limiter.check('1.2.3.4', t0 + 10_500).allowed, true);
});

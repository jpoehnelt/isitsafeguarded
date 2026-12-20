import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import { beforeEach, describe, expect, it } from 'vitest';
import { SAFE_FIXTURE_REPORT } from './fixtures.js';
import { readCappedFormParams } from './form.js';
import { checkScanRateLimits, extractClientIp, resetFallbackRateLimits } from './rate-limit.js';
import { scrubScanLogError } from './runtime.js';
import {
	buildScanCacheKey,
	canonicalizeScanUrl,
	clearInMemoryScanCache,
	getCooldownRemainingSeconds,
	readCachedScan,
	validateScanUrlSync,
	writeCachedScan
} from './scan-cache.js';
import { verifyTurnstileToken } from './turnstile.js';

describe('server hardening helpers', () => {
	beforeEach(() => {
		clearInMemoryScanCache();
		resetFallbackRateLimits();
	});

	it('canonicalizes URLs and produces distinct cache keys per option set', async () => {
		const a = canonicalizeScanUrl(new URL('HTTPS://Example.COM:443#fragment'));
		const b = canonicalizeScanUrl(new URL('https://example.com/'));
		expect(a).toBe('https://example.com/');
		expect(a).toBe(b);

		const keyFull = await buildScanCacheKey(a, {
			includeProbes: true,
			includeCrawl: true,
			maxPages: 10
		});
		const keyNoCrawl = await buildScanCacheKey(a, {
			includeProbes: true,
			includeCrawl: false,
			maxPages: 10
		});
		expect(keyFull).toMatch(/^scan:v3:[0-9a-f]{64}$/);
		expect(keyFull).not.toBe(keyNoCrawl);
	});

	it('blocks private IPs and localhost in validateScanUrlSync', async () => {
		const loopback = await Effect.runPromise(
			Effect.result(validateScanUrlSync('http://127.0.0.1'))
		);
		expect(Result.isFailure(loopback)).toBe(true);
		const metadata = await Effect.runPromise(
			Effect.result(validateScanUrlSync('http://169.254.169.254/latest/meta-data'))
		);
		expect(Result.isFailure(metadata)).toBe(true);
		const valid = await Effect.runPromise(Effect.result(validateScanUrlSync('example.com')));
		expect(Result.isSuccess(valid)).toBe(true);
	});

	it('backfills L1 cache from KV and enforces rescan cooldown', async () => {
		const store = new Map<string, string>();
		let reads = 0;
		const kv = {
			get: async (key: string) => {
				reads += 1;
				return store.get(key) ?? null;
			},
			put: async (key: string, value: string) => {
				store.set(key, value);
			}
		};

		const now = 1_700_000_000_000;
		const record = await writeCachedScan('scan:v3:test', SAFE_FIXTURE_REPORT, kv, now);
		expect(getCooldownRemainingSeconds(record, now + 15_000)).toBe(45);
		expect(getCooldownRemainingSeconds(record, now + 61_000)).toBe(0);

		clearInMemoryScanCache();
		const fromKv = await readCachedScan('scan:v3:test', kv, now + 1_000);
		expect(fromKv?.report.score).toBe(1000);
		expect(reads).toBe(1);

		const fromL1 = await readCachedScan('scan:v3:test', kv, now + 2_000);
		expect(fromL1?.report.score).toBe(1000);
		expect(reads).toBe(1);
	});

	it('ignores spoofable x-forwarded-for and enforces per-IP and per-target limits', async () => {
		const req = new Request('https://isitsafeguarded.com/api/scan', {
			headers: { 'x-forwarded-for': '1.2.3.4' }
		});
		expect(extractClientIp(req, '203.0.113.9')).toBe('203.0.113.9');

		const reqCf = new Request('https://isitsafeguarded.com/api/scan', {
			headers: { 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.2.3.4' }
		});
		expect(extractClientIp(reqCf, '203.0.113.9')).toBe('198.51.100.7');

		const ipBlocked = await checkScanRateLimits({
			clientIp: '198.51.100.7',
			targetHost: 'example.com',
			ipLimiter: { limit: async () => ({ success: false }) },
			targetLimiter: { limit: async () => ({ success: true }) }
		});
		expect(ipBlocked).toEqual({ allowed: false, scope: 'ip', retryAfterSeconds: 60 });

		const hostBlocked = await checkScanRateLimits({
			clientIp: '198.51.100.7',
			targetHost: 'example.com',
			ipLimiter: { limit: async () => ({ success: true }) },
			targetLimiter: { limit: async () => ({ success: false }) }
		});
		expect(hostBlocked).toEqual({ allowed: false, scope: 'target', retryAfterSeconds: 60 });
	});

	it('validates Turnstile tokens and rejects missing tokens or hostname mismatch', async () => {
		const missing = await Effect.runPromise(
			Effect.result(verifyTurnstileToken({ token: '   ', secretKey: 'secret' }))
		);
		expect(Result.isFailure(missing)).toBe(true);
		if (Result.isFailure(missing)) {
			expect(missing.failure._tag).toBe('TurnstileMissingTokenError');
		}

		const mismatch = await Effect.runPromise(
			Effect.result(
				verifyTurnstileToken({
					token: 'tok',
					secretKey: 'secret',
					expectedHostname: 'isitsafeguarded.com',
					fetchImpl: async () =>
						new Response(JSON.stringify({ success: true, hostname: 'evil.example' }), {
							status: 200
						})
				})
			)
		);
		expect(Result.isFailure(mismatch)).toBe(true);
		if (Result.isFailure(mismatch)) {
			expect(mismatch.failure._tag).toBe('TurnstileRejectedError');
		}

		const ok = await Effect.runPromise(
			Effect.result(
				verifyTurnstileToken({
					token: 'tok',
					secretKey: 'secret',
					expectedHostname: 'isitsafeguarded.com',
					fetchImpl: async () =>
						new Response(JSON.stringify({ success: true, hostname: 'isitsafeguarded.com' }), {
							status: 200
						})
				})
			)
		);
		expect(Result.isSuccess(ok)).toBe(true);
	});

	it('caps oversized HTML form bodies and preserves repeated checkbox params', async () => {
		const okReq = new Request('https://isitsafeguarded.com/?/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: 'url=https%3A%2F%2Fexample.com&probes=0&probes=1&crawl=0'
		});
		const params = await Effect.runPromise(readCappedFormParams(okReq));
		expect(params.get('url')).toBe('https://example.com');
		expect(params.getAll('probes')).toEqual(['0', '1']);
		expect(params.getAll('crawl')).toEqual(['0']);

		const bigReq = new Request('https://isitsafeguarded.com/?/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: `url=https://example.com/${'a'.repeat(20_000)}`
		});
		const tooLarge = await Effect.runPromise(Effect.result(readCappedFormParams(bigReq)));
		expect(Result.isFailure(tooLarge)).toBe(true);
		if (Result.isFailure(tooLarge)) {
			expect(tooLarge.failure._tag).toBe('BodyTooLargeError');
		}
	});

	it('scrubs bearer tokens and query strings from logged scan errors', () => {
		const scrubbed = scrubScanLogError(
			new Error('Failed Authorization: Bearer super-secret-token on https://example.com?token=abc')
		);
		expect(scrubbed.message).not.toContain('super-secret-token');
		expect(scrubbed.message).not.toContain('token=abc');
	});
});

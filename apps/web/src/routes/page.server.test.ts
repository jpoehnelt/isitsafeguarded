import { beforeEach, describe, expect, it } from 'vitest';
import { SAFE_FIXTURE_REPORT } from '$lib/server/fixtures.js';
import { resetFallbackRateLimits } from '$lib/server/rate-limit.js';
import {
	buildScanCacheKey,
	clearInMemoryScanCache,
	writeCachedScan
} from '$lib/server/scan-cache.js';
import {
	resetMockCloudflareEnv,
	setMockCloudflareEnv
} from '$lib/server/testing/cloudflare-workers-mock.js';
import { actions, load } from './+page.server.js';

describe('+page.server', () => {
	beforeEach(() => {
		clearInMemoryScanCache();
		resetFallbackRateLimits();
		resetMockCloudflareEnv();
	});

	it('returns pendingScan on cache miss without triggering a live scan on GET', async () => {
		const req = new Request('https://isitsafeguarded.com/?url=https%3A%2F%2Funcached.example');
		const data = (await load({ url: new URL(req.url), request: req } as never)) as {
			report: unknown;
			pendingScan: { canonicalUrl: string } | null;
			error: unknown;
		};
		expect(data.report).toBeNull();
		expect(data.error).toBeNull();
		expect(data.pendingScan).toEqual({ canonicalUrl: 'https://uncached.example/' });
	});

	it('returns 403 error on GET for loopback target', async () => {
		const req = new Request('https://isitsafeguarded.com/?url=http%3A%2F%2F127.0.0.1');
		const data = (await load({ url: new URL(req.url), request: req } as never)) as {
			report: unknown;
			pendingScan: unknown;
			error: { status: number } | null;
		};
		expect(data.report).toBeNull();
		expect(data.pendingScan).toBeNull();
		expect(data.error?.status).toBe(403);
	});

	it('rejects POST action when Turnstile secret is configured and token is missing', async () => {
		setMockCloudflareEnv({
			TURNSTILE_SITE_KEY: 'site-key',
			TURNSTILE_SECRET_KEY: 'secret-key'
		});
		const req = new Request('https://isitsafeguarded.com/?/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: 'url=https%3A%2F%2Fexample.com'
		});
		const outcome = (await actions.scan({
			request: req,
			url: new URL(req.url),
			getClientAddress: () => '203.0.113.5'
		} as never)) as { status: number; data: { error: { code: string } } };
		expect(outcome.status).toBe(403);
		expect(outcome.data.error.code).toBe('TurnstileMissingTokenError');
	});

	it('redirects 303 on cached POST hit without requiring Turnstile', async () => {
		setMockCloudflareEnv({
			TURNSTILE_SITE_KEY: 'site-key',
			TURNSTILE_SECRET_KEY: 'secret-key'
		});
		const key = await buildScanCacheKey('https://safe.example/', {
			includeProbes: true,
			includeCrawl: true,
			maxPages: 10
		});
		await writeCachedScan(key, SAFE_FIXTURE_REPORT);

		const req = new Request('https://isitsafeguarded.com/?/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: 'url=https%3A%2F%2Fsafe.example'
		});

		await expect(
			actions.scan({
				request: req,
				url: new URL(req.url),
				getClientAddress: () => '203.0.113.5'
			} as never)
		).rejects.toMatchObject({
			status: 303,
			location: '/?url=https%3A%2F%2Fsafe.example%2F'
		});
	});

	it('returns 429 cooldown when refresh=1 is submitted inside cooldown window', async () => {
		const key = await buildScanCacheKey('https://safe.example/', {
			includeProbes: true,
			includeCrawl: true,
			maxPages: 10
		});
		await writeCachedScan(key, SAFE_FIXTURE_REPORT);

		const req = new Request('https://isitsafeguarded.com/?/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: 'url=https%3A%2F%2Fsafe.example&refresh=1'
		});
		const outcome = (await actions.scan({
			request: req,
			url: new URL(req.url),
			getClientAddress: () => '203.0.113.5'
		} as never)) as { status: number; data: { error: { code: string } } };
		expect(outcome.status).toBe(429);
		expect(outcome.data.error.code).toBe('rescan_cooldown');
	});
});

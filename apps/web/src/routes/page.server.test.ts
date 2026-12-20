import { decode } from 'fast-png';
import { readSnapshot } from '$lib/server/reports.js';
import { GET as getImage } from './social.png/+server.js';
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

describe('shared results', () => {
	const store = new Map<string, string>();
	const kv = {
		get: async (key: string) => store.get(key) ?? null,
		put: async (key: string, value: string, options?: { expirationTtl?: number }) => {
			expect(options?.expirationTtl).toBe(30 * 24 * 60 * 60);
			store.set(key, value);
		}
	};
	beforeEach(async () => {
		store.clear();
		clearInMemoryScanCache();
		resetFallbackRateLimits();
		resetMockCloudflareEnv();
		setMockCloudflareEnv({ SCAN_CACHE: kv });
		const key = await buildScanCacheKey('https://safe.example/', {
			includeCrawl: false,
			includeProbes: true,
			maxPages: 5
		});
		await writeCachedScan(key, SAFE_FIXTURE_REPORT);
	});
	function share(scannedAt = SAFE_FIXTURE_REPORT.scannedAt) {
		const request = new Request('https://scanner.example/?/share', {
			method: 'POST',
			body: new URLSearchParams({
				url: 'https://safe.example/',
				probes: '1',
				crawl: '0',
				maxPages: '5',
				scannedAt,
				score: '123'
			})
		});
		return actions.share({ request, getClientAddress: () => '203.0.113.5' } as never);
	}
	it('saves only the cached report and renders a PNG after the scan cache is cleared', async () => {
		await expect(share()).rejects.toMatchObject({
			status: 303,
			location: expect.stringMatching(/^\/report\/[a-f0-9-]{36}\?v=\d+$/)
		});
		expect(store.size).toBe(1);
		const id = Array.from(store.keys())[0]?.slice(7) ?? '';
		clearInMemoryScanCache();
		const snapshot = await readSnapshot(id);
		expect(snapshot?.report).toEqual(SAFE_FIXTURE_REPORT);
		const res = await getImage({
			url: new URL('https://scanner.example/social.png?id=' + id)
		} as never);
		expect(res.headers.get('content-type')).toBe('image/png');
		const rendered = decode(await res.arrayBuffer());
		expect([rendered.width, rendered.height]).toEqual([1200, 630]);
		expect(rendered.data.some((x) => x > 200)).toBe(true);
		store.set('report:' + id, JSON.stringify({ ...snapshot, expiresAt: '2000-01-01T00:00:00Z' }));
		expect(await readSnapshot(id)).toBeNull();
	});
	it('refuses stale submissions, missing reports and malformed preview ids', async () => {
		await expect(share('old')).resolves.toMatchObject({ status: 409 });
		clearInMemoryScanCache();
		await expect(share()).resolves.toMatchObject({ status: 409 });
		expect(store.size).toBe(0);
		await expect(
			getImage({ url: new URL('https://scanner.example/social.png?id=invalid') } as never)
		).rejects.toMatchObject({ status: 404 });
	});
});

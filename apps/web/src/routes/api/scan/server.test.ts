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
import { GET, POST } from './+server.js';

describe('/api/scan', () => {
	beforeEach(() => {
		clearInMemoryScanCache();
		resetFallbackRateLimits();
		resetMockCloudflareEnv();
	});

	it('returns 400 when GET url query parameter is missing', async () => {
		const req = new Request('https://scanner.example/api/scan');
		const res = await GET({ url: new URL(req.url), request: req } as never);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { code: string };
		expect(body.code).toBe('missing_url');
	});

	it('returns 403 when scanning a loopback IP target', async () => {
		const req = new Request('https://scanner.example/api/scan?url=http://127.0.0.1');
		const res = await GET({ url: new URL(req.url), request: req } as never);
		expect(res.status).toBe(403);
		const body = (await res.json()) as { code: string };
		expect(body.code).toBe('SafeguardTargetBlockedError');
	});

	it('returns 404 cache miss on uncached GET without running a live scan', async () => {
		const req = new Request('https://scanner.example/api/scan?url=https://uncached.example');
		const res = await GET({ url: new URL(req.url), request: req } as never);
		expect(res.status).toBe(404);
		expect(res.headers.get('x-scan-cache')).toBe('MISS');
		const body = (await res.json()) as { code: string };
		expect(body.code).toBe('scan_not_cached');
	});

	it('returns 200 cache hit on GET when report is cached in KV', async () => {
		const store = new Map<string, string>();
		const kv = {
			get: async (key: string) => store.get(key) ?? null,
			put: async (key: string, value: string) => {
				store.set(key, value);
			}
		};
		setMockCloudflareEnv({ SCAN_CACHE: kv });

		const key = await buildScanCacheKey('https://safe.example/', {
			includeProbes: true,
			includeCrawl: true,
			maxPages: 10
		});
		await writeCachedScan(key, SAFE_FIXTURE_REPORT, kv);

		const req = new Request('https://scanner.example/api/scan?url=https://safe.example');
		const res = await GET({ url: new URL(req.url), request: req } as never);
		expect(res.status).toBe(200);
		expect(res.headers.get('x-scan-cache')).toBe('HIT');
		expect(res.headers.get('x-scan-cached-at')).toBeTruthy();
		const body = (await res.json()) as { score: number };
		expect(body.score).toBe(1000);
	});

	it('returns 415 when POST is not application/json', async () => {
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: { 'content-type': 'text/plain' },
			body: 'url=https://example.com'
		});
		const res = await POST({ request: req, getClientAddress: () => '203.0.113.1' } as never);
		expect(res.status).toBe(415);
	});

	it('returns 413 for oversized chunked POST bodies without Content-Length', async () => {
		const oversized = JSON.stringify({ url: 'https://example.com/' + 'a'.repeat(20_000) });
		const encoder = new TextEncoder();
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(encoder.encode(oversized));
				controller.close();
			}
		});
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: stream,
			duplex: 'half'
		} as RequestInit);
		const res = await POST({ request: req, getClientAddress: () => '203.0.113.1' } as never);
		expect(res.status).toBe(413);
	});

	it('returns 403 on POST with SSRF loopback URL', async () => {
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ url: 'http://127.0.0.1' })
		});
		const res = await POST({ request: req, getClientAddress: () => '203.0.113.1' } as never);
		expect(res.status).toBe(403);
	});

	it('returns 429 with Retry-After when rate limit rejects POST', async () => {
		setMockCloudflareEnv({
			SCAN_RATE_LIMIT: {
				limit: async () => ({ success: false })
			}
		});
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				'cf-connecting-ip': '198.51.100.42'
			},
			body: JSON.stringify({ url: 'https://example.com' })
		});
		const res = await POST({ request: req, getClientAddress: () => '198.51.100.42' } as never);
		expect(res.status).toBe(429);
		expect(res.headers.get('retry-after')).toBe('60');
	});
});

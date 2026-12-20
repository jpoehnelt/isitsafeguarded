import { describe, expect, it } from 'vitest';
import { handle } from './hooks.server.js';

function makeEvent(url: string, method = 'GET', headers: HeadersInit = {}) {
	const parsed = new URL(url);
	return {
		request: new Request(parsed, { method, headers }),
		url: parsed,
		locals: {},
		params: {},
		route: { id: null },
		cookies: {} as never,
		fetch: async () => new Response('ok'),
		getClientAddress: () => '127.0.0.1',
		isDataRequest: false,
		isSubRequest: false,
		platform: undefined,
		setHeaders: () => undefined
	};
}

describe('hooks.server', () => {
	it('returns 405 with Allow header for unsupported methods on /api/scan', async () => {
		const res = await handle({
			event: makeEvent('https://scanner.example/api/scan', 'DELETE') as never,
			resolve: async () => new Response('should not run')
		});
		expect(res.status).toBe(405);
		expect(res.headers.get('allow')).toContain('GET');
		expect(res.headers.get('allow')).toContain('POST');
		expect(res.headers.get('x-robots-tag')).toContain('ClaudeBot');
		expect(res.headers.get('x-content-type-options')).toBe('nosniff');
		expect(res.headers.get('x-frame-options')).toBe('DENY');
	});

	it('emits Claude-blocking X-Robots-Tag and security headers on normal responses', async () => {
		const res = await handle({
			event: makeEvent('https://scanner.example/healthz', 'GET') as never,
			resolve: async () => new Response('{"ok":true}', { status: 200 })
		});
		expect(res.status).toBe(200);
		expect(res.headers.get('x-robots-tag')).toContain('ClaudeBot: noindex, nofollow, noai');
		expect(res.headers.get('x-robots-tag')).toContain('Claude-User: noindex, nofollow, noai');
		expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
	});

	it('rejects cross-origin POSTs on non-exempt routes', async () => {
		const res = await handle({
			event: makeEvent('https://scanner.example/', 'POST', {
				origin: 'https://evil.example'
			}) as never,
			resolve: async () => new Response('should not run')
		});
		expect([403, 405]).toContain(res.status);
	});
});

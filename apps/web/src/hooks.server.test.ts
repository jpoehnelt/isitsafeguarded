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

	it('allows same-origin POST on / and blocks cross-origin POSTs on /', async () => {
		const blocked = await handle({
			event: makeEvent('https://scanner.example/', 'POST', {
				origin: 'https://evil.example'
			}) as never,
			resolve: async () => new Response('should not run')
		});
		expect(blocked.status).toBe(403);

		const allowed = await handle({
			event: makeEvent('https://scanner.example/', 'POST', {
				origin: 'https://scanner.example'
			}) as never,
			resolve: async () => new Response('ok', { status: 200 })
		});
		expect(allowed.status).toBe(200);
	});

	it.each(['/reports/ai-100', '/reports/ai-100/social.png'])(
		'allows GET and HEAD but rejects POST on %s',
		async (path) => {
			const url = 'https://scanner.example' + path;
			for (const method of ['GET', 'HEAD']) {
				const ok = await handle({
					event: makeEvent(url, method) as never,
					resolve: async () => new Response('ok', { status: 200 })
				});
				expect(ok.status).toBe(200);
				expect(ok.headers.get('x-robots-tag')).toContain('ClaudeBot');
			}
			const denied = await handle({
				event: makeEvent(url, 'POST') as never,
				resolve: async () => new Response('should not run')
			});
			expect(denied.status).toBe(405);
			expect(denied.headers.get('allow')).toContain('GET');
			expect(denied.headers.get('allow')).not.toContain('POST');
		}
	);

	it('rejects DELETE on / with 405 listing GET and POST', async () => {
		const res = await handle({
			event: makeEvent('https://scanner.example/', 'DELETE') as never,
			resolve: async () => new Response('should not run')
		});
		expect(res.status).toBe(405);
		expect(res.headers.get('allow')).toContain('GET');
		expect(res.headers.get('allow')).toContain('POST');
	});
});

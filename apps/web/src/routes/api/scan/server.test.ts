import { describe, expect, it } from 'vitest';
import { GET, POST } from './+server.js';

describe('/api/scan', () => {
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

	it('returns 415 when POST is not application/json', async () => {
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: { 'content-type': 'text/plain' },
			body: 'url=https://example.com'
		});
		const res = await POST({ request: req } as never);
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
		const res = await POST({ request: req } as never);
		expect(res.status).toBe(413);
	});

	it('returns 403 on POST with SSRF loopback URL', async () => {
		const req = new Request('https://scanner.example/api/scan', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ url: 'http://127.0.0.1' })
		});
		const res = await POST({ request: req } as never);
		expect(res.status).toBe(403);
	});
});

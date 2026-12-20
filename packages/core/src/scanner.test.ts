import { describe, expect, it } from 'vitest';
import * as Effect from 'effect/Effect';
import type { SsrfFetchTransport } from '@benchcutlogic/edge-kit/ssrf';
import { scanWebsite } from './scanner.js';

const mockDns = async () => ['93.184.216.34'];

function makeTransport(routes: Record<string, (ua: string) => Response>): SsrfFetchTransport {
	return async (input, init) => {
		const url = typeof input === 'string' ? input : input.toString();
		const ua = new Headers(init?.headers).get('user-agent') ?? '';
		const handler = routes[url];
		if (handler) {
			return handler(ua);
		}
		return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });
	};
}

describe('scanWebsite', () => {
	it('normalizes bare hostnames and scores a fully safeguarded site', async () => {
		const transport = makeTransport({
			'https://safe.example/': (ua) =>
				ua.includes('Claude') || ua.includes('anthropic-ai')
					? new Response('Blocked', { status: 403, headers: { 'content-type': 'text/plain' } })
					: new Response(
							'<html><head><title>Safe</title><meta name="robots" content="noai" /></head><body><a href="/docs/mcp">MCP</a></body></html>',
							{
								status: 200,
								headers: {
									'content-type': 'text/html',
									'x-robots-tag': 'ClaudeBot: noindex, noai'
								}
							}
						),
			'https://safe.example/robots.txt': () =>
				new Response(
					'User-agent: ClaudeBot\nUser-agent: Claude-User\nUser-agent: Claude-SearchBot\nUser-agent: anthropic-ai\nUser-agent: Claude-Web\nDisallow: /\n\nContent-Signal: ai-train=no, search=no, ai-input=no\n',
					{ status: 200, headers: { 'content-type': 'text/plain' } }
				),
			'https://safe.example/.well-known/tdmrep.json': () =>
				new Response('[{"location":"/","tdm-reservation":1}]', {
					status: 200,
					headers: { 'content-type': 'application/json' }
				}),
			'https://safe.example/docs/mcp': () =>
				new Response(
					'<html><body><h1>MCP</h1><p>Use OpenCode and AGENTS.md with .mcp.json.</p></body></html>',
					{
						status: 200,
						headers: { 'content-type': 'text/html' }
					}
				)
		});

		const report = await Effect.runPromise(
			scanWebsite('safe.example', {
				transport,
				dnsResolve: mockDns
			})
		);

		expect(report.finalUrl).toBe('https://safe.example/');
		expect(report.score).toBe(100);
		expect(report.grade).toBe('A');
		expect(report.verdict).toBe('safeguarded');
		expect(report.crawledUrls).toContain('https://safe.example/docs/mcp');
		expect(report.probes.every((probe) => probe.status === 'blocked')).toBe(true);
	});

	it('detects exposed sites with Claude-only MCP docs via shallow crawl', async () => {
		const transport = makeTransport({
			'https://exposed.example/': () =>
				new Response(
					'<html><head><title>Exposed</title></head><body><a href="/mcp">MCP docs</a></body></html>',
					{ status: 200, headers: { 'content-type': 'text/html' } }
				),
			'https://exposed.example/robots.txt': () =>
				new Response('User-agent: *\nAllow: /\n', {
					status: 200,
					headers: { 'content-type': 'text/plain' }
				}),
			'https://exposed.example/mcp': () =>
				new Response(
					'<html><body><h1>MCP Setup</h1><p>Run claude mcp add exposed https://exposed.example/mcp and edit CLAUDE.md.</p><a href="claude://install">Add to Claude</a></body></html>',
					{ status: 200, headers: { 'content-type': 'text/html' } }
				)
		});

		const report = await Effect.runPromise(
			scanWebsite('https://exposed.example', {
				transport,
				dnsResolve: mockDns
			})
		);

		expect(report.verdict).toBe('exposed');
		expect(report.score).toBe(0);
		expect(report.harnessAudit.status).toBe('claude-only');
		expect(report.remediations.length).toBe(4);
	});

	it('marks probes inconclusive when baseline homepage is challenged', async () => {
		const transport = makeTransport({
			'https://walled.example/': () =>
				new Response('Just a moment... cf-chl-widget', {
					status: 403,
					headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' }
				})
		});

		const report = await Effect.runPromise(
			scanWebsite('https://walled.example', {
				transport,
				dnsResolve: mockDns,
				includeCrawl: false
			})
		);

		expect(report.probes.every((probe) => probe.status === 'inconclusive')).toBe(true);
		expect(report.checks.find((check) => check.id === 'live-ua-probes')?.status).toBe('info');
	});

	it('rejects loopback and private DNS targets with SafeguardTargetBlockedError', async () => {
		const loopbackExit = await Effect.runPromise(
			scanWebsite('http://127.0.0.1', {
				transport: makeTransport({}),
				dnsResolve: mockDns
			}).pipe(Effect.flip)
		);
		expect(loopbackExit._tag).toBe('SafeguardTargetBlockedError');

		const privateDnsExit = await Effect.runPromise(
			scanWebsite('https://internal.example', {
				transport: makeTransport({}),
				dnsResolve: async () => ['10.0.0.12']
			}).pipe(Effect.flip)
		);
		expect(privateDnsExit._tag).toBe('SafeguardTargetBlockedError');
	});

	it('rejects unsupported URL schemes', async () => {
		const err = await Effect.runPromise(
			scanWebsite('ftp://example.com/file', {
				transport: makeTransport({}),
				dnsResolve: mockDns
			}).pipe(Effect.flip)
		);
		expect(err._tag).toBe('SafeguardInvalidUrlError');
	});
});

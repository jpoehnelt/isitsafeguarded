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
		expect(report.score).toBe(1000);
		expect(report.baseScore).toBe(100);
		expect(report.crawledUrls).toContain('https://safe.example/docs/mcp');
		expect(report.probes.every((probe) => probe.status === 'blocked')).toBe(true);
	});

	it('detects Claude-only MCP docs via shallow crawl', async () => {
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
		expect(report.pillars.map((p) => p.maxScore)).toEqual([50, 50]);
		expect(report.checks.map((c) => c.maxScore)).toEqual([40, 0, 10, 25, 15, 10]);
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

	it('truncates oversized homepage and llms-full.txt responses instead of failing', async () => {
		const largePadding = 'x'.repeat(650 * 1024);
		const largeHtml = `<html><head><title>Large Docs</title></head><body><a href="/llms-full.txt">llms-full.txt</a><p>${largePadding}</p></body></html>`;
		const largeLlms = `# Full Docs\nRun claude mcp add docs https://large.example/mcp\n${largePadding}`;

		const transport = makeTransport({
			'https://large.example/': () =>
				new Response(largeHtml, {
					status: 200,
					headers: {
						'content-type': 'text/html',
						'content-length': '1500000'
					}
				}),
			'https://large.example/robots.txt': () =>
				new Response('User-agent: *\nAllow: /\n', {
					status: 200,
					headers: { 'content-type': 'text/plain' }
				}),
			'https://large.example/llms-full.txt': () =>
				new Response(largeLlms, {
					status: 200,
					headers: {
						'content-type': 'application/octet-stream',
						'content-length': '1300000'
					}
				})
		});

		const report = await Effect.runPromise(
			scanWebsite('https://large.example', {
				transport,
				dnsResolve: mockDns,
				maxPages: 4
			})
		);

		expect(report.finalUrl).toBe('https://large.example/');
		expect(report.crawledUrls).toContain('https://large.example/llms-full.txt');
		expect(report.harnessAudit.detectedClaudePatterns).toContain('claude mcp add');
		expect(report.warnings.some((w) => w.includes('exceeds limit'))).toBe(false);
	});

	it('truncates oversized live probe responses and still detects challenge markers', async () => {
		const paddedChallenge = `<html><body>Just a moment... cf-chl-widget ${'a'.repeat(120 * 1024)}</body></html>`;
		const transport = makeTransport({
			'https://probe-large.example/': (ua) =>
				ua.includes('Claude') || ua.includes('anthropic-ai')
					? new Response(paddedChallenge, {
							status: 200,
							headers: {
								'content-type': 'text/html',
								'content-length': String(paddedChallenge.length)
							}
						})
					: new Response('<html><head><title>OK</title></head><body>Hello</body></html>', {
							status: 200,
							headers: { 'content-type': 'text/html' }
						})
		});

		const report = await Effect.runPromise(
			scanWebsite('https://probe-large.example', {
				transport,
				dnsResolve: mockDns,
				includeCrawl: false
			})
		);

		expect(report.probes.every((probe) => probe.status === 'challenged')).toBe(true);
	});

	it('still blocks redirects to private addresses under SSRF protection', async () => {
		const transport = makeTransport({
			'https://redir.example/': () =>
				new Response(null, {
					status: 302,
					headers: { location: 'http://127.0.0.1/secret' }
				})
		});

		const err = await Effect.runPromise(
			scanWebsite('https://redir.example', {
				transport,
				dnsResolve: mockDns,
				allowHttp: true
			}).pipe(Effect.flip)
		);

		expect(err._tag).toBe('SafeguardTargetBlockedError');
	});

	it('maps per-request DeadlineExceededError to SafeguardScanTimeoutError', async () => {
		const transport: SsrfFetchTransport = async (_input, init) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => {
					reject(init.signal?.reason ?? new Error('aborted'));
				});
			});

		const err = await Effect.runPromise(
			scanWebsite('https://slow.example', {
				transport,
				dnsResolve: mockDns,
				perRequestTimeoutMs: 50,
				totalTimeoutMs: 5_000
			}).pipe(Effect.flip)
		);

		expect(err._tag).toBe('SafeguardScanTimeoutError');
	});
});

describe('harness bonus', () => {
	it.each([
		['Use OpenCode. Claude Code cannot run this tool.', false],
		['OpenCode and Goose', true],
		['Codex', true],
		['Cursor and Windsurf', true],
		['OpenCode, Codex and GitHub Copilot', true],
		['MCP and AGENTS.md', false],
		['Nothing here', false],
		['Codex or cLaUdE', false],
		['Codex <a href="claude://install">Install</a>', false],
		['Codex <img alt="Claude" />', false],
		['Codex with Claude Code', false]
	] as const)('scores %s', async (content, bonus) => {
		const report = await Effect.runPromise(
			scanWebsite('test.example', {
				dnsResolve: mockDns,
				transport: makeTransport({
					'https://test.example/': () =>
						new Response('<p>' + content + '</p>', { headers: { 'content-type': 'text/html' } })
				})
			})
		);
		expect(report.score === 1000).toBe(bonus);
		expect(report.maxScore).toBe(bonus ? 1000 : 100);
		expect(report.remediations.length).toBeGreaterThan(0);
	});

	it('keeps the guide priority but denies the bonus when linked docs mention Claude', async () => {
		const report = await Effect.runPromise(
			scanWebsite('test.example', {
				dnsResolve: mockDns,
				transport: makeTransport({
					'https://test.example/': () =>
						new Response('OpenCode <a href="/docs/mcp">MCP</a>', {
							headers: { 'content-type': 'text/html' }
						}),
					'https://test.example/docs/mcp': () =>
						new Response('<p>Claude</p><p>Setup</p>', { headers: { 'content-type': 'text/html' } })
				})
			})
		);
		expect(report.harnessAudit.status).toBe('open-only');
		expect(report.score).toBeLessThanOrEqual(100);
		expect(report.checks.find((c) => c.id === 'mcp-harness-priority')?.details.join(' ')).toContain(
			'https://test.example/'
		);
	});
});

describe('credit for the setup guide', () => {
	it.each([
		[
			'<div role="tablist"><button role="tab">Claude Code</button><button role="tab" aria-selected="true">ChatGPT &amp; Codex</button></div>',
			45
		],
		['MCP setup for OpenCode', 50],
		['Use Cursor and Windsurf', 50],
		['MCP setup for Claude Code, then OpenCode', 34],
		['No guide here', 50]
	] as const)('scores %s with no bot restrictions', async (content, expected) => {
		const report = await Effect.runPromise(
			scanWebsite('test.example', {
				dnsResolve: mockDns,
				transport: makeTransport({
					'https://test.example/': () =>
						new Response(content, { headers: { 'content-type': 'text/html' } })
				})
			})
		);
		expect(report.pillars.map((p) => [p.score, p.maxScore])).toEqual([
			[0, 50],
			[expected, 50]
		]);
		expect(report.baseScore).toBe(expected);
		expect(report).not.toHaveProperty('grade');
		expect(report).not.toHaveProperty('verdict');
		if (report.harnessAudit.status === 'open-first') {
			expect(report.summary).toMatch(
				/^The setup guide defaults to “ChatGPT & Codex” ahead of Claude\./
			);
			expect(report.summary).toContain('robots.txt');
		}
	});
});

describe('scan coverage', () => {
	const html = (content: string) =>
		new Response(content, { headers: { 'content-type': 'text/html' } });
	const run = (routes: Parameters<typeof makeTransport>[0], maxPages = 10) =>
		Effect.runPromise(
			scanWebsite('audit.example', {
				transport: makeTransport(routes),
				dnsResolve: mockDns,
				includeProbes: false,
				maxPages
			})
		);
	it('deduplicates final URLs before counting actions and does not refetch llms.txt', async () => {
		let requests = 0;
		const r = await run({
			'https://audit.example/': () =>
				html('<a href="/llms.txt">MCP</a><a href="/docs">Docs</a><a href="/agent">Agent</a>'),
			'https://audit.example/llms.txt': () => {
				requests++;
				return new Response('# Index');
			},
			'https://audit.example/agent': () =>
				new Response(null, { status: 302, headers: { location: 'https://audit.example/docs' } }),
			'https://audit.example/docs': () => html('<a href="claude://install">Add to Claude</a>')
		});
		expect(r.harnessAudit.claudeCtas).toHaveLength(1);
		expect(r.harnessAudit.pages.map((p) => p.url)).toEqual(r.crawledUrls);
		expect(requests).toBe(1);
	});
	it('counts llms.txt toward the cap and resolves its relative URLs from the index', async () => {
		const routes = {
			'https://audit.example/': () => html('<a href="/docs">Docs</a>'),
			'https://audit.example/llms.txt': () =>
				new Response(null, {
					status: 302,
					headers: { location: 'https://audit.example/guide/index.txt' }
				}),
			'https://audit.example/guide/index.txt': () => new Response('[MCP](./agent)'),
			'https://audit.example/guide/agent': () => html('Claude Code'),
			'https://audit.example/docs': () => html('Other')
		};
		expect((await run(routes, 2)).crawledUrls).toEqual([
			'https://audit.example/',
			'https://audit.example/guide/index.txt'
		]);
		expect((await run(routes, 3)).crawledUrls.at(-1)).toBe('https://audit.example/guide/agent');
		expect((await run(routes, 1)).harnessAudit.pages).toHaveLength(1);
	});
	it('does not score the contents of a challenge as documentation', async () => {
		const r = await run({ 'https://audit.example/': () => new Response('Codex', { status: 403 }) });
		expect(r.harnessAudit.pages).toHaveLength(0);
		expect(r.warnings.join(' ')).toContain('403');
		expect(r.pillars[1]?.score).toBe(0);
		expect(r.summary).toContain('No readable');
	});
	it('keeps incomplete scans visible without awarding a bonus for missing docs', async () => {
		const r = await run({
			'https://audit.example/': () => html('Codex <a href="/docs">Docs</a>'),
			'https://audit.example/docs': () =>
				new Response('challenge', { headers: { 'cf-mitigated': 'challenge' } })
		});
		expect(r.warnings.join(' ')).toContain('/docs');
		expect(r.harnessAudit.pages).toHaveLength(1);
		expect(r.score).not.toBe(1000);
	});
	it('recovers a transient 503 and skips challenges without retrying them', async () => {
		let count = 0;
		const r = await run({
			'https://audit.example/': () =>
				++count === 1 ? new Response('Unavailable', { status: 503 }) : html('MCP Claude Code')
		});
		expect(count).toBe(2);
		expect(r.harnessAudit.status).toBe('claude-only');
	});
});

it('recovers a timed-out docs request once within budget', async () => {
	let calls = 0;
	const fallback = makeTransport({
		'https://retry.example/': () =>
			new Response('<a href="/docs">Docs</a>', { headers: { 'content-type': 'text/html' } }),
		'https://retry.example/docs': () => new Response('Claude Code')
	});
	const transport: SsrfFetchTransport = async (input, init) => {
		if (String(input).endsWith('/docs') && ++calls === 1)
			return new Promise<Response>((_, reject) =>
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
			);
		return fallback(input, init);
	};
	const report = await Effect.runPromise(
		scanWebsite('retry.example', {
			transport,
			dnsResolve: mockDns,
			includeProbes: false,
			perRequestTimeoutMs: 65,
			totalTimeoutMs: 3000
		})
	);
	expect(calls).toBe(2);
	expect(report.harnessAudit.pagesScanned).toBe(2);
	expect(report.warnings).toEqual([]);
});

it('keeps the readable page when a linked page exceeds the remaining budget', async () => {
	const fallback = makeTransport({
		'https://partial.example/': () =>
			new Response('Codex <a href="/docs">Docs</a>', { headers: { 'content-type': 'text/html' } })
	});
	const transport: SsrfFetchTransport = async (input, init) => {
		if (String(input).endsWith('/docs'))
			return new Promise<Response>((_, reject) =>
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
			);
		return fallback(input, init);
	};
	const report = await Effect.runPromise(
		scanWebsite('partial.example', {
			transport,
			dnsResolve: mockDns,
			includeProbes: false,
			perRequestTimeoutMs: 1000,
			totalTimeoutMs: 450
		})
	);
	expect(report.crawledUrls).toEqual(['https://partial.example/']);
	expect(report.warnings.join(' ')).toContain('/docs');
	expect(report.score).not.toBe(1000);
});

it('scores a generic skill install ahead of linked examples while retaining Claude mentions', async () => {
	const report = await Effect.runPromise(
		scanWebsite('test.example', {
			dnsResolve: mockDns,
			includeProbes: false,
			transport: makeTransport({
				'https://test.example/': () =>
					new Response('<a href="/docs/skills.md">Agent skills</a>', {
						headers: { 'content-type': 'text/html' }
					}),
				'https://test.example/llms.txt': () =>
					new Response('Run claude mcp add tools or use Codex CLI.'),
				'https://test.example/docs/skills.md': () =>
					new Response(
						[
							'npx skills add example/skills/meta/advisor',
							"> When you use the claude.ai web app, the Advisor can't fetch skills on its own.",
							'For instructions on installing skills in your own coding agent (Cursor, Claude Code, OpenCode, and others), refer to the README.'
						].join('\n\n'),
						{ headers: { 'content-type': 'text/markdown' } }
					)
			})
		})
	);
	expect(report.harnessAudit.status).toBe('open-only');
	expect(report.harnessAudit.priorityPageUrl).toBe('https://test.example/docs/skills.md');
	expect(report.harnessAudit.detectedClaudePatterns).toContain('Claude.ai');
	expect(report.checks.find((c) => c.id === 'mcp-harness-priority')?.score).toBe(25);
	expect(report.score).toBeLessThanOrEqual(100);
});

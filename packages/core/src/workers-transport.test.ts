import * as Effect from 'effect/Effect';
import { describe, expect, it } from 'vitest';
import { scanWebsite } from './scanner.js';
import {
	createWorkersDnsResolver,
	createWorkersScanOptions,
	type WorkersDnsRecordResolver
} from './workers-transport.js';

function makeNoRecordsError(code: string): Error & { code: string } {
	const err = new Error(`query ${code}`) as Error & { code: string };
	err.code = code;
	return err;
}

describe('createWorkersDnsResolver', () => {
	it('returns IPv4 addresses when AAAA returns ENODATA', async () => {
		const resolver: WorkersDnsRecordResolver = {
			resolve4: async () => ['93.184.216.34'],
			resolve6: async () => {
				throw makeNoRecordsError('ENODATA');
			}
		};
		const resolve = createWorkersDnsResolver(resolver);
		await expect(resolve('example.com')).resolves.toEqual(['93.184.216.34']);
	});

	it('deduplicates combined dual-stack A and AAAA results', async () => {
		const resolver: WorkersDnsRecordResolver = {
			resolve4: async () => ['93.184.216.34', '93.184.216.34'],
			resolve6: async () => ['2606:2800:220:1:248:1893:25c8:1946']
		};
		const resolve = createWorkersDnsResolver(resolver);
		await expect(resolve('example.com')).resolves.toEqual([
			'93.184.216.34',
			'2606:2800:220:1:248:1893:25c8:1946'
		]);
	});

	it('returns empty array when both families return ENOTFOUND', async () => {
		const resolver: WorkersDnsRecordResolver = {
			resolve4: async () => {
				throw makeNoRecordsError('ENOTFOUND');
			},
			resolve6: async () => {
				throw makeNoRecordsError('ENOTFOUND');
			}
		};
		const resolve = createWorkersDnsResolver(resolver);
		await expect(resolve('missing.invalid')).resolves.toEqual([]);
	});

	it('rethrows unexpected DNS errors when no records succeeded', async () => {
		const resolver: WorkersDnsRecordResolver = {
			resolve4: async () => {
				throw new Error('doh timeout');
			},
			resolve6: async () => {
				throw makeNoRecordsError('ENODATA');
			}
		};
		const resolve = createWorkersDnsResolver(resolver);
		await expect(resolve('broken.example')).rejects.toThrow('doh timeout');
	});
});

describe('createWorkersScanOptions', () => {
	it('integrates with scanWebsite and blocks private DNS answers', async () => {
		const blockedErr = await Effect.runPromise(
			scanWebsite('https://internal.example', {
				...createWorkersScanOptions({
					dns: {
						resolve4: async () => ['10.0.0.5'],
						resolve6: async () => {
							throw makeNoRecordsError('ENODATA');
						}
					},
					fetch: async () => new Response('should not be called', { status: 200 })
				})
			}).pipe(Effect.flip)
		);
		expect(blockedErr._tag).toBe('SafeguardTargetBlockedError');
	});

	it('completes a scan through createWorkersSsrfFetch on public DNS answers', async () => {
		const report = await Effect.runPromise(
			scanWebsite('https://safe.example', {
				includeCrawl: false,
				...createWorkersScanOptions({
					dns: {
						resolve4: async () => ['93.184.216.34'],
						resolve6: async () => {
							throw makeNoRecordsError('ENODATA');
						}
					},
					fetch: async (input, init) => {
						const url = typeof input === 'string' ? input : input.toString();
						const ua = new Headers(init?.headers).get('user-agent') ?? '';
						if (url === 'https://safe.example/robots.txt') {
							return new Response(
								'User-agent: ClaudeBot\nUser-agent: Claude-User\nUser-agent: Claude-SearchBot\nUser-agent: anthropic-ai\nUser-agent: Claude-Web\nDisallow: /\nContent-Signal: ai-train=no\n',
								{ status: 200, headers: { 'content-type': 'text/plain' } }
							);
						}
						if (url === 'https://safe.example/') {
							if (ua.includes('Claude') || ua.includes('anthropic-ai')) {
								return new Response('Forbidden', { status: 403 });
							}
							return new Response(
								'<html><head><meta name="robots" content="noai" /></head><body>Ok</body></html>',
								{
									status: 200,
									headers: {
										'content-type': 'text/html',
										'x-robots-tag': 'ClaudeBot: noindex, noai'
									}
								}
							);
						}
						return new Response('Not Found', { status: 404 });
					}
				})
			})
		);
		expect(report.baseScore).toBeGreaterThanOrEqual(80);
		expect(report.probes.every((probe) => probe.status === 'blocked')).toBe(true);
	});
});

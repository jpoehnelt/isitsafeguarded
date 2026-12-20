import { readCappedBytes } from '@benchcutlogic/edge-kit/body';
import {
	createPinnedNodeFetch,
	ssrfFetch,
	type CappedResponse,
	type SsrfFetchTransport
} from '@benchcutlogic/edge-kit/ssrf';
import * as Clock from 'effect/Clock';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import {
	ANTHROPIC_BOTS,
	DEFAULT_MAX_PAGES,
	DEFAULT_PER_REQUEST_TIMEOUT_MS,
	DEFAULT_SCANNER_UA,
	DEFAULT_TOTAL_TIMEOUT_MS,
	MAX_ALLOWED_PAGES,
	MAX_RESPONSE_BYTES,
	PROBE_MAX_RESPONSE_BYTES,
	SCAN_CONCURRENCY
} from './constants.js';
import {
	SafeguardInvalidUrlError,
	SafeguardRequestError,
	SafeguardScanTimeoutError,
	SafeguardTargetBlockedError,
	type SafeguardScanError
} from './errors.js';
import { aggregateHarnessAudit, auditPageHarnesses } from './harness-audit.js';
import { analyzeHeadersMeta } from './headers-meta.js';
import { discoverCandidateUrls } from './link-discovery.js';
import { analyzeRobotsTxt, isHtmlSoft404 } from './robots.js';
import { computeScoreAndRemediations } from './scoring.js';
import type { BotProbeResult, PageHarnessAudit, ScanOptions, ScanReport } from './types.js';

const DEFAULT_NODE_TRANSPORT = createPinnedNodeFetch();
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const BLOCKED_PROBE_STATUSES = new Set([401, 403, 406, 410, 429, 451]);
const CHALLENGE_MARKER_REGEX =
	/\b(?:cf-chl-|challenge-platform|just a moment\.\.\.|attention required!\s*\|\s*cloudflare|ddos protection by)\b/i;

function createTruncatingTransport(
	baseTransport: SsrfFetchTransport,
	maxBytes: number
): SsrfFetchTransport {
	return async (input, init) => {
		const response = await baseTransport(input, init);
		if (REDIRECT_STATUSES.has(response.status) && response.headers.get('location') !== null) {
			return response;
		}
		if (
			response.status < 200 ||
			response.status > 599 ||
			NULL_BODY_STATUSES.has(response.status) ||
			response.body === null
		) {
			return response;
		}
		const bytes = await Effect.runPromise(
			readCappedBytes(response, { maxBytes, policy: 'truncate' }),
			init?.signal ? { signal: init.signal } : undefined
		);
		const headers = new Headers(response.headers);
		headers.delete('content-length');
		headers.delete('content-encoding');
		return new Response(bytes.slice(), {
			status: response.status,
			statusText: response.statusText,
			headers
		});
	};
}

export function normalizeTargetUrl(raw: string): Effect.Effect<URL, SafeguardInvalidUrlError> {
	return Effect.try({
		try: () => {
			const trimmed = raw.trim();
			if (trimmed.length === 0) {
				throw new Error('URL is empty');
			}
			const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
			const parsed = new URL(withScheme);
			if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
				throw new Error(`Unsupported scheme "${parsed.protocol}"`);
			}
			return parsed;
		},
		catch: (cause) =>
			new SafeguardInvalidUrlError({
				url: raw,
				reason: cause instanceof Error ? cause.message : String(cause)
			})
	});
}

function mapSsrfError(url: string, error: unknown): SafeguardScanError {
	if (typeof error === 'object' && error !== null && '_tag' in error) {
		const tagged = error as {
			readonly _tag: string;
			readonly reason?: string;
			readonly address?: string;
			readonly timeoutMs?: number;
		};
		if (tagged._tag === 'InvalidUrlError') {
			return new SafeguardInvalidUrlError({ url, reason: tagged.reason ?? 'Invalid URL' });
		}
		if (tagged._tag === 'SsrfBlockedError') {
			return new SafeguardTargetBlockedError({
				url,
				reason: tagged.reason ?? 'Blocked by SSRF policy',
				...(tagged.address !== undefined ? { address: tagged.address } : {})
			});
		}
		if (tagged._tag === 'DeadlineExceededError' || tagged._tag === 'SsrfDeadlineExceeded') {
			return new SafeguardScanTimeoutError({
				url,
				timeoutMs: tagged.timeoutMs ?? DEFAULT_PER_REQUEST_TIMEOUT_MS
			});
		}
	}
	return new SafeguardRequestError({ url, cause: error });
}

function fetchSafe(
	url: string,
	userAgent: string,
	options: {
		readonly perRequestTimeoutMs: number;
		readonly allowHttp: boolean;
		readonly transport: ScanOptions['transport'];
		readonly dnsResolve: ScanOptions['dnsResolve'];
	},
	maxResponseBytes?: number
): Effect.Effect<CappedResponse, SafeguardScanError> {
	const maxBytes = maxResponseBytes ?? MAX_RESPONSE_BYTES;
	return ssrfFetch(url, {
		totalTimeoutMs: options.perRequestTimeoutMs,
		maxResponseBytes: maxBytes,
		allowHttp: options.allowHttp,
		headers: {
			'user-agent': userAgent,
			accept:
				'text/html,application/xhtml+xml,text/plain,text/markdown,application/json;q=0.9,*/*;q=0.5'
		},
		fetch: createTruncatingTransport(options.transport ?? DEFAULT_NODE_TRANSPORT, maxBytes),
		...(options.dnsResolve !== undefined ? { dnsResolve: options.dnsResolve } : {})
	}).pipe(Effect.mapError((error) => mapSsrfError(url, error)));
}

function fetchOptional(
	url: string,
	userAgent: string,
	fetchConfig: {
		readonly perRequestTimeoutMs: number;
		readonly allowHttp: boolean;
		readonly transport: ScanOptions['transport'];
		readonly dnsResolve: ScanOptions['dnsResolve'];
	},
	warnings: Array<string>,
	label: string
): Effect.Effect<CappedResponse | null> {
	return fetchSafe(url, userAgent, fetchConfig).pipe(
		Effect.catch((error) => {
			// Expected degradation: secondary endpoints (robots.txt, ai.txt, tdmrep.json, llms.txt, crawled links) are best-effort.
			warnings.push(`${label} could not be fetched: ${error.message}`);
			return Effect.succeed(null);
		})
	);
}

function isChallengeResponse(response: CappedResponse, body: string): boolean {
	if (response.headers.get('cf-mitigated')?.toLowerCase() === 'challenge') {
		return true;
	}
	if (response.headers.get('x-datadome')?.length) {
		return true;
	}
	return CHALLENGE_MARKER_REGEX.test(body.slice(0, 8_000));
}

function classifyProbeResponse(
	token: string,
	userAgent: string,
	response: CappedResponse
): BotProbeResult {
	const body = response.text();
	if (isChallengeResponse(response, body)) {
		return {
			token,
			userAgent,
			status: 'challenged',
			httpStatus: response.status,
			reason: `Bot challenge returned (HTTP ${response.status}).`
		};
	}
	if (BLOCKED_PROBE_STATUSES.has(response.status)) {
		return {
			token,
			userAgent,
			status: 'blocked',
			httpStatus: response.status,
			reason: `Access denied with HTTP ${response.status}.`
		};
	}
	if (response.status >= 200 && response.status < 300) {
		return {
			token,
			userAgent,
			status: 'allowed',
			httpStatus: response.status,
			reason: `Allowed with HTTP ${response.status}.`
		};
	}
	return {
		token,
		userAgent,
		status: 'inconclusive',
		httpStatus: response.status,
		reason: `Unexpected status HTTP ${response.status}.`
	};
}

function detectPageContentType(
	contentType: string | null,
	url: string
): 'html' | 'markdown' | 'text' | null {
	const lower = (contentType ?? '').toLowerCase();
	if (lower.includes('text/html') || lower.includes('application/xhtml+xml')) {
		return 'html';
	}
	if (lower.includes('text/markdown') || url.toLowerCase().endsWith('.md')) {
		return 'markdown';
	}
	if (lower.includes('text/plain') || /\/llms(?:-[a-z0-9-]+)?\.txt$/i.test(url)) {
		return 'text';
	}
	if (lower === '') {
		return 'html';
	}
	return null;
}

export const scanWebsite = Effect.fn('isitsafeguarded.scanWebsite')(function* (
	rawUrl: string,
	options: ScanOptions = {}
) {
	const startMs = yield* Clock.currentTimeMillis;
	const targetUrl = yield* normalizeTargetUrl(rawUrl);

	const includeProbes = options.includeProbes ?? true;
	const includeCrawl = options.includeCrawl ?? true;
	const maxPages = Math.min(Math.max(1, options.maxPages ?? DEFAULT_MAX_PAGES), MAX_ALLOWED_PAGES);
	const allowDocsSubdomain = options.allowDocsSubdomain ?? true;
	const perRequestTimeoutMs = options.perRequestTimeoutMs ?? DEFAULT_PER_REQUEST_TIMEOUT_MS;
	const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
	const allowHttp = options.allowHttp ?? targetUrl.protocol === 'http:';

	const fetchConfig = {
		perRequestTimeoutMs,
		allowHttp,
		transport: options.transport,
		dnsResolve: options.dnsResolve
	};

	const warnings: Array<string> = [];

	const runScan = Effect.gen(function* () {
		const homepage = yield* fetchSafe(targetUrl.toString(), DEFAULT_SCANNER_UA, fetchConfig);
		const finalUrl = new URL(homepage.url);
		const origin = finalUrl.origin;
		const homepageBody = homepage.text();
		const homepageContentType = homepage.headers.get('content-type');
		const baselineHealthy =
			homepage.status >= 200 &&
			homepage.status < 400 &&
			!isChallengeResponse(homepage, homepageBody);

		const [robotsRes, tdmRes, aiTxtRes, llmsRes] = yield* Effect.all(
			[
				fetchOptional(
					`${origin}/robots.txt`,
					DEFAULT_SCANNER_UA,
					fetchConfig,
					warnings,
					'/robots.txt'
				),
				fetchOptional(
					`${origin}/.well-known/tdmrep.json`,
					DEFAULT_SCANNER_UA,
					fetchConfig,
					warnings,
					'/.well-known/tdmrep.json'
				),
				fetchOptional(`${origin}/ai.txt`, DEFAULT_SCANNER_UA, fetchConfig, warnings, '/ai.txt'),
				fetchOptional(`${origin}/llms.txt`, DEFAULT_SCANNER_UA, fetchConfig, warnings, '/llms.txt')
			],
			{ concurrency: SCAN_CONCURRENCY }
		);

		const robots = analyzeRobotsTxt({
			found: robotsRes !== null,
			status: robotsRes?.status ?? null,
			contentType: robotsRes?.headers.get('content-type') ?? null,
			body: robotsRes?.text() ?? ''
		});

		const llmsBody =
			llmsRes !== null &&
			llmsRes.status >= 200 &&
			llmsRes.status < 300 &&
			!isHtmlSoft404(llmsRes.headers.get('content-type'), llmsRes.text())
				? llmsRes.text()
				: null;

		const headersMeta = analyzeHeadersMeta({
			headers: homepage.headers,
			html: homepageBody,
			tdmRepFound: tdmRes !== null && tdmRes.status >= 200 && tdmRes.status < 300,
			tdmRepContentType: tdmRes?.headers.get('content-type') ?? null,
			tdmRepBody: tdmRes?.text() ?? null,
			aiTxtFound: aiTxtRes !== null && aiTxtRes.status >= 200 && aiTxtRes.status < 300,
			aiTxtContentType: aiTxtRes?.headers.get('content-type') ?? null,
			aiTxtBody: aiTxtRes?.text() ?? null,
			llmsTxtFound: llmsBody !== null
		});

		const probeBots = ANTHROPIC_BOTS.filter(
			(bot): bot is typeof bot & { readonly probeUserAgent: string } =>
				bot.probeUserAgent !== undefined
		);

		let probes: ReadonlyArray<BotProbeResult> = [];
		if (includeProbes) {
			if (!baselineHealthy) {
				probes = probeBots.map((bot) => ({
					token: bot.token,
					userAgent: bot.probeUserAgent,
					status: 'inconclusive' as const,
					httpStatus: homepage.status,
					reason: `Baseline request returned HTTP ${homepage.status} or a challenge; probe skipped.`
				}));
			} else {
				probes = yield* Effect.forEach(
					probeBots,
					(bot) =>
						fetchSafe(
							finalUrl.toString(),
							bot.probeUserAgent,
							fetchConfig,
							PROBE_MAX_RESPONSE_BYTES
						).pipe(
							Effect.map((response) =>
								classifyProbeResponse(bot.token, bot.probeUserAgent, response)
							),
							Effect.catch((error) =>
								// Individual probe errors are recorded on the probe entry instead of aborting the scan.
								Effect.succeed<BotProbeResult>({
									token: bot.token,
									userAgent: bot.probeUserAgent,
									status: 'error',
									httpStatus: null,
									reason: error.message
								})
							)
						),
					{ concurrency: SCAN_CONCURRENCY }
				);
			}
		}

		const auditedPages: Array<PageHarnessAudit> = [];
		const crawledUrls: Array<string> = [finalUrl.toString()];

		const homeType = detectPageContentType(homepageContentType, finalUrl.toString());
		if (homeType !== null) {
			auditedPages.push(
				auditPageHarnesses({
					url: finalUrl.toString(),
					content: homepageBody,
					contentType: homeType,
					source: 'homepage'
				})
			);
		}

		if (llmsBody !== null) {
			const llmsUrl = `${origin}/llms.txt`;
			crawledUrls.push(llmsUrl);
			auditedPages.push(
				auditPageHarnesses({
					url: llmsUrl,
					content: llmsBody,
					contentType: 'markdown',
					source: 'llms-txt'
				})
			);
		}

		if (includeCrawl && maxPages > 1) {
			const candidates = discoverCandidateUrls({
				baseUrl: finalUrl,
				html: homeType === 'html' ? homepageBody : '',
				llmsTxt: llmsBody,
				maxPages,
				allowDocsSubdomain
			});

			const crawledPages = yield* Effect.forEach(
				candidates,
				(candidateUrl) =>
					fetchOptional(candidateUrl, DEFAULT_SCANNER_UA, fetchConfig, warnings, candidateUrl).pipe(
						Effect.map((response) => {
							if (response === null || response.status < 200 || response.status >= 300) {
								return null;
							}
							const detectedType = detectPageContentType(
								response.headers.get('content-type'),
								response.url
							);
							if (detectedType === null) return null;
							return {
								url: response.url,
								audit: auditPageHarnesses({
									url: response.url,
									content: response.text(),
									contentType: detectedType,
									source: 'docs'
								})
							};
						})
					),
				{ concurrency: SCAN_CONCURRENCY }
			);

			for (const entry of crawledPages) {
				if (entry === null) continue;
				crawledUrls.push(entry.url);
				auditedPages.push(entry.audit);
			}
		}

		const harnessAudit = aggregateHarnessAudit(auditedPages);
		const scoring = computeScoreAndRemediations({
			robots,
			probes,
			headersMeta,
			harnessAudit,
			probesRequested: includeProbes
		});

		const endMs = yield* Clock.currentTimeMillis;

		const report: ScanReport = {
			inputUrl: rawUrl,
			finalUrl: finalUrl.toString(),
			origin,
			scannedAt: new Date(endMs).toISOString(),
			durationMs: Math.max(0, endMs - startMs),
			score: scoring.score,
			baseScore: scoring.baseScore,
			maxScore: scoring.maxScore,
			grade: scoring.grade,
			verdict: scoring.verdict,
			summary: scoring.summary,
			pillars: scoring.pillars,
			checks: scoring.checks,
			robots,
			probes,
			headersMeta,
			harnessAudit,
			crawledUrls: [...new Set(crawledUrls)],
			remediations: scoring.remediations,
			warnings
		};

		return report;
	});

	return yield* Effect.timeoutOrElse(runScan, {
		duration: Duration.millis(totalTimeoutMs),
		orElse: () =>
			Effect.fail(
				new SafeguardScanTimeoutError({
					url: targetUrl.toString(),
					timeoutMs: totalTimeoutMs
				})
			)
	});
});

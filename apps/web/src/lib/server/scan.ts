import {
	scanWebsite,
	type SafeguardScanError,
	type ScanOptions,
	type ScanReport
} from '@isitsafeguarded/core';
import { createWorkersScanOptions } from '@isitsafeguarded/core/workers';
import * as Data from 'effect/Data';
import * as Effect from 'effect/Effect';
import { readAppConfig } from './config.js';
import { readWorkerEnv } from './env.js';
import { lookupFixtureReport } from './fixtures.js';
import { checkScanRateLimits } from './rate-limit.js';
import {
	RESCAN_COOLDOWN_SECONDS,
	buildScanCacheKey,
	canonicalizeScanUrl,
	getCooldownRemainingSeconds,
	readCachedScan,
	validateScanUrlSync,
	writeCachedScan,
	type ScanCacheKeyOptions
} from './scan-cache.js';
import { verifyTurnstileToken, type TurnstileError } from './turnstile.js';

export class ScanRateLimitedError extends Data.TaggedError('ScanRateLimitedError')<{
	readonly scope: 'ip' | 'target';
	readonly retryAfterSeconds: number;
}> {
	override get message(): string {
		return this.scope === 'target'
			? `Too many scans for this target host. Retry in ${this.retryAfterSeconds}s.`
			: `Rate limit exceeded. Retry in ${this.retryAfterSeconds}s.`;
	}
}

export class ScanCooldownError extends Data.TaggedError('ScanCooldownError')<{
	readonly retryAfterSeconds: number;
	readonly cachedReport: ScanReport;
	readonly cachedAt: string;
}> {
	override get message(): string {
		return `Cached report is still fresh. Try rescanning in ${this.retryAfterSeconds}s.`;
	}
}

export type HardenedScanError =
	| SafeguardScanError
	| TurnstileError
	| ScanRateLimitedError
	| ScanCooldownError;

export interface PublicScanError {
	readonly code: string;
	readonly message: string;
	readonly status: 400 | 403 | 404 | 413 | 415 | 429 | 502 | 503 | 504;
	readonly retryAfterSeconds?: number;
}

export interface ScanCacheMeta {
	readonly hit: boolean;
	readonly cachedAt: string;
	readonly cooldownRemainingSeconds: number;
	readonly cooldownActive?: boolean;
}

export interface CachedScanLookupResult {
	readonly canonicalUrl: string;
	readonly report: ScanReport | null;
	readonly cache: ScanCacheMeta | null;
}

export interface HardenedScanResult {
	readonly canonicalUrl: string;
	readonly report: ScanReport;
	readonly cache: ScanCacheMeta;
}

export function projectScanError(error: HardenedScanError): PublicScanError {
	switch (error._tag) {
		case 'SafeguardInvalidUrlError':
			return { code: error._tag, message: error.message, status: 400 };
		case 'SafeguardTargetBlockedError':
			return { code: error._tag, message: error.message, status: 403 };
		case 'SafeguardScanTimeoutError':
			return { code: error._tag, message: error.message, status: 504 };
		case 'SafeguardRequestError':
			return { code: error._tag, message: error.message, status: 502 };
		case 'TurnstileMissingTokenError':
		case 'TurnstileRejectedError':
			return { code: error._tag, message: error.message, status: 403 };
		case 'TurnstileUnavailableError':
			return { code: error._tag, message: error.message, status: 503 };
		case 'ScanRateLimitedError':
			return {
				code: error._tag,
				message: error.message,
				status: 429,
				retryAfterSeconds: error.retryAfterSeconds
			};
		case 'ScanCooldownError':
			return {
				code: error._tag,
				message: error.message,
				status: 429,
				retryAfterSeconds: error.retryAfterSeconds
			};
	}
}

export function scanTarget(
	url: string,
	options: ScanOptions
): Effect.Effect<ScanReport, SafeguardScanError> {
	const config = readAppConfig();
	if (config.fixtureMode) {
		const fixture = lookupFixtureReport(url);
		if (fixture !== null) {
			return Effect.succeed(fixture);
		}
	}
	return scanWebsite(url, {
		...options,
		...(options.transport === undefined && options.dnsResolve === undefined
			? createWorkersScanOptions()
			: {})
	});
}

/**
 * Cache-read-only lookup used by GET routes so bots, link unfurlers, and
 * unauthenticated GET requests can never trigger outbound crawl fan-out.
 */
export function lookupCachedScan(
	rawUrl: string,
	options: ScanCacheKeyOptions
): Effect.Effect<CachedScanLookupResult, SafeguardScanError> {
	return Effect.gen(function* () {
		const parsedUrl = yield* validateScanUrlSync(rawUrl);
		const canonicalUrl = canonicalizeScanUrl(parsedUrl);
		const config = readAppConfig();

		if (config.fixtureMode) {
			const fixture = lookupFixtureReport(canonicalUrl) ?? lookupFixtureReport(rawUrl);
			if (fixture !== null) {
				return {
					canonicalUrl,
					report: fixture,
					cache: {
						hit: true,
						cachedAt: fixture.scannedAt,
						cooldownRemainingSeconds: 0
					}
				};
			}
		}

		const env = readWorkerEnv();
		const key = yield* Effect.promise(() => buildScanCacheKey(canonicalUrl, options));
		const cached = yield* Effect.promise(() => readCachedScan(key, env.SCAN_CACHE));

		if (cached === null) {
			return {
				canonicalUrl,
				report: null,
				cache: null
			};
		}

		return {
			canonicalUrl,
			report: cached.report,
			cache: {
				hit: true,
				cachedAt: cached.cachedAt,
				cooldownRemainingSeconds: getCooldownRemainingSeconds(cached)
			}
		};
	});
}

/**
 * Executes a hardened scan behind URL validation, KV+L1 caching, rescan
 * cooldown, optional Turnstile verification, and per-IP/per-target rate limits.
 */
export function executeHardenedScan(input: {
	readonly rawUrl: string;
	readonly options: ScanCacheKeyOptions & ScanOptions;
	readonly refresh?: boolean;
	readonly clientIp: string;
	readonly turnstileToken?: string;
	readonly requireTurnstile?: boolean;
	readonly expectedHostname?: string;
	readonly turnstileFetch?: typeof fetch;
}): Effect.Effect<HardenedScanResult, HardenedScanError> {
	return Effect.gen(function* () {
		const parsedUrl = yield* validateScanUrlSync(input.rawUrl);
		const canonicalUrl = canonicalizeScanUrl(parsedUrl);
		const refresh = input.refresh ?? false;
		const config = readAppConfig();
		const env = readWorkerEnv();

		if (config.fixtureMode) {
			const fixture = lookupFixtureReport(canonicalUrl) ?? lookupFixtureReport(input.rawUrl);
			if (fixture !== null) {
				return {
					canonicalUrl,
					report: fixture,
					cache: {
						hit: true,
						cachedAt: fixture.scannedAt,
						cooldownRemainingSeconds: 0
					}
				};
			}
		}

		const keyOptions: ScanCacheKeyOptions = {
			includeProbes: input.options.includeProbes,
			includeCrawl: input.options.includeCrawl,
			maxPages: input.options.maxPages
		};
		const inputKey = yield* Effect.promise(() => buildScanCacheKey(canonicalUrl, keyOptions));
		const cached = yield* Effect.promise(() => readCachedScan(inputKey, env.SCAN_CACHE));

		if (cached !== null) {
			const cooldownRemainingSeconds = getCooldownRemainingSeconds(cached);
			if (!refresh) {
				return {
					canonicalUrl,
					report: cached.report,
					cache: {
						hit: true,
						cachedAt: cached.cachedAt,
						cooldownRemainingSeconds
					}
				};
			}
			if (cooldownRemainingSeconds > 0) {
				return yield* new ScanCooldownError({
					retryAfterSeconds: cooldownRemainingSeconds,
					cachedReport: cached.report,
					cachedAt: cached.cachedAt
				});
			}
		}

		if (input.requireTurnstile && config.turnstileSecretKey.length > 0) {
			yield* verifyTurnstileToken({
				token: input.turnstileToken ?? '',
				secretKey: config.turnstileSecretKey,
				remoteIp: input.clientIp,
				...(input.expectedHostname !== undefined
					? { expectedHostname: input.expectedHostname }
					: {}),
				...(input.turnstileFetch !== undefined ? { fetchImpl: input.turnstileFetch } : {})
			});
		}

		const rateLimit = yield* Effect.promise(() =>
			checkScanRateLimits({
				clientIp: input.clientIp,
				targetHost: parsedUrl.hostname,
				ipLimiter: env.SCAN_RATE_LIMIT,
				targetLimiter: env.TARGET_RATE_LIMIT
			})
		);

		if (!rateLimit.allowed) {
			return yield* new ScanRateLimitedError({
				scope: rateLimit.scope,
				retryAfterSeconds: rateLimit.retryAfterSeconds
			});
		}

		const report = yield* scanTarget(canonicalUrl, input.options);
		const record = yield* Effect.promise(() => writeCachedScan(inputKey, report, env.SCAN_CACHE));

		try {
			const canonicalFinalUrl = canonicalizeScanUrl(new URL(report.finalUrl));
			if (canonicalFinalUrl !== canonicalUrl) {
				const finalKey = yield* Effect.promise(() =>
					buildScanCacheKey(canonicalFinalUrl, keyOptions)
				);
				yield* Effect.promise(() => writeCachedScan(finalKey, report, env.SCAN_CACHE));
			}
		} catch {
			// Ignore unexpected finalUrl formatting during secondary cache write.
		}

		return {
			canonicalUrl,
			report,
			cache: {
				hit: false,
				cachedAt: record.cachedAt,
				cooldownRemainingSeconds: RESCAN_COOLDOWN_SECONDS
			}
		};
	});
}

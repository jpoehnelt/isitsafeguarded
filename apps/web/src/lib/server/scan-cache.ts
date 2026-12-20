import { assertPublicHttpUrlSync } from '@benchcutlogic/edge-kit/ssrf';
import {
	SafeguardInvalidUrlError,
	SafeguardTargetBlockedError,
	normalizeTargetUrl,
	type ScanReport
} from '@isitsafeguarded/core';
import * as Effect from 'effect/Effect';
import type { KvNamespaceLike } from './env.js';

export const SCAN_CACHE_TTL_SECONDS = 900;
export const RESCAN_COOLDOWN_SECONDS = 60;
export const L1_MAX_ENTRIES = 100;

export interface ScanCacheKeyOptions {
	readonly includeProbes: boolean;
	readonly includeCrawl: boolean;
	readonly maxPages: number;
}

export interface CachedScanRecord {
	readonly version: 1;
	readonly report: ScanReport;
	readonly cachedAt: string;
	readonly cachedAtMs: number;
}

const l1Cache = new Map<string, CachedScanRecord>();

function mapSyncSsrfError(
	rawUrl: string,
	error: unknown
): SafeguardInvalidUrlError | SafeguardTargetBlockedError {
	if (typeof error === 'object' && error !== null && '_tag' in error) {
		const tagged = error as {
			readonly _tag: string;
			readonly reason?: string;
			readonly address?: string;
		};
		if (tagged._tag === 'SsrfBlockedError') {
			return new SafeguardTargetBlockedError({
				url: rawUrl,
				reason: tagged.reason ?? 'Blocked by SSRF policy',
				...(tagged.address !== undefined ? { address: tagged.address } : {})
			});
		}
		if (tagged._tag === 'InvalidUrlError') {
			return new SafeguardInvalidUrlError({
				url: rawUrl,
				reason: tagged.reason ?? 'Invalid URL'
			});
		}
	}
	return new SafeguardInvalidUrlError({
		url: rawUrl,
		reason: error instanceof Error ? error.message : String(error)
	});
}

/**
 * Synchronously validates a scan target URL without DNS resolution or outbound
 * network I/O. Safe to run on cache-only GET routes.
 */
export function validateScanUrlSync(
	rawUrl: string
): Effect.Effect<URL, SafeguardInvalidUrlError | SafeguardTargetBlockedError> {
	return normalizeTargetUrl(rawUrl).pipe(
		Effect.flatMap((parsed) =>
			Effect.try({
				try: () =>
					assertPublicHttpUrlSync(parsed, {
						allowHttp: parsed.protocol === 'http:'
					}),
				catch: (cause) => mapSyncSsrfError(rawUrl, cause)
			})
		)
	);
}

/**
 * Canonicalizes a validated HTTP(S) URL for cache keying and redirects.
 */
export function canonicalizeScanUrl(url: URL): string {
	const clone = new URL(url.toString());
	clone.hash = '';
	clone.protocol = clone.protocol.toLowerCase();
	clone.hostname = clone.hostname.toLowerCase().replace(/\.+$/, '');
	if (
		(clone.protocol === 'https:' && clone.port === '443') ||
		(clone.protocol === 'http:' && clone.port === '80')
	) {
		clone.port = '';
	}
	if (clone.pathname === '') {
		clone.pathname = '/';
	}
	return clone.toString();
}

export async function buildScanCacheKey(
	canonicalUrl: string,
	options: ScanCacheKeyOptions
): Promise<string> {
	const payload = JSON.stringify({
		v: 3,
		url: canonicalUrl,
		includeProbes: options.includeProbes,
		includeCrawl: options.includeCrawl,
		maxPages: options.maxPages
	});
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
	const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
		''
	);
	return `scan:v3:${hex}`;
}

function setL1Entry(key: string, record: CachedScanRecord): void {
	if (l1Cache.has(key)) {
		l1Cache.delete(key);
	}
	l1Cache.set(key, record);
	while (l1Cache.size > L1_MAX_ENTRIES) {
		const oldestKey = l1Cache.keys().next().value;
		if (oldestKey === undefined) break;
		l1Cache.delete(oldestKey);
	}
}

function isExpired(record: CachedScanRecord, nowMs: number): boolean {
	return nowMs - record.cachedAtMs >= SCAN_CACHE_TTL_SECONDS * 1000;
}

function parseCachedRecord(raw: string): CachedScanRecord | null {
	try {
		const parsed: unknown = JSON.parse(raw);
		if (
			typeof parsed === 'object' &&
			parsed !== null &&
			(parsed as CachedScanRecord).version === 1 &&
			typeof (parsed as CachedScanRecord).cachedAt === 'string' &&
			typeof (parsed as CachedScanRecord).cachedAtMs === 'number' &&
			Number.isFinite((parsed as CachedScanRecord).cachedAtMs) &&
			typeof (parsed as CachedScanRecord).report === 'object' &&
			(parsed as CachedScanRecord).report !== null
		) {
			return parsed as CachedScanRecord;
		}
		return null;
	} catch {
		return null;
	}
}

export function getCooldownRemainingSeconds(
	record: CachedScanRecord,
	nowMs: number = Date.now()
): number {
	const elapsedMs = Math.max(0, nowMs - record.cachedAtMs);
	const remainingMs = RESCAN_COOLDOWN_SECONDS * 1000 - elapsedMs;
	return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export async function readCachedScan(
	key: string,
	kv?: KvNamespaceLike,
	nowMs: number = Date.now()
): Promise<CachedScanRecord | null> {
	const l1 = l1Cache.get(key);
	if (l1 !== undefined) {
		if (isExpired(l1, nowMs)) {
			l1Cache.delete(key);
		} else {
			return l1;
		}
	}

	if (kv === undefined) return null;

	const raw = await kv.get(key);
	if (raw === null) return null;

	const parsed = parseCachedRecord(raw);
	if (parsed === null || isExpired(parsed, nowMs)) {
		return null;
	}

	setL1Entry(key, parsed);
	return parsed;
}

export async function writeCachedScan(
	key: string,
	report: ScanReport,
	kv?: KvNamespaceLike,
	nowMs: number = Date.now()
): Promise<CachedScanRecord> {
	const record: CachedScanRecord = {
		version: 1,
		report,
		cachedAt: new Date(nowMs).toISOString(),
		cachedAtMs: nowMs
	};
	setL1Entry(key, record);
	if (kv !== undefined) {
		await kv.put(key, JSON.stringify(record), { expirationTtl: SCAN_CACHE_TTL_SECONDS });
	}
	return record;
}

export function clearInMemoryScanCache(): void {
	l1Cache.clear();
}

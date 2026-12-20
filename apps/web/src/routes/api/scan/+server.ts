import { readCappedJson } from '@benchcutlogic/edge-kit/body';
import { DEFAULT_MAX_PAGES, MAX_ALLOWED_PAGES } from '@isitsafeguarded/core';
import { json } from '@sveltejs/kit';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { extractClientIp } from '$lib/server/rate-limit.js';
import { runServerResult } from '$lib/server/runtime.js';
import { executeHardenedScan, lookupCachedScan, projectScanError } from '$lib/server/scan.js';
import type { RequestHandler } from './$types';

const MAX_SCAN_BODY_BYTES = 16 * 1024;

const ScanRequestSchema = Schema.Struct({
	url: Schema.String,
	includeProbes: Schema.optional(Schema.Boolean),
	includeCrawl: Schema.optional(Schema.Boolean),
	maxPages: Schema.optional(Schema.Number),
	refresh: Schema.optional(Schema.Boolean)
});

function parseBoolParam(value: string | null, defaultValue: boolean): boolean {
	if (value === null) return defaultValue;
	const lower = value.toLowerCase();
	if (lower === '0' || lower === 'false' || lower === 'no') return false;
	if (lower === '1' || lower === 'true' || lower === 'yes') return true;
	return defaultValue;
}

function clampMaxPages(value: number | undefined): number {
	if (value === undefined || !Number.isFinite(value)) return DEFAULT_MAX_PAGES;
	return Math.min(Math.max(1, Math.trunc(value)), MAX_ALLOWED_PAGES);
}

function safeGetClientAddress(getClientAddress?: () => string): string | undefined {
	if (typeof getClientAddress !== 'function') return undefined;
	try {
		return getClientAddress();
	} catch {
		return undefined;
	}
}

export const GET: RequestHandler = async ({ url, request }) => {
	const rawUrl = url.searchParams.get('url')?.trim() ?? '';
	if (rawUrl.length === 0) {
		return json(
			{ code: 'missing_url', message: 'Query parameter "url" is required.' },
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}
	const rawMaxPages = url.searchParams.get('maxPages');
	const parsedMaxPages =
		rawMaxPages !== null && /^\d+$/.test(rawMaxPages) ? Number(rawMaxPages) : undefined;

	const outcome = await runServerResult(
		lookupCachedScan(rawUrl, {
			includeProbes: parseBoolParam(url.searchParams.get('probes'), true),
			includeCrawl: parseBoolParam(url.searchParams.get('crawl'), true),
			maxPages: clampMaxPages(parsedMaxPages)
		}),
		{ signal: request.signal }
	);

	if (Result.isFailure(outcome)) {
		const projected = projectScanError(outcome.failure);
		return json(
			{ code: projected.code, message: projected.message },
			{ status: projected.status, headers: { 'cache-control': 'no-store' } }
		);
	}

	const { report, cache } = outcome.success;
	if (report === null || cache === null) {
		return json(
			{
				code: 'scan_not_cached',
				message:
					'No cached scan found for this URL. Send POST /api/scan with JSON {"url":"..."} to run a live scan.'
			},
			{
				status: 404,
				headers: {
					'x-scan-cache': 'MISS',
					'cache-control': 'no-store'
				}
			}
		);
	}

	return json(report, {
		headers: {
			'x-scan-cache': 'HIT',
			'x-scan-cached-at': cache.cachedAt,
			'cache-control': 'public, max-age=60'
		}
	});
};

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const contentType = request.headers.get('content-type') ?? '';
	if (!contentType.toLowerCase().includes('application/json')) {
		return json(
			{ code: 'unsupported_media_type', message: 'Content-Type must be application/json.' },
			{ status: 415, headers: { 'cache-control': 'no-store' } }
		);
	}

	const decoded = await runServerResult(
		readCappedJson(request, ScanRequestSchema, { maxBytes: MAX_SCAN_BODY_BYTES }),
		{ signal: request.signal }
	);

	if (Result.isFailure(decoded)) {
		const err = decoded.failure;
		if (err._tag === 'BodyTooLargeError') {
			return json(
				{ code: err._tag, message: err.message },
				{ status: 413, headers: { 'cache-control': 'no-store' } }
			);
		}
		return json(
			{ code: 'invalid_request', message: 'Invalid JSON scan request.' },
			{ status: 400, headers: { 'cache-control': 'no-store' } }
		);
	}

	const body = decoded.success;
	const clientIp = extractClientIp(request, safeGetClientAddress(getClientAddress));
	const outcome = await runServerResult(
		executeHardenedScan({
			rawUrl: body.url,
			options: {
				includeProbes: body.includeProbes ?? true,
				includeCrawl: body.includeCrawl ?? true,
				maxPages: clampMaxPages(body.maxPages)
			},
			refresh: body.refresh ?? false,
			clientIp,
			requireTurnstile: false
		}),
		{ signal: request.signal }
	);

	if (Result.isFailure(outcome)) {
		const projected = projectScanError(outcome.failure);
		const headers: Record<string, string> = { 'cache-control': 'no-store' };
		if (projected.retryAfterSeconds !== undefined) {
			headers['retry-after'] = String(projected.retryAfterSeconds);
		}
		return json(
			{ code: projected.code, message: projected.message },
			{ status: projected.status, headers }
		);
	}

	return json(outcome.success.report, {
		headers: {
			'x-scan-cache': outcome.success.cache.hit ? 'HIT' : 'MISS',
			'x-scan-cached-at': outcome.success.cache.cachedAt,
			'cache-control': 'no-store'
		}
	});
};

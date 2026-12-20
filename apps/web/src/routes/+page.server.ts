import { ANTHROPIC_BOTS, DEFAULT_MAX_PAGES, MAX_ALLOWED_PAGES } from '@isitsafeguarded/core';
import { fail, redirect } from '@sveltejs/kit';
import * as Result from 'effect/Result';
import { readAppConfig } from '$lib/server/config.js';
import { readCappedFormParams } from '$lib/server/form.js';
import { extractClientIp } from '$lib/server/rate-limit.js';
import { runServerResult } from '$lib/server/runtime.js';
import {
	executeHardenedScan,
	lookupCachedScan,
	projectScanError,
	type PublicScanError
} from '$lib/server/scan.js';
import type { Actions, PageServerLoad } from './$types';

export interface ScanQuery {
	readonly url: string;
	readonly includeProbes: boolean;
	readonly includeCrawl: boolean;
	readonly maxPages: number;
}

function resolveCheckboxParam(values: ReadonlyArray<string>, defaultValue: boolean): boolean {
	if (values.length === 0) return defaultValue;
	const last = values.at(-1);
	if (last === '0' || last === 'false') return false;
	if (last === '1' || last === 'true' || last === 'on') return true;
	return defaultValue;
}

function parseMaxPages(rawMaxPages: string | null): number {
	return rawMaxPages !== null && /^\d+$/.test(rawMaxPages)
		? Math.min(Math.max(1, Number(rawMaxPages)), MAX_ALLOWED_PAGES)
		: DEFAULT_MAX_PAGES;
}

function buildReportRedirectUrl(canonicalUrl: string, query: ScanQuery): string {
	const params = new URLSearchParams();
	params.set('url', canonicalUrl);
	if (!query.includeProbes) params.set('probes', '0');
	if (!query.includeCrawl) params.set('crawl', '0');
	if (query.maxPages !== DEFAULT_MAX_PAGES) params.set('maxPages', String(query.maxPages));
	return `/?${params.toString()}`;
}

function resolveExpectedHostname(publicSiteUrl: string, requestUrl: URL): string | undefined {
	if (publicSiteUrl.length > 0) {
		try {
			return new URL(publicSiteUrl).hostname;
		} catch {
			return undefined;
		}
	}
	return requestUrl.hostname;
}

function safeGetClientAddress(getClientAddress?: () => string): string | undefined {
	if (typeof getClientAddress !== 'function') return undefined;
	try {
		return getClientAddress();
	} catch {
		return undefined;
	}
}

const AUDITED_BOTS = ANTHROPIC_BOTS.map((bot) => ({
	token: bot.token,
	role: bot.role,
	active: bot.active,
	probed: bot.probeUserAgent !== undefined
}));

export const load: PageServerLoad = async ({ url, request }) => {
	const config = readAppConfig();
	const rawUrl = url.searchParams.get('url')?.trim() ?? '';
	const includeProbes = resolveCheckboxParam(url.searchParams.getAll('probes'), true);
	const includeCrawl = resolveCheckboxParam(url.searchParams.getAll('crawl'), true);
	const maxPages = parseMaxPages(url.searchParams.get('maxPages'));

	const query: ScanQuery = {
		url: rawUrl,
		includeProbes,
		includeCrawl,
		maxPages
	};

	if (rawUrl.length === 0) {
		return {
			query,
			report: null,
			cache: null,
			pendingScan: null,
			error: null,
			turnstileSiteKey: config.turnstileSiteKey,
			auditedBots: AUDITED_BOTS
		};
	}

	const outcome = await runServerResult(
		lookupCachedScan(rawUrl, {
			includeProbes,
			includeCrawl,
			maxPages
		}),
		{ signal: request.signal }
	);

	if (Result.isFailure(outcome)) {
		return {
			query,
			report: null,
			cache: null,
			pendingScan: null,
			error: projectScanError(outcome.failure),
			turnstileSiteKey: config.turnstileSiteKey,
			auditedBots: AUDITED_BOTS
		};
	}

	const { canonicalUrl, report, cache } = outcome.success;
	if (report === null || cache === null) {
		return {
			query: { ...query, url: canonicalUrl },
			report: null,
			cache: null,
			pendingScan: { canonicalUrl },
			error: null,
			turnstileSiteKey: config.turnstileSiteKey,
			auditedBots: AUDITED_BOTS
		};
	}

	return {
		query: { ...query, url: canonicalUrl },
		report,
		cache,
		pendingScan: null,
		error: null,
		turnstileSiteKey: config.turnstileSiteKey,
		auditedBots: AUDITED_BOTS
	};
};

export const actions: Actions = {
	scan: async ({ request, url, getClientAddress }) => {
		const config = readAppConfig();
		const fallbackQuery: ScanQuery = {
			url: url.searchParams.get('url')?.trim() ?? '',
			includeProbes: true,
			includeCrawl: true,
			maxPages: DEFAULT_MAX_PAGES
		};

		const formOutcome = await runServerResult(readCappedFormParams(request), {
			signal: request.signal
		});
		if (Result.isFailure(formOutcome)) {
			const err = formOutcome.failure;
			const projected: PublicScanError =
				err._tag === 'BodyTooLargeError'
					? { code: err._tag, message: err.message, status: 413 }
					: err._tag === 'UnsupportedFormMediaTypeError'
						? { code: err._tag, message: err.message, status: 415 }
						: { code: 'invalid_form', message: 'Invalid scan form submission.', status: 400 };
			return fail(projected.status, { error: projected, query: fallbackQuery });
		}

		const params = formOutcome.success;
		const rawUrl = params.get('url')?.trim() ?? '';
		const query: ScanQuery = {
			url: rawUrl,
			includeProbes: resolveCheckboxParam(params.getAll('probes'), true),
			includeCrawl: resolveCheckboxParam(params.getAll('crawl'), true),
			maxPages: parseMaxPages(params.get('maxPages'))
		};

		if (rawUrl.length === 0) {
			const error: PublicScanError = {
				code: 'missing_url',
				message: 'Enter a website URL to scan.',
				status: 400
			};
			return fail(400, { error, query });
		}

		const refresh = params.get('refresh') === '1';
		const turnstileToken = params.get('cf-turnstile-response') ?? '';
		const clientIp = extractClientIp(request, safeGetClientAddress(getClientAddress));
		const expectedHostname = resolveExpectedHostname(config.publicSiteUrl, url);

		const outcome = await runServerResult(
			executeHardenedScan({
				rawUrl,
				options: {
					includeProbes: query.includeProbes,
					includeCrawl: query.includeCrawl,
					maxPages: query.maxPages
				},
				refresh,
				clientIp,
				turnstileToken,
				requireTurnstile: true,
				...(expectedHostname !== undefined ? { expectedHostname } : {})
			}),
			{ signal: request.signal }
		);

		if (Result.isFailure(outcome)) {
			const failure = outcome.failure;
			if (failure._tag === 'ScanCooldownError') {
				const error: PublicScanError = {
					code: 'rescan_cooldown',
					status: 429,
					message: `Cached report is still fresh. Try rescanning in ${failure.retryAfterSeconds}s.`,
					retryAfterSeconds: failure.retryAfterSeconds
				};
				return fail(429, { error, query });
			}
			const projected = projectScanError(failure);
			return fail(projected.status, { error: projected, query });
		}

		throw redirect(303, buildReportRedirectUrl(outcome.success.canonicalUrl, query));
	}
};

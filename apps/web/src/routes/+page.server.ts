import { DEFAULT_MAX_PAGES, MAX_ALLOWED_PAGES } from '@isitsafeguarded/core';
import * as Result from 'effect/Result';
import { runServerResult } from '$lib/server/runtime.js';
import { projectScanError, scanTarget } from '$lib/server/scan.js';
import type { PageServerLoad } from './$types';

function resolveCheckboxParam(values: ReadonlyArray<string>, defaultValue: boolean): boolean {
	if (values.length === 0) return defaultValue;
	const last = values.at(-1);
	if (last === '0' || last === 'false') return false;
	if (last === '1' || last === 'true' || last === 'on') return true;
	return defaultValue;
}

export const load: PageServerLoad = async ({ url, request }) => {
	const rawUrl = url.searchParams.get('url')?.trim() ?? '';
	const includeProbes = resolveCheckboxParam(url.searchParams.getAll('probes'), true);
	const includeCrawl = resolveCheckboxParam(url.searchParams.getAll('crawl'), true);
	const rawMaxPages = url.searchParams.get('maxPages');
	const parsedMaxPages =
		rawMaxPages !== null && /^\d+$/.test(rawMaxPages)
			? Math.min(Math.max(1, Number(rawMaxPages)), MAX_ALLOWED_PAGES)
			: DEFAULT_MAX_PAGES;

	const query = {
		url: rawUrl,
		includeProbes,
		includeCrawl,
		maxPages: parsedMaxPages
	};

	if (rawUrl.length === 0) {
		return {
			query,
			report: null,
			error: null
		};
	}

	const outcome = await runServerResult(
		scanTarget(rawUrl, {
			includeProbes,
			includeCrawl,
			maxPages: parsedMaxPages
		}),
		{ signal: request.signal }
	);

	if (Result.isFailure(outcome)) {
		return {
			query,
			report: null,
			error: projectScanError(outcome.failure)
		};
	}

	return {
		query,
		report: outcome.success,
		error: null
	};
};

import {
	scanWebsite,
	type SafeguardScanError,
	type ScanOptions,
	type ScanReport
} from '@isitsafeguarded/core';
import { createWorkersScanOptions } from '@isitsafeguarded/core/workers';
import * as Effect from 'effect/Effect';
import { readAppConfig } from './config.js';
import { lookupFixtureReport } from './fixtures.js';

export interface PublicScanError {
	readonly code: string;
	readonly message: string;
	readonly status: 400 | 403 | 502 | 504;
}

export function projectScanError(error: SafeguardScanError): PublicScanError {
	switch (error._tag) {
		case 'SafeguardInvalidUrlError':
			return { code: error._tag, message: error.message, status: 400 };
		case 'SafeguardTargetBlockedError':
			return { code: error._tag, message: error.message, status: 403 };
		case 'SafeguardScanTimeoutError':
			return { code: error._tag, message: error.message, status: 504 };
		case 'SafeguardRequestError':
			return { code: error._tag, message: error.message, status: 502 };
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

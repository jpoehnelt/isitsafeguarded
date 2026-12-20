import {
	scanWebsite,
	type SafeguardScanError,
	type ScanOptions,
	type ScanReport
} from '@isitsafeguarded/core';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import { CLI_HELP_TEXT, SafeguardCliArgsError, parseCliArgs } from './args.js';
import { formatMarkdownReport, formatTerminalReport } from './format.js';

export interface CliDependencies {
	readonly version: string;
	readonly isTty: boolean;
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly scan?: (
		url: string,
		options: ScanOptions
	) => Effect.Effect<ScanReport, SafeguardScanError>;
}

export function runCli(argv: ReadonlyArray<string>, deps: CliDependencies): Effect.Effect<number> {
	return Effect.gen(function* () {
		const parsed = parseCliArgs(argv);
		if (parsed instanceof SafeguardCliArgsError) {
			deps.stderr(`Error: ${parsed.message}\n\n${CLI_HELP_TEXT}`);
			return 2;
		}
		if (parsed.kind === 'help') {
			deps.stdout(CLI_HELP_TEXT);
			return 0;
		}
		if (parsed.kind === 'version') {
			deps.stdout(`${deps.version}\n`);
			return 0;
		}

		const scanner = deps.scan ?? scanWebsite;
		const reports: Array<ScanReport> = [];
		let hadError = false;
		let failedThreshold = false;

		for (const targetUrl of parsed.urls) {
			const outcome = yield* scanner(targetUrl, {
				maxPages: parsed.maxPages,
				includeProbes: parsed.includeProbes,
				includeCrawl: parsed.includeCrawl,
				allowDocsSubdomain: parsed.allowDocsSubdomain,
				totalTimeoutMs: parsed.timeoutMs
			}).pipe(Effect.result);

			if (Result.isFailure(outcome)) {
				hadError = true;
				deps.stderr(`Error scanning ${targetUrl}: ${outcome.failure.message}\n`);
				continue;
			}

			reports.push(outcome.success);
			if (
				parsed.failUnder !== null &&
				(outcome.success.baseScore ?? outcome.success.score) < parsed.failUnder
			) {
				failedThreshold = true;
			}
		}

		if (parsed.format === 'json') {
			const payload = parsed.urls.length === 1 && reports.length === 1 ? reports[0] : reports;
			deps.stdout(`${JSON.stringify(payload, null, 2)}\n`);
		} else if (parsed.format === 'markdown') {
			deps.stdout(reports.map((report) => formatMarkdownReport(report)).join('\n---\n\n'));
		} else {
			deps.stdout(
				reports
					.map((report) => formatTerminalReport(report, { color: deps.isTty }))
					.join('\n---\n\n')
			);
		}

		if (hadError) return 2;
		if (failedThreshold) return 1;
		return 0;
	});
}

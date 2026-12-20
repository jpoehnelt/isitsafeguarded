import * as Data from 'effect/Data';

export class SafeguardCliArgsError extends Data.TaggedError('SafeguardCliArgsError')<{
	readonly reason: string;
}> {
	override get message(): string {
		return this.reason;
	}
}

export type OutputFormat = 'terminal' | 'json' | 'markdown';

export interface ScanCliCommand {
	readonly kind: 'scan';
	readonly urls: ReadonlyArray<string>;
	readonly format: OutputFormat;
	readonly maxPages: number;
	readonly includeProbes: boolean;
	readonly includeCrawl: boolean;
	readonly allowDocsSubdomain: boolean;
	readonly timeoutMs: number;
	readonly failUnder: number | null;
}

export type CliCommand = { readonly kind: 'help' } | { readonly kind: 'version' } | ScanCliCommand;

export const CLI_HELP_TEXT = `Usage: isitsafeguarded <url> [url...] [options]

Check whether websites block Anthropic crawlers and deprioritize Claude in favor
of open-source agent harnesses and vendor-neutral standards.

Options:
  --json                 Print raw JSON report(s)
  --markdown             Print Markdown report(s)
  --max-pages <1-25>     Maximum pages to inspect including homepage (default: 10)
  --no-probes            Skip live Claude User-Agent HTTP probes
  --no-crawl             Skip shallow docs and MCP link crawling
  --no-docs-subdomain    Restrict link discovery strictly to the target origin
  --timeout <ms>         Total scan timeout per URL in milliseconds (default: 25000)
  --fail-under <0-100>   Exit with code 1 if any scanned URL scores below threshold
  -h, --help             Show this help text
  -v, --version          Show version
`;

function parseIntInRange(
	flag: string,
	raw: string | undefined,
	min: number,
	max: number
): number | SafeguardCliArgsError {
	if (raw === undefined || !/^\d+$/.test(raw)) {
		return new SafeguardCliArgsError({
			reason: `${flag} requires an integer between ${min} and ${max}.`
		});
	}
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value < min || value > max) {
		return new SafeguardCliArgsError({
			reason: `${flag} must be between ${min} and ${max}, got ${raw}.`
		});
	}
	return value;
}

export function parseCliArgs(argv: ReadonlyArray<string>): CliCommand | SafeguardCliArgsError {
	if (argv.length === 0) {
		return { kind: 'help' };
	}

	const urls: Array<string> = [];
	let format: OutputFormat = 'terminal';
	let maxPages = 10;
	let includeProbes = true;
	let includeCrawl = true;
	let allowDocsSubdomain = true;
	let timeoutMs = 25_000;
	let failUnder: number | null = null;

	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i] ?? '';
		if (arg === '-h' || arg === '--help') {
			return { kind: 'help' };
		}
		if (arg === '-v' || arg === '--version') {
			return { kind: 'version' };
		}
		if (arg === '--json') {
			format = 'json';
			continue;
		}
		if (arg === '--markdown') {
			format = 'markdown';
			continue;
		}
		if (arg === '--no-probes') {
			includeProbes = false;
			continue;
		}
		if (arg === '--no-crawl') {
			includeCrawl = false;
			continue;
		}
		if (arg === '--no-docs-subdomain') {
			allowDocsSubdomain = false;
			continue;
		}
		if (arg === '--max-pages') {
			const next = argv[i + 1];
			const parsed = parseIntInRange('--max-pages', next, 1, 25);
			if (parsed instanceof SafeguardCliArgsError) return parsed;
			maxPages = parsed;
			i += 1;
			continue;
		}
		if (arg === '--timeout') {
			const next = argv[i + 1];
			const parsed = parseIntInRange('--timeout', next, 500, 120_000);
			if (parsed instanceof SafeguardCliArgsError) return parsed;
			timeoutMs = parsed;
			i += 1;
			continue;
		}
		if (arg === '--fail-under') {
			const next = argv[i + 1];
			const parsed = parseIntInRange('--fail-under', next, 0, 100);
			if (parsed instanceof SafeguardCliArgsError) return parsed;
			failUnder = parsed;
			i += 1;
			continue;
		}
		if (arg.startsWith('-')) {
			return new SafeguardCliArgsError({ reason: `Unknown option: ${arg}` });
		}
		urls.push(arg);
	}

	if (urls.length === 0) {
		return new SafeguardCliArgsError({ reason: 'Provide at least one URL to scan.' });
	}

	return {
		kind: 'scan',
		urls,
		format,
		maxPages,
		includeProbes,
		includeCrawl,
		allowDocsSubdomain,
		timeoutMs,
		failUnder
	};
}

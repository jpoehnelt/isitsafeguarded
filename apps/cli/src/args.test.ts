import { describe, expect, it } from 'vitest';
import { SafeguardCliArgsError, parseCliArgs } from './args.js';

describe('parseCliArgs', () => {
	it('returns help when invoked with no arguments or --help', () => {
		expect(parseCliArgs([])).toEqual({ kind: 'help' });
		expect(parseCliArgs(['--help'])).toEqual({ kind: 'help' });
		expect(parseCliArgs(['-h'])).toEqual({ kind: 'help' });
	});

	it('returns version for -v / --version', () => {
		expect(parseCliArgs(['--version'])).toEqual({ kind: 'version' });
		expect(parseCliArgs(['-v'])).toEqual({ kind: 'version' });
	});

	it('parses scan flags and multiple URLs', () => {
		const parsed = parseCliArgs([
			'https://a.example',
			'b.example',
			'--json',
			'--max-pages',
			'5',
			'--no-probes',
			'--no-crawl',
			'--no-docs-subdomain',
			'--timeout',
			'12000',
			'--fail-under',
			'80'
		]);
		expect(parsed).toEqual({
			kind: 'scan',
			urls: ['https://a.example', 'b.example'],
			format: 'json',
			maxPages: 5,
			includeProbes: false,
			includeCrawl: false,
			allowDocsSubdomain: false,
			timeoutMs: 12000,
			failUnder: 80
		});
	});

	it('rejects unknown flags, missing URLs, and out-of-range values', () => {
		expect(parseCliArgs(['--bogus'])).toBeInstanceOf(SafeguardCliArgsError);
		expect(parseCliArgs(['--json'])).toBeInstanceOf(SafeguardCliArgsError);
		expect(parseCliArgs(['https://a.example', '--max-pages', '99'])).toBeInstanceOf(
			SafeguardCliArgsError
		);
		expect(parseCliArgs(['https://a.example', '--fail-under', '150'])).toBeInstanceOf(
			SafeguardCliArgsError
		);
	});
});

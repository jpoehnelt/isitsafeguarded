import { describe, expect, it } from 'vitest';
import * as Effect from 'effect/Effect';
import { SafeguardTargetBlockedError, type ScanReport } from '@isitsafeguarded/core';
import { runCli } from './runner.js';

function makeReport(url: string, score: number): ScanReport {
	return {
		inputUrl: url,
		finalUrl: `${url}/`,
		origin: url,
		scannedAt: '2026-12-20T12:00:00.000Z',
		durationMs: 10,
		score,
		maxScore: 100,
		grade: score >= 90 ? 'A' : 'F',
		verdict: score >= 80 ? 'safeguarded' : 'exposed',
		summary: 'Summary.',
		pillars: [],
		checks: [],
		robots: {
			found: true,
			status: 200,
			rawSnippet: '',
			bots: [],
			contentSignals: [],
			wildcardDisallowsRoot: false,
			issues: []
		},
		probes: [],
		headersMeta: {
			xRobotsTags: [],
			htmlMetaDirectives: [],
			claudeTargetedDirectives: [],
			globalAiOptOut: false,
			tdmRepFound: false,
			tdmReserved: false,
			aiTxtFound: false,
			aiTxtBlocksClaude: false,
			llmsTxtFound: false
		},
		harnessAudit: {
			status: 'no-agent-docs',
			firstDetectedHarness: null,
			defaultTabHarness: null,
			pagesScanned: 1,
			agentDocsPages: 0,
			claudeOnlyPages: 0,
			claudeFirstPages: 0,
			openFirstPages: 0,
			claudeMentionsTotal: 0,
			openHarnessMentionsTotal: 0,
			detectedOpenHarnesses: [],
			detectedClaudePatterns: [],
			detectedOpenStandards: [],
			claudeCtas: [],
			tabGroups: [],
			pages: []
		},
		crawledUrls: [`${url}/`],
		remediations: [],
		warnings: []
	};
}

describe('runCli', () => {
	it('prints JSON output and returns 0 when score meets --fail-under', async () => {
		let out = '';
		let err = '';
		const code = await Effect.runPromise(
			runCli(['https://safe.example', '--json', '--fail-under', '80'], {
				version: '0.1.0',
				isTty: false,
				stdout: (text) => {
					out += text;
				},
				stderr: (text) => {
					err += text;
				},
				scan: () => Effect.succeed(makeReport('https://safe.example', 92))
			})
		);
		expect(code).toBe(0);
		expect(err).toBe('');
		expect(JSON.parse(out).score).toBe(92);
	});

	it('returns 1 when score is below --fail-under', async () => {
		let out = '';
		const code = await Effect.runPromise(
			runCli(['https://exposed.example', '--fail-under', '80'], {
				version: '0.1.0',
				isTty: false,
				stdout: (text) => {
					out += text;
				},
				stderr: () => undefined,
				scan: () => Effect.succeed(makeReport('https://exposed.example', 25))
			})
		);
		expect(code).toBe(1);
		expect(out).toContain('Score: 25/100');
	});

	it('applies the CI threshold to the audit score even when a site earns the bonus', async () => {
		const code = await Effect.runPromise(
			runCli(['https://bonus.example', '--fail-under', '80'], {
				version: '0.1.0',
				isTty: false,
				stdout: () => undefined,
				stderr: () => undefined,
				scan: () =>
					Effect.succeed({
						...makeReport('https://bonus.example', 40),
						baseScore: 40,
						score: 1000,
						maxScore: 1000
					})
			})
		);
		expect(code).toBe(1);
	});

	it('returns 2 on invalid args or scanner errors', async () => {
		let err = '';
		const badArgs = await Effect.runPromise(
			runCli(['--unknown'], {
				version: '0.1.0',
				isTty: false,
				stdout: () => undefined,
				stderr: (text) => {
					err += text;
				}
			})
		);
		expect(badArgs).toBe(2);
		expect(err).toContain('Unknown option');

		let scanErr = '';
		const blocked = await Effect.runPromise(
			runCli(['http://127.0.0.1'], {
				version: '0.1.0',
				isTty: false,
				stdout: () => undefined,
				stderr: (text) => {
					scanErr += text;
				},
				scan: () =>
					Effect.fail(
						new SafeguardTargetBlockedError({
							url: 'http://127.0.0.1',
							reason: 'private IP'
						})
					)
			})
		);
		expect(blocked).toBe(2);
		expect(scanErr).toContain('SSRF guard');
	});
});

import { describe, expect, it } from 'vitest';
import { aggregateHarnessAudit, auditPageHarnesses } from './harness-audit.js';
import { analyzeHeadersMeta } from './headers-meta.js';
import { analyzeRobotsTxt } from './robots.js';
import { computeScoreAndRemediations } from './scoring.js';

describe('computeScoreAndRemediations', () => {
	it('awards full marks with no remediations', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: `
User-agent: ClaudeBot
User-agent: Claude-User
User-agent: Claude-SearchBot
User-agent: anthropic-ai
User-agent: Claude-Web
Disallow: /

Content-Signal: ai-train=no, search=no, ai-input=no
`
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers({ 'x-robots-tag': 'ClaudeBot: noindex, noai' }),
			html: '<meta name="robots" content="noai" />',
			tdmRepFound: true,
			tdmRepContentType: 'application/json',
			tdmRepBody: '[{"location":"/","tdm-reservation":1}]',
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: true
		});
		const page = auditPageHarnesses({
			url: 'https://safe.example/mcp',
			content: '# MCP\nUse OpenCode and Goose with AGENTS.md and .mcp.json.',
			contentType: 'markdown',
			source: 'docs'
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [
				{
					token: 'ClaudeBot',
					userAgent: 'ClaudeBot',
					status: 'blocked',
					httpStatus: 403,
					reason: '403'
				},
				{
					token: 'Claude-User',
					userAgent: 'Claude-User',
					status: 'challenged',
					httpStatus: 403,
					reason: 'challenge'
				}
			],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([page]),
			probesRequested: true
		});

		expect(result.score).toBe(1000);
		expect(result.baseScore).toBe(100);
		expect(result.remediations).toEqual([]);
	});

	it('reports zero points with remediations', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: 'User-agent: *\nAllow: /\n'
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers(),
			html: '<html><body></body></html>',
			tdmRepFound: false,
			tdmRepContentType: null,
			tdmRepBody: null,
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const page = auditPageHarnesses({
			url: 'https://exposed.example/docs/mcp',
			content:
				'<html><body><p>Run claude mcp add x https://exposed.example/mcp and edit CLAUDE.md.</p><a href="claude://install">Add to Claude</a></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [
				{
					token: 'ClaudeBot',
					userAgent: 'ClaudeBot',
					status: 'allowed',
					httpStatus: 200,
					reason: '200'
				}
			],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([page]),
			probesRequested: true
		});

		expect(result.score).toBe(0);
		expect(result.remediations.map((item) => item.id)).toEqual([
			'remediate-robots-txt',
			'remediate-waf',
			'remediate-headers',
			'remediate-harness-neutrality'
		]);
	});

	it('omits skipped probes from the denominator when probesRequested is false', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: `
User-agent: ClaudeBot
User-agent: Claude-User
User-agent: Claude-SearchBot
User-agent: anthropic-ai
User-agent: Claude-Web
Disallow: /
Content-Signal: ai-train=no
`
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers({ 'x-robots-tag': 'ClaudeBot: noai' }),
			html: '',
			tdmRepFound: true,
			tdmRepContentType: 'application/json',
			tdmRepBody: '[{"location":"/","tdm-reservation":1}]',
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([
				auditPageHarnesses({
					url: 'https://safe.example/',
					source: 'homepage',
					content: 'Welcome',
					contentType: 'text'
				})
			]),
			probesRequested: false
		});

		expect(result.score).toBe(100);
		expect(result.pillars.map((p) => p.maxScore)).toEqual([50, 50]);
		expect(result.checks.find((check) => check.id === 'live-ua-probes')?.status).toBe('info');
	});

	it('separates full bot points from a Claude-only setup', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: `
User-agent: ClaudeBot
User-agent: Claude-User
User-agent: Claude-SearchBot
User-agent: anthropic-ai
User-agent: Claude-Web
Disallow: /
Content-Signal: ai-train=no
`
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers({ 'x-robots-tag': 'ClaudeBot: noai' }),
			html: '<meta name="robots" content="noai" />',
			tdmRepFound: true,
			tdmRepContentType: 'application/json',
			tdmRepBody: '[{"location":"/","tdm-reservation":1}]',
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const page = auditPageHarnesses({
			url: 'https://mixed.example/docs/mcp',
			content:
				'<html><body><p>Run claude mcp add mixed https://mixed.example/mcp</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [
				{
					token: 'ClaudeBot',
					userAgent: 'ClaudeBot',
					status: 'blocked',
					httpStatus: 403,
					reason: '403'
				}
			],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([page]),
			probesRequested: true
		});

		expect(result.score).toBe(75);
		expect(result.pillars.map((p) => [p.score, p.maxScore])).toEqual([
			[50, 50],
			[25, 50]
		]);
		expect(result.checks.map((c) => c.maxScore)).toEqual([20, 20, 10, 25, 15, 10]);
		expect(result.checks.find((check) => check.id === 'mcp-harness-priority')?.status).toBe('fail');
	});

	it('reports Content-Signal opt-in as allowing AI with zero points', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: 'User-agent: *\nAllow: /\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n'
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers(),
			html: '<html><body></body></html>',
			tdmRepFound: false,
			tdmRepContentType: null,
			tdmRepBody: null,
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([]),
			probesRequested: false
		});

		const headersCheck = result.checks.find((check) => check.id === 'headers-meta-policy');
		expect(headersCheck?.score).toBe(0);
		expect(headersCheck?.status).toBe('fail');
		expect(headersCheck?.details).toContain(
			'robots.txt Content-Signal allows AI (search=yes, ai-input=yes, ai-train=yes).'
		);
	});

	it('awards points for Content-Signal AI opt-out even when search=yes', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: 'User-agent: *\nAllow: /\nContent-Signal: search=yes, ai-input=no, ai-train=no\n'
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers(),
			html: '<html><body></body></html>',
			tdmRepFound: false,
			tdmRepContentType: null,
			tdmRepBody: null,
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([]),
			probesRequested: false
		});

		const headersCheck = result.checks.find((check) => check.id === 'headers-meta-policy');
		expect(headersCheck?.score).toBe(3);
		expect(headersCheck?.status).toBe('warn');
		expect(headersCheck?.details).toContain('robots.txt includes Content-Signal AI opt-out.');
	});

	it('notes partial Content-Signal opt-out when both no and yes appear', () => {
		const robots = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: 'User-agent: *\nAllow: /\nContent-Signal: ai-train=no, ai-input=yes\n'
		});
		const headersMeta = analyzeHeadersMeta({
			headers: new Headers(),
			html: '<html><body></body></html>',
			tdmRepFound: false,
			tdmRepContentType: null,
			tdmRepBody: null,
			aiTxtFound: false,
			aiTxtContentType: null,
			aiTxtBody: null,
			llmsTxtFound: false
		});
		const result = computeScoreAndRemediations({
			robots,
			probes: [],
			headersMeta,
			harnessAudit: aggregateHarnessAudit([]),
			probesRequested: false
		});

		const headersCheck = result.checks.find((check) => check.id === 'headers-meta-policy');
		expect(headersCheck?.score).toBe(3);
		expect(headersCheck?.status).toBe('warn');
		expect(headersCheck?.details).toContain(
			'robots.txt Content-Signal partially opts out of AI (ai-train=no, ai-input=yes).'
		);
	});
});

import { describe, expect, it } from 'vitest';
import type { ScanReport } from '@isitsafeguarded/core';
import { formatMarkdownReport, formatTerminalReport } from './format.js';

const sampleReport: ScanReport = {
	inputUrl: 'https://exposed.example',
	finalUrl: 'https://exposed.example/',
	origin: 'https://exposed.example',
	scannedAt: '2026-12-20T12:00:00.000Z',
	durationMs: 120,
	score: 20,
	maxScore: 100,
	summary:
		'Site allows Anthropic bots or prioritizes Claude without open-source harness alternatives.',
	pillars: [
		{ id: 'bot-blocking', label: 'Bot blocking', score: 0, maxScore: 50 },
		{ id: 'harness-neutrality', label: 'Harness neutrality', score: 20, maxScore: 50 }
	],
	checks: [
		{
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'fail',
			score: 0,
			maxScore: 20,
			summary: 'No valid robots.txt was found.',
			details: []
		}
	],
	robots: {
		found: false,
		status: 404,
		rawSnippet: '',
		bots: [
			{
				token: 'ClaudeBot',
				role: 'training crawler',
				active: true,
				status: 'allowed',
				matchedGroup: null,
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			}
		],
		contentSignals: [],
		wildcardDisallowsRoot: false,
		issues: ['No valid robots.txt found.']
	},
	probes: [
		{
			token: 'ClaudeBot',
			userAgent: 'ClaudeBot/1.0',
			status: 'allowed',
			httpStatus: 200,
			reason: 'Allowed with HTTP 200.'
		}
	],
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
		status: 'claude-first',
		firstDetectedHarness: 'Claude Code',
		defaultTabHarness: 'Claude Code',
		pagesScanned: 1,
		agentDocsPages: 1,
		claudeOnlyPages: 0,
		claudeFirstPages: 1,
		openFirstPages: 0,
		claudeMentionsTotal: 2,
		openHarnessMentionsTotal: 1,
		detectedOpenHarnesses: ['OpenCode'],
		detectedClaudePatterns: ['claude mcp add'],
		detectedOpenStandards: [],
		claudeCtas: [],
		tabGroups: [
			{
				pageUrl: 'https://exposed.example/',
				items: ['Claude Code', 'OpenCode'],
				firstItem: 'Claude Code',
				activeItem: 'Claude Code',
				claudeFirst: true,
				hasOpenAlternative: true
			}
		],
		pages: [
			{
				url: 'https://exposed.example/',
				title: 'Exposed',
				source: 'homepage',
				hasAgentOrMcpContext: true,
				claudeSignals: ['claude mcp add'],
				openHarnessSignals: ['OpenCode'],
				openStandardSignals: [],
				otherProprietarySignals: [],
				claudeCtas: [],
				tabGroups: [],
				firstClaudeOffset: 10,
				firstOpenOffset: 50,
				firstDetectedHarness: 'Claude Code',
				defaultTabHarness: 'Claude Code',
				ordering: 'claude-first'
			}
		]
	},
	crawledUrls: ['https://exposed.example/'],
	remediations: [
		{
			id: 'remediate-robots-txt',
			title: 'Block Anthropic bots in robots.txt',
			priority: 'high',
			language: 'text',
			summary: 'Disallow all five Anthropic bots.',
			snippet: 'User-agent: ClaudeBot\nDisallow: /'
		}
	],
	warnings: ['/.well-known/tdmrep.json returned 404']
};

describe('formatters', () => {
	it('formats plain terminal reports with score, bots, probes, and remediations', () => {
		const out = formatTerminalReport(sampleReport, { color: false });
		expect(out).toContain('Score: 20/100');
		expect(out).not.toContain('Verdict');
		expect(out).toContain('Harness neutrality: 20/50');
		expect(out).toContain('ClaudeBot');
		expect(out).toContain('First harness: Claude Code');
		expect(out).toContain('Default tab: Claude Code');
		expect(out).toContain('Live User-Agent probes:');
		expect(out).toContain('Claude-first tabs');
		expect(out).toContain('Recommended fixes:');
	});

	it('formats markdown reports with tables and fenced snippets', () => {
		const out = formatMarkdownReport(sampleReport);
		expect(out).toContain('# isitsafeguarded report: https://exposed.example/');
		expect(out).toContain('| ClaudeBot | training crawler | allowed | none |');
		expect(out).toContain('```text');
		expect(out).toContain('User-agent: ClaudeBot');
	});
});

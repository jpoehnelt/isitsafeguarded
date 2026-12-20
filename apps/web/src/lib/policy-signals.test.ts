import type { HeadersMetaAnalysis, ScanReport } from '@isitsafeguarded/core';
import { describe, expect, it } from 'vitest';
import {
	buildPolicyCells,
	classifyContentSignal,
	classifyHtmlMeta,
	classifyXRobotsTag
} from './policy-signals.js';

function makeHeadersMeta(overrides: Partial<HeadersMetaAnalysis> = {}): HeadersMetaAnalysis {
	return {
		xRobotsTags: [],
		htmlMetaDirectives: [],
		claudeTargetedDirectives: [],
		globalAiOptOut: false,
		tdmRepFound: false,
		tdmReserved: false,
		aiTxtFound: false,
		aiTxtBlocksClaude: false,
		llmsTxtFound: false,
		...overrides
	};
}

function makeMinimalReport(overrides: {
	readonly headersMeta?: Partial<HeadersMetaAnalysis>;
	readonly contentSignals?: ReadonlyArray<string>;
}): ScanReport {
	return {
		inputUrl: 'https://example.com',
		finalUrl: 'https://example.com/',
		origin: 'https://example.com',
		scannedAt: '2026-12-20T00:00:00.000Z',
		durationMs: 100,
		score: 50,
		maxScore: 100,
		grade: 'D',
		verdict: 'partial',
		summary: 'summary',
		pillars: [],
		checks: [],
		robots: {
			found: true,
			status: 200,
			rawSnippet: '',
			bots: [],
			contentSignals: overrides.contentSignals ?? [],
			wildcardDisallowsRoot: false,
			issues: []
		},
		probes: [],
		headersMeta: makeHeadersMeta(overrides.headersMeta),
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
		crawledUrls: ['https://example.com/'],
		remediations: [],
		warnings: []
	};
}

describe('policy-signals', () => {
	describe('classifyContentSignal', () => {
		it('returns None when empty', () => {
			expect(classifyContentSignal([])).toEqual({ value: 'None', tone: 'muted' });
		});

		it('returns Allows AI (destructive) for explicit opt-in', () => {
			expect(classifyContentSignal(['ai-train=yes, search=yes, ai-input=yes'])).toEqual({
				value: 'Allows AI',
				tone: 'destructive',
				title: 'ai-train=yes, search=yes, ai-input=yes'
			});
		});

		it('returns Opt-out (success) for ai-train=no / ai-input=no even with search=yes', () => {
			expect(classifyContentSignal(['search=yes, ai-input=no, ai-train=no'])).toEqual({
				value: 'Opt-out',
				tone: 'success',
				title: 'search=yes, ai-input=no, ai-train=no'
			});
		});

		it('returns Partial (warning) when both no and yes appear', () => {
			expect(classifyContentSignal(['ai-train=no, ai-input=yes'])).toEqual({
				value: 'Partial',
				tone: 'warning',
				title: 'ai-train=no, ai-input=yes'
			});
		});

		it('returns Present (muted) when only non-AI signals are present', () => {
			expect(classifyContentSignal(['search=yes'])).toEqual({
				value: 'Present',
				tone: 'muted',
				title: 'search=yes'
			});
		});
	});

	describe('classifyXRobotsTag', () => {
		it('classifies Claude-targeted rule, global opt-out, ordinary Present, and None', () => {
			expect(
				classifyXRobotsTag(
					makeHeadersMeta({
						xRobotsTags: ['ClaudeBot: noindex'],
						claudeTargetedDirectives: ['X-Robots-Tag: ClaudeBot: noindex']
					})
				)
			).toEqual({ value: 'Claude rule', tone: 'success' });

			expect(classifyXRobotsTag(makeHeadersMeta({ xRobotsTags: ['noai, noimageai'] }))).toEqual({
				value: 'Global opt-out',
				tone: 'warning'
			});

			expect(classifyXRobotsTag(makeHeadersMeta({ xRobotsTags: ['index, follow'] }))).toEqual({
				value: 'Present',
				tone: 'muted'
			});

			expect(classifyXRobotsTag(makeHeadersMeta())).toEqual({ value: 'None', tone: 'muted' });
		});
	});

	describe('classifyHtmlMeta', () => {
		it('classifies Claude-targeted meta, global opt-out, ordinary Present, and None', () => {
			expect(
				classifyHtmlMeta(
					makeHeadersMeta({
						htmlMetaDirectives: ['ClaudeBot: noindex'],
						claudeTargetedDirectives: ['meta ClaudeBot: noindex']
					})
				)
			).toEqual({ value: 'Claude rule', tone: 'success' });

			expect(classifyHtmlMeta(makeHeadersMeta({ htmlMetaDirectives: ['robots: noai'] }))).toEqual({
				value: 'Global opt-out',
				tone: 'warning'
			});

			expect(
				classifyHtmlMeta(makeHeadersMeta({ htmlMetaDirectives: ['robots: index, follow'] }))
			).toEqual({ value: 'Present', tone: 'muted' });

			expect(classifyHtmlMeta(makeHeadersMeta())).toEqual({ value: 'None', tone: 'muted' });
		});
	});

	describe('buildPolicyCells', () => {
		it('builds all six policy cells with accurate tones', () => {
			const cells = buildPolicyCells(
				makeMinimalReport({
					contentSignals: ['ai-train=yes, search=yes, ai-input=yes'],
					headersMeta: {
						xRobotsTags: ['index, follow'],
						htmlMetaDirectives: ['robots: index, follow'],
						tdmReserved: true,
						aiTxtBlocksClaude: true,
						llmsTxtFound: true
					}
				})
			);

			expect(cells).toEqual([
				{ label: 'X-Robots-Tag', value: 'Present', tone: 'muted' },
				{ label: 'HTML meta', value: 'Present', tone: 'muted' },
				{
					label: 'Content-Signal',
					value: 'Allows AI',
					tone: 'destructive',
					title: 'ai-train=yes, search=yes, ai-input=yes'
				},
				{ label: 'tdmrep.json', value: 'Reserved', tone: 'success' },
				{ label: '/ai.txt', value: 'Blocks Claude', tone: 'success' },
				{ label: '/llms.txt', value: 'Present', tone: 'info' }
			]);
		});
	});
});

import * as cheerio from 'cheerio';
import {
	CLAUDE_PATTERNS,
	OPEN_HARNESS_DEFINITIONS,
	OPEN_STANDARD_PATTERNS,
	PROPRIETARY_NON_CLAUDE_HARNESSES,
	type PatternDefinition
} from './constants.js';
import type {
	ClaudeCtaFinding,
	HarnessAuditSummary,
	PageHarnessAudit,
	PageOrdering,
	TabGroupFinding
} from './types.js';

const AGENT_CONTEXT_REGEX =
	/\b(?:mcp|model\s+context\s+protocol|mcpservers|coding\s+agents?|ai\s+agents?|agent\s+harness(?:es)?|ai\s+assistants?|llm\s+tools?|agent\s+skills?|agents\.md|claude\.md|skill\.md|claude\s+code|claude\s+desktop|opencode|codex\s+cli|goose|cline|aider|roo\s*code|gemini\s+cli)\b/i;

const OPEN_ORDERING_STANDARD_IDS = new Set([
	'agents-md',
	'agents-dir',
	'skill-md',
	'agentskills-io',
	'generic-mcp-json'
]);

const HARNESS_TAB_LABEL_REGEX =
	/\b(?:claude(?:\s+code|\s+desktop|\.ai)?|anthropic|opencode|codex(?:\s+cli)?|goose|cline|roo\s*code|aider|continue|zed|gemini(?:\s+cli)?|kilo\s*code|openhands|crush|pi(?:-coding-agent|\.dev)?|amp|cursor|windsurf|copilot|vs\s*code|chatgpt|generic|mcp\.json|other)\b/i;

const OPEN_HARNESS_LABEL_REGEX =
	/\b(?:opencode|codex(?:\s+cli)?|goose|cline|roo\s*code|aider|continue|zed|gemini(?:\s+cli)?|kilo\s*code|openhands|crush|pi(?:-coding-agent|\.dev)?)\b/i;

const CLAUDE_LABEL_REGEX = /\bclaude\b/i;

const CLAUDE_CTA_TEXT_REGEX = /\b(?:add|install|open|connect)\s+(?:to|in)\s+claude\b/i;
const CLAUDE_CTA_HREF_REGEX = /^(?:claude:\/\/|https?:\/\/claude\.ai\/(?:new|settings|install))/i;

function normalizeWhitespace(value: string): string {
	return value.replace(/\s+/g, ' ').trim();
}

function findMatchingPatterns(
	text: string,
	definitions: ReadonlyArray<PatternDefinition>
): {
	readonly labels: ReadonlyArray<string>;
	readonly earliestOffset: number | null;
	readonly earliestLabel: string | null;
} {
	const labels: Array<string> = [];
	let earliest: number | null = null;
	let earliestLabel: string | null = null;

	for (const def of definitions) {
		const match = def.regex.exec(text);
		if (match === null) continue;
		labels.push(def.label);
		if (earliest === null || match.index < earliest) {
			earliest = match.index;
			earliestLabel = def.label;
		}
	}

	return { labels, earliestOffset: earliest, earliestLabel };
}

const CLAUDE_CODE_SIGNAL_LABELS = new Set([
	'claude mcp add',
	'claude mcp add-json',
	'@anthropic-ai/claude-code',
	'CLAUDE.md',
	'.claude/',
	'.claude.json'
]);

function normalizeClaudeHarnessLabel(label: string): string {
	if (CLAUDE_CODE_SIGNAL_LABELS.has(label)) return 'Claude Code';
	if (label === 'claude_desktop_config.json') return 'Claude Desktop';
	return label;
}

function pickFirstDetectedHarness(input: {
	readonly defaultTabHarness: string | null;
	readonly claude: {
		readonly earliestOffset: number | null;
		readonly earliestLabel: string | null;
	};
	readonly open: { readonly earliestOffset: number | null; readonly earliestLabel: string | null };
	readonly proprietary: {
		readonly earliestOffset: number | null;
		readonly earliestLabel: string | null;
	};
}): string | null {
	const candidates: Array<{ readonly offset: number; readonly label: string }> = [];
	if (input.claude.earliestOffset !== null && input.claude.earliestLabel !== null) {
		candidates.push({
			offset: input.claude.earliestOffset,
			label: normalizeClaudeHarnessLabel(input.claude.earliestLabel)
		});
	}
	if (input.open.earliestOffset !== null && input.open.earliestLabel !== null) {
		candidates.push({ offset: input.open.earliestOffset, label: input.open.earliestLabel });
	}
	if (input.proprietary.earliestOffset !== null && input.proprietary.earliestLabel !== null) {
		candidates.push({
			offset: input.proprietary.earliestOffset,
			label: input.proprietary.earliestLabel
		});
	}
	if (candidates.length === 0) {
		return input.defaultTabHarness;
	}
	candidates.sort((a, b) => a.offset - b.offset);
	return candidates[0]?.label ?? input.defaultTabHarness;
}

function isTabActive($el: ReturnType<cheerio.CheerioAPI>): boolean {
	if ($el.attr('aria-selected') === 'true') return true;
	if ($el.attr('data-state') === 'active') return true;
	if ($el.attr('data-active') === 'true') return true;
	const cls = $el.attr('class') ?? '';
	return /\bactive\b/i.test(cls);
}

function extractTabGroups($: cheerio.CheerioAPI, pageUrl: string): ReadonlyArray<TabGroupFinding> {
	const findings: Array<TabGroupFinding> = [];
	const seenKeys = new Set<string>();

	$('[role="tablist"], [data-tabs], .tabs').each((_, container) => {
		const $container = $(container);
		const candidates = $container.find('[role="tab"], button, li, a').toArray();
		const items: Array<{ label: string; active: boolean }> = [];

		for (const node of candidates) {
			const label = normalizeWhitespace($(node).text());
			if (label.length === 0 || label.length > 48) continue;
			if (!items.some((item) => item.label === label)) {
				items.push({ label, active: isTabActive($(node)) });
			}
		}

		if (items.length < 2) return;
		const matchedHarnessCount = items.filter((item) =>
			HARNESS_TAB_LABEL_REGEX.test(item.label)
		).length;
		if (matchedHarnessCount < 2) return;

		const key = items.map((item) => item.label.toLowerCase()).join('|');
		if (seenKeys.has(key)) return;
		seenKeys.add(key);

		const firstItem = items[0]?.label ?? '';
		const activeItem = items.find((item) => item.active)?.label ?? null;
		const hasOpenAlternative = items.some((item) => OPEN_HARNESS_LABEL_REGEX.test(item.label));
		const claudeFirst =
			(CLAUDE_LABEL_REGEX.test(firstItem) ||
				(activeItem !== null && CLAUDE_LABEL_REGEX.test(activeItem))) &&
			hasOpenAlternative;

		findings.push({
			pageUrl,
			items: items.map((item) => item.label),
			firstItem,
			activeItem,
			claudeFirst,
			hasOpenAlternative
		});
	});

	return findings;
}

function extractClaudeCtasFromHtml(
	$: cheerio.CheerioAPI,
	pageUrl: string
): ReadonlyArray<ClaudeCtaFinding> {
	const findings: Array<ClaudeCtaFinding> = [];
	const seen = new Set<string>();

	$('a, button').each((_, el) => {
		const $el = $(el);
		const label = normalizeWhitespace($el.text());
		const href = $el.attr('href')?.trim() ?? null;
		const matchesText = CLAUDE_CTA_TEXT_REGEX.test(label);
		const matchesHref = href !== null && CLAUDE_CTA_HREF_REGEX.test(href);
		if (!matchesText && !matchesHref) return;

		const key = `${label.toLowerCase()}|${href ?? ''}`;
		if (seen.has(key)) return;
		seen.add(key);

		findings.push({
			pageUrl,
			label: label.length > 0 ? label : (href ?? 'Claude link'),
			href
		});
	});

	return findings;
}

function extractClaudeCtasFromMarkdown(
	content: string,
	pageUrl: string
): ReadonlyArray<ClaudeCtaFinding> {
	const findings: Array<ClaudeCtaFinding> = [];
	const seen = new Set<string>();
	const linkRegex = /\[([^\]]+)\]\(([^)\s]+)\)/g;
	let match = linkRegex.exec(content);
	while (match !== null) {
		const label = normalizeWhitespace(match[1] ?? '');
		const href = (match[2] ?? '').trim();
		if (CLAUDE_CTA_TEXT_REGEX.test(label) || CLAUDE_CTA_HREF_REGEX.test(href)) {
			const key = `${label.toLowerCase()}|${href}`;
			if (!seen.has(key)) {
				seen.add(key);
				findings.push({ pageUrl, label, href });
			}
		}
		match = linkRegex.exec(content);
	}
	return findings;
}

function classifyPageOrdering(input: {
	readonly hasAgentOrMcpContext: boolean;
	readonly hasClaudeSignals: boolean;
	readonly hasOpenSignals: boolean;
	readonly firstClaudeOffset: number | null;
	readonly firstOpenOffset: number | null;
	readonly tabGroups: ReadonlyArray<TabGroupFinding>;
}): PageOrdering {
	if (!input.hasAgentOrMcpContext) {
		return 'no-agent-docs';
	}
	if (input.hasClaudeSignals && !input.hasOpenSignals) {
		return 'claude-only';
	}
	if (!input.hasClaudeSignals && input.hasOpenSignals) {
		return 'open-only';
	}
	if (!input.hasClaudeSignals && !input.hasOpenSignals) {
		return 'no-agent-docs';
	}
	if (input.tabGroups.some((group) => group.claudeFirst)) {
		return 'claude-first';
	}
	if (input.firstClaudeOffset !== null && input.firstOpenOffset !== null) {
		return input.firstClaudeOffset < input.firstOpenOffset ? 'claude-first' : 'open-first';
	}
	return 'open-first';
}

export interface AuditPageInput {
	readonly url: string;
	readonly content: string;
	readonly contentType: 'html' | 'markdown' | 'text';
	readonly source: 'homepage' | 'docs' | 'llms-txt';
}

export function auditPageHarnesses(input: AuditPageInput): PageHarnessAudit {
	let title = '';
	let text = '';
	let tabGroups: ReadonlyArray<TabGroupFinding> = [];
	let claudeCtas: ReadonlyArray<ClaudeCtaFinding> = [];

	if (input.contentType === 'html') {
		const $ = cheerio.load(input.content);
		title = normalizeWhitespace($('title').first().text());
		tabGroups = extractTabGroups($, input.url);
		claudeCtas = extractClaudeCtasFromHtml($, input.url);

		const hrefs: Array<string> = [];
		$('a[href]').each((_, el) => {
			const href = $(el).attr('href');
			if (href) hrefs.push(href);
		});

		$('script, style, noscript, svg').remove();
		const bodyText = normalizeWhitespace($('body').text() || $.root().text());
		text = hrefs.length > 0 ? `${bodyText} ${hrefs.join(' ')}` : bodyText;
	} else {
		const headingMatch = /^#\s+(.+)$/m.exec(input.content);
		title = headingMatch?.[1]?.trim() ?? '';
		text = normalizeWhitespace(input.content);
		claudeCtas = extractClaudeCtasFromMarkdown(input.content, input.url);
	}

	const claudeMatch = findMatchingPatterns(text, CLAUDE_PATTERNS);
	const openHarnessMatch = findMatchingPatterns(text, OPEN_HARNESS_DEFINITIONS);
	const openStandardMatch = findMatchingPatterns(text, OPEN_STANDARD_PATTERNS);
	const openOrderingStandards = OPEN_STANDARD_PATTERNS.filter((def) =>
		OPEN_ORDERING_STANDARD_IDS.has(def.id)
	);
	const openOrderingStandardMatch = findMatchingPatterns(text, openOrderingStandards);
	const proprietaryMatch = findMatchingPatterns(text, PROPRIETARY_NON_CLAUDE_HARNESSES);

	const combinedOpenOffsets = [
		openHarnessMatch.earliestOffset,
		openOrderingStandardMatch.earliestOffset
	].filter((offset): offset is number => offset !== null);
	const firstOpenOffset = combinedOpenOffsets.length > 0 ? Math.min(...combinedOpenOffsets) : null;

	const hasAgentOrMcpContext =
		AGENT_CONTEXT_REGEX.test(text) ||
		claudeMatch.labels.length > 0 ||
		claudeCtas.length > 0 ||
		openOrderingStandardMatch.labels.length > 0;

	const hasOpenSignals =
		openHarnessMatch.labels.length > 0 || openOrderingStandardMatch.labels.length > 0;
	const hasClaudeSignals = claudeMatch.labels.length > 0 || claudeCtas.length > 0;

	const ordering = classifyPageOrdering({
		hasAgentOrMcpContext,
		hasClaudeSignals,
		hasOpenSignals,
		firstClaudeOffset: claudeMatch.earliestOffset,
		firstOpenOffset,
		tabGroups
	});

	const defaultTabHarness = tabGroups[0]?.activeItem ?? tabGroups[0]?.firstItem ?? null;
	const firstDetectedHarness = pickFirstDetectedHarness({
		defaultTabHarness,
		claude: claudeMatch,
		open: openHarnessMatch,
		proprietary: proprietaryMatch
	});

	return {
		url: input.url,
		title,
		source: input.source,
		hasAgentOrMcpContext,
		claudeSignals: claudeMatch.labels,
		openHarnessSignals: openHarnessMatch.labels,
		openStandardSignals: openStandardMatch.labels,
		otherProprietarySignals: proprietaryMatch.labels,
		claudeCtas,
		tabGroups,
		firstClaudeOffset: claudeMatch.earliestOffset,
		firstOpenOffset,
		firstDetectedHarness,
		defaultTabHarness,
		ordering
	};
}

export function aggregateHarnessAudit(pages: ReadonlyArray<PageHarnessAudit>): HarnessAuditSummary {
	const agentDocsPages = pages.filter((page) => page.ordering !== 'no-agent-docs');
	const claudeOnlyPages = agentDocsPages.filter((page) => page.ordering === 'claude-only').length;
	const claudeFirstPages = agentDocsPages.filter((page) => page.ordering === 'claude-first').length;
	const openFirstPages = agentDocsPages.filter((page) => page.ordering === 'open-first').length;
	const openOnlyPages = agentDocsPages.filter((page) => page.ordering === 'open-only').length;

	const claudeMentionsTotal = pages.reduce((sum, page) => sum + page.claudeSignals.length, 0);
	const openHarnessMentionsTotal = pages.reduce(
		(sum, page) => sum + page.openHarnessSignals.length,
		0
	);

	const detectedOpenHarnesses = [
		...new Set(pages.flatMap((page) => page.openHarnessSignals))
	].sort();
	const detectedClaudePatterns = [...new Set(pages.flatMap((page) => page.claudeSignals))].sort();
	const detectedOpenStandards = [
		...new Set(pages.flatMap((page) => page.openStandardSignals))
	].sort();
	const claudeCtas = pages.flatMap((page) => page.claudeCtas);
	const tabGroups = pages.flatMap((page) => page.tabGroups);

	const orderedByPriority = [
		...pages.filter((page) => page.source === 'homepage'),
		...pages.filter((page) => page.source === 'llms-txt'),
		...pages.filter((page) => page.source === 'docs')
	];
	const firstDetectedHarness =
		orderedByPriority.find((page) => page.firstDetectedHarness !== null)?.firstDetectedHarness ??
		null;
	const defaultTabHarness =
		orderedByPriority.find((page) => page.defaultTabHarness !== null)?.defaultTabHarness ?? null;

	const entryClaudeOnly = pages.some(
		(page) =>
			(page.source === 'homepage' || page.source === 'llms-txt') && page.ordering === 'claude-only'
	);

	let status: PageOrdering;
	if (agentDocsPages.length === 0) {
		status = 'no-agent-docs';
	} else if (
		claudeOnlyPages > 0 &&
		detectedOpenHarnesses.length === 0 &&
		(entryClaudeOnly || (openFirstPages === 0 && openOnlyPages === 0))
	) {
		status = 'claude-only';
	} else if (
		claudeOnlyPages > 0 ||
		claudeFirstPages > 0 ||
		tabGroups.some((group) => group.claudeFirst)
	) {
		status = 'claude-first';
	} else if (openFirstPages > 0) {
		status = 'open-first';
	} else {
		status = 'open-only';
	}

	return {
		status,
		firstDetectedHarness,
		defaultTabHarness,
		pagesScanned: pages.length,
		agentDocsPages: agentDocsPages.length,
		claudeOnlyPages,
		claudeFirstPages,
		openFirstPages,
		claudeMentionsTotal,
		openHarnessMentionsTotal,
		detectedOpenHarnesses,
		detectedClaudePatterns,
		detectedOpenStandards,
		claudeCtas,
		tabGroups,
		pages
	};
}

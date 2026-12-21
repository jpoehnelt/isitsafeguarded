import { githubSourceLink, knownPageSource } from './github-source.js';
import { extractMarkdownLinks } from './link-discovery.js';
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
	/\b(?:claude(?:\s+code|\s+desktop|\.ai)?|anthropic|opencode|codex(?:\s+cli)?|goose|cline|roo\s*code|aider|continue|zed|gemini(?:\s+cli)?|kilo\s*code|openhands|crush|pi(?:-coding-agent|\.dev)?|amp|cursor|windsurf|copilot|vs\s*code|chatgpt|any agent|generic|mcp\.json|other)\b/i;

const OPEN_HARNESS_LABEL_REGEX =
	/\b(?:opencode|codex(?:\s+cli)?|goose|cline|roo\s*code|aider|continue|zed|gemini(?:\s+cli)?|kilo\s*code|openhands|crush|pi(?:-coding-agent|\.dev)?)\b/i;

const CLAUDE_LABEL_REGEX = /\bclaude\b/i;

const INSTALL_LABEL = /\b(?:add|install|open|connect)\s+(?:to|in)\s+(.+)/i;
const NEUTRAL_TAB = /^(?:any agent|generic(?: mcp)?|\.?mcp\.json)$/i;
type Preference = 'claude' | 'open';

function tabPreference(label: string): Preference | undefined {
	if (CLAUDE_LABEL_REGEX.test(label)) return 'claude';
	if (OPEN_HARNESS_LABEL_REGEX.test(label) || NEUTRAL_TAB.test(label)) return 'open';
	return undefined;
}

const CLAUDE_CTA_HREF_REGEX = /^(?:claude:\/\/|https?:\/\/claude\.ai\/(?:new|settings|install))/i;

function normalizeWhitespace(value: string): string {
	return value.replace(/\s+/g, ' ').trim();
}

// A list illustrating a class of compatible clients does not choose one.
// Match names only, so a parenthetical instruction ("install X first") survives.
const CLIENT_EXAMPLES = new RegExp(
	String.raw`\b(?:agents?|assistants?|clients?|harness(?:es)?)\b(?:\s*\(\s*(?:e\.g\.,?\s*)?|(?:\s+that\s+[^.!?;()]{1,64})?,?\s+such as\s+)` +
		HARNESS_TAB_LABEL_REGEX.source +
		String.raw`(?:\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)` +
		HARNESS_TAB_LABEL_REGEX.source +
		')+',
	'gi'
);

function describesLimitation(text: string, match: RegExpExecArray): boolean {
	const before = text.slice(Math.max(0, match.index - 80), match.index).replace(/[*_`]+$/, '');
	const end = match.index + match[0].length;
	const after = text.slice(end, end + 100).replace(/^[*_`]+/, '');
	return (
		/\b(?:not supported|not available|unsupported|unavailable|does not work|doesn['’]t work|incompatible)\s+(?:in|on|with|by)\s+$/i.test(
			before
		) ||
		/^(?:\s+(?:web app|client|app|users))?(?:,\s+(?:the\s+)?[\w-]+)?\s+(?:can(?:not|['’]t)|does(?: not|n['’]t)\s+(?:yet\s+)?(?:support|work|allow)|(?:is|are)\s+(?:not supported|not available|unsupported|unavailable|incompatible|unable))\b/i.test(
			after
		)
	);
}

// The report's first mention and bonus use all evidence. A product can be
// mentioned in a warning first and still have setup instructions later.
function productSetupOffset(text: string, pattern: RegExp): number | null {
	const occurrences = new RegExp(pattern.source, pattern.flags + 'g');
	let match;
	while ((match = occurrences.exec(text)) !== null) {
		if (!describesLimitation(text, match)) return match.index;
	}
	return null;
}

function findMatchingPatterns(
	text: string,
	definitions: ReadonlyArray<PatternDefinition>,
	orderingText?: string
): {
	readonly setupOffset: number | null;
	readonly labels: ReadonlyArray<string>;
	readonly earliestOffset: number | null;
	readonly earliestLabel: string | null;
} {
	const labels: Array<string> = [];
	let earliest: number | null = null;
	let setupOffset: number | null = null;
	let earliestLabel: string | null = null;

	for (const def of definitions) {
		const match = def.regex.exec(text);
		if (match === null) continue;
		labels.push(def.label);
		const offset =
			def.category === 'product' && orderingText !== undefined
				? productSetupOffset(orderingText, def.regex)
				: match.index;
		if (offset !== null && (setupOffset === null || offset < setupOffset)) setupOffset = offset;
		if (earliest === null || match.index < earliest) {
			earliest = match.index;
			earliestLabel = def.label;
		}
	}

	return { labels, setupOffset, earliestOffset: earliest, earliestLabel };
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
	const selected = $el.attr('aria-selected');
	if (selected !== undefined) return selected === 'true';
	if ($el.attr('data-state') === 'active') return true;
	if ($el.attr('data-active') === 'true') return true;
	return $el.hasClass('active');
}

function extractTabGroups($: cheerio.CheerioAPI, pageUrl: string): ReadonlyArray<TabGroupFinding> {
	const findings: Array<TabGroupFinding> = [];
	const seenKeys = new Set<string>();

	$('[role="tablist"], [data-tabs], .tabs').each((_, container) => {
		const $container = $(container);
		const tabs = $container.find('[role="tab"]');
		const candidates = (tabs.length ? tabs : $container.find('button, li, a')).toArray();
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
		const hasOpenAlternative = items.some((item) => tabPreference(item.label) === 'open');
		const claudeFirst = tabPreference(activeItem ?? firstItem) === 'claude' && hasOpenAlternative;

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

function extractInstallActions(input: AuditPageInput, $?: cheerio.CheerioAPI) {
	const claudeCtas: Array<ClaudeCtaFinding> = [];
	const seen = new Set<string>();
	let first: Preference | undefined;

	function record(label: string, href: string | null) {
		const target = INSTALL_LABEL.exec(label)?.[1];
		const claude =
			(href && CLAUDE_CTA_HREF_REGEX.test(href)) || (target && /^claude\b/i.test(target));
		if (!claude) {
			if (target && OPEN_HARNESS_LABEL_REGEX.test(target)) first ??= 'open';
			return;
		}
		first ??= 'claude';
		const key = label.toLowerCase() + '|' + (href ?? '');
		if (seen.has(key)) return;
		seen.add(key);
		claudeCtas.push({ pageUrl: input.url, label: label || href || 'Claude link', href });
	}

	if ($) {
		$('a, button').each((_, el) => {
			record(
				normalizeWhitespace($(el).text() || $(el).attr('aria-label') || ''),
				$(el).attr('href')?.trim() ?? null
			);
		});
	} else {
		for (const match of input.content.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
			record(normalizeWhitespace(match[1] ?? ''), match[2] ?? null);
		}
	}
	return { first, claudeCtas };
}

function classifyPageOrdering(input: {
	readonly hasAgentOrMcpContext: boolean;
	readonly hasClaudeSignals: boolean;
	readonly hasOpenSignals: boolean;
	readonly firstClaudeOffset: number | null;
	readonly firstOpenOffset: number | null;
	readonly preference: Preference | undefined;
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
	if (input.preference) return input.preference === 'claude' ? 'claude-first' : 'open-first';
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
	let mentionsClaude = false;
	let tabGroups: ReadonlyArray<TabGroupFinding> = [];
	const $ = input.contentType === 'html' ? cheerio.load(input.content) : undefined;
	const githubPageSource = knownPageSource(input.url);
	const githubSources = new Set<string>();
	function recordSource(href: string, label: string) {
		if (githubSources.size >= 5) return;
		const link = githubSourceLink(href, label);
		if (link && link.toLowerCase() !== githubPageSource?.toLowerCase()) githubSources.add(link);
	}
	const { first: install, claudeCtas } = extractInstallActions(input, $);

	if ($) {
		title = normalizeWhitespace($('title').first().text());
		tabGroups = extractTabGroups($, input.url);

		const hrefs: Array<string> = [];
		$('a[href]').each((_, el) => {
			const href = $(el).attr('href');
			if (href) {
				hrefs.push(href);
				if (/^https:\/\/github\.com\//i.test(href))
					recordSource(
						href,
						[$(el).text(), $(el).attr('aria-label'), $(el).attr('title')].join(' ')
					);
			}
		});

		$('script, style, noscript, svg').remove();
		// Adjacent controls can otherwise become one word (e.g. "CodexClaude").
		$('button, a, [role="tab"], p, li, div, h1, h2, h3, h4, pre, td, th, br').after(' ');
		mentionsClaude =
			/claude/i.test(title) ||
			$('[alt], [aria-label], [title]')
				.toArray()
				.some((el) =>
					['alt', 'aria-label', 'title'].some((key) => /claude/i.test($(el).attr(key) ?? ''))
				);
		const bodyText = normalizeWhitespace($('body').text() || $.root().text());
		text = hrefs.length > 0 ? `${bodyText} ${hrefs.join(' ')}` : bodyText;
	} else {
		for (const link of extractMarkdownLinks(input.content)) recordSource(link.href, link.text);
		const headingMatch = /^#\s+(.+)$/m.exec(input.content);
		title = headingMatch?.[1]?.trim() ?? '';
		text = normalizeWhitespace(input.content);
	}

	// Preserve offsets in the normalized text even when ignoring examples.
	const orderingText = text.replace(CLIENT_EXAMPLES, (list) => ' '.repeat(list.length));
	const claudeMatch = findMatchingPatterns(text, CLAUDE_PATTERNS, orderingText);
	const openHarnessMatch = findMatchingPatterns(text, OPEN_HARNESS_DEFINITIONS, orderingText);
	const openStandardMatch = findMatchingPatterns(text, OPEN_STANDARD_PATTERNS);
	const openOrderingStandards = OPEN_STANDARD_PATTERNS.filter((def) =>
		OPEN_ORDERING_STANDARD_IDS.has(def.id)
	);
	const openOrderingStandardMatch = findMatchingPatterns(text, openOrderingStandards);
	const proprietaryMatch = findMatchingPatterns(text, PROPRIETARY_NON_CLAUDE_HARNESSES);

	// An unqualified skills install lets the user choose their agent. Do not
	// infer neutrality for commands with flags such as "--agent claude-code".
	const skillInstall =
		/\bnpx\s+skills(?:@latest)?\s+add\s+[\w.-]+\/[\w./-]+(?=\s|`|$)(?!\s+-)/i.exec(text)?.index;

	const combinedOpenOffsets = [
		openHarnessMatch.setupOffset,
		openOrderingStandardMatch.earliestOffset,
		skillInstall ?? null
	].filter((offset): offset is number => offset !== null);
	const firstOpenOffset = combinedOpenOffsets.length > 0 ? Math.min(...combinedOpenOffsets) : null;

	const skillFirst =
		skillInstall === firstOpenOffset &&
		(claudeMatch.setupOffset === null || skillInstall < claudeMatch.setupOffset);

	const defaultTabHarness = tabGroups[0]?.activeItem ?? tabGroups[0]?.firstItem ?? null;
	const tab = tabPreference(defaultTabHarness ?? '');
	const hasAgentOrMcpContext =
		tabGroups.length > 0 ||
		install !== undefined ||
		AGENT_CONTEXT_REGEX.test(text) ||
		skillInstall !== undefined ||
		openHarnessMatch.labels.length > 0 ||
		claudeMatch.labels.length > 0 ||
		claudeCtas.length > 0 ||
		openOrderingStandardMatch.labels.length > 0;

	const hasOpenSignals =
		firstOpenOffset !== null ||
		tabGroups.some((group) => group.hasOpenAlternative) ||
		install === 'open';
	const hasClaudeSignals =
		claudeMatch.setupOffset !== null ||
		claudeCtas.length > 0 ||
		tabGroups.some((group) => group.items.some((label) => CLAUDE_LABEL_REGEX.test(label)));

	const ordering = classifyPageOrdering({
		hasAgentOrMcpContext,
		hasClaudeSignals,
		hasOpenSignals,
		firstClaudeOffset: claudeMatch.setupOffset,
		firstOpenOffset,
		preference: tab ?? install
	});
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
		...(githubPageSource ? { githubPageSource } : {}),
		...(githubSources.size ? { githubSources: [...githubSources] } : {}),
		hasAgentOrMcpContext,
		mentionsClaude: mentionsClaude || /claude/i.test(text),
		claudeSignals: claudeMatch.labels,
		openHarnessSignals: openHarnessMatch.labels,
		openStandardSignals: openStandardMatch.labels,
		otherProprietarySignals: proprietaryMatch.labels,
		claudeCtas,
		tabGroups,
		firstClaudeOffset: claudeMatch.setupOffset,
		firstOpenOffset,
		firstDetectedHarness,
		defaultTabHarness,
		orderingSignal:
			ordering === 'no-agent-docs'
				? undefined
				: tab
					? 'tab'
					: install || skillFirst
						? 'install'
						: 'text',
		ordering
	};
}

export function aggregateHarnessAudit(pages: ReadonlyArray<PageHarnessAudit>): HarnessAuditSummary {
	const agentDocsPages = pages.filter((page) => page.ordering !== 'no-agent-docs');
	const claudeOnlyPages = agentDocsPages.filter((page) => page.ordering === 'claude-only').length;
	const claudeFirstPages = agentDocsPages.filter((page) => page.ordering === 'claude-first').length;
	const openFirstPages = agentDocsPages.filter((page) => page.ordering === 'open-first').length;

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

	// The requested URL is labelled "homepage" even for a deep link. Only
	// consult the crawl for ordering if the requested page has no preference.
	const docs = agentDocsPages.filter((page) => page.source === 'docs');
	const priority =
		agentDocsPages.find((page) => page.source === 'homepage') ??
		docs.find((page) => page.orderingSignal === 'tab') ??
		docs.find((page) => page.orderingSignal === 'install') ??
		docs.find((page) => page.ordering === 'open-first' || page.ordering === 'claude-first') ??
		docs[0] ??
		agentDocsPages[0];

	return {
		status: priority?.ordering ?? 'no-agent-docs',
		priorityPageUrl: priority?.url,
		firstDetectedHarness: priority
			? priority.firstDetectedHarness
			: (pages.find((p) => p.firstDetectedHarness)?.firstDetectedHarness ?? null),
		defaultTabHarness: priority?.defaultTabHarness ?? null,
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

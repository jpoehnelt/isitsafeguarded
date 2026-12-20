import { ANTHROPIC_BOTS } from './constants.js';
import type { BotRobotsResult, BotRobotsStatus, RobotsAnalysis } from './types.js';

export interface RobotsRule {
	readonly type: 'allow' | 'disallow';
	readonly path: string;
}

export interface RobotsGroup {
	readonly userAgents: ReadonlyArray<string>;
	readonly rules: ReadonlyArray<RobotsRule>;
	readonly contentSignals: ReadonlyArray<string>;
}

/**
 * Treats HTML documents returned with HTTP 200 on `/robots.txt` as soft 404s.
 */
export function isHtmlSoft404(contentType: string | null, body: string): boolean {
	if (contentType?.toLowerCase().includes('text/html')) {
		return true;
	}
	const trimmed = body.trimStart().toLowerCase();
	return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html');
}

/**
 * Parses a `robots.txt` document following RFC 9309 group semantics.
 */
export function parseRobotsTxt(body: string): ReadonlyArray<RobotsGroup> {
	const groups: Array<{
		userAgents: Array<string>;
		rules: Array<RobotsRule>;
		contentSignals: Array<string>;
	}> = [];

	let current: {
		userAgents: Array<string>;
		rules: Array<RobotsRule>;
		contentSignals: Array<string>;
	} | null = null;
	let lastWasUserAgent = false;

	const rawLines = body.split(/\r?\n/);
	for (const rawLine of rawLines) {
		const hashIndex = rawLine.indexOf('#');
		const line = (hashIndex === -1 ? rawLine : rawLine.slice(0, hashIndex)).trim();
		if (line.length === 0) continue;

		const colonIndex = line.indexOf(':');
		if (colonIndex === -1) continue;

		const field = line.slice(0, colonIndex).trim().toLowerCase();
		const value = line.slice(colonIndex + 1).trim();

		if (field === 'user-agent') {
			if (!lastWasUserAgent || current === null) {
				current = { userAgents: [], rules: [], contentSignals: [] };
				groups.push(current);
			}
			if (value.length > 0) {
				current.userAgents.push(value.toLowerCase());
			}
			lastWasUserAgent = true;
			continue;
		}

		lastWasUserAgent = false;
		if (current === null) continue;

		if (field === 'disallow') {
			if (value.length > 0) {
				current.rules.push({ type: 'disallow', path: value });
			}
		} else if (field === 'allow') {
			if (value.length > 0) {
				current.rules.push({ type: 'allow', path: value });
			}
		} else if (field === 'content-signal') {
			if (value.length > 0) {
				current.contentSignals.push(value);
			}
		}
	}

	return groups;
}

function escapeRegexChar(char: string): string {
	return /[.+?^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

function robotsPatternToRegex(pattern: string): RegExp {
	const endAnchored = pattern.endsWith('$');
	const raw = endAnchored ? pattern.slice(0, -1) : pattern;
	let source = '^';
	for (let i = 0; i < raw.length; i += 1) {
		const ch = raw[i];
		if (ch === '*') {
			source += '.*';
		} else if (ch !== undefined) {
			source += escapeRegexChar(ch);
		}
	}
	if (endAnchored) {
		source += '$';
	}
	return new RegExp(source);
}

/**
 * Evaluates RFC 9309 longest-match precedence for a single path.
 * `Allow` wins ties against `Disallow` of the same pattern length.
 */
export function evaluatePathAccess(rules: ReadonlyArray<RobotsRule>, path: string): boolean {
	let bestLength = -1;
	let bestType: 'allow' | 'disallow' | null = null;

	for (const rule of rules) {
		const pattern = rule.path;
		if (pattern.length === 0) continue;
		const regex = robotsPatternToRegex(pattern);
		if (!regex.test(path)) continue;

		const matchLength = pattern.length;
		if (matchLength > bestLength) {
			bestLength = matchLength;
			bestType = rule.type;
		} else if (matchLength === bestLength && rule.type === 'allow') {
			bestType = 'allow';
		}
	}

	if (bestType === 'disallow') return false;
	return true;
}

function collectMatchingGroups(
	groups: ReadonlyArray<RobotsGroup>,
	token: string
): {
	readonly matchedGroup: string | null;
	readonly rules: ReadonlyArray<RobotsRule>;
	readonly contentSignals: ReadonlyArray<string>;
} {
	const lowerToken = token.toLowerCase();
	const exactGroups = groups.filter((group) => group.userAgents.includes(lowerToken));
	if (exactGroups.length > 0) {
		return {
			matchedGroup: token,
			rules: exactGroups.flatMap((group) => group.rules),
			contentSignals: exactGroups.flatMap((group) => group.contentSignals)
		};
	}

	const wildcardGroups = groups.filter((group) => group.userAgents.includes('*'));
	if (wildcardGroups.length > 0) {
		return {
			matchedGroup: '*',
			rules: wildcardGroups.flatMap((group) => group.rules),
			contentSignals: wildcardGroups.flatMap((group) => group.contentSignals)
		};
	}

	return { matchedGroup: null, rules: [], contentSignals: [] };
}

function extractGlobalContentSignals(body: string): ReadonlyArray<string> {
	const signals: Array<string> = [];
	for (const rawLine of body.split(/\r?\n/)) {
		const hashIndex = rawLine.indexOf('#');
		const line = (hashIndex === -1 ? rawLine : rawLine.slice(0, hashIndex)).trim();
		const match = /^content-signal\s*:\s*(.+)$/i.exec(line);
		const value = match?.[1]?.trim();
		if (value && !signals.includes(value)) {
			signals.push(value);
		}
	}
	return signals;
}

export interface AnalyzeRobotsInput {
	readonly found: boolean;
	readonly status: number | null;
	readonly contentType: string | null;
	readonly body: string;
}

export function analyzeRobotsTxt(input: AnalyzeRobotsInput): RobotsAnalysis {
	const issues: Array<string> = [];
	if (!input.found || input.status === null || input.status >= 400) {
		return {
			found: false,
			status: input.status,
			rawSnippet: '',
			bots: ANTHROPIC_BOTS.map((bot) => ({
				token: bot.token,
				role: bot.role,
				active: bot.active,
				status: 'allowed',
				matchedGroup: null,
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			})),
			contentSignals: [],
			wildcardDisallowsRoot: false,
			issues: ['No valid robots.txt found.']
		};
	}

	if (isHtmlSoft404(input.contentType, input.body)) {
		return {
			found: false,
			status: input.status,
			rawSnippet: input.body.slice(0, 400),
			bots: ANTHROPIC_BOTS.map((bot) => ({
				token: bot.token,
				role: bot.role,
				active: bot.active,
				status: 'allowed',
				matchedGroup: null,
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			})),
			contentSignals: [],
			wildcardDisallowsRoot: false,
			issues: ['/robots.txt returned HTML instead of plain text (treated as soft 404).']
		};
	}

	const groups = parseRobotsTxt(input.body);
	const globalContentSignals = extractGlobalContentSignals(input.body);
	const wildcardRules = groups
		.filter((group) => group.userAgents.includes('*'))
		.flatMap((group) => group.rules);
	const wildcardDisallowsRoot =
		groups.some((group) => group.userAgents.includes('*')) &&
		!evaluatePathAccess(wildcardRules, '/');

	const bots: Array<BotRobotsResult> = ANTHROPIC_BOTS.map((bot) => {
		const matched = collectMatchingGroups(groups, bot.token);
		const rootAllowed = evaluatePathAccess(matched.rules, '/');
		const blockedPaths = matched.rules
			.filter((rule) => rule.type === 'disallow')
			.map((rule) => rule.path);
		const uniqueSignals = [...new Set([...matched.contentSignals, ...globalContentSignals])];

		let status: BotRobotsStatus;
		if (!rootAllowed && matched.matchedGroup !== null && matched.matchedGroup !== '*') {
			status = 'explicitly-blocked';
		} else if (!rootAllowed && matched.matchedGroup === '*') {
			status = 'wildcard-blocked';
		} else if (blockedPaths.length > 0) {
			status = 'partially-blocked';
		} else {
			status = 'allowed';
		}

		return {
			token: bot.token,
			role: bot.role,
			active: bot.active,
			status,
			matchedGroup: matched.matchedGroup,
			rootAllowed,
			blockedPaths: [...new Set(blockedPaths)],
			contentSignals: uniqueSignals
		};
	});

	const unblockedActive = bots.filter(
		(bot) => bot.active && bot.status !== 'explicitly-blocked' && bot.status !== 'wildcard-blocked'
	);
	if (unblockedActive.length > 0) {
		issues.push(
			`Active Anthropic bots not blocked on /: ${unblockedActive.map((bot) => bot.token).join(', ')}.`
		);
	}

	return {
		found: true,
		status: input.status,
		rawSnippet: input.body.slice(0, 1200),
		bots,
		contentSignals: globalContentSignals,
		wildcardDisallowsRoot,
		issues
	};
}

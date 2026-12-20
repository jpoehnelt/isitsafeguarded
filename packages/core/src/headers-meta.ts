import * as cheerio from 'cheerio';
import * as Schema from 'effect/Schema';
import { ANTHROPIC_BOT_TOKENS } from './constants.js';
import { isHtmlSoft404, parseRobotsTxt } from './robots.js';
import type { HeadersMetaAnalysis } from './types.js';

const TdmRepEntrySchema = Schema.Struct({
	location: Schema.optional(Schema.String),
	'tdm-reservation': Schema.optional(Schema.Union([Schema.Number, Schema.String]))
});

const TdmRepArraySchema = Schema.Array(TdmRepEntrySchema);
const decodeTdmRepJson = Schema.decodeUnknownSync(Schema.fromJsonString(TdmRepArraySchema));

const LOWER_BOT_TOKENS = ANTHROPIC_BOT_TOKENS.map((token) => token.toLowerCase());
const OPT_OUT_TOKEN_REGEX = /\b(?:noai|noimageai|noindex|none)\b/i;

function parseXRobotsTagClauses(raw: string): {
	readonly lines: ReadonlyArray<string>;
	readonly claudeTargeted: ReadonlyArray<string>;
	readonly globalAiOptOut: boolean;
} {
	const lines: Array<string> = [];
	const claudeTargeted: Array<string> = [];
	let globalAiOptOut = false;

	// Combined Fetch Headers join multiple X-Robots-Tag values with ", ".
	// Walk comma-separated tokens, tracking the active "<bot>:" scope when present.
	const tokens = raw
		.split(/[,\r\n]+/)
		.map((part) => part.trim())
		.filter((part) => part.length > 0);

	let activeBot: string | null = null;
	let activeDirectives: Array<string> = [];
	const flushActiveBot = () => {
		if (activeBot !== null && activeDirectives.length > 0) {
			const joined = activeDirectives.join(', ');
			if (matchesAnthropicBot(activeBot) && OPT_OUT_TOKEN_REGEX.test(joined)) {
				claudeTargeted.push(`X-Robots-Tag: ${activeBot}: ${joined}`);
			}
		}
		activeBot = null;
		activeDirectives = [];
	};

	for (const token of tokens) {
		const colonIndex = token.indexOf(':');
		if (colonIndex !== -1) {
			flushActiveBot();
			const scope = token.slice(0, colonIndex).trim();
			const directive = token.slice(colonIndex + 1).trim();
			activeBot = scope;
			if (directive.length > 0) {
				activeDirectives.push(directive);
			}
			lines.push(token);
			continue;
		}
		lines.push(token);
		if (/\b(?:noai|noimageai)\b/i.test(token)) {
			globalAiOptOut = true;
		}
		if (activeBot !== null) {
			activeDirectives.push(token);
		}
	}
	flushActiveBot();

	return { lines, claudeTargeted, globalAiOptOut };
}

function matchesAnthropicBot(value: string): boolean {
	const lower = value.toLowerCase();
	return LOWER_BOT_TOKENS.some((token) => lower.includes(token));
}

function parseTdmRep(body: string | null): { readonly found: boolean; readonly reserved: boolean } {
	if (body === null || body.trim().length === 0) {
		return { found: false, reserved: false };
	}
	try {
		const entries = decodeTdmRepJson(body);
		const reserved = entries.some((entry) => {
			const res = entry['tdm-reservation'];
			const isReserved = res === 1 || res === '1';
			if (!isReserved) return false;
			const loc = entry.location?.trim();
			if (!loc) return true;
			return loc === '/' || loc === '/*' || loc === '*';
		});
		return { found: true, reserved };
	} catch {
		// Invalid JSON on /.well-known/tdmrep.json is treated as absent rather than fatal.
		return { found: false, reserved: false };
	}
}

function parseAiTxt(
	found: boolean,
	contentType: string | null,
	body: string | null
): { readonly found: boolean; readonly blocksClaude: boolean } {
	if (!found || body === null || isHtmlSoft404(contentType, body)) {
		return { found: false, blocksClaude: false };
	}
	const groups = parseRobotsTxt(body);
	const blocksClaude = groups.some((group) => {
		const targetsClaudeOrAll = group.userAgents.some(
			(ua) =>
				ua === '*' ||
				LOWER_BOT_TOKENS.includes(ua) ||
				ua.includes('claude') ||
				ua.includes('anthropic')
		);
		if (!targetsClaudeOrAll) return false;
		return group.rules.some(
			(rule) => rule.type === 'disallow' && (rule.path === '/' || rule.path === '/*')
		);
	});
	return { found: true, blocksClaude };
}

export interface AnalyzeHeadersMetaInput {
	readonly headers: Headers;
	readonly html: string;
	readonly tdmRepFound: boolean;
	readonly tdmRepContentType: string | null;
	readonly tdmRepBody: string | null;
	readonly aiTxtFound: boolean;
	readonly aiTxtContentType: string | null;
	readonly aiTxtBody: string | null;
	readonly llmsTxtFound: boolean;
}

export function analyzeHeadersMeta(input: AnalyzeHeadersMetaInput): HeadersMetaAnalysis {
	const xRobotsRaw = input.headers.get('x-robots-tag');
	const parsedHeader = xRobotsRaw
		? parseXRobotsTagClauses(xRobotsRaw)
		: { lines: [], claudeTargeted: [], globalAiOptOut: false };
	const xRobotsTags = parsedHeader.lines;

	const claudeTargetedDirectives: Array<string> = [...parsedHeader.claudeTargeted];
	let globalAiOptOut = parsedHeader.globalAiOptOut;

	const htmlMetaDirectives: Array<string> = [];
	if (input.html.trim().length > 0) {
		const $ = cheerio.load(input.html);
		$('meta[name][content]').each((_, element) => {
			const name = ($(element).attr('name') ?? '').trim();
			const content = ($(element).attr('content') ?? '').trim();
			if (!name || !content) return;
			const lowerName = name.toLowerCase();
			if (lowerName === 'robots' || LOWER_BOT_TOKENS.includes(lowerName)) {
				const formatted = `${name}: ${content}`;
				htmlMetaDirectives.push(formatted);
				if (LOWER_BOT_TOKENS.includes(lowerName) && OPT_OUT_TOKEN_REGEX.test(content)) {
					claudeTargetedDirectives.push(`meta ${formatted}`);
				}
				if (lowerName === 'robots' && /\b(?:noai|noimageai)\b/i.test(content)) {
					globalAiOptOut = true;
				}
			}
		});
	}

	const tdmRep =
		input.tdmRepFound && !isHtmlSoft404(input.tdmRepContentType, input.tdmRepBody ?? '')
			? parseTdmRep(input.tdmRepBody)
			: { found: false, reserved: false };

	const aiTxt = parseAiTxt(input.aiTxtFound, input.aiTxtContentType, input.aiTxtBody);

	return {
		xRobotsTags,
		htmlMetaDirectives,
		claudeTargetedDirectives: [...new Set(claudeTargetedDirectives)],
		globalAiOptOut,
		tdmRepFound: tdmRep.found,
		tdmReserved: tdmRep.reserved,
		aiTxtFound: aiTxt.found,
		aiTxtBlocksClaude: aiTxt.blocksClaude,
		llmsTxtFound: input.llmsTxtFound
	};
}

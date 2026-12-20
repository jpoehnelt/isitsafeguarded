import { ANTHROPIC_BOTS } from './constants.js';
import type {
	BotProbeResult,
	CheckResult,
	CheckStatus,
	HarnessAuditSummary,
	HeadersMetaAnalysis,
	PillarScore,
	RemediationItem,
	RobotsAnalysis,
	ScanGrade,
	ScanVerdict
} from './types.js';

export interface ScoringInput {
	readonly robots: RobotsAnalysis;
	readonly probes: ReadonlyArray<BotProbeResult>;
	readonly headersMeta: HeadersMetaAnalysis;
	readonly harnessAudit: HarnessAuditSummary;
	readonly probesRequested: boolean;
}

export interface ScoringOutput {
	readonly score: number;
	readonly maxScore: number;
	readonly grade: ScanGrade;
	readonly verdict: ScanVerdict;
	readonly summary: string;
	readonly pillars: ReadonlyArray<PillarScore>;
	readonly checks: ReadonlyArray<CheckResult>;
	readonly remediations: ReadonlyArray<RemediationItem>;
}

const ROBOTS_SNIPPET = `${ANTHROPIC_BOTS.map((bot) => `User-agent: ${bot.token}\nDisallow: /`).join('\n\n')}

Content-Signal: ai-train=no, search=no, ai-input=no`;

const WAF_SNIPPET = `# Cloudflare WAF Custom Rule (Block)
(http.user_agent contains "ClaudeBot") or
(http.user_agent contains "Claude-User") or
(http.user_agent contains "Claude-SearchBot") or
(http.user_agent contains "anthropic-ai") or
(http.user_agent contains "Claude-Web")

# nginx server block
if ($http_user_agent ~* "(ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|Claude-Web)") {
    return 403;
}`;

const HEADERS_SNIPPET = `# HTTP response header
X-Robots-Tag: ClaudeBot: noindex, nofollow, noai, Claude-User: noindex, nofollow, noai, Claude-SearchBot: noindex, nofollow, noai, anthropic-ai: noindex, nofollow, noai

<!-- HTML head fallback -->
<meta name="ClaudeBot" content="noindex, nofollow, noai" />
<meta name="Claude-User" content="noindex, nofollow, noai" />
<meta name="Claude-SearchBot" content="noindex, nofollow, noai" />`;

const HARNESS_SNIPPET = `# Generic MCP config (.mcp.json) - works across open-source harnesses
{
  "mcpServers": {
    "example": {
      "type": "http",
      "url": "https://example.com/mcp"
    }
  }
}

# Repository instructions
Use AGENTS.md and .agents/skills/<name>/SKILL.md instead of CLAUDE.md or .claude/.
List generic .mcp.json, OpenCode, Goose, Cline, Roo Code, or Aider before any proprietary client.`;

function computeGrade(score: number): ScanGrade {
	if (score >= 90) return 'A';
	if (score >= 80) return 'B';
	if (score >= 65) return 'C';
	if (score >= 45) return 'D';
	return 'F';
}

function computeVerdict(input: {
	readonly score: number;
	readonly robotsStatus: CheckStatus;
	readonly harnessStatus: CheckStatus;
}): ScanVerdict {
	if (input.score >= 80 && input.robotsStatus !== 'fail' && input.harnessStatus !== 'fail') {
		return 'safeguarded';
	}
	if (input.score >= 50) return 'partial';
	return 'exposed';
}

function scoreRobots(robots: RobotsAnalysis): CheckResult {
	const maxScore = 30;
	if (!robots.found) {
		return {
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'fail',
			score: 0,
			maxScore,
			summary: 'No valid robots.txt was found, so all Anthropic bots are allowed.',
			details: robots.issues
		};
	}

	const activeBots = robots.bots.filter((bot) => bot.active);
	const legacyBots = robots.bots.filter((bot) => !bot.active);
	const activeBlocked = activeBots.filter(
		(bot) => bot.status === 'explicitly-blocked' || bot.status === 'wildcard-blocked'
	);
	const activeExplicit = activeBots.filter((bot) => bot.status === 'explicitly-blocked');
	const legacyBlocked = legacyBots.filter(
		(bot) => bot.status === 'explicitly-blocked' || bot.status === 'wildcard-blocked'
	);

	const activePoints = Math.round((activeBlocked.length / activeBots.length) * 20);
	const explicitBonus =
		activeExplicit.length === activeBots.length
			? 5
			: Math.round((activeExplicit.length / activeBots.length) * 4);
	const legacyPoints = Math.round((legacyBlocked.length / legacyBots.length) * 5);
	const score = Math.min(maxScore, activePoints + explicitBonus + legacyPoints);

	const details = robots.bots.map(
		(bot) =>
			`${bot.token} (${bot.role}): ${bot.status}${bot.matchedGroup ? ` via User-agent: ${bot.matchedGroup}` : ''}`
	);
	if (robots.contentSignals.length > 0) {
		details.push(`Content-Signal: ${robots.contentSignals.join(' | ')}`);
	}

	if (activeBlocked.length === activeBots.length && legacyBlocked.length === legacyBots.length) {
		return {
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'pass',
			score,
			maxScore,
			summary:
				activeExplicit.length === activeBots.length
					? 'All 5 Anthropic bots are explicitly blocked in robots.txt.'
					: 'All 5 Anthropic bots are blocked in robots.txt (some via wildcard *).',
			details
		};
	}

	if (activeBlocked.length > 0 || legacyBlocked.length > 0) {
		return {
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'warn',
			score,
			maxScore,
			summary: `${activeBlocked.length}/${activeBots.length} active and ${legacyBlocked.length}/${legacyBots.length} legacy Anthropic bots blocked.`,
			details: [...details, ...robots.issues]
		};
	}

	return {
		id: 'robots-txt-bots',
		category: 'bot-blocking',
		title: 'robots.txt blocks Anthropic bots',
		status: 'fail',
		score,
		maxScore,
		summary: 'robots.txt exists but allows all Anthropic crawlers and fetchers.',
		details: [...details, ...robots.issues]
	};
}

function scoreProbes(
	probes: ReadonlyArray<BotProbeResult>,
	probesRequested: boolean
): { readonly check: CheckResult; readonly counted: boolean } {
	const maxScore = 20;
	if (!probesRequested || probes.length === 0) {
		return {
			counted: false,
			check: {
				id: 'live-ua-probes',
				category: 'bot-blocking',
				title: 'Live Claude User-Agent probes',
				status: 'info',
				score: 0,
				maxScore: 0,
				summary: 'Live User-Agent probes were skipped.',
				details: []
			}
		};
	}

	const measurable = probes.filter(
		(probe) =>
			probe.status === 'blocked' || probe.status === 'challenged' || probe.status === 'allowed'
	);
	const details = probes.map(
		(probe) =>
			`${probe.token}: ${probe.status}${probe.httpStatus !== null ? ` (HTTP ${probe.httpStatus})` : ''} - ${probe.reason}`
	);

	if (measurable.length === 0) {
		return {
			counted: false,
			check: {
				id: 'live-ua-probes',
				category: 'bot-blocking',
				title: 'Live Claude User-Agent probes',
				status: 'info',
				score: 0,
				maxScore: 0,
				summary:
					'Live probes were inconclusive because the baseline homepage request was not reachable or already challenged.',
				details
			}
		};
	}

	const blocked = measurable.filter(
		(probe) => probe.status === 'blocked' || probe.status === 'challenged'
	);
	const score = Math.round((blocked.length / measurable.length) * maxScore);

	if (blocked.length === measurable.length) {
		return {
			counted: true,
			check: {
				id: 'live-ua-probes',
				category: 'bot-blocking',
				title: 'Live Claude User-Agent probes',
				status: 'pass',
				score,
				maxScore,
				summary: `Server blocked or challenged ${blocked.length}/${measurable.length} Claude User-Agent probes.`,
				details
			}
		};
	}

	if (blocked.length > 0) {
		return {
			counted: true,
			check: {
				id: 'live-ua-probes',
				category: 'bot-blocking',
				title: 'Live Claude User-Agent probes',
				status: 'warn',
				score,
				maxScore,
				summary: `Server blocked ${blocked.length}/${measurable.length} Claude User-Agent probes.`,
				details
			}
		};
	}

	return {
		counted: true,
		check: {
			id: 'live-ua-probes',
			category: 'bot-blocking',
			title: 'Live Claude User-Agent probes',
			status: 'fail',
			score,
			maxScore,
			summary: `Server allowed all ${measurable.length} Claude User-Agent probes.`,
			details
		}
	};
}

function scoreHeadersMeta(headersMeta: HeadersMetaAnalysis, robots: RobotsAnalysis): CheckResult {
	const maxScore = 10;
	let score = 0;
	const details: Array<string> = [];

	if (headersMeta.claudeTargetedDirectives.length > 0) {
		score += 5;
		details.push(...headersMeta.claudeTargetedDirectives);
	}
	if (headersMeta.globalAiOptOut) {
		score += 3;
		details.push('Global noai/noimageai directive present.');
	}
	const hasContentSignalNo = robots.contentSignals.some((signal) =>
		/\b(?:ai-train|ai-input)\s*=\s*no\b/i.test(signal)
	);
	const hasContentSignalYes = robots.contentSignals.some((signal) =>
		/\b(?:ai-train|ai-input)\s*=\s*yes\b/i.test(signal)
	);
	if (hasContentSignalNo) {
		score += 3;
		details.push(
			hasContentSignalYes
				? `robots.txt Content-Signal partially opts out of AI (${robots.contentSignals.join(' | ')}).`
				: 'robots.txt includes Content-Signal AI opt-out.'
		);
	} else if (hasContentSignalYes) {
		details.push(`robots.txt Content-Signal allows AI (${robots.contentSignals.join(' | ')}).`);
	}
	if (headersMeta.tdmReserved) {
		score += 2;
		details.push('/.well-known/tdmrep.json reserves TDM rights.');
	}
	if (headersMeta.aiTxtBlocksClaude) {
		score += 2;
		details.push('/ai.txt disallows Claude or all AI crawlers.');
	}

	const capped = Math.min(maxScore, score);
	if (details.length === 0) {
		details.push(
			'No X-Robots-Tag, meta noai, Content-Signal, tdmrep.json, or ai.txt restrictions found.'
		);
	}

	const status = capped >= 7 ? 'pass' : capped >= 3 ? 'warn' : 'fail';
	const summary =
		status === 'pass'
			? 'Response headers or policy files reinforce AI and Claude restrictions.'
			: status === 'warn'
				? 'Partial AI opt-out headers or policy files found, without explicit Claude directives.'
				: 'No HTTP header, meta tag, or policy file restricts Claude.';

	return {
		id: 'headers-meta-policy',
		category: 'bot-blocking',
		title: 'Headers, meta tags, and policy files',
		status,
		score: capped,
		maxScore,
		summary,
		details
	};
}

function scoreHarnessPriority(audit: HarnessAuditSummary): CheckResult {
	const maxScore = 20;
	const details: Array<string> = [];

	if (audit.firstDetectedHarness !== null) {
		details.push(`First detected harness: ${audit.firstDetectedHarness}`);
	}
	if (audit.defaultTabHarness !== null) {
		details.push(`Default install tab: ${audit.defaultTabHarness}`);
	}

	for (const group of audit.tabGroups) {
		if (group.claudeFirst) {
			details.push(
				`Claude-first tabs on ${group.pageUrl}: [${group.items.join(', ')}]${group.activeItem ? ` (active: ${group.activeItem})` : ''}`
			);
		}
	}
	for (const page of audit.pages) {
		if (page.ordering === 'claude-only' || page.ordering === 'claude-first') {
			details.push(
				`${page.url}: ${page.ordering} (Claude: ${page.claudeSignals.join(', ') || 'none'}; Open: ${page.openHarnessSignals.join(', ') || 'none'})`
			);
		}
	}

	if (audit.status === 'no-agent-docs') {
		return {
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'pass',
			score: maxScore,
			maxScore,
			summary: 'No Claude-specific MCP or agent setup instructions found across scanned pages.',
			details: [`Scanned ${audit.pagesScanned} page(s).`]
		};
	}

	if (audit.status === 'open-only') {
		return {
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'pass',
			score: maxScore,
			maxScore,
			summary:
				'Agent and MCP docs reference only open-source harnesses or vendor-neutral standards.',
			details:
				audit.detectedOpenHarnesses.length > 0
					? [`Open harnesses: ${audit.detectedOpenHarnesses.join(', ')}`]
					: [`Standards: ${audit.detectedOpenStandards.join(', ')}`]
		};
	}

	if (audit.status === 'open-first') {
		return {
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'pass',
			score: 16,
			maxScore,
			summary: 'Open-source harnesses or vendor-neutral configs appear before Claude.',
			details: [
				`Open harnesses: ${audit.detectedOpenHarnesses.join(', ') || 'none'}`,
				`Claude patterns also present: ${audit.detectedClaudePatterns.join(', ') || 'none'}`
			]
		};
	}

	if (audit.status === 'claude-first') {
		return {
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'warn',
			score: 7,
			maxScore,
			summary: 'Claude is listed first or set as the default tab ahead of open-source harnesses.',
			details
		};
	}

	return {
		id: 'mcp-harness-priority',
		category: 'harness-neutrality',
		title: 'MCP and agent-harness priority',
		status: 'fail',
		score: 0,
		maxScore,
		summary:
			'Agent or MCP setup instructions mention Claude without open-source harness alternatives.',
		details
	};
}

function scoreOpenStandards(audit: HarnessAuditSummary): CheckResult {
	const maxScore = 12;
	const hasClaudeFiles = audit.detectedClaudePatterns.some(
		(pattern) =>
			pattern === 'CLAUDE.md' ||
			pattern === '.claude/' ||
			pattern === '.claude.json' ||
			pattern === 'claude_desktop_config.json'
	);
	const hasOpenFiles = audit.detectedOpenStandards.some(
		(std) =>
			std === 'AGENTS.md' ||
			std === '.agents/' ||
			std === 'SKILL.md' ||
			std === 'agentskills.io' ||
			std === '.mcp.json / mcpServers'
	);

	const details: Array<string> = [];
	if (audit.detectedOpenStandards.length > 0) {
		details.push(`Open standards found: ${audit.detectedOpenStandards.join(', ')}`);
	}
	if (hasClaudeFiles) {
		const claudeFiles = audit.detectedClaudePatterns.filter(
			(pattern) =>
				pattern === 'CLAUDE.md' ||
				pattern === '.claude/' ||
				pattern === '.claude.json' ||
				pattern === 'claude_desktop_config.json'
		);
		details.push(`Claude-specific files found: ${claudeFiles.join(', ')}`);
	}

	if (!hasClaudeFiles && hasOpenFiles) {
		return {
			id: 'open-agent-standards',
			category: 'harness-neutrality',
			title: 'Open agent standards vs Claude files',
			status: 'pass',
			score: maxScore,
			maxScore,
			summary: 'Uses vendor-neutral agent files without Claude-only config paths.',
			details
		};
	}

	if (!hasClaudeFiles && !hasOpenFiles) {
		return {
			id: 'open-agent-standards',
			category: 'harness-neutrality',
			title: 'Open agent standards vs Claude files',
			status: 'pass',
			score: maxScore,
			maxScore,
			summary:
				'No Claude-specific config files (CLAUDE.md, .claude/, claude_desktop_config.json) detected.',
			details:
				details.length > 0 ? details : ['Scanned pages do not prescribe Claude-only config paths.']
		};
	}

	if (hasClaudeFiles && hasOpenFiles) {
		return {
			id: 'open-agent-standards',
			category: 'harness-neutrality',
			title: 'Open agent standards vs Claude files',
			status: 'warn',
			score: 6,
			maxScore,
			summary: 'Documents both open agent standards and Claude-specific config files.',
			details
		};
	}

	return {
		id: 'open-agent-standards',
		category: 'harness-neutrality',
		title: 'Open agent standards vs Claude files',
		status: 'fail',
		score: 0,
		maxScore,
		summary:
			'Uses Claude-specific config files without AGENTS.md, .agents/, SKILL.md, or generic .mcp.json.',
		details
	};
}

function scoreClaudePromotion(audit: HarnessAuditSummary): CheckResult {
	const maxScore = 8;
	const ctaCount = audit.claudeCtas.length;
	const details = audit.claudeCtas.map(
		(cta) => `${cta.pageUrl}: "${cta.label}"${cta.href ? ` (${cta.href})` : ''}`
	);

	if (ctaCount === 0) {
		return {
			id: 'claude-promotion',
			category: 'harness-neutrality',
			title: 'Claude install buttons and deep links',
			status: 'pass',
			score: maxScore,
			maxScore,
			summary: 'No "Add to Claude" buttons or claude:// deep links found.',
			details: []
		};
	}

	const hasOpen = audit.detectedOpenHarnesses.length > 0;
	if (hasOpen) {
		return {
			id: 'claude-promotion',
			category: 'harness-neutrality',
			title: 'Claude install buttons and deep links',
			status: 'warn',
			score: 3,
			maxScore,
			summary: `Found ${ctaCount} Claude install CTA(s) alongside open-source harness mentions.`,
			details
		};
	}

	return {
		id: 'claude-promotion',
		category: 'harness-neutrality',
		title: 'Claude install buttons and deep links',
		status: 'fail',
		score: 0,
		maxScore,
		summary: `Found ${ctaCount} Claude install CTA(s) with no open-source harness alternatives.`,
		details
	};
}

export function computeScoreAndRemediations(input: ScoringInput): ScoringOutput {
	const robotsCheck = scoreRobots(input.robots);
	const probeOutcome = scoreProbes(input.probes, input.probesRequested);
	const headersCheck = scoreHeadersMeta(input.headersMeta, input.robots);
	const harnessCheck = scoreHarnessPriority(input.harnessAudit);
	const standardsCheck = scoreOpenStandards(input.harnessAudit);
	const ctaCheck = scoreClaudePromotion(input.harnessAudit);

	const checks: ReadonlyArray<CheckResult> = [
		robotsCheck,
		probeOutcome.check,
		headersCheck,
		harnessCheck,
		standardsCheck,
		ctaCheck
	];

	const botBlockingScore = robotsCheck.score + probeOutcome.check.score + headersCheck.score;
	const botBlockingMax = robotsCheck.maxScore + probeOutcome.check.maxScore + headersCheck.maxScore;

	const harnessScore = harnessCheck.score + standardsCheck.score + ctaCheck.score;
	const harnessMax = harnessCheck.maxScore + standardsCheck.maxScore + ctaCheck.maxScore;

	const rawTotal = botBlockingScore + harnessScore;
	const rawMax = botBlockingMax + harnessMax;
	const normalizedScore = rawMax > 0 ? Math.round((rawTotal / rawMax) * 100) : 0;

	const grade = computeGrade(normalizedScore);
	const verdict = computeVerdict({
		score: normalizedScore,
		robotsStatus: robotsCheck.status,
		harnessStatus: harnessCheck.status
	});

	const pillars: ReadonlyArray<PillarScore> = [
		{
			id: 'bot-blocking',
			label: 'Bot blocking',
			score: botBlockingScore,
			maxScore: botBlockingMax
		},
		{
			id: 'harness-neutrality',
			label: 'Harness neutrality',
			score: harnessScore,
			maxScore: harnessMax
		}
	];

	const remediations: Array<RemediationItem> = [];
	if (robotsCheck.status !== 'pass') {
		remediations.push({
			id: 'remediate-robots-txt',
			title: 'Block Anthropic bots in robots.txt',
			priority: 'high',
			language: 'text',
			summary: 'Disallow all five Anthropic user agents at / and add a Content-Signal opt-out.',
			snippet: ROBOTS_SNIPPET
		});
	}
	if (probeOutcome.counted && probeOutcome.check.status !== 'pass') {
		remediations.push({
			id: 'remediate-waf',
			title: 'Block Claude User-Agents at the edge or server',
			priority: 'high',
			language: 'text',
			summary:
				'robots.txt is advisory. Return HTTP 403 for Anthropic crawler User-Agents in Cloudflare WAF or nginx.',
			snippet: WAF_SNIPPET
		});
	}
	if (headersCheck.status !== 'pass') {
		remediations.push({
			id: 'remediate-headers',
			title: 'Add Claude-specific X-Robots-Tag and meta tags',
			priority: 'medium',
			language: 'html',
			summary: 'Emit X-Robots-Tag headers on every response and add fallback meta tags in HTML.',
			snippet: HEADERS_SNIPPET
		});
	}
	if (
		harnessCheck.status !== 'pass' ||
		standardsCheck.status !== 'pass' ||
		ctaCheck.status !== 'pass'
	) {
		remediations.push({
			id: 'remediate-harness-neutrality',
			title: 'Put generic MCP and open harnesses first',
			priority: 'medium',
			language: 'text',
			summary:
				'Replace Claude-only configs and default tabs with AGENTS.md, .mcp.json, and open-source harnesses first.',
			snippet: HARNESS_SNIPPET
		});
	}

	const summary =
		verdict === 'safeguarded'
			? 'Site blocks Anthropic bots and avoids prioritizing Claude over open-source harnesses.'
			: verdict === 'partial'
				? 'Site has partial Anthropic bot restrictions or still surfaces Claude ahead of open-source harnesses.'
				: 'Site allows Anthropic bots or prioritizes Claude without open-source harness alternatives.';

	return {
		score: normalizedScore,
		maxScore: 100,
		grade,
		verdict,
		summary,
		pillars,
		checks,
		remediations
	};
}

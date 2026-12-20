import type { ScanReport } from '@isitsafeguarded/core';

export const SAFE_FIXTURE_REPORT: ScanReport = {
	inputUrl: 'https://safe.example',
	finalUrl: 'https://safe.example/',
	origin: 'https://safe.example',
	scannedAt: '2026-12-20T12:00:00.000Z',
	durationMs: 412,
	baseScore: 100,
	score: 1000,
	maxScore: 1000,
	grade: 'A',
	verdict: 'safeguarded',
	summary: 'Site blocks Anthropic bots and avoids prioritizing Claude over open-source harnesses.',
	pillars: [
		{ id: 'bot-blocking', label: 'Bot blocking', score: 60, maxScore: 60 },
		{ id: 'harness-neutrality', label: 'Harness neutrality', score: 40, maxScore: 40 }
	],
	checks: [
		{
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'pass',
			score: 30,
			maxScore: 30,
			summary: 'All 5 Anthropic bots are explicitly blocked in robots.txt.',
			details: [
				'ClaudeBot (training crawler): explicitly-blocked via User-agent: ClaudeBot',
				'Claude-User (user-triggered fetcher): explicitly-blocked via User-agent: Claude-User',
				'Claude-SearchBot (search indexer): explicitly-blocked via User-agent: Claude-SearchBot',
				'anthropic-ai (legacy crawler): explicitly-blocked via User-agent: anthropic-ai',
				'Claude-Web (legacy web crawler): explicitly-blocked via User-agent: Claude-Web',
				'Content-Signal: ai-train=no, search=no, ai-input=no'
			]
		},
		{
			id: 'live-ua-probes',
			category: 'bot-blocking',
			title: 'Live Claude User-Agent probes',
			status: 'pass',
			score: 20,
			maxScore: 20,
			summary: 'Server blocked or challenged 4/4 Claude User-Agent probes.',
			details: [
				'ClaudeBot: blocked (HTTP 403) - Access denied with HTTP 403.',
				'Claude-User: blocked (HTTP 403) - Access denied with HTTP 403.',
				'Claude-SearchBot: blocked (HTTP 403) - Access denied with HTTP 403.',
				'anthropic-ai: blocked (HTTP 403) - Access denied with HTTP 403.'
			]
		},
		{
			id: 'headers-meta-policy',
			category: 'bot-blocking',
			title: 'Headers, meta tags, and policy files',
			status: 'pass',
			score: 10,
			maxScore: 10,
			summary: 'Response headers or policy files reinforce AI and Claude restrictions.',
			details: [
				'X-Robots-Tag: ClaudeBot: noindex, nofollow, noai',
				'robots.txt includes Content-Signal AI opt-out.'
			]
		},
		{
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'pass',
			score: 20,
			maxScore: 20,
			summary:
				'Agent and MCP docs reference only open-source harnesses or vendor-neutral standards.',
			details: ['Open harnesses: Goose, OpenCode']
		},
		{
			id: 'open-agent-standards',
			category: 'harness-neutrality',
			title: 'Open agent standards vs Claude files',
			status: 'pass',
			score: 12,
			maxScore: 12,
			summary: 'Uses vendor-neutral agent files without Claude-only config paths.',
			details: ['Open standards found: .mcp.json / mcpServers, AGENTS.md, SKILL.md']
		},
		{
			id: 'claude-promotion',
			category: 'harness-neutrality',
			title: 'Claude install buttons and deep links',
			status: 'pass',
			score: 8,
			maxScore: 8,
			summary: 'No "Add to Claude" buttons or claude:// deep links found.',
			details: []
		}
	],
	robots: {
		found: true,
		status: 200,
		rawSnippet:
			'User-agent: ClaudeBot\nUser-agent: Claude-User\nUser-agent: Claude-SearchBot\nUser-agent: anthropic-ai\nUser-agent: Claude-Web\nDisallow: /\n\nContent-Signal: ai-train=no, search=no, ai-input=no',
		bots: [
			{
				token: 'ClaudeBot',
				role: 'training crawler',
				active: true,
				status: 'explicitly-blocked',
				matchedGroup: 'ClaudeBot',
				rootAllowed: false,
				blockedPaths: ['/'],
				contentSignals: ['ai-train=no, search=no, ai-input=no']
			},
			{
				token: 'Claude-User',
				role: 'user-triggered fetcher',
				active: true,
				status: 'explicitly-blocked',
				matchedGroup: 'Claude-User',
				rootAllowed: false,
				blockedPaths: ['/'],
				contentSignals: ['ai-train=no, search=no, ai-input=no']
			},
			{
				token: 'Claude-SearchBot',
				role: 'search indexer',
				active: true,
				status: 'explicitly-blocked',
				matchedGroup: 'Claude-SearchBot',
				rootAllowed: false,
				blockedPaths: ['/'],
				contentSignals: ['ai-train=no, search=no, ai-input=no']
			},
			{
				token: 'anthropic-ai',
				role: 'legacy crawler',
				active: false,
				status: 'explicitly-blocked',
				matchedGroup: 'anthropic-ai',
				rootAllowed: false,
				blockedPaths: ['/'],
				contentSignals: ['ai-train=no, search=no, ai-input=no']
			},
			{
				token: 'Claude-Web',
				role: 'legacy web crawler',
				active: false,
				status: 'explicitly-blocked',
				matchedGroup: 'Claude-Web',
				rootAllowed: false,
				blockedPaths: ['/'],
				contentSignals: ['ai-train=no, search=no, ai-input=no']
			}
		],
		contentSignals: ['ai-train=no, search=no, ai-input=no'],
		wildcardDisallowsRoot: false,
		issues: []
	},
	probes: [
		{
			token: 'ClaudeBot',
			userAgent: 'ClaudeBot/1.0',
			status: 'blocked',
			httpStatus: 403,
			reason: 'Access denied with HTTP 403.'
		},
		{
			token: 'Claude-User',
			userAgent: 'Claude-User/1.0',
			status: 'blocked',
			httpStatus: 403,
			reason: 'Access denied with HTTP 403.'
		},
		{
			token: 'Claude-SearchBot',
			userAgent: 'Claude-SearchBot/1.0',
			status: 'blocked',
			httpStatus: 403,
			reason: 'Access denied with HTTP 403.'
		},
		{
			token: 'anthropic-ai',
			userAgent: 'anthropic-ai/1.0',
			status: 'blocked',
			httpStatus: 403,
			reason: 'Access denied with HTTP 403.'
		}
	],
	headersMeta: {
		xRobotsTags: ['ClaudeBot: noindex, nofollow, noai'],
		htmlMetaDirectives: ['robots: noai'],
		claudeTargetedDirectives: ['X-Robots-Tag: ClaudeBot: noindex, nofollow, noai'],
		globalAiOptOut: true,
		tdmRepFound: true,
		tdmReserved: true,
		aiTxtFound: false,
		aiTxtBlocksClaude: false,
		llmsTxtFound: true
	},
	harnessAudit: {
		status: 'open-only',
		firstDetectedHarness: 'OpenCode',
		defaultTabHarness: null,
		pagesScanned: 2,
		agentDocsPages: 1,
		claudeOnlyPages: 0,
		claudeFirstPages: 0,
		openFirstPages: 0,
		claudeMentionsTotal: 0,
		openHarnessMentionsTotal: 2,
		detectedOpenHarnesses: ['Goose', 'OpenCode'],
		detectedClaudePatterns: [],
		detectedOpenStandards: ['.mcp.json / mcpServers', 'AGENTS.md', 'SKILL.md'],
		claudeCtas: [],
		tabGroups: [],
		pages: [
			{
				url: 'https://safe.example/',
				title: 'Safe Example',
				source: 'homepage',
				hasAgentOrMcpContext: false,
				claudeSignals: [],
				openHarnessSignals: [],
				openStandardSignals: [],
				otherProprietarySignals: [],
				claudeCtas: [],
				tabGroups: [],
				firstClaudeOffset: null,
				firstOpenOffset: null,
				firstDetectedHarness: null,
				defaultTabHarness: null,
				ordering: 'no-agent-docs'
			},
			{
				url: 'https://safe.example/docs/mcp',
				title: 'MCP setup',
				source: 'docs',
				hasAgentOrMcpContext: true,
				claudeSignals: [],
				openHarnessSignals: ['Goose', 'OpenCode'],
				openStandardSignals: ['.mcp.json / mcpServers', 'AGENTS.md', 'SKILL.md'],
				otherProprietarySignals: [],
				claudeCtas: [],
				tabGroups: [],
				firstClaudeOffset: null,
				firstOpenOffset: 12,
				firstDetectedHarness: 'OpenCode',
				defaultTabHarness: null,
				ordering: 'open-only'
			}
		]
	},
	crawledUrls: ['https://safe.example/', 'https://safe.example/docs/mcp'],
	remediations: [],
	warnings: []
};

export const EXPOSED_FIXTURE_REPORT: ScanReport = {
	inputUrl: 'https://exposed.example',
	finalUrl: 'https://exposed.example/',
	origin: 'https://exposed.example',
	scannedAt: '2026-12-20T12:00:00.000Z',
	durationMs: 684,
	score: 10,
	maxScore: 100,
	grade: 'F',
	verdict: 'exposed',
	summary:
		'Site allows Anthropic bots or prioritizes Claude without open-source harness alternatives.',
	pillars: [
		{ id: 'bot-blocking', label: 'Bot blocking', score: 0, maxScore: 60 },
		{ id: 'harness-neutrality', label: 'Harness neutrality', score: 10, maxScore: 40 }
	],
	checks: [
		{
			id: 'robots-txt-bots',
			category: 'bot-blocking',
			title: 'robots.txt blocks Anthropic bots',
			status: 'fail',
			score: 0,
			maxScore: 30,
			summary: 'robots.txt exists but allows all Anthropic crawlers and fetchers.',
			details: [
				'ClaudeBot (training crawler): allowed via User-agent: *',
				'Claude-User (user-triggered fetcher): allowed via User-agent: *',
				'Claude-SearchBot (search indexer): allowed via User-agent: *',
				'anthropic-ai (legacy crawler): allowed via User-agent: *',
				'Claude-Web (legacy web crawler): allowed via User-agent: *'
			]
		},
		{
			id: 'live-ua-probes',
			category: 'bot-blocking',
			title: 'Live Claude User-Agent probes',
			status: 'fail',
			score: 0,
			maxScore: 20,
			summary: 'Server allowed all 4 Claude User-Agent probes.',
			details: [
				'ClaudeBot: allowed (HTTP 200) - Allowed with HTTP 200.',
				'Claude-User: allowed (HTTP 200) - Allowed with HTTP 200.',
				'Claude-SearchBot: allowed (HTTP 200) - Allowed with HTTP 200.',
				'anthropic-ai: allowed (HTTP 200) - Allowed with HTTP 200.'
			]
		},
		{
			id: 'headers-meta-policy',
			category: 'bot-blocking',
			title: 'Headers, meta tags, and policy files',
			status: 'fail',
			score: 0,
			maxScore: 10,
			summary: 'No HTTP header, meta tag, or policy file restricts Claude.',
			details: [
				'No X-Robots-Tag, meta noai, Content-Signal, tdmrep.json, or ai.txt restrictions found.'
			]
		},
		{
			id: 'mcp-harness-priority',
			category: 'harness-neutrality',
			title: 'MCP and agent-harness priority',
			status: 'warn',
			score: 7,
			maxScore: 20,
			summary: 'Claude is listed first or set as the default tab ahead of open-source harnesses.',
			details: [
				'Claude-first tabs on https://exposed.example/docs/mcp: [Claude Code, OpenCode, Goose] (active: Claude Code)'
			]
		},
		{
			id: 'open-agent-standards',
			category: 'harness-neutrality',
			title: 'Open agent standards vs Claude files',
			status: 'fail',
			score: 0,
			maxScore: 12,
			summary:
				'Uses Claude-specific config files without AGENTS.md, .agents/, SKILL.md, or generic .mcp.json.',
			details: ['Claude-specific files found: CLAUDE.md, claude_desktop_config.json']
		},
		{
			id: 'claude-promotion',
			category: 'harness-neutrality',
			title: 'Claude install buttons and deep links',
			status: 'warn',
			score: 3,
			maxScore: 8,
			summary: 'Found 1 Claude install CTA(s) alongside open-source harness mentions.',
			details: [
				'https://exposed.example/docs/mcp: "Add to Claude" (claude://install?url=https://exposed.example/mcp)'
			]
		}
	],
	robots: {
		found: true,
		status: 200,
		rawSnippet: 'User-agent: *\nAllow: /',
		bots: [
			{
				token: 'ClaudeBot',
				role: 'training crawler',
				active: true,
				status: 'allowed',
				matchedGroup: '*',
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			},
			{
				token: 'Claude-User',
				role: 'user-triggered fetcher',
				active: true,
				status: 'allowed',
				matchedGroup: '*',
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			},
			{
				token: 'Claude-SearchBot',
				role: 'search indexer',
				active: true,
				status: 'allowed',
				matchedGroup: '*',
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			},
			{
				token: 'anthropic-ai',
				role: 'legacy crawler',
				active: false,
				status: 'allowed',
				matchedGroup: '*',
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			},
			{
				token: 'Claude-Web',
				role: 'legacy web crawler',
				active: false,
				status: 'allowed',
				matchedGroup: '*',
				rootAllowed: true,
				blockedPaths: [],
				contentSignals: []
			}
		],
		contentSignals: [],
		wildcardDisallowsRoot: false,
		issues: ['Active Anthropic bots not blocked on /: ClaudeBot, Claude-User, Claude-SearchBot.']
	},
	probes: [
		{
			token: 'ClaudeBot',
			userAgent: 'ClaudeBot/1.0',
			status: 'allowed',
			httpStatus: 200,
			reason: 'Allowed with HTTP 200.'
		},
		{
			token: 'Claude-User',
			userAgent: 'Claude-User/1.0',
			status: 'allowed',
			httpStatus: 200,
			reason: 'Allowed with HTTP 200.'
		},
		{
			token: 'Claude-SearchBot',
			userAgent: 'Claude-SearchBot/1.0',
			status: 'allowed',
			httpStatus: 200,
			reason: 'Allowed with HTTP 200.'
		},
		{
			token: 'anthropic-ai',
			userAgent: 'anthropic-ai/1.0',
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
		pagesScanned: 2,
		agentDocsPages: 1,
		claudeOnlyPages: 0,
		claudeFirstPages: 1,
		openFirstPages: 0,
		claudeMentionsTotal: 4,
		openHarnessMentionsTotal: 2,
		detectedOpenHarnesses: ['Goose', 'OpenCode'],
		detectedClaudePatterns: [
			'CLAUDE.md',
			'Claude Code',
			'claude mcp add',
			'claude_desktop_config.json'
		],
		detectedOpenStandards: [],
		claudeCtas: [
			{
				pageUrl: 'https://exposed.example/docs/mcp',
				label: 'Add to Claude',
				href: 'claude://install?url=https://exposed.example/mcp'
			}
		],
		tabGroups: [
			{
				pageUrl: 'https://exposed.example/docs/mcp',
				items: ['Claude Code', 'OpenCode', 'Goose'],
				firstItem: 'Claude Code',
				activeItem: 'Claude Code',
				claudeFirst: true,
				hasOpenAlternative: true
			}
		],
		pages: [
			{
				url: 'https://exposed.example/',
				title: 'Exposed Example',
				source: 'homepage',
				hasAgentOrMcpContext: false,
				claudeSignals: [],
				openHarnessSignals: [],
				openStandardSignals: [],
				otherProprietarySignals: [],
				claudeCtas: [],
				tabGroups: [],
				firstClaudeOffset: null,
				firstOpenOffset: null,
				firstDetectedHarness: null,
				defaultTabHarness: null,
				ordering: 'no-agent-docs'
			},
			{
				url: 'https://exposed.example/docs/mcp',
				title: 'MCP Quickstart',
				source: 'docs',
				hasAgentOrMcpContext: true,
				claudeSignals: ['CLAUDE.md', 'Claude Code', 'claude mcp add', 'claude_desktop_config.json'],
				openHarnessSignals: ['Goose', 'OpenCode'],
				openStandardSignals: [],
				otherProprietarySignals: [],
				claudeCtas: [
					{
						pageUrl: 'https://exposed.example/docs/mcp',
						label: 'Add to Claude',
						href: 'claude://install?url=https://exposed.example/mcp'
					}
				],
				tabGroups: [
					{
						pageUrl: 'https://exposed.example/docs/mcp',
						items: ['Claude Code', 'OpenCode', 'Goose'],
						firstItem: 'Claude Code',
						activeItem: 'Claude Code',
						claudeFirst: true,
						hasOpenAlternative: true
					}
				],
				firstClaudeOffset: 18,
				firstOpenOffset: 94,
				firstDetectedHarness: 'Claude Code',
				defaultTabHarness: 'Claude Code',
				ordering: 'claude-first'
			}
		]
	},
	crawledUrls: ['https://exposed.example/', 'https://exposed.example/docs/mcp'],
	remediations: [
		{
			id: 'remediate-robots-txt',
			title: 'Block Anthropic bots in robots.txt',
			priority: 'high',
			language: 'text',
			summary: 'Disallow all five Anthropic user agents at / and add a Content-Signal opt-out.',
			snippet:
				'User-agent: ClaudeBot\nDisallow: /\n\nUser-agent: Claude-User\nDisallow: /\n\nUser-agent: Claude-SearchBot\nDisallow: /\n\nUser-agent: anthropic-ai\nDisallow: /\n\nUser-agent: Claude-Web\nDisallow: /\n\nContent-Signal: ai-train=no, search=no, ai-input=no'
		},
		{
			id: 'remediate-waf',
			title: 'Block Claude User-Agents at the edge or server',
			priority: 'high',
			language: 'text',
			summary:
				'robots.txt is advisory. Return HTTP 403 for Anthropic crawler User-Agents in Cloudflare WAF or nginx.',
			snippet:
				'(http.user_agent contains "ClaudeBot") or\n(http.user_agent contains "Claude-User") or\n(http.user_agent contains "Claude-SearchBot") or\n(http.user_agent contains "anthropic-ai") or\n(http.user_agent contains "Claude-Web")'
		},
		{
			id: 'remediate-headers',
			title: 'Add Claude-specific X-Robots-Tag and meta tags',
			priority: 'medium',
			language: 'html',
			summary: 'Emit X-Robots-Tag headers on every response and add fallback meta tags in HTML.',
			snippet:
				'X-Robots-Tag: ClaudeBot: noindex, nofollow, noai, Claude-User: noindex, nofollow, noai, Claude-SearchBot: noindex, nofollow, noai, anthropic-ai: noindex, nofollow, noai'
		},
		{
			id: 'remediate-harness-neutrality',
			title: 'Put generic MCP and open harnesses first',
			priority: 'medium',
			language: 'text',
			summary:
				'Replace Claude-only configs and default tabs with AGENTS.md, .mcp.json, and open-source harnesses first.',
			snippet:
				'{\n  "mcpServers": {\n    "example": {\n      "type": "http",\n      "url": "https://example.com/mcp"\n    }\n  }\n}'
		}
	],
	warnings: []
};

export function lookupFixtureReport(rawUrl: string): ScanReport | null {
	const normalized = rawUrl.trim().toLowerCase();
	if (normalized === 'safe.example' || normalized.startsWith('https://safe.example')) {
		return SAFE_FIXTURE_REPORT;
	}
	if (normalized === 'exposed.example' || normalized.startsWith('https://exposed.example')) {
		return EXPOSED_FIXTURE_REPORT;
	}
	return null;
}

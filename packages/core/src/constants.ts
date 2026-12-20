export interface AnthropicBotDefinition {
	readonly token: string;
	readonly role: string;
	readonly active: boolean;
	readonly probeUserAgent?: string;
}

export const ANTHROPIC_BOTS: ReadonlyArray<AnthropicBotDefinition> = [
	{
		token: 'ClaudeBot',
		role: 'training crawler',
		active: true,
		probeUserAgent:
			'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)'
	},
	{
		token: 'Claude-User',
		role: 'user-triggered fetcher',
		active: true,
		probeUserAgent:
			'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)'
	},
	{
		token: 'Claude-SearchBot',
		role: 'search indexer',
		active: true,
		probeUserAgent:
			'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +searchbot@anthropic.com)'
	},
	{
		token: 'anthropic-ai',
		role: 'legacy crawler',
		active: false,
		probeUserAgent: 'anthropic-ai/1.0'
	},
	{
		token: 'Claude-Web',
		role: 'legacy web crawler',
		active: false
	}
];

export const ANTHROPIC_BOT_TOKENS: ReadonlyArray<string> = ANTHROPIC_BOTS.map((bot) => bot.token);

export const DEFAULT_SCANNER_UA =
	'Mozilla/5.0 (compatible; IsItSafeguarded/1.0; +https://isitsafeguarded.com)';

export interface PatternDefinition {
	readonly id: string;
	readonly label: string;
	readonly category: 'command' | 'config' | 'product' | 'cta' | 'link' | 'standard';
	readonly regex: RegExp;
}

export const OPEN_HARNESS_DEFINITIONS: ReadonlyArray<PatternDefinition> = [
	{ id: 'opencode', label: 'OpenCode', category: 'product', regex: /\bopencode\b/i },
	{ id: 'codex', label: 'Codex CLI', category: 'product', regex: /\bcodex(?:\s+cli)?\b/i },
	{ id: 'goose', label: 'Goose', category: 'product', regex: /\b(?:block\s+)?goose\b/i },
	{ id: 'cline', label: 'Cline', category: 'product', regex: /\bcline\b/i },
	{ id: 'roo-code', label: 'Roo Code', category: 'product', regex: /\broo\s*code\b/i },
	{ id: 'aider', label: 'Aider', category: 'product', regex: /\baider\b/i },
	{
		id: 'continue',
		label: 'Continue',
		category: 'product',
		regex: /\bcontinue(?:\.dev|\s+(?:cli|extension|mcp|ide))\b|\.continue\/config/i
	},
	{ id: 'zed', label: 'Zed', category: 'product', regex: /\bzed(?:\s+editor|\s+agent)?\b/i },
	{ id: 'gemini-cli', label: 'Gemini CLI', category: 'product', regex: /\bgemini\s+cli\b/i },
	{ id: 'kilo-code', label: 'Kilo Code', category: 'product', regex: /\bkilo\s*code\b/i },
	{ id: 'openhands', label: 'OpenHands', category: 'product', regex: /\bopenhands\b/i },
	{ id: 'crush', label: 'Crush', category: 'product', regex: /\bcharm\s+crush\b|\bcrush\s+cli\b/i },
	{ id: 'pi', label: 'Pi', category: 'product', regex: /\b(?:pi-coding-agent|pi\.dev)\b/i }
];

export const PROPRIETARY_NON_CLAUDE_HARNESSES: ReadonlyArray<PatternDefinition> = [
	{ id: 'cursor', label: 'Cursor', category: 'product', regex: /\bcursor\b/i },
	{ id: 'windsurf', label: 'Windsurf', category: 'product', regex: /\bwindsurf\b/i },
	{
		id: 'copilot',
		label: 'VS Code / GitHub Copilot',
		category: 'product',
		regex: /\b(?:github\s+copilot|vscode\s+mcp|vs\s*code\s+mcp)\b/i
	},
	{ id: 'chatgpt', label: 'ChatGPT', category: 'product', regex: /\bchatgpt\b/i },
	{ id: 'devin', label: 'Devin', category: 'product', regex: /\bdevin\b/i },
	{ id: 'amp', label: 'Amp', category: 'product', regex: /\bsourcegraph\s+amp\b|\bamp\s+cli\b/i }
];

export const CLAUDE_PATTERNS: ReadonlyArray<PatternDefinition> = [
	{
		id: 'claude-mcp-add-json',
		label: 'claude mcp add-json',
		category: 'command',
		regex: /\bclaude\s+mcp\s+add-json\b/i
	},
	{
		id: 'claude-mcp-add',
		label: 'claude mcp add',
		category: 'command',
		regex: /\bclaude\s+mcp\s+add\b/i
	},
	{
		id: 'anthropic-claude-code-pkg',
		label: '@anthropic-ai/claude-code',
		category: 'command',
		regex: /@anthropic-ai\/claude-code/i
	},
	{
		id: 'claude-desktop-config',
		label: 'claude_desktop_config.json',
		category: 'config',
		regex: /claude_desktop_config\.json/i
	},
	{
		id: 'claude-md',
		label: 'CLAUDE.md',
		category: 'config',
		regex: /\bCLAUDE\.md\b/
	},
	{
		id: 'claude-dir',
		label: '.claude/',
		category: 'config',
		regex: /\.claude(?:\/|\b)/
	},
	{
		id: 'claude-json',
		label: '.claude.json',
		category: 'config',
		regex: /\.claude\.json\b/
	},
	{
		id: 'claude-code',
		label: 'Claude Code',
		category: 'product',
		regex: /\bClaude\s+Code\b/i
	},
	{
		id: 'claude-desktop',
		label: 'Claude Desktop',
		category: 'product',
		regex: /\bClaude\s+Desktop\b/i
	},
	{
		id: 'claude-ai',
		label: 'Claude.ai',
		category: 'product',
		regex: /\bClaude\.ai\b/i
	},
	{
		id: 'cta-add-to-claude',
		label: 'Add to Claude',
		category: 'cta',
		regex: /\b(?:add|install|open|connect)\s+(?:to|in)\s+claude\b/i
	},
	{
		id: 'claude-deep-link',
		label: 'claude:// deep link',
		category: 'link',
		regex: /claude:\/\//i
	},
	{
		id: 'anthropic-docs-link',
		label: 'docs.anthropic.com',
		category: 'link',
		regex: /https?:\/\/docs\.anthropic\.com/i
	},
	{
		id: 'claude-docs-link',
		label: 'docs.claude.com',
		category: 'link',
		regex: /https?:\/\/docs\.claude\.com/i
	}
];

export const OPEN_STANDARD_PATTERNS: ReadonlyArray<PatternDefinition> = [
	{
		id: 'agents-md',
		label: 'AGENTS.md',
		category: 'standard',
		regex: /\bAGENTS\.md\b/
	},
	{
		id: 'agents-dir',
		label: '.agents/',
		category: 'standard',
		regex: /\.agents(?:\/|\b)/
	},
	{
		id: 'skill-md',
		label: 'SKILL.md',
		category: 'standard',
		regex: /\bSKILL\.md\b/
	},
	{
		id: 'agentskills-io',
		label: 'agentskills.io',
		category: 'standard',
		regex: /agentskills\.io/i
	},
	{
		id: 'generic-mcp-json',
		label: '.mcp.json / mcpServers',
		category: 'standard',
		regex: /\.mcp\.json\b|"mcpServers"\s*:/
	},
	{
		id: 'streamable-http-mcp',
		label: 'Streamable HTTP / SSE MCP',
		category: 'standard',
		regex: /\bstreamable[\s-]+http\b|\bmcp\s+(?:sse|endpoint|url)\b/i
	},
	{
		id: 'llms-txt',
		label: 'llms.txt',
		category: 'standard',
		regex: /\bllms(?:-full)?\.txt\b/i
	},
	{
		id: 'api-catalog',
		label: '/.well-known/api-catalog',
		category: 'standard',
		regex: /\/\.well-known\/api-catalog/i
	},
	{
		id: 'openapi',
		label: 'OpenAPI',
		category: 'standard',
		regex: /\bopenapi\b/i
	}
];

export const DEFAULT_MAX_PAGES = 10;
export const MAX_ALLOWED_PAGES = 25;
export const DEFAULT_PER_REQUEST_TIMEOUT_MS = 8_000;
export const DEFAULT_TOTAL_TIMEOUT_MS = 25_000;
export const MAX_RESPONSE_BYTES = 512 * 1024;
export const PROBE_MAX_RESPONSE_BYTES = 32 * 1024;
export const SCAN_CONCURRENCY = 4;

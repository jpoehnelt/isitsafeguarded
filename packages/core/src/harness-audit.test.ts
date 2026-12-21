import { describe, expect, it } from 'vitest';
import { aggregateHarnessAudit, auditPageHarnesses } from './harness-audit.js';

describe('auditPageHarnesses', () => {
	it('flags Claude-only MCP docs and CTAs', () => {
		const html = `
<html>
<head><title>MCP Setup</title></head>
<body>
	<h1>Connect our MCP server</h1>
	<p>Run <code>claude mcp add acme https://acme.example/mcp</code> or edit <code>claude_desktop_config.json</code>.</p>
	<p>Copy instructions into <code>CLAUDE.md</code>.</p>
	<a href="claude://install?url=https://acme.example/mcp">Add to Claude</a>
</body>
</html>`;
		const page = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: html,
			contentType: 'html',
			source: 'docs'
		});
		expect(page.hasAgentOrMcpContext).toBe(true);
		expect(page.ordering).toBe('claude-only');
		expect(page.claudeSignals).toContain('claude mcp add');
		expect(page.claudeSignals).toContain('claude_desktop_config.json');
		expect(page.claudeSignals).toContain('CLAUDE.md');
		expect(page.claudeCtas).toHaveLength(1);
		expect(page.claudeCtas[0]?.label).toBe('Add to Claude');
	});

	it('flags Claude-first tab groups even when open harnesses follow', () => {
		const html = `
<html><body>
	<h1>MCP Integration</h1>
	<div role="tablist">
		<button role="tab" aria-selected="true">Claude Code</button>
		<button role="tab" aria-selected="false">OpenCode</button>
		<button role="tab" aria-selected="false">Goose</button>
	</div>
	<p>Add OpenCode or Goose with generic .mcp.json config.</p>
</body></html>`;
		const page = auditPageHarnesses({
			url: 'https://acme.example/mcp',
			content: html,
			contentType: 'html',
			source: 'docs'
		});
		expect(page.tabGroups).toHaveLength(1);
		expect(page.tabGroups[0]?.claudeFirst).toBe(true);
		expect(page.tabGroups[0]?.activeItem).toBe('Claude Code');
		expect(page.ordering).toBe('claude-first');
	});

	it('recognizes open-first docs with AGENTS.md and OpenCode before Claude', () => {
		const md = `
# MCP setup
Use \`AGENTS.md\` and \`.agents/skills/acme/SKILL.md\`.
Connect with OpenCode, Codex CLI, Goose, or Cline using \`.mcp.json\`.
Optional legacy config exists for Claude Code.
`;
		const page = auditPageHarnesses({
			url: 'https://acme.example/llms.txt',
			content: md,
			contentType: 'markdown',
			source: 'llms-txt'
		});
		expect(page.ordering).toBe('open-first');
		expect(page.openHarnessSignals).toContain('OpenCode');
		expect(page.openHarnessSignals).toContain('Goose');
		expect(page.openStandardSignals).toContain('AGENTS.md');
		expect(page.openStandardSignals).toContain('SKILL.md');
	});

	it('does not count proprietary Cursor-only docs as open-source alternatives', () => {
		const html = `
<html><body>
	<h1>MCP server</h1>
	<p>Use Claude Desktop or Cursor to connect.</p>
</body></html>`;
		const page = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: html,
			contentType: 'html',
			source: 'docs'
		});
		expect(page.otherProprietarySignals).toContain('Cursor');
		expect(page.openHarnessSignals).toEqual([]);
		expect(page.ordering).toBe('claude-only');
	});

	it('returns no-agent-docs for plain marketing pages', () => {
		const html = '<html><body><h1>Fresh Coffee</h1><p>Roasted daily in Portland.</p></body></html>';
		const page = auditPageHarnesses({
			url: 'https://coffee.example/',
			content: html,
			contentType: 'html',
			source: 'homepage'
		});
		expect(page.hasAgentOrMcpContext).toBe(false);
		expect(page.ordering).toBe('no-agent-docs');
	});

	it('uses linked instructions when the requested page has no ordering', () => {
		const home = auditPageHarnesses({
			url: 'https://acme.example/',
			content: '<html><body><h1>Acme</h1></body></html>',
			contentType: 'html',
			source: 'homepage'
		});
		const docs = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: '<html><body><p>Run claude mcp add acme https://acme.example/mcp</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		const summary = aggregateHarnessAudit([home, docs]);
		expect(summary.status).toBe('claude-only');
		expect(summary.claudeOnlyPages).toBe(1);
		expect(summary.agentDocsPages).toBe(1);
		expect(summary.firstDetectedHarness).toBe('Claude Code');
	});

	it('does not treat plain English "continue" as Continue harness', () => {
		const plain = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content:
				'<html><body><p>To continue, run <code>claude mcp add acme https://acme.example/mcp</code>.</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		expect(plain.openHarnessSignals).toEqual([]);
		expect(plain.ordering).toBe('claude-only');
		expect(plain.firstDetectedHarness).toBe('Claude Code');

		const explicit = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: '<html><body><p>Install via continue.dev or Continue CLI.</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		expect(explicit.openHarnessSignals).toContain('Continue');
		expect(explicit.firstDetectedHarness).toBe('Continue');
	});

	it('classifies Sourcegraph Amp as proprietary and Pi as open-source', () => {
		const ampPage = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: '<html><body><p>Use Sourcegraph Amp or Claude Code.</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		expect(ampPage.otherProprietarySignals).toContain('Amp');
		expect(ampPage.openHarnessSignals).toEqual([]);
		expect(ampPage.ordering).toBe('claude-only');
		expect(ampPage.firstDetectedHarness).toBe('Amp');

		const piPage = auditPageHarnesses({
			url: 'https://acme.example/docs/mcp',
			content: '<html><body><p>Use pi-coding-agent with .mcp.json.</p></body></html>',
			contentType: 'html',
			source: 'docs'
		});
		expect(piPage.openHarnessSignals).toContain('Pi');
		expect(piPage.ordering).toBe('open-only');
		expect(piPage.firstDetectedHarness).toBe('Pi');
	});

	it('records firstDetectedHarness and defaultTabHarness from tablists', () => {
		const page = auditPageHarnesses({
			url: 'https://acme.example/mcp',
			content: `
<html><body>
	<div role="tablist">
		<button role="tab" aria-selected="true">Claude Code</button>
		<button role="tab" aria-selected="false">OpenCode</button>
	</div>
	<p>Configure MCP below.</p>
</body></html>`,
			contentType: 'html',
			source: 'docs'
		});
		expect(page.defaultTabHarness).toBe('Claude Code');
		expect(page.firstDetectedHarness).toBe('Claude Code');
	});

	it('keeps site rollup claude-only when entry pages are claude-only and no open harnesses exist', () => {
		const home = auditPageHarnesses({
			url: 'https://mcp.example/',
			content: '<html><body><h1>MCP</h1><p>Try Claude Code.</p></body></html>',
			contentType: 'html',
			source: 'homepage'
		});
		const llms = auditPageHarnesses({
			url: 'https://mcp.example/llms.txt',
			content: '# MCP\nConnect with Claude Desktop.',
			contentType: 'markdown',
			source: 'llms-txt'
		});
		const skills = auditPageHarnesses({
			url: 'https://mcp.example/docs/skills',
			content: '# Skills\nWrite SKILL.md for Claude Code.',
			contentType: 'markdown',
			source: 'docs'
		});
		const summary = aggregateHarnessAudit([home, llms, skills]);
		expect(summary.detectedOpenHarnesses).toEqual([]);
		expect(summary.status).toBe('claude-only');
		expect(summary.firstDetectedHarness).toBe('Claude Code');
	});
});

describe('installation priority', () => {
	function page(content: string, source: 'homepage' | 'docs' | 'llms-txt' = 'homepage', path = '') {
		return auditPageHarnesses({
			url: 'https://example.com/' + path,
			content,
			contentType: source === 'llms-txt' ? 'markdown' : 'html',
			source
		});
	}

	it('keeps an open default when linked HTML and Markdown mention Claude first', () => {
		const guide = page(`<h1>MCP setup</h1>
			<div role="tablist"><button role="tab" aria-selected="true">ChatGPT &amp; Codex</button>
			<button role="tab">Claude Code</button></div>`);
		const linked = page('Claude Code, Codex CLI and OpenCode', 'docs', 'skills');
		const summary = aggregateHarnessAudit([guide, linked, { ...linked, url: linked.url + '.md' }]);
		expect(summary.status).toBe('open-first');
		expect(summary.defaultTabHarness).toBe('ChatGPT & Codex');
		expect(summary.claudeFirstPages).toBe(2);
	});

	it('uses the selected tab over the first tab, an earlier mention and a competing button', () => {
		const guide = page(`<button>Add to Claude</button><div role="tablist">
			<button role="tab" class="data-[state=active]:bold" aria-selected="false">Claude Code</button>
			<button role="tab" aria-selected="true">OpenCode</button></div>`);
		expect(guide.ordering).toBe('open-first');
		expect(guide.tabGroups[0]?.claudeFirst).toBe(false);
		expect(guide.claudeCtas).toHaveLength(1);
	});

	it('respects an active Claude tab after an open tab even with no spaces between labels', () => {
		const guide = page(
			'<div role="tablist"><button role="tab">Codex</button><button role="tab" aria-selected="true">Claude</button></div>'
		);
		expect(guide.ordering).toBe('claude-first');
		expect(guide.tabGroups[0]?.claudeFirst).toBe(true);
	});

	it('gives a neutral installation tab priority over a later Claude option', () => {
		const guide = page(
			'<div role="tablist"><button role="tab">Any agent</button> <button role="tab">Claude Code</button> <button role="tab">Codex</button></div>'
		);
		expect(guide.ordering).toBe('open-first');
	});

	it('uses install actions ahead of incidental mentions in either direction', () => {
		expect(page('Use Codex CLI for MCP. <a href="claude://install">Install</a>').ordering).toBe(
			'claude-first'
		);
		expect(page('Supports Claude Code. <button>Open in Codex</button>').ordering).toBe(
			'open-first'
		);
	});

	it('uses the first setup action in HTML and Markdown', () => {
		expect(page('<a href="/codex">Open in Codex</a><button>Add to Claude</button>').ordering).toBe(
			'open-first'
		);
		expect(
			page('Codex CLI. [Install in Claude](claude://install) [Open in Codex](/start)', 'llms-txt')
				.ordering
		).toBe('claude-first');
	});

	it('keeps an ordered guide ahead of incidental linked evidence', () => {
		const guide = page('MCP setup with OpenCode, then Claude Code.');
		const index = page('Claude Code integration', 'llms-txt', 'llms.txt');
		expect(aggregateHarnessAudit([index, guide]).status).toBe('open-first');
	});

	it('falls back to an install control when the starting page has no ordering', () => {
		const home = page('Welcome');
		const index = page('Claude Desktop', 'llms-txt', 'llms.txt');
		const setup = page('<button>Open in Codex</button> or use Claude Desktop.', 'docs', 'setup');
		expect(aggregateHarnessAudit([home, index, setup]).status).toBe('open-first');
	});
});

describe('GitHub documentation links', () => {
	it('keeps clean source links and ignores repo badges, unrelated files and lookalikes', () => {
		const page = auditPageHarnesses({
			url: 'https://site.example/docs',
			source: 'docs',
			contentType: 'html',
			content: `
 <a href="https://github.com/org/site/edit/main/docs/mcp.mdx?token=no#L2">Edit this page</a>
 <a href="https://github.com/org/site/blob/main/docs/mcp.mdx">Source</a>
 <a href="https://github.com/org/repo">Star us</a>
 <a href="https://github.com/org/repo/blob/main/README.md">SDK</a>
 <a href="https://github.com:8888/org/site/edit/main/docs/a.md">Edit page</a>
 <a href="https://github.com.evil.example/org/site/edit/main/docs/a.md">Edit page</a>
 <a href="https://user@github.com/org/site/edit/main/docs/a.md">Edit page</a>
 <a href="https://github.com/org/site/issues/new">Edit this page</a>`
		});
		expect(page.githubSources).toEqual(['https://github.com/org/site/blob/main/docs/mcp.mdx']);
	});
	it('recognizes labeled Markdown source links and GitHub Pages repositories', () => {
		const page = auditPageHarnesses({
			url: 'https://site.example/llms.txt',
			source: 'llms-txt',
			contentType: 'markdown',
			content:
				'[Edit this page](https://github.com/org/web/blob/dev/src/pages/index.tsx)\n[Docs](https://github.com/org/project-docs)\n[Website](https://github.com/org/org.github.io)'
		});
		expect(page.githubSources).toEqual([
			'https://github.com/org/web/blob/dev/src/pages/index.tsx',
			'https://github.com/org/project-docs',
			'https://github.com/org/org.github.io'
		]);
	});
});

it('separates known GitHub page sources from links to other documentation', () => {
	const audit = (url: string) =>
		auditPageHarnesses({
			url,
			source: 'docs',
			contentType: 'markdown',
			content: '[Other docs](https://github.com/org/docs)'
		});
	expect(audit('https://supabase.com/docs/guides/ai-tools/ai-skills.md')).toMatchObject({
		githubPageSource:
			'https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/ai-tools/ai-skills.mdx',
		githubSources: ['https://github.com/org/docs']
	});
	expect(
		audit('https://other.example/docs/guides/ai-tools/ai-skills.md').githubPageSource
	).toBeUndefined();
	expect(audit('https://aider.chat/').githubPageSource).toBe(
		'https://github.com/Aider-AI/aider/blob/main/aider/website/index.html'
	);
	expect(audit('https://aider.chat/docs').githubPageSource).toBeUndefined();
	expect(audit('https://docs.ollama.com/quickstart/other').githubPageSource).toBeUndefined();
});

describe('setup intent', () => {
	function audit(content: string, contentType: 'html' | 'markdown' | 'text' = 'markdown') {
		return auditPageHarnesses({
			url: 'https://example.org/skills',
			content,
			contentType,
			source: 'docs'
		});
	}

	it.each([
		[
			'markdown',
			"> When you use the claude.ai web app, the Advisor can't fetch skills on its own."
		],
		[
			'html',
			'<blockquote><p>When you use the <strong>claude.ai</strong> web app, the Advisor can&rsquo;t fetch skills on its own.</p></blockquote>'
		],
		['text', 'Claude Code does not support this transport.'],
		['markdown', '**Claude Code** does not yet support this transport.'],
		['markdown', 'This feature is not supported in Claude Desktop.']
	] as const)('keeps a %s limitation as evidence without assigning priority', (type, warning) => {
		const page = audit(warning, type);
		expect(page.mentionsClaude).toBe(true);
		expect(page.firstDetectedHarness).toMatch(/^Claude/);
		expect(page.claudeSignals).toHaveLength(1);
		expect(page.ordering).toBe('no-agent-docs');
		expect(page.firstClaudeOffset).toBeNull();
		expect(audit(warning + ' Use OpenCode.', type).ordering).toBe('open-only');
	});

	it('skips compatibility examples without losing a later setup for the same product', () => {
		const examples = 'Use your own coding agent (Cursor, Claude Code, OpenCode, and others).';
		expect(audit(examples).ordering).toBe('no-agent-docs');
		expect(
			audit('The CLI suits coding agents that run commands, such as Claude Code, Cursor, or Codex.')
				.ordering
		).toBe('no-agent-docs');
		const text = examples + ' Install OpenCode first. Then configure Claude Code.';
		const page = audit(text);
		expect(page.ordering).toBe('open-first');
		expect(page.firstClaudeOffset).toBe(text.lastIndexOf('Claude Code'));
		expect(page.firstOpenOffset).toBe(text.lastIndexOf('OpenCode'));
	});

	it('keeps real setup instructions, buttons and tabs ahead of other options', () => {
		const warning = 'Claude Code cannot run this plugin. ';
		expect(audit(warning + 'Install Claude Code or OpenCode.').ordering).toBe('claude-first');
		expect(
			audit('Give this prompt to Claude Code, Cursor, Codex, or your favorite AI agent.').ordering
		).toBe('claude-first');
		expect(audit('Claude Code works with this plugin. OpenCode cannot use it.').ordering).toBe(
			'claude-only'
		);
		expect(audit('npx skills add acme/tools --agent claude-code').ordering).not.toBe('open-only');
		expect(audit('Run claude mcp add demo before npx skills add acme/tools').ordering).toBe(
			'claude-first'
		);
		expect(audit('npx skills add acme/tools <button>Add to Claude</button>', 'html').ordering).toBe(
			'claude-first'
		);
		expect(
			audit(
				'<div role="tablist"><button>Claude Code</button><button>OpenCode</button></div>npx skills add acme/tools',
				'html'
			).ordering
		).toBe('claude-first');
	});
});

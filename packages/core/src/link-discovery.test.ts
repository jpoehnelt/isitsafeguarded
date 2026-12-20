import { describe, expect, it } from 'vitest';
import { discoverCandidateUrls } from './link-discovery.js';

describe('discoverCandidateUrls', () => {
	it('prioritizes MCP and agent docs links, filters assets, and respects maxPages', () => {
		const html = `
<a href="/blog/hello-world">Blog</a>
<a href="/docs/mcp">MCP Setup</a>
<a href="/agents">Agents</a>
<a href="/logo.png">Logo</a>
<a href="mailto:hi@example.com">Email</a>
<a href="https://other.example/mcp">External MCP</a>
<a href="https://docs.example.com/quickstart">Quickstart</a>
<a href="/docs/mcp#claude">MCP anchor dup</a>
<a href="/">Home</a>
`;
		const llmsTxt = '- [Skills Guide](/skills/guide)\n- [Terms](/terms)\n';
		const urls = discoverCandidateUrls({
			baseUrl: new URL('https://example.com/'),
			html,
			llmsTxt,
			maxPages: 4,
			allowDocsSubdomain: true
		});

		expect(urls).toHaveLength(3);
		expect(urls[0]).toBe('https://example.com/docs/mcp');
		expect(urls).toContain('https://example.com/skills/guide');
		expect(urls).toContain('https://docs.example.com/quickstart');
		expect(urls.some((url) => url.includes('other.example'))).toBe(false);
		expect(urls.some((url) => url.includes('.png'))).toBe(false);
	});

	it('excludes docs subdomain when allowDocsSubdomain is false', () => {
		const urls = discoverCandidateUrls({
			baseUrl: new URL('https://example.com/'),
			html: '<a href="https://docs.example.com/mcp">Docs MCP</a><a href="/docs">Docs</a>',
			maxPages: 5,
			allowDocsSubdomain: false
		});
		expect(urls).toEqual(['https://example.com/docs']);
	});
});

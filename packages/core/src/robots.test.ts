import { describe, expect, it } from 'vitest';
import { analyzeRobotsTxt, evaluatePathAccess, isHtmlSoft404, parseRobotsTxt } from './robots.js';

describe('parseRobotsTxt', () => {
	it('groups consecutive User-agent lines and strips comments', () => {
		const body = `
# block anthropic
User-agent: ClaudeBot # training
User-agent: Claude-User
Disallow: / # root

User-agent: *
Allow: /public/
Disallow: /private/
Content-Signal: ai-train=no, search=no
`;
		const groups = parseRobotsTxt(body);
		expect(groups).toHaveLength(2);
		expect(groups[0]?.userAgents).toEqual(['claudebot', 'claude-user']);
		expect(groups[0]?.rules).toEqual([{ type: 'disallow', path: '/' }]);
		expect(groups[1]?.userAgents).toEqual(['*']);
		expect(groups[1]?.contentSignals).toEqual(['ai-train=no, search=no']);
	});
});

describe('evaluatePathAccess', () => {
	it('uses RFC 9309 longest-match precedence and allows ties', () => {
		const rules = [
			{ type: 'disallow' as const, path: '/' },
			{ type: 'allow' as const, path: '/public' },
			{ type: 'disallow' as const, path: '/public' }
		];
		expect(evaluatePathAccess(rules, '/')).toBe(false);
		expect(evaluatePathAccess(rules, '/public')).toBe(true);
		expect(evaluatePathAccess(rules, '/public/docs')).toBe(true);
	});

	it('supports * and $ wildcards', () => {
		const rules = [{ type: 'disallow' as const, path: '/docs/*.pdf$' }];
		expect(evaluatePathAccess(rules, '/docs/guide.pdf')).toBe(false);
		expect(evaluatePathAccess(rules, '/docs/guide.html')).toBe(true);
		expect(evaluatePathAccess(rules, '/docs/guide.pdf?raw=1')).toBe(true);
	});
});

describe('isHtmlSoft404', () => {
	it('detects HTML responses via content-type or body prefix', () => {
		expect(isHtmlSoft404('text/html; charset=utf-8', 'User-agent: *')).toBe(true);
		expect(isHtmlSoft404('text/plain', '  <!DOCTYPE html><html></html>')).toBe(true);
		expect(isHtmlSoft404('text/plain', 'User-agent: *\nDisallow: /')).toBe(false);
	});
});

describe('analyzeRobotsTxt', () => {
	it('reports all 5 Anthropic bots explicitly blocked', () => {
		const body = `
User-agent: ClaudeBot
User-agent: Claude-User
User-agent: Claude-SearchBot
User-agent: anthropic-ai
User-agent: Claude-Web
Disallow: /

Content-Signal: ai-train=no, search=no, ai-input=no
`;
		const result = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body
		});
		expect(result.found).toBe(true);
		expect(result.bots).toHaveLength(5);
		expect(result.bots.every((bot) => bot.status === 'explicitly-blocked')).toBe(true);
		expect(result.contentSignals).toEqual(['ai-train=no, search=no, ai-input=no']);
		expect(result.issues).toEqual([]);
	});

	it('falls back to wildcard * when no exact bot group exists', () => {
		const result = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: 'User-agent: *\nDisallow: /\n'
		});
		expect(result.wildcardDisallowsRoot).toBe(true);
		expect(result.bots.every((bot) => bot.status === 'wildcard-blocked')).toBe(true);
	});

	it('reports partial coverage when only some paths or bots are blocked', () => {
		const result = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/plain',
			body: `
User-agent: ClaudeBot
Disallow: /

User-agent: Claude-User
Disallow: /private/
`
		});
		const claudeBot = result.bots.find((bot) => bot.token === 'ClaudeBot');
		const claudeUser = result.bots.find((bot) => bot.token === 'Claude-User');
		const searchBot = result.bots.find((bot) => bot.token === 'Claude-SearchBot');
		expect(claudeBot?.status).toBe('explicitly-blocked');
		expect(claudeUser?.status).toBe('partially-blocked');
		expect(searchBot?.status).toBe('allowed');
		expect(result.issues.length).toBeGreaterThan(0);
	});

	it('treats missing or HTML soft-404 robots.txt as not found', () => {
		const missing = analyzeRobotsTxt({
			found: false,
			status: 404,
			contentType: 'text/plain',
			body: ''
		});
		expect(missing.found).toBe(false);
		expect(missing.bots.every((bot) => bot.status === 'allowed')).toBe(true);

		const soft404 = analyzeRobotsTxt({
			found: true,
			status: 200,
			contentType: 'text/html',
			body: '<!doctype html><html>Not found</html>'
		});
		expect(soft404.found).toBe(false);
		expect(soft404.issues[0]).toContain('soft 404');
	});
});

import { describe, expect, it } from 'vitest';
import { analyzeHeadersMeta } from './headers-meta.js';

describe('analyzeHeadersMeta', () => {
	it('detects Claude-targeted X-Robots-Tag, meta tags, tdmrep.json, and ai.txt', () => {
		const headers = new Headers();
		headers.append('x-robots-tag', 'ClaudeBot: noindex, noai');
		headers.append('x-robots-tag', 'noimageai');
		const html = `
<!doctype html>
<html>
<head>
	<meta name="Claude-User" content="noindex, nofollow, noai" />
	<meta name="robots" content="noai" />
</head>
<body></body>
</html>`;
		const result = analyzeHeadersMeta({
			headers,
			html,
			tdmRepFound: true,
			tdmRepContentType: 'application/json',
			tdmRepBody: JSON.stringify([{ location: '/', 'tdm-reservation': 1 }]),
			aiTxtFound: true,
			aiTxtContentType: 'text/plain',
			aiTxtBody: 'User-agent: ClaudeBot\nDisallow: /\n',
			llmsTxtFound: true
		});

		expect(result.claudeTargetedDirectives).toContain(
			'X-Robots-Tag: ClaudeBot: noindex, noai, noimageai'
		);
		expect(result.claudeTargetedDirectives).toContain('meta Claude-User: noindex, nofollow, noai');
		expect(result.globalAiOptOut).toBe(true);
		expect(result.tdmRepFound).toBe(true);
		expect(result.tdmReserved).toBe(true);
		expect(result.aiTxtFound).toBe(true);
		expect(result.aiTxtBlocksClaude).toBe(true);
		expect(result.llmsTxtFound).toBe(true);
	});

	it('handles absent policies and invalid tdmrep.json gracefully', () => {
		const result = analyzeHeadersMeta({
			headers: new Headers(),
			html: '<html><head></head><body>Hello</body></html>',
			tdmRepFound: true,
			tdmRepContentType: 'application/json',
			tdmRepBody: '{not-valid-json',
			aiTxtFound: true,
			aiTxtContentType: 'text/html',
			aiTxtBody: '<!doctype html><html>404</html>',
			llmsTxtFound: false
		});

		expect(result.claudeTargetedDirectives).toEqual([]);
		expect(result.globalAiOptOut).toBe(false);
		expect(result.tdmRepFound).toBe(false);
		expect(result.tdmReserved).toBe(false);
		expect(result.aiTxtFound).toBe(false);
		expect(result.aiTxtBlocksClaude).toBe(false);
		expect(result.llmsTxtFound).toBe(false);
	});
});

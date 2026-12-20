import { analyzeRobotsTxt } from '@isitsafeguarded/core';
import { describe, expect, it } from 'vitest';
import { GET } from './+server.js';

describe('/robots.txt', () => {
	it('explicitly blocks all 5 Anthropic bots and emits Content-Signal', async () => {
		const res = await GET({} as never);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toContain('text/plain');
		const body = await res.text();
		const analysis = analyzeRobotsTxt({
			found: true,
			status: res.status,
			contentType: res.headers.get('content-type'),
			body
		});
		expect(analysis.bots).toHaveLength(5);
		expect(analysis.bots.every((bot) => bot.status === 'explicitly-blocked')).toBe(true);
		expect(analysis.contentSignals).toContain('ai-train=no, search=no, ai-input=no');
	});
});

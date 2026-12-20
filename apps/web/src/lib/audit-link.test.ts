import { describe, expect, it } from 'vitest';
import { auditLink } from './audit-link.js';

describe('audited page links', () => {
	const origin = 'https://example.com';
	it('retains the exact URL behind a short path', () => {
		const href = origin + '/docs/setup%20guide.md?lang=en&sdk=ts#install';
		expect(auditLink(href, origin)).toEqual({
			href,
			label: '/docs/setup%20guide.md?lang=en&sdk=ts#install'
		});
	});
	it('keeps the host visible for another origin', () => {
		const href = 'https://docs.example.com/llms.txt';
		expect(auditLink(href, origin)).toEqual({ href, label: 'docs.example.com/llms.txt' });
	});
	it.each([
		'/relative',
		'javascript:void(0)',
		'https://someone@example.com/',
		'data:text/plain,invalid'
	])('leaves %s as plain text', (raw) => {
		expect(auditLink(raw, origin)).toBeNull();
	});
});

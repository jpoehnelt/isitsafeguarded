import { describe, expect, it } from 'vitest';
import { SAFE_FIXTURE_REPORT as report } from './server/fixtures.js';
import { previewFindings, reportPath, scanDescription, socialImagePath } from './social-copy.js';

describe('social previews', () => {
	it('shares the same preview version on report links and images', () => {
		const id = '12345678-1234-4321-8765-123456789abc';
		const path = reportPath(id);
		expect(path).toMatch(/^\/report\/[a-f0-9-]{36}\?v=\d+$/);
		const version = new URL(path, 'https://scanner.example').searchParams.get('v');
		expect(socialImagePath()).toBe('/social.png?v=' + version);
		expect(socialImagePath(id)).toBe('/social.png?v=' + version + '&id=' + id);
	});
	it('names the two checks and reports the scan findings', () => {
		expect(scanDescription).toContain('blocks Anthropic bots');
		expect(scanDescription).toContain('Claude first');
		expect(
			previewFindings({
				...report,
				probes: report.probes.map((p) => ({ ...p, status: 'allowed' }))
			})
		).toEqual({ bots: '4/4 requests allowed', docs: 'No Claude setup' });
	});
	it('names the setup default that earned credit', () => {
		const page = report.harnessAudit.pages[0]!;
		expect(
			previewFindings({
				...report,
				harnessAudit: {
					...report.harnessAudit,
					status: 'open-first',
					defaultTabHarness: 'ChatGPT & Codex',
					priorityPageUrl: page.url,
					pages: [{ ...page, orderingSignal: 'tab' }]
				}
			}).docs
		).toBe('ChatGPT & Codex first');
	});
	it('distinguishes missing evidence from bot blocking and a Claude default', () => {
		expect(
			previewFindings({
				...report,
				probes: [],
				harnessAudit: { ...report.harnessAudit, status: 'no-agent-docs' }
			})
		).toEqual({ bots: 'Test skipped', docs: 'No ordering found' });
		expect(
			previewFindings({
				...report,
				probes: report.probes.map((p) => ({ ...p, status: 'inconclusive' })),
				harnessAudit: { ...report.harnessAudit, status: 'claude-first' }
			})
		).toEqual({ bots: 'Inconclusive', docs: 'Yes, Claude first' });
	});
});

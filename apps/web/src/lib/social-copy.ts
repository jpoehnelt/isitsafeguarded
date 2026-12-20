import type { ScanReport } from '@isitsafeguarded/core';

// Bump when the card changes. X caches both the shared URL and its image.
const previewVersion = '4';

export function reportPath(id: string) {
	return '/report/' + id + '?v=' + previewVersion;
}

export function socialImagePath(id?: string) {
	return '/social.png?v=' + previewVersion + (id ? '&id=' + id : '');
}

export const scanDescription =
	'Scan a website to see if it blocks Anthropic bots and puts Claude first in its setup guides.';

export function previewFindings(report: ScanReport) {
	const { probes, harnessAudit } = report;
	const allowed = probes.filter((p) => p.status === 'allowed').length;
	const blocked = probes.filter((p) => p.status === 'blocked').length;
	const unresolved = probes.filter(
		(p) => p.status === 'inconclusive' || p.status === 'error'
	).length;
	const bots =
		probes.length === 0
			? 'Test skipped'
			: unresolved === probes.length
				? 'Inconclusive'
				: unresolved
					? unresolved + ' inconclusive'
					: allowed
						? allowed + '/' + probes.length + ' requests allowed'
						: blocked === probes.length
							? 'All requests blocked'
							: 'Blocked or challenged';
	const tab = harnessAudit.defaultTabHarness;
	const namedDefault =
		tab &&
		/^[a-z0-9 &.+-]{1,16}$/i.test(tab) &&
		harnessAudit.pages.some(
			(p) => p.url === harnessAudit.priorityPageUrl && p.orderingSignal === 'tab'
		);
	const docs = {
		'claude-first': 'Yes, Claude first',
		'claude-only': 'Only Claude detected',
		'open-first': namedDefault ? tab + ' first' : 'No, other setup first',
		'open-only': 'No Claude setup',
		'no-agent-docs': 'No ordering found'
	}[harnessAudit.status];
	return { bots, docs };
}

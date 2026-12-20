import type { CheckStatus, ScanReport } from '@isitsafeguarded/core';

function statusTag(status: CheckStatus, color: boolean): string {
	const label = status.toUpperCase().padEnd(4);
	if (!color) return `[${label}]`;
	if (status === 'pass') return `\x1b[32m[${label}]\x1b[0m`;
	if (status === 'warn') return `\x1b[33m[${label}]\x1b[0m`;
	if (status === 'fail') return `\x1b[31m[${label}]\x1b[0m`;
	return `\x1b[36m[${label}]\x1b[0m`;
}

function verdictLabel(verdict: ScanReport['verdict']): string {
	if (verdict === 'safeguarded') return 'Safeguarded';
	if (verdict === 'partial') return 'Partial';
	return 'Exposed';
}

export function formatTerminalReport(
	report: ScanReport,
	options: { readonly color?: boolean } = {}
): string {
	const color = options.color ?? false;
	const lines: Array<string> = [];

	lines.push(`${report.finalUrl}`);
	lines.push(
		`Score: ${report.score}/${report.maxScore} (${report.grade}) | Verdict: ${verdictLabel(report.verdict)} | ${report.durationMs}ms | ${report.crawledUrls.length} page(s)`
	);
	if (report.score === 1000)
		lines.push(`Harness bonus for no Claude mentions. Base audit score ${report.baseScore}/100.`);
	lines.push(report.summary);
	lines.push('');

	lines.push('Pillars:');
	for (const pillar of report.pillars) {
		lines.push(`  - ${pillar.label}: ${pillar.score}/${pillar.maxScore}`);
	}
	lines.push('');

	lines.push('Checks:');
	for (const check of report.checks) {
		const pts = check.maxScore > 0 ? ` (${check.score}/${check.maxScore})` : '';
		lines.push(`  ${statusTag(check.status, color)} ${check.title}${pts}`);
		lines.push(`         ${check.summary}`);
	}
	lines.push('');

	lines.push('robots.txt bots:');
	for (const bot of report.robots.bots) {
		lines.push(
			`  - ${bot.token.padEnd(16)} ${bot.status}${bot.matchedGroup ? ` (via ${bot.matchedGroup})` : ''}`
		);
	}
	lines.push('');

	if (report.probes.length > 0) {
		lines.push('Live User-Agent probes:');
		for (const probe of report.probes) {
			const code = probe.httpStatus !== null ? `HTTP ${probe.httpStatus}` : 'no response';
			lines.push(
				`  - ${probe.token.padEnd(16)} ${probe.status.padEnd(12)} ${code}  ${probe.reason}`
			);
		}
		lines.push('');
	}

	lines.push(`Harness audit: ${report.harnessAudit.status}`);
	if (report.harnessAudit.priorityPageUrl)
		lines.push('Ordering based on ' + report.harnessAudit.priorityPageUrl);
	if (report.harnessAudit.firstDetectedHarness !== null) {
		lines.push(`  First harness: ${report.harnessAudit.firstDetectedHarness}`);
	}
	if (report.harnessAudit.defaultTabHarness !== null) {
		lines.push(`  Default tab: ${report.harnessAudit.defaultTabHarness}`);
	}
	if (report.harnessAudit.detectedOpenHarnesses.length > 0) {
		lines.push(`  Open harnesses: ${report.harnessAudit.detectedOpenHarnesses.join(', ')}`);
	}
	if (report.harnessAudit.detectedClaudePatterns.length > 0) {
		lines.push(`  Claude patterns: ${report.harnessAudit.detectedClaudePatterns.join(', ')}`);
	}
	if (report.harnessAudit.detectedOpenStandards.length > 0) {
		lines.push(`  Open standards: ${report.harnessAudit.detectedOpenStandards.join(', ')}`);
	}
	for (const group of report.harnessAudit.tabGroups) {
		if (group.claudeFirst) {
			lines.push(
				`  Claude-first tabs on ${group.pageUrl}: ${group.items.join(' | ')}${group.activeItem ? ` (active: ${group.activeItem})` : ''}`
			);
		}
	}
	lines.push('');

	if (report.remediations.length > 0) {
		lines.push('Recommended fixes:');
		for (const item of report.remediations) {
			lines.push(`  - [${item.priority}] ${item.title}: ${item.summary}`);
		}
		lines.push('');
	}

	if (report.warnings.length > 0) {
		lines.push('Warnings:');
		for (const warning of report.warnings) {
			lines.push(`  - ${warning}`);
		}
	}

	return lines.join('\n').trimEnd() + '\n';
}

export function formatMarkdownReport(report: ScanReport): string {
	const lines: Array<string> = [];

	lines.push(`# isitsafeguarded report: ${report.finalUrl}`);
	lines.push('');
	lines.push(
		`Score: **${report.score}/${report.maxScore} (${report.grade})** | Verdict: **${verdictLabel(report.verdict)}** | Duration: ${report.durationMs}ms | Pages scanned: ${report.crawledUrls.length}`
	);
	lines.push('');
	if (report.score === 1000)
		lines.push(`Harness bonus for no Claude mentions. Base audit score ${report.baseScore}/100.`);
	lines.push(report.summary);
	lines.push('');

	lines.push('## Checks');
	lines.push('');
	lines.push('| Check | Status | Score | Summary |');
	lines.push('| --- | --- | --- | --- |');
	for (const check of report.checks) {
		const pts = check.maxScore > 0 ? `${check.score}/${check.maxScore}` : 'n/a';
		lines.push(`| ${check.title} | ${check.status} | ${pts} | ${check.summary} |`);
	}
	lines.push('');

	lines.push('## Anthropic bots in robots.txt');
	lines.push('');
	lines.push('| Bot | Role | Status | Matched group |');
	lines.push('| --- | --- | --- | --- |');
	for (const bot of report.robots.bots) {
		lines.push(`| ${bot.token} | ${bot.role} | ${bot.status} | ${bot.matchedGroup ?? 'none'} |`);
	}
	lines.push('');

	if (report.probes.length > 0) {
		lines.push('## Live User-Agent probes');
		lines.push('');
		lines.push('| Bot | Status | HTTP | Reason |');
		lines.push('| --- | --- | --- | --- |');
		for (const probe of report.probes) {
			lines.push(
				`| ${probe.token} | ${probe.status} | ${probe.httpStatus ?? 'n/a'} | ${probe.reason} |`
			);
		}
		lines.push('');
	}

	lines.push('## Harness audit');
	lines.push('');
	lines.push(`Overall ordering: \`${report.harnessAudit.status}\``);
	if (report.harnessAudit.priorityPageUrl)
		lines.push('Ordering based on ' + report.harnessAudit.priorityPageUrl);
	if (report.harnessAudit.firstDetectedHarness !== null) {
		lines.push(`First detected harness: \`${report.harnessAudit.firstDetectedHarness}\``);
	}
	if (report.harnessAudit.defaultTabHarness !== null) {
		lines.push(`Default tab: \`${report.harnessAudit.defaultTabHarness}\``);
	}
	if (report.harnessAudit.pages.length > 0) {
		lines.push('');
		lines.push('| Page | Ordering | Claude signals | Open harnesses |');
		lines.push('| --- | --- | --- | --- |');
		for (const page of report.harnessAudit.pages) {
			lines.push(
				`| ${page.url} | ${page.ordering} | ${page.claudeSignals.join(', ') || 'none'} | ${page.openHarnessSignals.join(', ') || 'none'} |`
			);
		}
	}
	lines.push('');

	if (report.remediations.length > 0) {
		lines.push('## Remediations');
		lines.push('');
		for (const item of report.remediations) {
			lines.push(`### ${item.title} (${item.priority})`);
			lines.push('');
			lines.push(item.summary);
			lines.push('');
			lines.push(`\`\`\`${item.language}`);
			lines.push(item.snippet);
			lines.push('```');
			lines.push('');
		}
	}

	return lines.join('\n').trimEnd() + '\n';
}

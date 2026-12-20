import type { HeadersMetaAnalysis, ScanReport } from '@isitsafeguarded/core';

export type PolicyCellTone = 'success' | 'warning' | 'destructive' | 'info' | 'muted';

export interface PolicyCell {
	readonly label: string;
	readonly value: string;
	readonly tone: PolicyCellTone;
	readonly title?: string;
}

const CONTENT_SIGNAL_NO_REGEX = /\b(?:ai-train|ai-input)\s*=\s*no\b/i;
const CONTENT_SIGNAL_YES_REGEX = /\b(?:ai-train|ai-input)\s*=\s*yes\b/i;
const GLOBAL_AI_OPT_OUT_REGEX = /\b(?:noai|noimageai)\b/i;

export function classifyContentSignal(signals: ReadonlyArray<string>): Omit<PolicyCell, 'label'> {
	if (signals.length === 0) {
		return { value: 'None', tone: 'muted' };
	}
	const title = signals.join(' | ');
	const hasNo = signals.some((signal) => CONTENT_SIGNAL_NO_REGEX.test(signal));
	const hasYes = signals.some((signal) => CONTENT_SIGNAL_YES_REGEX.test(signal));

	if (hasNo && !hasYes) {
		return { value: 'Opt-out', tone: 'success', title };
	}
	if (hasNo && hasYes) {
		return { value: 'Partial', tone: 'warning', title };
	}
	if (!hasNo && hasYes) {
		return { value: 'Allows AI', tone: 'destructive', title };
	}
	return { value: 'Present', tone: 'muted', title };
}

export function classifyXRobotsTag(headersMeta: HeadersMetaAnalysis): Omit<PolicyCell, 'label'> {
	const hasClaudeRule = headersMeta.claudeTargetedDirectives.some((entry) =>
		entry.toLowerCase().includes('x-robots-tag')
	);
	if (hasClaudeRule) {
		return { value: 'Claude rule', tone: 'success' };
	}
	if (headersMeta.xRobotsTags.some((tag) => GLOBAL_AI_OPT_OUT_REGEX.test(tag))) {
		return { value: 'Global opt-out', tone: 'warning' };
	}
	if (headersMeta.xRobotsTags.length > 0) {
		return { value: 'Present', tone: 'muted' };
	}
	return { value: 'None', tone: 'muted' };
}

export function classifyHtmlMeta(headersMeta: HeadersMetaAnalysis): Omit<PolicyCell, 'label'> {
	const hasClaudeRule = headersMeta.claudeTargetedDirectives.some((entry) =>
		entry.toLowerCase().startsWith('meta ')
	);
	if (hasClaudeRule) {
		return { value: 'Claude rule', tone: 'success' };
	}
	if (headersMeta.htmlMetaDirectives.some((entry) => GLOBAL_AI_OPT_OUT_REGEX.test(entry))) {
		return { value: 'Global opt-out', tone: 'warning' };
	}
	if (headersMeta.htmlMetaDirectives.length > 0) {
		return { value: 'Present', tone: 'muted' };
	}
	return { value: 'None', tone: 'muted' };
}

export function buildPolicyCells(report: ScanReport): ReadonlyArray<PolicyCell> {
	return [
		{ label: 'X-Robots-Tag', ...classifyXRobotsTag(report.headersMeta) },
		{ label: 'HTML meta', ...classifyHtmlMeta(report.headersMeta) },
		{ label: 'Content-Signal', ...classifyContentSignal(report.robots.contentSignals) },
		{
			label: 'tdmrep.json',
			value: report.headersMeta.tdmReserved
				? 'Reserved'
				: report.headersMeta.tdmRepFound
					? 'Found'
					: 'None',
			tone: report.headersMeta.tdmReserved
				? 'success'
				: report.headersMeta.tdmRepFound
					? 'warning'
					: 'muted'
		},
		{
			label: '/ai.txt',
			value: report.headersMeta.aiTxtBlocksClaude
				? 'Blocks Claude'
				: report.headersMeta.aiTxtFound
					? 'Found'
					: 'None',
			tone: report.headersMeta.aiTxtBlocksClaude
				? 'success'
				: report.headersMeta.aiTxtFound
					? 'warning'
					: 'muted'
		},
		{
			label: '/llms.txt',
			value: report.headersMeta.llmsTxtFound ? 'Present' : 'None',
			tone: report.headersMeta.llmsTxtFound ? 'info' : 'muted'
		}
	];
}

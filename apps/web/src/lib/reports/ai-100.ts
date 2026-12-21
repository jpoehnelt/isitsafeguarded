import type { PageOrdering } from '@isitsafeguarded/core';
import rawCompanies from './ai-100-data.json';

/** Ordering labels used for this audit. They match the scanner's harness statuses. */
export const STATUS_LABEL: Record<PageOrdering, string> = {
	'no-agent-docs': 'No ordering found',
	'open-only': 'No Claude setup',
	'open-first': 'Other first',
	'claude-first': 'Claude first',
	'claude-only': 'Claude only'
};

const FILE_MARKERS = [
	'.claude/',
	'CLAUDE.md',
	'.claude.json',
	'claude_desktop_config.json'
] as const;
const REPORT_URL =
	/^https:\/\/isitsafeguarded\.com\/report\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// The JSON is a checked-in snapshot. Validate its external links and scoring invariants once.
type SnapshotRow = (typeof rawCompanies)[number];
export type Ai100Company = Readonly<Omit<SnapshotRow, 'status'> & { status: PageOrdering }>;

export interface Ai100Summary {
	readonly sites: number;
	readonly scoreSum: number;
	readonly meanLabel: string;
	readonly medianLabel: string;
	readonly claudeOnly: number;
	readonly claudeFirstOrOnly: number;
	readonly ctaSites: number;
	readonly ctaButtons: number;
	readonly claudeFileSites: number;
	readonly bonusSites: number;
	readonly lowestScore: number;
}

export interface CategoryStat {
	readonly category: string;
	readonly count: number;
	readonly scoreSum: number;
	readonly meanLabel: string;
	readonly mean: number;
}

export interface ScoreBin {
	readonly score: number;
	readonly count: number;
}

export type SignalFilter =
	| PageOrdering
	| 'all'
	| 'claude'
	| 'bonus'
	| 'buttons'
	| 'files'
	| 'lowest';
export type SortKey =
	| 'company'
	| 'category'
	| 'status'
	| 'score'
	| 'priority'
	| 'standards'
	| 'ctaScore';
export type SortDir = 'asc' | 'desc';

export interface CompanyQuery {
	readonly search: string;
	readonly category: string;
	readonly signal: SignalFilter;
	readonly lowestScore: number;
}

const PRIORITY_POINTS: Record<PageOrdering, number> = {
	'no-agent-docs': 25,
	'open-only': 25,
	'open-first': 20,
	'claude-first': 9,
	'claude-only': 0
};

function isStatus(value: string): value is PageOrdering {
	return Object.hasOwn(STATUS_LABEL, value);
}

function isSiteUrl(value: string) {
	const url = new URL(value);
	return url.protocol === 'https:' && !url.username && !url.password;
}

function parseCompany(row: SnapshotRow): Ai100Company {
	const { status, domain, priority, standards, ctaScore, score } = row;
	if (
		!isStatus(status) ||
		!row.company.trim() ||
		!/^[a-z0-9.-]+$/i.test(domain) ||
		!isSiteUrl(row.url) ||
		!REPORT_URL.test(row.reportUrl) ||
		(row.priorityPageUrl ? !isSiteUrl(row.priorityPageUrl) : status !== 'no-agent-docs') ||
		!(Date.parse(row.expiresAt) > Date.parse(row.scannedAt))
	) {
		throw new Error('Invalid AI 100 snapshot for ' + row.company);
	}
	if (
		priority !== PRIORITY_POINTS[status] ||
		![0, 8, 15].includes(standards) ||
		![0, 4, 10].includes(ctaScore) ||
		priority + standards + ctaScore !== score
	) {
		throw new Error('Invalid AI 100 scores for ' + row.company);
	}
	return { ...row, status };
}

export const ai100Companies: readonly Ai100Company[] = rawCompanies.map(parseCompany);

export function savedScanLink(row: Ai100Company, now: number) {
	return now < Date.parse(row.expiresAt)
		? { href: row.reportUrl, label: 'Report' }
		: { href: '/?url=' + encodeURIComponent('https://' + row.domain + '/'), label: 'Scan again' };
}

export function hasClaudeFile(row: Ai100Company): boolean {
	return FILE_MARKERS.some((marker) => row.claudeFiles.includes(marker));
}

/**
 * Round half up to one decimal with integer arithmetic.
 * `toFixed` turns 3815/100 into 38.1 because 38.15 is not exact in binary.
 */
export function formatTenths(numerator: number, denominator: number): string {
	if (denominator === 0) throw new Error('Cannot format a ratio with a zero denominator');
	const tenths = Math.round((numerator * 10) / denominator);
	const sign = tenths < 0 ? '-' : '';
	const absolute = Math.abs(tenths);
	const whole = Math.trunc(absolute / 10);
	const fraction = absolute % 10;
	return fraction === 0 ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
}

export function summarizeAi100(rows: readonly Ai100Company[]): Ai100Summary {
	if (rows.length === 0) throw new Error('AI 100 summary requires rows');
	const scores = rows.map((row) => row.score);
	const scoreSum = scores.reduce((total, score) => total + score, 0);
	const sorted = [...scores].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	const medianLabel =
		sorted.length % 2 === 0
			? formatTenths(sorted[mid - 1] + sorted[mid], 2)
			: formatTenths(sorted[mid], 1);
	return {
		sites: rows.length,
		scoreSum,
		meanLabel: formatTenths(scoreSum, rows.length),
		medianLabel,
		claudeOnly: rows.filter((row) => row.status === 'claude-only').length,
		claudeFirstOrOnly: rows.filter(
			(row) => row.status === 'claude-first' || row.status === 'claude-only'
		).length,
		ctaSites: rows.filter((row) => row.ctaCount > 0).length,
		ctaButtons: rows.reduce((total, row) => total + row.ctaCount, 0),
		claudeFileSites: rows.filter((row) => hasClaudeFile(row)).length,
		bonusSites: rows.filter((row) => row.bonus).length,
		lowestScore: sorted[0]
	};
}

export const ai100Summary = summarizeAi100(ai100Companies);

export function categoryStats(rows: readonly Ai100Company[]): readonly CategoryStat[] {
	const groups = new Map<string, { count: number; scoreSum: number }>();
	for (const row of rows) {
		const group = groups.get(row.category) ?? { count: 0, scoreSum: 0 };
		group.count += 1;
		group.scoreSum += row.score;
		groups.set(row.category, group);
	}
	return [...groups.entries()]
		.map(([category, group]) => ({
			category,
			count: group.count,
			scoreSum: group.scoreSum,
			mean: group.scoreSum / group.count,
			meanLabel: formatTenths(group.scoreSum, group.count)
		}))
		.sort((a, b) => b.mean - a.mean || a.category.localeCompare(b.category, 'en'));
}

export function scoreDistribution(rows: readonly Ai100Company[]): readonly ScoreBin[] {
	const counts = new Map<number, number>();
	for (const row of rows) counts.set(row.score, (counts.get(row.score) ?? 0) + 1);
	return [...counts.entries()]
		.map(([score, count]) => ({ score, count }))
		.sort((a, b) => b.score - a.score);
}

export function priorityStats(rows: readonly Ai100Company[]) {
	const statuses: PageOrdering[] = [
		'claude-only',
		'claude-first',
		'open-first',
		'open-only',
		'no-agent-docs'
	];
	return statuses.map((status) => ({
		status,
		label: STATUS_LABEL[status],
		score: PRIORITY_POINTS[status],
		count: rows.filter((r) => r.status === status).length
	}));
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});
export function scanWindowLabel(rows: readonly Ai100Company[]): string {
	if (!rows.length) throw new Error('AI 100 scan window requires rows');
	const dates = rows.map((r) => r.scannedAt).sort();
	return dateFormat.formatRange(new Date(dates[0]), new Date(dates[dates.length - 1]));
}

export function methodologyNote(rows: readonly Ai100Company[]): string {
	return `The sample excludes Anthropic. Scores exclude bot blocking. Scanned ${scanWindowLabel(rows)} UTC. Saved scans expire after 30 days.`;
}

export const ai100Title = 'AI 100 · Which AI sites put Claude first?';

export function ai100Description(summary: Ai100Summary): string {
	return `The scanner found Claude first or without an open alternative on ${summary.claudeFirstOrOnly} of ${summary.sites} AI sites. The mean harness score was ${summary.meanLabel}/50.`;
}

export function siteHost(url: string): string {
	return new URL(url).host;
}

export function hostNote(row: Ai100Company): string {
	const note = row.note.trim();
	if (!note) return '';
	const host = siteHost(row.url).replace(/^www\./, '');
	if (note === host || note === row.domain) return '';
	return note;
}

export function companyAnchor(domain: string): string {
	const slug = domain
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return `company-${slug}`;
}

export function matchesSignal(
	row: Ai100Company,
	signal: SignalFilter,
	lowestScore: number
): boolean {
	if (signal === 'all') return true;
	if (isStatus(signal)) return row.status === signal;
	if (signal === 'claude') return row.status === 'claude-first' || row.status === 'claude-only';
	if (signal === 'bonus') return row.bonus;
	if (signal === 'buttons') return row.ctaCount > 0;
	if (signal === 'files') return hasClaudeFile(row);
	return row.score === lowestScore;
}

export function filterCompanies(
	rows: readonly Ai100Company[],
	query: CompanyQuery
): Ai100Company[] {
	const needle = query.search.trim().toLowerCase();
	return rows.filter((row) => {
		if (query.category !== 'all' && row.category !== query.category) return false;
		if (!matchesSignal(row, query.signal, query.lowestScore)) return false;
		if (!needle) return true;
		return matchesSearch(row, needle);
	});
}

function matchesSearch(row: Ai100Company, needle: string): boolean {
	const text = [
		row.company,
		row.openHarnesses,
		row.otherHarnesses,
		row.openStandards,
		row.claudeFiles,
		row.ctaLabels,
		row.priorityBasis
	]
		.join('\n')
		.toLowerCase();
	if (text.includes(needle)) return true;
	const host = needle
		.replace(/^https?:\/\//, '')
		.split('/')[0]
		.replace(/^www\./, '');
	if (!host) return false;
	return [row.domain, siteHost(row.url)].some((domain) => {
		const value = domain.toLowerCase().replace(/^www\./, '');
		// Match full domain queries on a label boundary (x.ai must not match a longer domain ending in x.ai).
		return host.includes('.') ? value === host || value.endsWith('.' + host) : value.includes(host);
	});
}

function compareText(a: string, b: string): number {
	return a.localeCompare(b, 'en', { sensitivity: 'base' });
}

export function sortCompanies(
	rows: readonly Ai100Company[],
	key: SortKey,
	dir: SortDir
): Ai100Company[] {
	const sorted = [...rows];
	sorted.sort((a, b) => {
		let primary = 0;
		if (key === 'company' || key === 'category') primary = compareText(a[key], b[key]);
		else if (key === 'status')
			primary = compareText(STATUS_LABEL[a.status], STATUS_LABEL[b.status]);
		else primary = a[key] - b[key];
		if (primary !== 0) return dir === 'asc' ? primary : -primary;
		return compareText(a.company, b.company);
	});
	return sorted;
}

export function statusClass(status: PageOrdering): string {
	if (status === 'claude-only') return 'text-destructive';
	if (status === 'claude-first') return 'text-warning';
	if (status === 'open-first' || status === 'open-only') return 'text-success';
	return 'text-muted-foreground';
}

export function meterClass(ratio: number): string {
	if (ratio >= 0.8) return 'bg-success';
	if (ratio >= 0.45) return 'bg-warning';
	return 'bg-destructive';
}

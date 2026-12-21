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
const SCANNED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
] as const;

export interface Ai100Company {
	readonly company: string;
	readonly domain: string;
	readonly category: string;
	readonly url: string;
	readonly scannedAt: string;
	readonly score: number;
	readonly priority: number;
	readonly standards: number;
	readonly ctaScore: number;
	readonly bonus: boolean;
	readonly status: PageOrdering;
	readonly openHarnesses: string;
	readonly openStandards: string;
	readonly ctaCount: number;
	readonly ctaLabels: string;
	readonly claudeFiles: string;
	readonly priorityBasis: string;
	readonly note: string;
	readonly reportUrl: string;
}

export interface Ai100Summary {
	readonly sites: number;
	readonly scoreSum: number;
	readonly meanLabel: string;
	readonly medianLabel: string;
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

export interface PriorityBand {
	readonly score: number;
	readonly count: number;
	readonly label: string;
}

export type SignalFilter = 'all' | 'claude' | 'bonus' | 'buttons' | 'files' | 'lowest';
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

const PRIORITY_LABEL: Record<number, string> = {
	25: 'No Claude setup or no ordering found',
	20: 'Another harness first',
	9: 'Claude first',
	0: 'Claude only'
};

function fail(index: number, message: string): never {
	throw new Error(`AI 100 row ${index}: ${message}`);
}

function readString(row: Record<string, unknown>, key: string, index: number): string {
	const value = row[key];
	if (typeof value !== 'string') fail(index, `${key} must be a string`);
	return value;
}

function readInt(row: Record<string, unknown>, key: string, index: number): number {
	const value = row[key];
	if (typeof value !== 'number' || !Number.isInteger(value))
		fail(index, `${key} must be an integer`);
	return value;
}

function readUrl(row: Record<string, unknown>, key: string, index: number): string {
	const value = readString(row, key, index);
	let parsed: URL;
	try {
		parsed = new URL(value);
	} catch {
		fail(index, `${key} is not a URL`);
	}
	if (parsed.protocol !== 'https:') fail(index, `${key} must be https`);
	return value;
}

function isStatus(value: string): value is PageOrdering {
	return Object.prototype.hasOwnProperty.call(STATUS_LABEL, value);
}

function parseCompany(value: unknown, index: number): Ai100Company {
	if (!value || typeof value !== 'object') fail(index, 'expected an object');
	const row = value as Record<string, unknown>;
	const status = readString(row, 'status', index);
	if (!isStatus(status)) fail(index, `unknown status ${status}`);
	const bonus = row.bonus;
	if (typeof bonus !== 'boolean') fail(index, 'bonus must be a boolean');
	const scannedAt = readString(row, 'scannedAt', index);
	if (!SCANNED_AT.test(scannedAt)) fail(index, 'scannedAt is not a UTC timestamp');
	const reportUrl = readString(row, 'reportUrl', index);
	if (!REPORT_URL.test(reportUrl)) fail(index, 'reportUrl is not a saved report link');
	const company: Ai100Company = {
		company: readString(row, 'company', index),
		domain: readString(row, 'domain', index),
		category: readString(row, 'category', index),
		url: readUrl(row, 'url', index),
		scannedAt,
		score: readInt(row, 'score', index),
		priority: readInt(row, 'priority', index),
		standards: readInt(row, 'standards', index),
		ctaScore: readInt(row, 'ctaScore', index),
		bonus,
		status,
		openHarnesses: readString(row, 'openHarnesses', index),
		openStandards: readString(row, 'openStandards', index),
		ctaCount: readInt(row, 'ctaCount', index),
		ctaLabels: readString(row, 'ctaLabels', index),
		claudeFiles: readString(row, 'claudeFiles', index),
		priorityBasis: readString(row, 'priorityBasis', index),
		note: readString(row, 'note', index),
		reportUrl
	};
	if (company.company.length === 0 || company.domain.length === 0) {
		fail(index, 'company and domain are required');
	}
	if (company.priority + company.standards + company.ctaScore !== company.score) {
		fail(index, 'sub-scores must add up to the harness score');
	}
	return company;
}

function parseCompanies(input: unknown): readonly Ai100Company[] {
	if (!Array.isArray(input)) throw new Error('AI 100 dataset must be an array');
	return input.map((value, index) => parseCompany(value, index));
}

/** Verified harness-neutrality rows. Bot-blocking fields are not included. */
export const ai100Companies: readonly Ai100Company[] = parseCompanies(rawCompanies);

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

export function priorityStats(rows: readonly Ai100Company[]): readonly PriorityBand[] {
	const counts = new Map<number, number>();
	for (const row of rows) counts.set(row.priority, (counts.get(row.priority) ?? 0) + 1);
	return [25, 20, 9, 0].map((score) => ({
		score,
		count: counts.get(score) ?? 0,
		label: PRIORITY_LABEL[score] ?? String(score)
	}));
}

export function scanWindowLabel(rows: readonly Ai100Company[]): string {
	const days = [...new Set(rows.map((row) => row.scannedAt.slice(0, 10)))].sort();
	if (days.length === 0) throw new Error('AI 100 scan window requires rows');
	const format = (day: string) => {
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
		if (!match) throw new Error(`Invalid scan day: ${day}`);
		const month = MONTHS[Number(match[2]) - 1];
		if (!month) throw new Error(`Invalid scan day: ${day}`);
		return `${Number(match[3])} ${month} ${match[1]}`;
	};
	const first = format(days[0]);
	const last = format(days[days.length - 1]);
	return first === last ? first : `${first}–${last}`;
}

export function methodologyNote(rows: readonly Ai100Company[]): string {
	return `Bot blocking and Anthropic are excluded from this report. Scanned ${scanWindowLabel(rows)} UTC. Saved /report links expire after 30 days.`;
}

export const ai100Title = 'Harness neutrality of 100 AI company sites';

export function ai100Description(summary: Ai100Summary): string {
	return `Mean harness neutrality ${summary.meanLabel}/50 across ${summary.sites} AI company websites. ${summary.claudeFirstOrOnly} put Claude first or show only Claude. ${summary.bonusSites} earn the 1,000-point bonus. Bot blocking and Anthropic are excluded.`;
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
		row.category,
		STATUS_LABEL[row.status],
		row.openHarnesses,
		row.openStandards,
		row.claudeFiles,
		row.ctaLabels,
		row.note,
		row.reportUrl
	]
		.join('\n')
		.toLowerCase();
	if (text.includes(needle)) return true;
	const domain = row.domain.toLowerCase().replace(/^www\./, '');
	const host = siteHost(row.url)
		.toLowerCase()
		.replace(/^www\./, '');
	return (
		domain === needle ||
		host === needle ||
		domain.endsWith(`.${needle}`) ||
		host.endsWith(`.${needle}`)
	);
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

export function priorityClass(score: number): string {
	if (score >= 20) return 'bg-success';
	if (score > 0) return 'bg-warning';
	return 'bg-destructive';
}

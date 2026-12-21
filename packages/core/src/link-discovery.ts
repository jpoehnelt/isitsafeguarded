import * as cheerio from 'cheerio';

const STATIC_EXTENSIONS = new Set([
	'.png',
	'.jpg',
	'.jpeg',
	'.gif',
	'.svg',
	'.webp',
	'.avif',
	'.ico',
	'.css',
	'.js',
	'.mjs',
	'.cjs',
	'.map',
	'.woff',
	'.woff2',
	'.ttf',
	'.otf',
	'.pdf',
	'.zip',
	'.tar',
	'.gz',
	'.mp4',
	'.webm',
	'.mp3',
	'.xml',
	'.json'
]);

const HIGH_PRIORITY_KEYWORDS = [
	'mcp',
	'agent',
	'skill',
	'llms',
	'claude',
	'harness',
	'opencode',
	'cline',
	'goose',
	'aider',
	'codex'
];

const MEDIUM_PRIORITY_KEYWORDS = [
	'doc',
	'quickstart',
	'getting-started',
	'install',
	'setup',
	'integration',
	'developer',
	'cli',
	'api',
	'guide',
	'plugin',
	'connect',
	'cursor'
];

const LOW_PRIORITY_KEYWORDS = ['ai', 'about', 'terms', 'security', 'robots', 'reference'];

function hasStaticExtension(pathname: string): boolean {
	const lower = pathname.toLowerCase();
	const lastDot = lower.lastIndexOf('.');
	if (lastDot === -1) return false;
	const ext = lower.slice(lastDot);
	return STATIC_EXTENSIONS.has(ext);
}

export function normalizeUrlForDedup(url: URL): string {
	const normalizedPath =
		url.pathname.length > 1 && url.pathname.endsWith('/')
			? url.pathname.slice(0, -1)
			: url.pathname;
	return `${url.origin}${normalizedPath}${url.search}`;
}

function apexHostname(hostname: string): string {
	const parts = hostname.toLowerCase().split('.');
	if (parts.length <= 2) return hostname.toLowerCase();
	return parts.slice(-2).join('.');
}

function isAllowedHost(targetHost: string, baseHost: string, allowDocsSubdomain: boolean): boolean {
	const target = targetHost.toLowerCase();
	const base = baseHost.toLowerCase();
	if (target === base) return true;
	if (!allowDocsSubdomain) return false;
	const apex = apexHostname(base);
	return target === `docs.${apex}`;
}

function scoreCandidate(url: URL, anchorText: string): number {
	const hay = `${url.hostname} ${url.pathname} ${anchorText}`.toLowerCase();
	let score = 0;

	for (const kw of HIGH_PRIORITY_KEYWORDS) {
		if (hay.includes(kw)) score += 10;
	}
	for (const kw of MEDIUM_PRIORITY_KEYWORDS) {
		if (hay.includes(kw)) score += 4;
	}
	for (const kw of LOW_PRIORITY_KEYWORDS) {
		if (hay.includes(kw)) score += 1;
	}
	if (url.hostname.toLowerCase().startsWith('docs.')) {
		score += 3;
	}
	return score;
}

export interface DiscoverCandidateUrlsInput {
	readonly baseUrl: URL;
	readonly html: string;
	readonly llmsUrl?: URL;
	readonly excludedUrls?: readonly string[];
	readonly llmsTxt?: string | null;
	readonly maxPages: number;
	readonly allowDocsSubdomain: boolean;
}

interface ScoredCandidate {
	readonly url: string;
	readonly score: number;
	readonly pathLength: number;
}

export function extractMarkdownLinks(
	markdown: string
): ReadonlyArray<{ href: string; text: string }> {
	const results: Array<{ href: string; text: string }> = [];
	const linkRegex = /\[([^\]]*)\]\(([^)\s]+)\)/g;
	let match = linkRegex.exec(markdown);
	while (match !== null) {
		const text = match[1] ?? '';
		const href = match[2] ?? '';
		if (href.length > 0) {
			results.push({ href, text });
		}
		match = linkRegex.exec(markdown);
	}
	return results;
}

export function discoverCandidateUrls(input: DiscoverCandidateUrlsInput): ReadonlyArray<string> {
	const budget = Math.max(0, input.maxPages - 1);
	if (budget === 0) return [];

	const excluded = new Set([
		normalizeUrlForDedup(input.baseUrl),
		...(input.excludedUrls ?? []).map((url) => normalizeUrlForDedup(new URL(url)))
	]);
	const bestByUrl = new Map<string, ScoredCandidate>();

	const consider = (rawHref: string, text: string, base = input.baseUrl) => {
		const trimmed = rawHref.trim();
		if (
			trimmed.length === 0 ||
			trimmed.startsWith('#') ||
			trimmed.startsWith('mailto:') ||
			trimmed.startsWith('tel:') ||
			trimmed.startsWith('javascript:')
		) {
			return;
		}
		let resolved: URL;
		try {
			resolved = new URL(trimmed, base);
		} catch {
			// Skip malformed hrefs discovered on external websites.
			return;
		}
		if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return;
		if (!isAllowedHost(resolved.hostname, input.baseUrl.hostname, input.allowDocsSubdomain)) return;
		if (hasStaticExtension(resolved.pathname)) return;

		const normalized = normalizeUrlForDedup(resolved);
		if (excluded.has(normalized)) return;

		const candidateScore = scoreCandidate(resolved, text);
		const existing = bestByUrl.get(normalized);
		if (existing === undefined || candidateScore > existing.score) {
			bestByUrl.set(normalized, {
				url: normalized,
				score: candidateScore,
				pathLength: resolved.pathname.length
			});
		}
	};

	if (input.html.trim().length > 0) {
		const $ = cheerio.load(input.html);
		$('a[href]').each((_, element) => {
			const href = $(element).attr('href');
			if (!href) return;
			const text = $(element).text().trim();
			consider(href, text);
		});
	}

	if (input.llmsTxt && input.llmsTxt.trim().length > 0) {
		for (const link of extractMarkdownLinks(input.llmsTxt)) {
			consider(link.href, link.text, input.llmsUrl);
		}
	}

	return [...bestByUrl.values()]
		.sort((a, b) => {
			if (b.score !== a.score) return b.score - a.score;
			if (a.pathLength !== b.pathLength) return a.pathLength - b.pathLength;
			return a.url.localeCompare(b.url);
		})
		.slice(0, budget)
		.map((entry) => entry.url);
}

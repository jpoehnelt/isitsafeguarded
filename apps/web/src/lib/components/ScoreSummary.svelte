<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import { Button, buttonVariants } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import type { ScanReport } from '@isitsafeguarded/core';
	import Braces from '@lucide/svelte/icons/braces';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import type { ScanCacheMeta } from '$lib/server/scan.js';

	let {
		report,
		query,
		cacheInfo = null
	}: {
		report: ScanReport;
		query?: {
			readonly url: string;
			readonly includeProbes: boolean;
			readonly includeCrawl: boolean;
			readonly maxPages: number;
		};
		cacheInfo?: ScanCacheMeta | null;
	} = $props();

	const verdictVariant = $derived(
		report.verdict === 'safeguarded'
			? 'success'
			: report.verdict === 'partial'
				? 'warning'
				: 'destructive'
	);

	const verdictAccentClass = $derived(
		report.verdict === 'safeguarded'
			? 'border-l-success'
			: report.verdict === 'partial'
				? 'border-l-warning'
				: 'border-l-destructive'
	);

	const verdictText = $derived(
		report.verdict === 'safeguarded'
			? 'Safeguarded'
			: report.verdict === 'partial'
				? 'Partial'
				: 'Exposed'
	);

	const jsonUrl = $derived.by(() => {
		const params = new URLSearchParams();
		params.set('url', query?.url || report.finalUrl);
		if (query && !query.includeProbes) params.set('probes', '0');
		if (query && !query.includeCrawl) params.set('crawl', '0');
		if (query) params.set('maxPages', String(query.maxPages));
		return `/api/scan?${params.toString()}`;
	});

	const cachedAtLabel = $derived.by(() => {
		if (!cacheInfo?.hit) return null;
		const parsed = new Date(cacheInfo.cachedAt);
		if (Number.isNaN(parsed.getTime())) return cacheInfo.cachedAt;
		return parsed.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
	});

	function pillarBarClass(score: number, maxScore: number): string {
		if (maxScore <= 0) return 'bg-muted-foreground';
		const ratio = score / maxScore;
		if (ratio >= 0.8) return 'bg-success';
		if (ratio >= 0.45) return 'bg-warning';
		return 'bg-destructive';
	}

	function pillarPercent(score: number, maxScore: number): number {
		if (maxScore <= 0) return 0;
		return Math.min(100, Math.max(0, Math.round((score / maxScore) * 100)));
	}
</script>

<section
	class={`overflow-hidden rounded-lg border border-l-4 border-border bg-card ${verdictAccentClass}`}
	aria-labelledby="score-heading"
>
	<div class="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
		<div class="min-w-0 space-y-2.5">
			<div class="flex flex-wrap items-center gap-2.5">
				<h2 id="score-heading" class="min-w-0 text-lg font-semibold tracking-tight break-all">
					<a
						href={report.finalUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-1.5 hover:text-primary hover:underline"
					>
						<span>{report.finalUrl}</span>
						<ExternalLink class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
					</a>
				</h2>
				<Badge variant={verdictVariant}>{verdictText}</Badge>
			</div>
			<p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">{report.summary}</p>
			<p class="text-xs text-muted-foreground">
				Scanned {report.crawledUrls.length} page{report.crawledUrls.length === 1 ? '' : 's'} in
				<span class="font-mono text-foreground">{report.durationMs} ms</span>
				{#if cachedAtLabel}
					<span aria-hidden="true"> · </span>
					<span>Cached {cachedAtLabel}</span>
				{/if}
			</p>
		</div>

		<div class="flex shrink-0 flex-row items-end justify-between gap-4 sm:flex-col sm:items-end">
			<div class="text-left sm:text-right">
				<div class="text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
					{report.score}<span class="text-lg font-normal text-muted-foreground"
						>/{report.maxScore}</span
					>
				</div>
				<div class="mt-1.5 text-xs font-medium text-muted-foreground">Grade {report.grade}</div>
			</div>

			<div class="flex flex-wrap items-center justify-end gap-2">
				{#if cacheInfo?.hit}
					<Button
						type="submit"
						form="scan-form"
						name="refresh"
						value="1"
						size="sm"
						variant="secondary"
					>
						Rescan
					</Button>
				{/if}
				<CopyButton
					value={() => (typeof window !== 'undefined' ? window.location.href : report.finalUrl)}
					label="Copy link"
					size="sm"
					variant="secondary"
				/>
				<a href={jsonUrl} class={buttonVariants({ variant: 'secondary', size: 'sm' })}>
					<Braces class="size-3.5" aria-hidden="true" />
					JSON
				</a>
			</div>
		</div>
	</div>

	<dl
		class="grid grid-cols-1 gap-5 border-t border-border bg-muted/30 px-5 py-4 sm:grid-cols-2 sm:px-6"
	>
		{#each report.pillars as pillar (pillar.id)}
			<div class="min-w-0">
				<div class="flex items-baseline justify-between gap-2">
					<dt class="text-xs font-medium text-muted-foreground">{pillar.label}</dt>
					<dd class="font-mono text-xs text-foreground">
						<span class="text-sm font-semibold">{pillar.score}</span>
						<span class="text-muted-foreground">/ {pillar.maxScore}</span>
					</dd>
				</div>
				<div
					class="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={pillar.maxScore}
					aria-valuenow={pillar.score}
					aria-label={pillar.label}
				>
					<div
						class={`h-full rounded-full transition-all ${pillarBarClass(pillar.score, pillar.maxScore)}`}
						style:width={`${pillarPercent(pillar.score, pillar.maxScore)}%`}
					></div>
				</div>
			</div>
		{/each}
	</dl>
</section>

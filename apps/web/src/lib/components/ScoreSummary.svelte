<script lang="ts">
	import { buttonVariants, Button } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import type { ScanReport } from '@isitsafeguarded/core';
	import Braces from '@lucide/svelte/icons/braces';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import VerdictSeal from '$lib/components/VerdictSeal.svelte';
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

	const SEGMENTS = Array.from({ length: 20 }, (_, i) => i);

	const classificationBarClass = $derived(
		report.verdict === 'safeguarded'
			? 'bg-success/10 border-success/35 text-success'
			: report.verdict === 'partial'
				? 'bg-warning/10 border-warning/35 text-warning'
				: 'bg-destructive/10 border-destructive/35 text-destructive'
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

	const pillarMeters = $derived(
		report.pillars.map((pillar) => {
			const ratio = pillar.maxScore > 0 ? pillar.score / pillar.maxScore : 0;
			const litCount = Math.min(20, Math.max(0, Math.round(ratio * 20)));
			const litClass =
				ratio >= 0.8 ? 'bg-success' : ratio >= 0.45 ? 'bg-warning' : 'bg-destructive';
			return { pillar, litCount, litClass };
		})
	);
</script>

<section
	class="dossier-plate overflow-hidden rounded-sm bg-card"
	aria-labelledby="score-heading"
>
	<div
		class={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2 font-mono text-[11px] font-semibold tracking-[0.1em] uppercase sm:px-6 ${classificationBarClass}`}
	>
		<span>Classification: {verdictText}</span>
		<span class="font-medium tracking-[0.06em] text-muted-foreground">
			{report.crawledUrls.length} page{report.crawledUrls.length === 1 ? '' : 's'} · {report.durationMs}
			ms{#if cachedAtLabel} · Cached {cachedAtLabel}{/if}
		</span>
	</div>

	<div class="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
		<div class="flex min-w-0 items-start gap-4 sm:items-center sm:gap-5">
			<VerdictSeal verdict={report.verdict} grade={report.grade} />

			<div class="min-w-0 space-y-2">
				<h2
					id="score-heading"
					class="min-w-0 font-mono text-base font-semibold tracking-tight break-all sm:text-lg"
				>
					<a
						href={report.finalUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-1.5 hover:text-signal hover:underline"
					>
						<span>{report.finalUrl}</span>
						<ExternalLink class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
					</a>
				</h2>
				<p class="max-w-xl text-sm leading-relaxed text-muted-foreground">{report.summary}</p>
			</div>
		</div>

		<div class="flex shrink-0 flex-col items-start gap-3 sm:items-end sm:gap-4">
			<div class="flex items-baseline gap-2">
				<span class="font-mono text-5xl font-bold leading-none tracking-tighter sm:text-6xl">
					{report.score}
				</span>
				<span class="font-mono text-sm text-muted-foreground">/{report.maxScore}</span>
				<span
					class="ml-1 shrink-0 whitespace-nowrap border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase"
				>
					GR {report.grade}
				</span>
			</div>

			<div class="flex flex-wrap items-center gap-2 sm:justify-end">
				{#if cacheInfo?.hit}
					<Button
						type="submit"
						form="scan-form"
						name="refresh"
						value="1"
						size="sm"
						variant="secondary"
						class="rounded-sm font-mono text-[11px] font-semibold tracking-[0.06em] uppercase"
					>
						Rescan
					</Button>
				{/if}
				<CopyButton
					value={() => (typeof window !== 'undefined' ? window.location.href : report.finalUrl)}
					label="Copy link"
					size="sm"
					variant="secondary"
					class="rounded-sm font-mono text-[11px] font-semibold tracking-[0.06em] uppercase"
				/>
				<a
					href={jsonUrl}
					class={buttonVariants({
						variant: 'secondary',
						size: 'sm',
						class: 'rounded-sm font-mono text-[11px] font-semibold tracking-[0.06em] uppercase'
					})}
				>
					<Braces class="size-3.5" aria-hidden="true" />
					JSON
				</a>
			</div>
		</div>
	</div>

	<dl
		class="grid grid-cols-1 gap-6 border-t border-border bg-muted/35 px-5 py-4 sm:grid-cols-2 sm:px-6"
	>
		{#each pillarMeters as { pillar, litCount, litClass } (pillar.id)}
			<div class="min-w-0">
				<div class="flex items-baseline justify-between gap-2">
					<dt class="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
						{pillar.label}
					</dt>
					<dd class="font-mono text-xs">
						<span class="font-bold text-foreground">{pillar.score}</span>
						<span class="text-muted-foreground">/ {pillar.maxScore}</span>
					</dd>
				</div>
				<div
					class="mt-2 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={pillar.maxScore}
					aria-valuenow={pillar.score}
					aria-label={pillar.label}
				>
					{#each SEGMENTS as idx (`${pillar.id}-seg-${idx}`)}
						<span
							class={`h-3 rounded-[1px] ${idx < litCount ? litClass : 'border border-border/70 bg-secondary'}`}
						></span>
					{/each}
				</div>
				<div
					class="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground"
					aria-hidden="true"
				>
					<span>0</span>
					<span>50%</span>
					<span>100%</span>
				</div>
			</div>
		{/each}
	</dl>
</section>

<script lang="ts">
	import { Button, buttonVariants } from '@benchcutlogic/ui/button';
	import { CopyButton } from '@benchcutlogic/ui/copy-button';
	import type { ScanReport } from '@isitsafeguarded/core';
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

	const SEGMENTS = Array.from({ length: 20 }, (_, i) => i);

	const topBorderClass = $derived(
		report.verdict === 'safeguarded'
			? 'border-t-success'
			: report.verdict === 'partial'
				? 'border-t-warning'
				: 'border-t-destructive'
	);

	const verdictPillClass = $derived(
		report.verdict === 'safeguarded'
			? 'bg-success text-success-foreground'
			: report.verdict === 'partial'
				? 'bg-warning text-warning-foreground'
				: 'bg-destructive text-destructive-foreground'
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

<section class={`border-t-4 pt-4 ${topBorderClass}`} aria-labelledby="score-heading">
	<div class={`inline-block px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wide ${verdictPillClass}`}>
		{verdictText} · Grade {report.grade}
	</div>

	<div class="mt-4 flex items-baseline gap-1.5">
		<span class="font-mono text-6xl font-bold leading-none tracking-tighter">
			{report.score}
		</span>
		<span class="font-mono text-base text-muted-foreground">/{report.maxScore}</span>
	</div>

	<div class="mt-4 space-y-2">
		<h2 id="score-heading" class="font-mono text-xs font-semibold break-all text-foreground">
			<a
				href={report.finalUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="inline-flex items-center gap-1 hover:underline hover:underline-offset-4"
			>
				<span>{report.finalUrl}</span>
				<ExternalLink class="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
			</a>
		</h2>
		<p class="text-xs leading-relaxed text-muted-foreground">{report.summary}</p>
		<p class="font-mono text-[11px] text-muted-foreground">
			{report.crawledUrls.length} page{report.crawledUrls.length === 1 ? '' : 's'} · {report.durationMs}
			ms{#if cachedAtLabel}<br />Cached {cachedAtLabel}{/if}
		</p>
	</div>

	<dl class="mt-6 space-y-4 border-t border-border pt-4">
		{#each pillarMeters as { pillar, litCount, litClass } (pillar.id)}
			<div>
				<div class="flex items-baseline justify-between gap-2">
					<dt class="text-xs font-medium text-muted-foreground">{pillar.label}</dt>
					<dd class="font-mono text-xs">
						<span class="font-semibold text-foreground">{pillar.score}</span>
						<span class="text-muted-foreground">/{pillar.maxScore}</span>
					</dd>
				</div>
				<div
					class="mt-1.5 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-0.5"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={pillar.maxScore}
					aria-valuenow={pillar.score}
					aria-label={pillar.label}
				>
					{#each SEGMENTS as idx (`${pillar.id}-seg-${idx}`)}
						<span
							class={`h-2.5 ${idx < litCount ? litClass : 'bg-secondary'}`}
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

	<nav
		aria-label="Report sections"
		class="mt-6 hidden flex-col gap-1.5 border-t border-border pt-4 font-mono text-xs text-muted-foreground lg:flex"
	>
		<a href="#checks-heading" class="hover:text-foreground hover:underline hover:underline-offset-4">
			Checks
		</a>
		<a href="#bots-heading" class="hover:text-foreground hover:underline hover:underline-offset-4">
			Bot enforcement
		</a>
		<a href="#harness-heading" class="hover:text-foreground hover:underline hover:underline-offset-4">
			Harness priority
		</a>
		{#if report.remediations.length > 0}
			<a
				href="#remediations-heading"
				class="hover:text-foreground hover:underline hover:underline-offset-4"
			>
				Fixes
			</a>
		{/if}
	</nav>

	<div class="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
		{#if cacheInfo?.hit}
			<Button
				type="submit"
				form="scan-form"
				name="refresh"
				value="1"
				size="sm"
				variant="secondary"
				class="font-mono text-xs font-medium"
			>
				Rescan
			</Button>
		{/if}
		<CopyButton
			value={() => (typeof window !== 'undefined' ? window.location.href : report.finalUrl)}
			label="Copy link"
			size="sm"
			variant="secondary"
			class="font-mono text-xs font-medium"
		/>
		<a
			href={jsonUrl}
			class={buttonVariants({
				variant: 'secondary',
				size: 'sm',
				class: 'font-mono text-xs font-medium'
			})}
		>
			JSON
		</a>
	</div>
</section>

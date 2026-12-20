<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	const verdictVariant = $derived(
		report.verdict === 'safeguarded'
			? 'success'
			: report.verdict === 'partial'
				? 'warning'
				: 'destructive'
	);

	const verdictText = $derived(
		report.verdict === 'safeguarded'
			? 'Safeguarded'
			: report.verdict === 'partial'
				? 'Partial'
				: 'Exposed'
	);
</script>

<section class="border-t border-border pt-8" aria-labelledby="score-heading">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
		<div class="min-w-0 space-y-2">
			<div class="flex flex-wrap items-center gap-2.5">
				<h2 id="score-heading" class="text-lg font-semibold tracking-tight break-all">
					{report.finalUrl}
				</h2>
				<Badge variant={verdictVariant}>{verdictText}</Badge>
			</div>
			<p class="max-w-2xl text-sm text-muted-foreground">{report.summary}</p>
			<p class="text-xs text-muted-foreground">
				Scanned {report.crawledUrls.length} page(s) in {report.durationMs} ms.
			</p>
		</div>

		<div class="shrink-0 text-left sm:text-right">
			<div class="text-4xl font-semibold tracking-tight leading-none">
				{report.score}<span class="text-lg font-normal text-muted-foreground">/{report.maxScore}</span>
			</div>
			<div class="mt-1 text-xs font-medium text-muted-foreground">Grade {report.grade}</div>
		</div>
	</div>

	<dl class="mt-6 grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2">
		{#each report.pillars as pillar (pillar.id)}
			<div class="min-w-0">
				<dt class="text-xs font-medium text-muted-foreground">{pillar.label}</dt>
				<dd class="mt-1 flex items-baseline gap-2">
					<span class="text-xl font-semibold">{pillar.score}</span>
					<span class="text-xs text-muted-foreground">/ {pillar.maxScore}</span>
				</dd>
				<div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
					<div
						class="h-full bg-primary"
						style:width={`${pillar.maxScore > 0 ? Math.round((pillar.score / pillar.maxScore) * 100) : 0}%`}
					></div>
				</div>
			</div>
		{/each}
	</dl>
</section>

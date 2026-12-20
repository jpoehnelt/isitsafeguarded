<script lang="ts">
	import BotMatrix from '$lib/components/BotMatrix.svelte';
	import ChecksList from '$lib/components/ChecksList.svelte';
	import HarnessComparison from '$lib/components/HarnessComparison.svelte';
	import RemediationPanel from '$lib/components/RemediationPanel.svelte';
	import ScoreSummary from '$lib/components/ScoreSummary.svelte';

	import type { ScanReport } from '@isitsafeguarded/core';
	import type { ScanCacheMeta } from '$lib/server/scan.js';
	import type { ScanQuery } from '../../routes/+page.server.js';
	let {
		report,
		query,
		cacheInfo,
		shared = false
	}: {
		report: ScanReport;
		query?: ScanQuery;
		cacheInfo?: ScanCacheMeta | null;
		shared?: boolean;
	} = $props();
</script>

<div class="mt-6 grid grid-cols-1 gap-8 sm:mt-8 lg:grid-cols-[296px_minmax(0,1fr)] lg:gap-12">
	<aside class="min-w-0 lg:sticky lg:top-6 lg:self-start">
		<ScoreSummary {report} {query} {cacheInfo} {shared} />
	</aside>

	<div class="min-w-0 space-y-12">
		<ChecksList {report} />
		<BotMatrix {report} />
		<HarnessComparison {report} />
		<RemediationPanel items={report.remediations} />

		{#if report.warnings.length > 0}
			<section aria-labelledby="warnings-heading">
				<h2
					id="warnings-heading"
					class="border-b border-foreground pb-2 text-base font-semibold tracking-tight"
				>
					Warnings
				</h2>
				<ul
					class="divide-y divide-border border-b border-border font-mono text-xs text-muted-foreground"
				>
					{#each report.warnings as warning, i (`warn-${i}`)}
						<li class="break-words py-2.5">{warning}</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>

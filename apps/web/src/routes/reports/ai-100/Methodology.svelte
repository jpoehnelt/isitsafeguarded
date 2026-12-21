<script lang="ts">
	import {
		ai100Companies as rows,
		ai100Summary as summary,
		categoryStats,
		methodologyNote,
		meterClass,
		priorityStats,
		type ScoreBin
	} from '$lib/reports/ai-100.js';
	let { bins }: { bins: readonly ScoreBin[] } = $props();
	const categories = categoryStats(rows);
	const priorities = priorityStats(rows);
	const largest = $derived(Math.max(...bins.map((bin) => bin.count)));
</script>

<details class="border-y border-border text-sm">
	<summary class="cursor-pointer py-3 font-medium hover:underline"
		>Scoring, categories and score distribution</summary
	>
	<div class="grid gap-x-12 gap-y-5 pb-6 leading-relaxed text-muted-foreground md:grid-cols-2">
		<div class="space-y-3">
			<p>{methodologyNote(rows)}</p>
			<p>
				<strong>Priority (25 points).</strong> The scanner checks the homepage first, then linked pages.
				It looks at the default tab, the first install action or the order of mentions. Each site gets
				one ordering from one page. “Claude only” means the scanner found Claude setup without an open
				alternative on that page. Other pages may mention different tools.
			</p>
			<dl class="grid grid-cols-[1fr_auto] font-mono text-xs">
				{#each priorities as band (band.status)}<dt>{band.label}</dt>
					<dd class="text-right">{band.score}/25</dd>{/each}
			</dl>
			<p>
				<strong>Standards (15 points).</strong> Sites without Claude-specific files earn 15. Sites with
				Claude files alongside open agent files earn 8. Claude files alone earn 0.
			</p>
			<p>
				<strong>Actions (10 points).</strong> The scanner found {summary.ctaButtons} Claude buttons and
				links across {summary.ctaSites} sites. Sites without these actions earn 10. Sites with them earn
				4 if they also mention an open harness and 0 otherwise.
			</p>
			<p>
				<strong>Bonus.</strong> Sites that mention another harness without mentioning Claude earn a separate
				1,000-point score. All charts and averages here use only the 50-point harness score.
			</p>
			<a href="/#rubric" class="inline-block underline underline-offset-4">Full rubric</a>
		</div>
		<div>
			<h3 class="mb-3 font-semibold text-foreground">Mean score by category · out of 50</h3>
			{#each categories as row (row.category)}
				<div class="mb-1.5 grid grid-cols-[minmax(0,1.6fr)_1fr_4ch] items-center gap-3 text-xs">
					<span>{row.category} ({row.count})</span>
					<span class="h-1.5 bg-secondary"
						><span class="block h-full {meterClass(row.mean / 50)}" style:width={row.mean * 2 + '%'}
						></span></span
					>
					<span class="text-right font-mono">{row.meanLabel}</span>
				</div>
			{/each}
			<h3 class="mt-6 mb-3 font-semibold text-foreground">Sites by score</h3>
			{#each bins as bin (bin.score)}
				<div class="grid grid-cols-[5ch_1fr_3ch] items-center gap-3 font-mono text-xs">
					<span>{bin.score}/50</span>
					<span class="h-1.5"
						><span
							class="block h-full bg-foreground"
							style:width={(bin.count / largest) * 100 + '%'}
						></span></span
					>
					<span class="text-right">{bin.count}</span>
				</div>
			{/each}
		</div>
	</div>
</details>

<style>
	strong {
		color: var(--foreground);
	}
</style>

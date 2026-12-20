<script lang="ts">
	import type { CheckStatus, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	const REDUNDANT_DETAIL_CHECK_IDS = new Set(['robots-txt-bots', 'live-ua-probes']);

	const counts = $derived.by(() => {
		let passed = 0;
		let warned = 0;
		let failed = 0;
		for (const check of report.checks) {
			if (check.status === 'pass') passed += 1;
			else if (check.status === 'warn') warned += 1;
			else if (check.status === 'fail') failed += 1;
		}
		return { passed, warned, failed };
	});

	function statusTextClass(status: CheckStatus): string {
		if (status === 'pass') return 'text-success';
		if (status === 'warn') return 'text-warning';
		if (status === 'fail') return 'text-destructive';
		return 'text-info';
	}
</script>

<section aria-labelledby="checks-heading">
	<div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-foreground pb-2">
		<h2 id="checks-heading" class="scroll-mt-6 text-base font-semibold tracking-tight">Checks</h2>
		<p class="font-mono text-xs text-muted-foreground">
			{counts.passed} pass · {counts.warned} warn · {counts.failed} fail
		</p>
	</div>

	<ul class="divide-y divide-border border-b border-border">
		{#each report.checks as check (check.id)}
			<li class="py-4">
				<div class="flex items-start gap-4">
					<span
						class={`w-10 shrink-0 pt-0.5 font-mono text-[11px] font-bold uppercase ${statusTextClass(check.status)}`}
					>
						{check.status}
					</span>

					<div class="min-w-0 flex-1 space-y-1">
						<div class="flex flex-wrap items-baseline justify-between gap-2">
							<span class="text-sm font-medium text-foreground">{check.title}</span>
							{#if check.maxScore > 0}
								<span class="shrink-0 font-mono text-xs text-muted-foreground">
									<span class="font-semibold text-foreground">{check.score}</span>/{check.maxScore}
								</span>
							{:else}
								<span class="shrink-0 font-mono text-[11px] text-muted-foreground">unscored</span>
							{/if}
						</div>

						<p class="text-xs leading-relaxed text-muted-foreground sm:text-sm">{check.summary}</p>

						{#if check.details.length > 0 && !REDUNDANT_DETAIL_CHECK_IDS.has(check.id)}
							<ul class="mt-2 space-y-1 border-l-2 border-border pl-3 font-mono text-xs text-muted-foreground">
								{#each check.details as detail, i (`${check.id}-${i}`)}
									<li class="wrap-anywhere">{detail}</li>
								{/each}
							</ul>
						{/if}
					</div>
				</div>
			</li>
		{/each}
	</ul>
</section>

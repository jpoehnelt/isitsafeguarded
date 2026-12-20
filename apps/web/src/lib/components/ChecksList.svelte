<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { CheckStatus, ScanReport } from '@isitsafeguarded/core';
	import Check from '@lucide/svelte/icons/check';
	import Info from '@lucide/svelte/icons/info';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/x';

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

	function badgeVariant(status: CheckStatus) {
		if (status === 'pass') return 'success';
		if (status === 'warn') return 'warning';
		if (status === 'fail') return 'destructive';
		return 'outline';
	}

	function iconClass(status: CheckStatus): string {
		if (status === 'pass') return 'text-success';
		if (status === 'warn') return 'text-warning';
		if (status === 'fail') return 'text-destructive';
		return 'text-info';
	}
</script>

<section class="space-y-3" aria-labelledby="checks-heading">
	<div class="flex flex-wrap items-baseline justify-between gap-2">
		<h2 id="checks-heading" class="text-base font-semibold tracking-tight">Checks</h2>
		<p class="text-xs text-muted-foreground">
			{counts.passed} passed · {counts.warned} warning{counts.warned === 1 ? '' : 's'} ·
			{counts.failed} failed
		</p>
	</div>

	<ul class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
		{#each report.checks as check (check.id)}
			<li class="px-4 py-3.5 sm:px-5">
				<div class="flex items-start gap-3">
					<span class={`mt-0.5 shrink-0 ${iconClass(check.status)}`} aria-hidden="true">
						{#if check.status === 'pass'}
							<Check class="size-4" />
						{:else if check.status === 'warn'}
							<TriangleAlert class="size-4" />
						{:else if check.status === 'fail'}
							<X class="size-4" />
						{:else}
							<Info class="size-4" />
						{/if}
					</span>

					<div class="min-w-0 flex-1 space-y-1">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="flex min-w-0 flex-wrap items-center gap-2">
								<span class="text-sm font-medium">{check.title}</span>
								<Badge variant={badgeVariant(check.status)} size="sm">{check.status}</Badge>
							</div>
							{#if check.maxScore > 0}
								<span class="shrink-0 font-mono text-xs text-muted-foreground">
									<span class="text-foreground">{check.score}</span> / {check.maxScore}
								</span>
							{:else}
								<span class="shrink-0 font-mono text-xs text-muted-foreground">not scored</span>
							{/if}
						</div>

						<p class="text-xs leading-relaxed text-muted-foreground sm:text-sm">{check.summary}</p>

						{#if check.details.length > 0 && !REDUNDANT_DETAIL_CHECK_IDS.has(check.id)}
							<ul class="mt-2 space-y-1 border-l-2 border-border pl-3 font-mono text-xs text-muted-foreground">
								{#each check.details as detail, i (`${check.id}-${i}`)}
									<li class="break-words">{detail}</li>
								{/each}
							</ul>
						{/if}
					</div>
				</div>
			</li>
		{/each}
	</ul>
</section>

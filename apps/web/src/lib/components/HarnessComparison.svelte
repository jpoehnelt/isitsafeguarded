<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { PageOrdering, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	function orderingVariant(ordering: PageOrdering) {
		if (ordering === 'open-only' || ordering === 'open-first') return 'success';
		if (ordering === 'claude-first') return 'warning';
		if (ordering === 'claude-only') return 'destructive';
		return 'outline';
	}
</script>

<section class="mt-10 border-t border-border pt-8" aria-labelledby="harness-heading">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 id="harness-heading" class="text-base font-semibold tracking-tight">Harness priority audit</h2>
		<Badge variant={orderingVariant(report.harnessAudit.status)}>
			{report.harnessAudit.status}
		</Badge>
	</div>

	<div class="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
		<div class="border border-border bg-card p-3.5">
			<div class="text-xs font-medium text-muted-foreground">First harness</div>
			<div class="mt-1 text-xs font-medium">
				{report.harnessAudit.firstDetectedHarness ?? 'None detected'}
			</div>
			{#if report.harnessAudit.defaultTabHarness}
				<div class="mt-1 text-xs text-muted-foreground">
					Default tab: {report.harnessAudit.defaultTabHarness}
				</div>
			{/if}
		</div>
		<div class="border border-border bg-card p-3.5">
			<div class="text-xs font-medium text-muted-foreground">Open harnesses found</div>
			<div class="mt-1 text-xs">
				{report.harnessAudit.detectedOpenHarnesses.length > 0
					? report.harnessAudit.detectedOpenHarnesses.join(', ')
					: 'None detected'}
			</div>
		</div>
		<div class="border border-border bg-card p-3.5">
			<div class="text-xs font-medium text-muted-foreground">Open standards found</div>
			<div class="mt-1 text-xs">
				{report.harnessAudit.detectedOpenStandards.length > 0
					? report.harnessAudit.detectedOpenStandards.join(', ')
					: 'None detected'}
			</div>
		</div>
		<div class="border border-border bg-card p-3.5">
			<div class="text-xs font-medium text-muted-foreground">Claude patterns found</div>
			<div class="mt-1 text-xs">
				{report.harnessAudit.detectedClaudePatterns.length > 0
					? report.harnessAudit.detectedClaudePatterns.join(', ')
					: 'None detected'}
			</div>
		</div>
	</div>

	{#if report.harnessAudit.tabGroups.some((g) => g.claudeFirst)}
		<div class="mt-4 border border-warning/40 bg-warning/10 p-3.5 text-xs">
			<div class="font-medium">Claude-first tab groups</div>
			<ul class="mt-1.5 space-y-1 font-mono">
				{#each report.harnessAudit.tabGroups.filter((g) => g.claudeFirst) as group, i (`tab-${i}`)}
					<li>
						{group.pageUrl}: [{group.items.join(', ')}]{group.activeItem
							? ` (active: ${group.activeItem})`
							: ''}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	<div class="mt-4 overflow-x-auto border border-border bg-card">
		<table class="w-full text-left text-sm">
			<thead class="border-b border-border bg-muted/60 text-xs font-medium text-muted-foreground">
				<tr>
					<th class="px-3 py-2.5">Page</th>
					<th class="px-3 py-2.5">Ordering</th>
					<th class="px-3 py-2.5">Claude signals</th>
					<th class="px-3 py-2.5">Open harnesses</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each report.harnessAudit.pages as page (page.url)}
					<tr>
						<td class="px-3 py-2.5 font-mono text-xs whitespace-nowrap">{page.url}</td>
						<td class="px-3 py-2.5">
							<Badge variant={orderingVariant(page.ordering)} size="sm">
								{page.ordering}
							</Badge>
						</td>
						<td class="px-3 py-2.5 text-xs text-muted-foreground">
							{page.claudeSignals.length > 0 ? page.claudeSignals.join(', ') : 'none'}
						</td>
						<td class="px-3 py-2.5 text-xs text-muted-foreground">
							{page.openHarnessSignals.length > 0 ? page.openHarnessSignals.join(', ') : 'none'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

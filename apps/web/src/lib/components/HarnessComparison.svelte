<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { PageOrdering, ScanReport } from '@isitsafeguarded/core';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { report }: { report: ScanReport } = $props();

	function orderingVariant(ordering: PageOrdering) {
		if (ordering === 'open-only' || ordering === 'open-first') return 'success';
		if (ordering === 'claude-first') return 'warning';
		if (ordering === 'claude-only') return 'destructive';
		return 'outline';
	}

	function formatPageLabel(pageUrl: string, origin: string): string {
		try {
			const parsed = new URL(pageUrl);
			if (parsed.origin === origin) {
				return `${parsed.pathname}${parsed.search}` || '/';
			}
			return `${parsed.host}${parsed.pathname}${parsed.search}`;
		} catch {
			return pageUrl;
		}
	}
</script>

<section class="space-y-3" aria-labelledby="harness-heading">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 id="harness-heading" class="text-base font-semibold tracking-tight">Harness priority audit</h2>
		<Badge variant={orderingVariant(report.harnessAudit.status)}>
			{report.harnessAudit.status}
		</Badge>
	</div>

	<dl
		class="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
	>
		<div class="p-4">
			<dt class="text-xs font-medium text-muted-foreground">First harness</dt>
			<dd class="mt-1 text-sm font-medium text-foreground">
				{report.harnessAudit.firstDetectedHarness ?? 'None detected'}
			</dd>
			{#if report.harnessAudit.defaultTabHarness}
				<dd class="mt-1 text-xs text-muted-foreground">
					Default tab: {report.harnessAudit.defaultTabHarness}
				</dd>
			{/if}
		</div>

		<div class="p-4">
			<dt class="text-xs font-medium text-muted-foreground">Open harnesses</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenHarnesses.length > 0
					? report.harnessAudit.detectedOpenHarnesses.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div class="border-t border-border p-4 lg:border-t-0">
			<dt class="text-xs font-medium text-muted-foreground">Open standards</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenStandards.length > 0
					? report.harnessAudit.detectedOpenStandards.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div class="border-t border-border p-4 lg:border-t-0">
			<dt class="text-xs font-medium text-muted-foreground">Claude patterns</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedClaudePatterns.length > 0
					? report.harnessAudit.detectedClaudePatterns.join(', ')
					: 'None detected'}
			</dd>
		</div>
	</dl>

	{#if report.harnessAudit.tabGroups.some((g) => g.claudeFirst)}
		<div class="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-xs">
			<TriangleAlert class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
			<div class="min-w-0 space-y-1">
				<div class="font-medium text-foreground">Claude-first tab groups</div>
				<ul class="space-y-1 font-mono text-muted-foreground">
					{#each report.harnessAudit.tabGroups.filter((g) => g.claudeFirst) as group, i (`tab-${i}`)}
						<li class="break-words">
							{formatPageLabel(group.pageUrl, report.origin)}: [{group.items.join(', ')}]{group.activeItem
								? ` (active: ${group.activeItem})`
								: ''}
						</li>
					{/each}
				</ul>
			</div>
		</div>
	{/if}

	<div class="overflow-x-auto rounded-lg border border-border bg-card">
		<table class="w-full text-left text-sm">
			<thead class="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground">
				<tr>
					<th class="px-4 py-2.5">Page</th>
					<th class="px-4 py-2.5">Ordering</th>
					<th class="px-4 py-2.5">Claude signals</th>
					<th class="px-4 py-2.5">Open harnesses</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each report.harnessAudit.pages as page (page.url)}
					<tr>
						<td class="px-4 py-3 align-top" title={page.url}>
							<div class="font-mono text-xs whitespace-nowrap text-foreground">
								{formatPageLabel(page.url, report.origin)}
							</div>
							<div class="mt-0.5 text-[11px] text-muted-foreground">{page.source}</div>
						</td>
						<td class="px-4 py-3 align-top">
							<Badge variant={orderingVariant(page.ordering)} size="sm">
								{page.ordering}
							</Badge>
						</td>
						<td class="px-4 py-3 align-top text-xs text-muted-foreground">
							{page.claudeSignals.length > 0 ? page.claudeSignals.join(', ') : 'none'}
						</td>
						<td class="px-4 py-3 align-top text-xs text-muted-foreground">
							{page.openHarnessSignals.length > 0 ? page.openHarnessSignals.join(', ') : 'none'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

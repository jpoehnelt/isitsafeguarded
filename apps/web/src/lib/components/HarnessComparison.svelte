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
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/25 pb-2">
		<div class="flex items-baseline gap-2.5">
			<span class="font-mono text-xs font-bold tracking-[0.1em] text-signal">03</span>
			<h2 id="harness-heading" class="font-display text-2xl tracking-tight">Harness priority</h2>
		</div>
		<Badge variant={orderingVariant(report.harnessAudit.status)} class="font-mono uppercase">
			{report.harnessAudit.status}
		</Badge>
	</div>

	<dl
		class="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-sm border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
	>
		<div class="p-4">
			<dt class="font-mono text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
				First harness
			</dt>
			<dd class="mt-1.5 text-sm font-semibold text-foreground">
				{report.harnessAudit.firstDetectedHarness ?? 'None detected'}
			</dd>
			{#if report.harnessAudit.defaultTabHarness}
				<dd class="mt-1 font-mono text-[11px] text-muted-foreground">
					Default tab: {report.harnessAudit.defaultTabHarness}
				</dd>
			{/if}
		</div>

		<div class="p-4">
			<dt class="font-mono text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
				Open harnesses
			</dt>
			<dd class="mt-1.5 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenHarnesses.length > 0
					? report.harnessAudit.detectedOpenHarnesses.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div class="border-t border-border p-4 lg:border-t-0">
			<dt class="font-mono text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
				Open standards
			</dt>
			<dd class="mt-1.5 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenStandards.length > 0
					? report.harnessAudit.detectedOpenStandards.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div class="border-t border-border p-4 lg:border-t-0">
			<dt class="font-mono text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
				Claude patterns
			</dt>
			<dd class="mt-1.5 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedClaudePatterns.length > 0
					? report.harnessAudit.detectedClaudePatterns.join(', ')
					: 'None detected'}
			</dd>
		</div>
	</dl>

	{#if report.harnessAudit.tabGroups.some((g) => g.claudeFirst)}
		<div
			class="flex items-start gap-2.5 rounded-sm border border-l-4 border-warning/40 border-l-warning bg-warning/10 p-3.5 text-xs"
		>
			<TriangleAlert class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
			<div class="min-w-0 space-y-1">
				<div class="font-mono text-[11px] font-semibold tracking-[0.06em] text-foreground uppercase">
					Claude-first tab groups
				</div>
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

	<div class="overflow-x-auto rounded-sm border border-border bg-card">
		<table class="w-full text-left text-sm">
			<thead
				class="border-b border-border bg-muted/60 font-mono text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase"
			>
				<tr>
					<th class="px-4 py-2.5">Page</th>
					<th class="px-4 py-2.5">Ordering</th>
					<th class="px-4 py-2.5">Claude signals</th>
					<th class="px-4 py-2.5">Open harnesses</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each report.harnessAudit.pages as page (page.url)}
					<tr class="transition-colors hover:bg-muted/30">
						<td class="px-4 py-3 align-top" title={page.url}>
							<div class="font-mono text-xs font-medium whitespace-nowrap text-foreground">
								{formatPageLabel(page.url, report.origin)}
							</div>
							<div class="mt-0.5 font-mono text-[10px] tracking-[0.05em] text-muted-foreground uppercase">
								{page.source}
							</div>
						</td>
						<td class="px-4 py-3 align-top">
							<Badge variant={orderingVariant(page.ordering)} size="sm" class="font-mono">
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

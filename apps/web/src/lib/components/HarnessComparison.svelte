<script lang="ts">
	import type { PageOrdering, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	function orderingTextClass(ordering: PageOrdering): string {
		if (ordering === 'open-only' || ordering === 'open-first') return 'text-success';
		if (ordering === 'claude-first') return 'text-warning';
		if (ordering === 'claude-only') return 'text-destructive';
		return 'text-muted-foreground';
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

<section aria-labelledby="harness-heading">
	<div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-foreground pb-2">
		<h2 id="harness-heading" class="scroll-mt-6 text-base font-semibold tracking-tight">
			Harness priority
		</h2>
		<span class={`font-mono text-xs font-semibold ${orderingTextClass(report.harnessAudit.status)}`}>
			{report.harnessAudit.status}
		</span>
	</div>

	<dl class="grid grid-cols-1 gap-x-6 gap-y-4 border-b border-border py-4 sm:grid-cols-2 lg:grid-cols-4">
		<div>
			<dt class="text-xs font-medium text-muted-foreground">First mention</dt>
			<dd class="mt-1 wrap-anywhere text-sm font-semibold text-foreground">
				{report.harnessAudit.firstDetectedHarness ?? 'None detected'}
			</dd>
			{#if report.harnessAudit.defaultTabHarness}
				<dd class="mt-0.5 wrap-anywhere font-mono text-[11px] text-muted-foreground">
					Default tab: {report.harnessAudit.defaultTabHarness}
				</dd>
			{/if}
		</div>

		<div>
			<dt class="text-xs font-medium text-muted-foreground">Open harnesses</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenHarnesses.length > 0
					? report.harnessAudit.detectedOpenHarnesses.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div>
			<dt class="text-xs font-medium text-muted-foreground">Open standards</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedOpenStandards.length > 0
					? report.harnessAudit.detectedOpenStandards.join(', ')
					: 'None detected'}
			</dd>
		</div>

		<div>
			<dt class="text-xs font-medium text-muted-foreground">Claude patterns</dt>
			<dd class="mt-1 text-xs leading-relaxed text-foreground">
				{report.harnessAudit.detectedClaudePatterns.length > 0
					? report.harnessAudit.detectedClaudePatterns.join(', ')
					: 'None detected'}
			</dd>
		</div>
	</dl>

	{#if report.harnessAudit.tabGroups.some((g) => g.claudeFirst)}
		<div class="mt-4 border-l-4 border-l-warning bg-warning/5 py-3 pl-4 pr-3 text-xs">
			<div class="font-medium text-foreground">Claude-first tab groups</div>
			<ul class="mt-1 space-y-1 font-mono text-muted-foreground">
				{#each report.harnessAudit.tabGroups.filter((g) => g.claudeFirst) as group, i (`tab-${i}`)}
					<li class="wrap-anywhere">
						{formatPageLabel(group.pageUrl, report.origin)}: [{group.items.join(', ')}]{group.activeItem
							? ` (active: ${group.activeItem})`
							: ''}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	<div class="mt-4 overflow-x-auto">
		<table class="w-full border-b border-border text-left text-sm">
			<thead class="border-b border-border text-[11px] font-semibold text-muted-foreground">
				<tr>
					<th class="py-2.5 pr-4">Page</th>
					<th class="py-2.5 pr-4">Ordering</th>
					<th class="py-2.5 pr-4">Claude signals</th>
					<th class="py-2.5">Open harnesses</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each report.harnessAudit.pages as page, i (page.url + i)}
					<tr>
						<td class="py-3 pr-4 align-top" title={page.url}>
							<div class="font-mono text-xs font-medium whitespace-nowrap text-foreground">
								{formatPageLabel(page.url, report.origin)}
							</div>
							<div class="mt-0.5 font-mono text-[11px] text-muted-foreground">{page.url === report.harnessAudit.priorityPageUrl ? 'Used for priority' : page.source}</div>
						</td>
						<td class="py-3 pr-4 align-top">
							<span class={`font-mono text-xs font-semibold whitespace-nowrap ${orderingTextClass(page.ordering)}`}>
								{page.ordering}
							</span>
						</td>
						<td class="py-3 pr-4 align-top text-xs text-muted-foreground">
							{page.claudeSignals.length > 0 ? page.claudeSignals.join(', ') : 'none'}
						</td>
						<td class="py-3 align-top text-xs text-muted-foreground">
							{page.openHarnessSignals.length > 0 ? page.openHarnessSignals.join(', ') : 'none'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

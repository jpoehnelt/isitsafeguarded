<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { auditLink } from '$lib/audit-link.js';
	import type { PageOrdering, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	function orderingTextClass(ordering: PageOrdering): string {
		if (ordering === 'open-only' || ordering === 'open-first') return 'text-success';
		if (ordering === 'claude-first') return 'text-warning';
		if (ordering === 'claude-only') return 'text-destructive';
		return 'text-muted-foreground';
	}
</script>

{#snippet pageLink(raw: string)}
	{const link = $derived(auditLink(raw, report.origin))}
	{#if link}
		<a
			href={link.href}
			target="_blank"
			rel="noopener noreferrer"
			class="wrap-anywhere underline decoration-muted-foreground underline-offset-4 hover:text-foreground hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
		>
			{link.label}<ExternalLink class="ml-1 inline size-3 align-baseline" aria-hidden="true" />
			<span class="sr-only"> (opens in a new tab)</span>
		</a>
	{:else}
		{raw}
	{/if}
{/snippet}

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
						{@render pageLink(group.pageUrl)}: [{group.items.join(', ')}]{group.activeItem
							? ` (active: ${group.activeItem})`
							: ''}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if report.harnessAudit.pages.some((page) => page.githubPageSource || page.githubSources?.length)}
		<p class="mt-4 text-xs text-muted-foreground">
			Page sources are matched by URL. Other GitHub links come from the scanned pages. Check the repository license before reusing content.
		</p>
	{/if}

	<div class="mt-4 overflow-x-auto">
		<table class="block w-full border-b border-border text-left text-sm sm:table">
			<thead class="max-sm:sr-only border-b border-border text-[11px] font-semibold text-muted-foreground">
				<tr>
					<th class="py-2.5 pr-4">Page</th>
					<th class="py-2.5 pr-4">Ordering</th>
					<th class="py-2.5 pr-4">Claude signals</th>
					<th class="py-2.5">Open harnesses</th>
				</tr>
			</thead>
			<tbody class="block divide-y divide-border sm:table-row-group">
				{#each report.harnessAudit.pages as page, i (page.url + i)}
					<tr class="grid grid-cols-1 gap-1.5 py-3 sm:table-row">
						<td class="align-top sm:py-3 sm:pr-4" title={page.url}>
							<div class="max-w-sm wrap-anywhere sm:min-w-44 font-mono text-xs font-medium text-foreground">
								{@render pageLink(page.url)}
							</div>
							<div class="mt-0.5 font-mono text-[11px] text-muted-foreground">{page.url === report.harnessAudit.priorityPageUrl ? 'Used for priority' : page.source}</div>
							{#if page.githubPageSource}
								<a
									href={page.githubPageSource}
									target="_blank"
									rel="noopener noreferrer"
									class="mt-1 inline-flex items-center gap-1 text-xs underline underline-offset-4"
								>
									Page source on GitHub <ExternalLink size={12} aria-hidden="true" />
								</a>
							{/if}
							{#each page.githubSources ?? [] as source (source)}
								<div class="mt-1 max-w-sm wrap-anywhere font-mono text-xs text-muted-foreground">
									{@render pageLink(source)}
								</div>
							{/each}
						</td>
						<td class="align-top sm:py-3 sm:pr-4">
							<span class={`font-mono text-xs font-semibold whitespace-nowrap ${orderingTextClass(page.ordering)}`}>
								{page.ordering}
							</span>
						</td>
						<td class="wrap-anywhere align-top text-xs text-muted-foreground sm:py-3 sm:pr-4">
							<span class="font-medium text-foreground sm:hidden">Claude signals · </span>
							{page.claudeSignals.length > 0 ? page.claudeSignals.join(', ') : 'none'}
						</td>
						<td class="wrap-anywhere align-top text-xs text-muted-foreground sm:py-3">
							<span class="font-medium text-foreground sm:hidden">Open harnesses · </span>
							{page.openHarnessSignals.length > 0 ? page.openHarnessSignals.join(', ') : 'none'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<script lang="ts">
	import { Badge } from '@benchcutlogic/ui/badge';
	import type { CheckStatus, ScanReport } from '@isitsafeguarded/core';

	let { report }: { report: ScanReport } = $props();

	function badgeVariant(status: CheckStatus) {
		if (status === 'pass') return 'success';
		if (status === 'warn') return 'warning';
		if (status === 'fail') return 'destructive';
		return 'outline';
	}

	function botBadgeVariant(status: string) {
		if (status === 'explicitly-blocked' || status === 'blocked' || status === 'challenged') {
			return 'success';
		}
		if (status === 'wildcard-blocked' || status === 'partially-blocked') return 'warning';
		if (status === 'allowed') return 'destructive';
		return 'outline';
	}
</script>

<section class="mt-10 border-t border-border pt-8" aria-labelledby="checks-heading">
	<h2 id="checks-heading" class="text-base font-semibold tracking-tight">Checks</h2>
	<ul class="mt-4 divide-y divide-border border-y border-border">
		{#each report.checks as check (check.id)}
			<li class="py-4">
				<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<div class="flex min-w-0 flex-wrap items-center gap-2">
						<Badge variant={badgeVariant(check.status)} size="sm">{check.status}</Badge>
						<span class="text-sm font-medium">{check.title}</span>
					</div>
					{#if check.maxScore > 0}
						<span class="shrink-0 font-mono text-xs text-muted-foreground">
							{check.score}/{check.maxScore}
						</span>
					{:else}
						<span class="shrink-0 font-mono text-xs text-muted-foreground">not scored</span>
					{/if}
				</div>
				<p class="mt-1.5 text-sm text-muted-foreground">{check.summary}</p>
				{#if check.details.length > 0}
					<ul class="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
						{#each check.details as detail, i (`${check.id}-${i}`)}
							<li class="break-words">{detail}</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<section class="mt-10 border-t border-border pt-8" aria-labelledby="bots-heading">
	<h2 id="bots-heading" class="text-base font-semibold tracking-tight">Anthropic bots in robots.txt</h2>
	<div class="mt-4 overflow-x-auto border border-border bg-card">
		<table class="w-full text-left text-sm">
			<thead class="border-b border-border bg-muted/60 text-xs font-medium text-muted-foreground">
				<tr>
					<th class="px-3 py-2.5">Bot</th>
					<th class="px-3 py-2.5">Role</th>
					<th class="px-3 py-2.5">Status</th>
					<th class="px-3 py-2.5">Matched group</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				{#each report.robots.bots as bot (bot.token)}
					<tr>
						<td class="px-3 py-2.5 font-mono text-xs">{bot.token}</td>
						<td class="px-3 py-2.5 text-xs text-muted-foreground">{bot.role}</td>
						<td class="px-3 py-2.5">
							<Badge variant={botBadgeVariant(bot.status)} size="sm">{bot.status}</Badge>
						</td>
						<td class="px-3 py-2.5 font-mono text-xs text-muted-foreground">
							{bot.matchedGroup ?? 'none'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

{#if report.probes.length > 0}
	<section class="mt-10 border-t border-border pt-8" aria-labelledby="probes-heading">
		<h2 id="probes-heading" class="text-base font-semibold tracking-tight">Live User-Agent probes</h2>
		<div class="mt-4 overflow-x-auto border border-border bg-card">
			<table class="w-full text-left text-sm">
				<thead class="border-b border-border bg-muted/60 text-xs font-medium text-muted-foreground">
					<tr>
						<th class="px-3 py-2.5">Bot</th>
						<th class="px-3 py-2.5">Status</th>
						<th class="px-3 py-2.5">HTTP</th>
						<th class="px-3 py-2.5">Result</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-border">
					{#each report.probes as probe (probe.token)}
						<tr>
							<td class="px-3 py-2.5 font-mono text-xs">{probe.token}</td>
							<td class="px-3 py-2.5">
								<Badge variant={botBadgeVariant(probe.status)} size="sm">{probe.status}</Badge>
							</td>
							<td class="px-3 py-2.5 font-mono text-xs text-muted-foreground">
								{probe.httpStatus ?? 'n/a'}
							</td>
							<td class="px-3 py-2.5 text-xs text-muted-foreground">{probe.reason}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}
